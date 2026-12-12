// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Multi-hop stage, output, and inter-device trunk cable run collection and
 * length-aware matching helper used by `computeEventPatchRollup`.
 */

import {
  matchCableRunsToInventory,
  type CableRunDemand,
  type CableRunMatchStatus,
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
import type { EventPatchDevice, PatchCableDemandItem, PatchCableRunResult } from './types.js';

const DEFAULT_STAGE_CABLE_FT = 25;
const DEFAULT_TRUNK_CABLE_FT = 50;

const STATUS_SEVERITY: Record<CableRunMatchStatus, number> = {
  ok: 0,
  oversized_warning: 1,
  too_short: 2,
  missing: 3,
};

interface PendingCableRun extends CableRunDemand {
  readonly actId: string | null;
  readonly actName: string;
  readonly patchId: string | null;
  readonly deviceId: string | null;
  readonly estimatedLength: boolean;
  readonly isPermanent: boolean;
  readonly readinessKind: string | null;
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

/** Evaluated cable run results, cross-act peak cable sync demand, and superseded readiness kinds. */
export interface EvaluatePatchCableRunsResult {
  readonly cableRuns: readonly PatchCableRunResult[];
  readonly cableDemand: readonly PatchCableDemandItem[];
  readonly supersededCableRequirementKinds: readonly string[];
  readonly supersededCableShortfallKinds: readonly string[];
}

function buildCableSupply(
  models: readonly ItemModel[],
  qtyMap: ReadonlyMap<string, number>,
  includeArchived: boolean,
): InventoryCableSupply[] {
  const supply: InventoryCableSupply[] = [];
  for (const m of models) {
    if (!m.specs.interconnect || (!includeArchived && m.archivedAt !== null)) continue;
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

function resolveExplicitCableFeet(model: ItemModel | undefined): number | null {
  const inter = model?.specs.interconnect;
  if (!inter) return null;
  if (inter.lengthFt !== null) return inter.lengthFt;
  if (inter.lengthM !== null) return Math.round(inter.lengthM * 3.28084);
  return null;
}

/**
 * Collects stage input, output return, and inter-device trunk cable runs, evaluates permanent
 * runs (`trunks + dedicated_prewired`) simultaneously alongside each act's reusable/shared runs,
 * computes cross-act peak cable pack-list demand, and derives Two-Tier Readiness handoff kinds.
 */
export function evaluatePatchCableRuns(
  input: EvaluatePatchCableRunsInput,
): EvaluatePatchCableRunsResult {
  const { evaluatedActs, devices, models, modelsById, devicesById, connectorTypes } = input;
  const permanentRuns: PendingCableRun[] = [];
  const perActFlexRuns = new Map<string, PendingCableRun[]>();
  const dedicatedBaseSeen = new Set<string>();
  const supersededKinds = new Set<string>();

  // 1. Inter-device trunk runs (CAT Box -> CAT Tails, Stagebox -> Mixer, etc.)
  for (const dev of devices) {
    if (!dev.upstreamDeviceId) continue;
    const upstream = devicesById.get(dev.upstreamDeviceId);
    if (!upstream) continue;
    const caps = getDeviceChannelCapabilities(dev, modelsById.get(dev.modelId));
    const upCaps = getDeviceChannelCapabilities(upstream, modelsById.get(upstream.modelId));
    if (caps.hasFixedBuiltInTrunk) continue;
    if (!caps.isTrunkLinkDevice && dev.trunkLengthFt === null) continue;
    const srcConn = caps.upstreamTrunkConnector ?? 'ethercon-f';
    const dstConn = upCaps.upstreamTrunkConnector ?? srcConn;
    const sig = caps.upstreamTrunkSignal ?? 'audio-analog-cat';
    const len = dev.trunkLengthFt ?? DEFAULT_TRUNK_CABLE_FT;
    const rKind = signalTypeToReadinessKind(sig, srcConn, dstConn);
    permanentRuns.push({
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
      isPermanent: true,
      readinessKind: rKind,
    });
    if (rKind) supersededKinds.add(rKind);
  }

  // 2. Per-act stage input & output cable runs (partitioned into permanent dedicated vs per-act flex)
  for (const actEntry of evaluatedActs) {
    const flexRuns: PendingCableRun[] = [];
    for (const eff of actEntry.inputs) {
      if (!eff.isActive) continue;
      const p = eff.patch;
      const firstHop = eff.chain.hops[0] ?? null;
      const explicitCable = p.cableModelId ? modelsById.get(p.cableModelId) : undefined;
      if (p.cableLengthFt === 0 && !explicitCable) continue;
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
        p.cableLengthFt ?? resolveExplicitCableFeet(explicitCable) ?? DEFAULT_STAGE_CABLE_FT;
      const sig = p.signalType || 'audio-analog-mic-line';
      const rKind =
        p.cableLengthFt !== null || explicitCable !== undefined
          ? signalTypeToReadinessKind(sig, srcConn, dstConn)
          : null;
      if (rKind) supersededKinds.add(rKind);

      const isPermanent = p.changeoverMode === 'dedicated_prewired';
      if (isPermanent && eff.origin === 'inherited_base' && eff.basePatch) {
        const baseKey = `in:${eff.basePatch.id}`;
        if (dedicatedBaseSeen.has(baseKey)) continue;
        dedicatedBaseSeen.add(baseKey);
      }

      const pending: PendingCableRun = {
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
        preferredModelId: p.cableModelId,
        isPermanent,
        readinessKind: rKind,
      };
      if (isPermanent) permanentRuns.push(pending);
      else flexRuns.push(pending);
    }

    for (const eff of actEntry.outputs) {
      if (!eff.isActive) continue;
      const p = eff.patch;
      const lastHop = eff.chain.hops[eff.chain.hops.length - 1] ?? null;
      const explicitCable = p.cableModelId ? modelsById.get(p.cableModelId) : undefined;
      if (p.cableLengthFt === 0 && !explicitCable) continue;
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
        p.cableLengthFt ?? resolveExplicitCableFeet(explicitCable) ?? DEFAULT_STAGE_CABLE_FT;
      const sig = p.signalType || 'audio-analog-mic-line';
      const rKind =
        p.cableLengthFt !== null || explicitCable !== undefined
          ? signalTypeToReadinessKind(sig, srcConn, dstConn)
          : null;
      if (rKind) supersededKinds.add(rKind);

      const isPermanent = p.changeoverMode === 'dedicated_prewired';
      if (isPermanent && eff.origin === 'inherited_base' && eff.basePatch) {
        const baseKey = `out:${eff.basePatch.id}`;
        if (dedicatedBaseSeen.has(baseKey)) continue;
        dedicatedBaseSeen.add(baseKey);
      }

      const pending: PendingCableRun = {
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
        preferredModelId: p.cableModelId,
        isPermanent,
        readinessKind: rKind,
      };
      if (isPermanent) permanentRuns.push(pending);
      else flexRuns.push(pending);
    }
    perActFlexRuns.set(actEntry.act.id, flexRuns);
  }

  // 3. Evaluate permanent runs alongside each act's flex runs, retaining worst permanent verdict
  const packedCableSupply = buildCableSupply(models, input.packedByModel, true);
  const warehouseCableSupply = buildCableSupply(models, input.warehouseByModel, false);
  const permanentResultById = new Map<
    string,
    { result: PatchCableRunResult; readinessKind: string | null }
  >();
  const flexResults: Array<{
    actId: string;
    result: PatchCableRunResult;
    readinessKind: string | null;
  }> = [];

  const toRunResult = (
    run: PendingCableRun,
    pRes: PatchCableRunResult['packedMatch'],
    whRes: PatchCableRunResult['warehouseFallback'],
  ): PatchCableRunResult => ({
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
    warehouseFallback: pRes.status === 'ok' ? null : whRes,
  });

  const evalBatch = (actId: string | null, flexBatch: readonly PendingCableRun[]) => {
    const combined = [...permanentRuns, ...flexBatch];
    if (combined.length === 0) return;
    const packedResults = matchCableRunsToInventory(combined, packedCableSupply, connectorTypes);
    const whResults = matchCableRunsToInventory(combined, warehouseCableSupply, connectorTypes);
    const whById = new Map(whResults.map((r) => [r.runId, r]));

    for (let i = 0; i < permanentRuns.length; i++) {
      const run = permanentRuns[i]!;
      const pRes = packedResults[i]!;
      const next = toRunResult(run, pRes, whById.get(run.id) ?? null);
      const prev = permanentResultById.get(run.id);
      if (
        !prev ||
        STATUS_SEVERITY[next.packedMatch.status] > STATUS_SEVERITY[prev.result.packedMatch.status]
      ) {
        permanentResultById.set(run.id, { result: next, readinessKind: run.readinessKind });
      }
    }

    if (actId !== null) {
      for (let i = 0; i < flexBatch.length; i++) {
        const run = flexBatch[i]!;
        const pRes = packedResults[permanentRuns.length + i]!;
        flexResults.push({
          actId,
          result: toRunResult(run, pRes, whById.get(run.id) ?? null),
          readinessKind: run.readinessKind,
        });
      }
    }
  };

  if (evaluatedActs.length === 0) {
    evalBatch(null, []);
  } else {
    for (const actEntry of evaluatedActs) {
      evalBatch(actEntry.act.id, perActFlexRuns.get(actEntry.act.id) ?? []);
    }
  }

  const permanentEntries = permanentRuns
    .map((r) => permanentResultById.get(r.id))
    .filter((x): x is NonNullable<typeof x> => x !== undefined);
  const cableRuns: PatchCableRunResult[] = [
    ...permanentEntries.map((e) => e.result),
    ...flexResults.map((e) => e.result),
  ];

  // 4. Canonical cross-act peak cable pack-list demand (permanent sum + max across acts of flex)
  const permanentUnmetByModel = new Map<
    string,
    { modelName: string; qty: number; runs: string[] }
  >();
  const flexUnmetByModelAct = new Map<
    string,
    Map<string, { modelName: string; qty: number; runs: string[] }>
  >();
  const shortfallKinds = new Set<string>();

  const isUnmet = (r: PatchCableRunResult) =>
    r.packedMatch.status === 'missing' || r.packedMatch.status === 'too_short';

  for (const { result, readinessKind } of permanentEntries) {
    if (!isUnmet(result)) continue;
    if (readinessKind) shortfallKinds.add(readinessKind);
    const fb = result.warehouseFallback;
    if (!fb?.matchedModelId) continue;
    const cur = permanentUnmetByModel.get(fb.matchedModelId) ?? {
      modelName: fb.matchedModelName ?? fb.matchedModelId,
      qty: 0,
      runs: [],
    };
    cur.qty += 1;
    cur.runs.push(`${result.label} (${result.requiredLengthFt} ft)`);
    permanentUnmetByModel.set(fb.matchedModelId, cur);
  }

  for (const { actId, result, readinessKind } of flexResults) {
    if (!isUnmet(result)) continue;
    if (readinessKind) shortfallKinds.add(readinessKind);
    const fb = result.warehouseFallback;
    if (!fb?.matchedModelId) continue;
    const byAct = flexUnmetByModelAct.get(fb.matchedModelId) ?? new Map();
    const cur = byAct.get(actId) ?? {
      modelName: fb.matchedModelName ?? fb.matchedModelId,
      qty: 0,
      runs: [],
    };
    cur.qty += 1;
    cur.runs.push(`${result.label} (${result.requiredLengthFt} ft)`);
    byAct.set(actId, cur);
    flexUnmetByModelAct.set(fb.matchedModelId, byAct);
  }

  const allDemandModels = new Set<string>([
    ...permanentUnmetByModel.keys(),
    ...flexUnmetByModelAct.keys(),
  ]);
  const cableDemand: PatchCableDemandItem[] = [];
  for (const modelId of allDemandModels) {
    const perm = permanentUnmetByModel.get(modelId);
    const actMap = flexUnmetByModelAct.get(modelId);
    let peakFlex: { modelName: string; qty: number; runs: string[] } | null = null;
    if (actMap) {
      for (const entry of actMap.values()) {
        if (!peakFlex || entry.qty > peakFlex.qty) peakFlex = entry;
      }
    }
    const quantityToAdd = (perm?.qty ?? 0) + (peakFlex?.qty ?? 0);
    if (quantityToAdd <= 0) continue;
    cableDemand.push({
      modelId,
      modelName: perm?.modelName ?? peakFlex?.modelName ?? modelId,
      quantityToAdd,
      runs: [...(perm?.runs ?? []), ...(peakFlex?.runs ?? [])],
    });
  }
  cableDemand.sort(
    (a, b) => b.quantityToAdd - a.quantityToAdd || a.modelName.localeCompare(b.modelName),
  );

  return {
    cableRuns,
    cableDemand,
    supersededCableRequirementKinds: [...supersededKinds].sort(),
    supersededCableShortfallKinds: [...shortfallKinds].sort(),
  };
}
