// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Multi-hop stage, output, and inter-device trunk cable run collection and
 * length-aware matching helper used by `computeEventPatchRollup`.
 */

import {
  matchCableRunsToInventory,
  type CableRunDemand,
  type InventoryCableSupply,
} from '../interconnect/matcher.js';
import type { ConnectorTypeRecord } from '../interconnect/types.js';
import type { ItemModel } from '../types/catalog.js';
import type { ResolvedActPatches } from './effective-patch.js';
import {
  getDeviceChannelCapabilities,
  inferModelInputConnector,
  inferModelOutputConnector,
  signalTypeToReadinessKind,
} from './routing.js';
import type { EventPatchDevice, PatchCableRunResult } from './types.js';

const DEFAULT_STAGE_CABLE_FT = 25;
const DEFAULT_TRUNK_CABLE_FT = 50;

interface PendingCableRun extends CableRunDemand {
  readonly actId: string | null;
  readonly actName: string;
  readonly patchId: string | null;
  readonly deviceId: string | null;
  readonly estimatedLength: boolean;
}

/** Input context for evaluating all cable & trunk runs across evaluated acts. */
export interface EvaluatePatchCableRunsInput {
  readonly evaluatedActs: readonly ResolvedActPatches[];
  readonly devices: readonly EventPatchDevice[];
  readonly models: readonly ItemModel[];
  readonly modelsById: ReadonlyMap<string, ItemModel>;
  readonly devicesById: ReadonlyMap<string, EventPatchDevice>;
  readonly packedByModel: ReadonlyMap<string, number>;
  readonly warehouseByModel: ReadonlyMap<string, number>;
  readonly connectorTypes: readonly ConnectorTypeRecord[];
}

/** Evaluated cable run results plus superseded legacy cable readiness kinds. */
export interface EvaluatePatchCableRunsResult {
  readonly cableRuns: readonly PatchCableRunResult[];
  readonly supersededCableRequirementKinds: readonly string[];
}

function buildCableSupply(
  models: readonly ItemModel[],
  qtyMap: ReadonlyMap<string, number>,
): InventoryCableSupply[] {
  const supply: InventoryCableSupply[] = [];
  for (const m of models) {
    if (!m.specs.interconnect || m.archivedAt !== null) continue;
    const qty = qtyMap.get(m.id) ?? 0;
    if (qty <= 0) continue;
    supply.push({
      modelId: m.id,
      modelName: m.name,
      quantity: qty,
      interconnect: m.specs.interconnect,
    });
  }
  return supply;
}

/**
 * Collects stage input, output return, and inter-device trunk cable runs, matches them
 * against packed and warehouse cable stock, and derives superseded legacy readiness kinds.
 */
export function evaluatePatchCableRuns(
  input: EvaluatePatchCableRunsInput,
): EvaluatePatchCableRunsResult {
  const { evaluatedActs, devices, models, modelsById, devicesById, connectorTypes } = input;
  const trunkRuns: PendingCableRun[] = [];
  const perActRuns = new Map<string, PendingCableRun[]>();
  const supersededKinds = new Set<string>();

  // 1. Inter-device trunk runs (CAT Box -> CAT Tails, Stagebox -> Mixer, etc.)
  for (const dev of devices) {
    if (!dev.upstreamDeviceId) continue;
    const upstream = devicesById.get(dev.upstreamDeviceId);
    if (!upstream) continue;
    const caps = getDeviceChannelCapabilities(dev, modelsById.get(dev.modelId));
    const upCaps = getDeviceChannelCapabilities(upstream, modelsById.get(upstream.modelId));
    if (!caps.isTrunkLinkDevice && dev.trunkLengthFt === null) continue;
    const srcConn = caps.upstreamTrunkConnector ?? 'ethercon-f';
    const dstConn = upCaps.upstreamTrunkConnector ?? srcConn;
    const sig = caps.upstreamTrunkSignal ?? 'audio-analog-cat';
    const len = dev.trunkLengthFt ?? DEFAULT_TRUNK_CABLE_FT;
    trunkRuns.push({
      id: `trunk:${dev.id}`,
      actId: null,
      actName: 'Event Infrastructure',
      patchId: null,
      deviceId: dev.id,
      label: `Trunk: ${dev.label} → ${upstream.label}`,
      signalType: sig,
      requiredLengthFt: len,
      estimatedLength: dev.trunkLengthFt === null,
      sourceConnectorType: srcConn,
      destinationConnectorType: dstConn,
    });
    const rKind = signalTypeToReadinessKind(sig, srcConn, dstConn);
    if (rKind) supersededKinds.add(rKind);
  }

  // 2. Per-act stage input & output cable runs
  for (const actEntry of evaluatedActs) {
    const actRuns: PendingCableRun[] = [];
    for (const eff of actEntry.inputs) {
      if (!eff.isActive) continue;
      const p = eff.patch;
      const firstHop = eff.chain.hops[0] ?? null;
      const explicitCable = p.cableModelId ? modelsById.get(p.cableModelId) : undefined;
      if (
        p.cableLengthFt === null &&
        !explicitCable &&
        firstHop === null &&
        p.gearModelId === null
      ) {
        continue;
      }
      const srcConn = inferModelOutputConnector(
        p.gearModelId ? modelsById.get(p.gearModelId) : undefined,
      );
      const firstDev = firstHop ? devicesById.get(firstHop.deviceId) : undefined;
      const firstCaps = firstDev
        ? getDeviceChannelCapabilities(firstDev, modelsById.get(firstDev.modelId))
        : null;
      const dstConn = firstCaps?.stageInputConnector ?? 'xlr-3f';
      const inferredLen =
        p.cableLengthFt ?? explicitCable?.specs.interconnect?.lengthFt ?? DEFAULT_STAGE_CABLE_FT;
      const sig = p.signalType || 'audio-analog-mic-line';
      actRuns.push({
        id: `in:${actEntry.act.id}:${p.id}`,
        actId: actEntry.act.id,
        actName: actEntry.act.name,
        patchId: p.id,
        deviceId: firstHop?.deviceId ?? null,
        label: `Ch ${p.channelNumber} ${p.sourceName || 'Input'}${firstHop ? ` → ${firstHop.deviceLabel}` : ''}`,
        signalType: sig,
        requiredLengthFt: inferredLen,
        estimatedLength: p.cableLengthFt === null && explicitCable === undefined,
        sourceConnectorType: srcConn,
        destinationConnectorType: dstConn,
      });
      if (p.cableLengthFt !== null || explicitCable !== undefined) {
        const rKind = signalTypeToReadinessKind(sig, srcConn, dstConn);
        if (rKind) supersededKinds.add(rKind);
      }
    }

    for (const eff of actEntry.outputs) {
      if (!eff.isActive) continue;
      const p = eff.patch;
      const lastHop = eff.chain.hops[eff.chain.hops.length - 1] ?? null;
      const explicitCable = p.cableModelId ? modelsById.get(p.cableModelId) : undefined;
      if (
        p.cableLengthFt === null &&
        !explicitCable &&
        lastHop === null &&
        p.destinationModelId === null
      ) {
        continue;
      }
      const srcDev = lastHop ? devicesById.get(lastHop.deviceId) : undefined;
      const srcCaps = srcDev
        ? getDeviceChannelCapabilities(srcDev, modelsById.get(srcDev.modelId))
        : null;
      const srcConn = srcCaps?.stageReturnConnector ?? 'xlr-3m';
      const dstConn = inferModelInputConnector(
        p.destinationModelId ? modelsById.get(p.destinationModelId) : undefined,
      );
      const inferredLen =
        p.cableLengthFt ?? explicitCable?.specs.interconnect?.lengthFt ?? DEFAULT_STAGE_CABLE_FT;
      const sig = p.signalType || 'audio-analog-mic-line';
      actRuns.push({
        id: `out:${actEntry.act.id}:${p.id}`,
        actId: actEntry.act.id,
        actName: actEntry.act.name,
        patchId: p.id,
        deviceId: lastHop?.deviceId ?? null,
        label: `Out ${p.outputNumber} ${p.busName || 'Mix'}${p.destinationLabel ? ` → ${p.destinationLabel}` : ''}`,
        signalType: sig,
        requiredLengthFt: inferredLen,
        estimatedLength: p.cableLengthFt === null && explicitCable === undefined,
        sourceConnectorType: srcConn,
        destinationConnectorType: dstConn,
      });
      if (p.cableLengthFt !== null || explicitCable !== undefined) {
        const rKind = signalTypeToReadinessKind(sig, srcConn, dstConn);
        if (rKind) supersededKinds.add(rKind);
      }
    }
    perActRuns.set(actEntry.act.id, actRuns);
  }

  // 3. Evaluate trunks together with each act's runs so trunk cables are never double-spent
  const packedCableSupply = buildCableSupply(models, input.packedByModel);
  const warehouseCableSupply = buildCableSupply(models, input.warehouseByModel);
  const cableRuns: PatchCableRunResult[] = [];

  const evalAndCollect = (batch: readonly PendingCableRun[], startIndex: number) => {
    if (batch.length === 0) return;
    const packedResults = matchCableRunsToInventory(batch, packedCableSupply, connectorTypes);
    const whResults = matchCableRunsToInventory(batch, warehouseCableSupply, connectorTypes);
    const whById = new Map(whResults.map((r) => [r.runId, r]));
    for (let i = startIndex; i < batch.length; i++) {
      const run = batch[i]!;
      const pRes = packedResults[i]!;
      cableRuns.push({
        runId: run.id,
        actId: run.actId,
        actName: run.actName,
        patchId: run.patchId,
        deviceId: run.deviceId,
        label: run.label,
        signalType: run.signalType,
        requiredLengthFt: run.requiredLengthFt,
        estimatedLength: run.estimatedLength,
        sourceConnectorType: run.sourceConnectorType,
        destinationConnectorType: run.destinationConnectorType,
        packedMatch: pRes,
        warehouseFallback: pRes.status === 'ok' ? null : (whById.get(run.id) ?? null),
      });
    }
  };

  if (evaluatedActs.length === 0) {
    evalAndCollect(trunkRuns, 0);
  } else {
    let trunksRecorded = false;
    for (const actEntry of evaluatedActs) {
      const actBatch = perActRuns.get(actEntry.act.id) ?? [];
      const combined = [...trunkRuns, ...actBatch];
      evalAndCollect(combined, trunksRecorded ? trunkRuns.length : 0);
      trunksRecorded = true;
    }
  }

  return {
    cableRuns,
    supersededCableRequirementKinds: [...supersededKinds].sort(),
  };
}
