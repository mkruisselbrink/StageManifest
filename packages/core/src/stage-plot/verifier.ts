// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Cross-act Stage Plot verifier combining 3D routed geometry, AC power tree
 * verification, inventory cable length & connector matching, and Two-Tier
 * Cable Readiness overrides for `solveEventReadiness`.
 */

import { DEFAULT_CONNECTOR_TYPES, DEFAULT_SIGNAL_TYPES } from '../interconnect/defaults.js';
import {
  matchCableRunsToInventory,
  type CableRunDemand,
  type InventoryCableSupply,
} from '../interconnect/matcher.js';
import type { ConnectorTypeRecord } from '../interconnect/types.js';
import { getDeviceChannelCapabilities } from '../patch/routing.js';
import type { EventAct, EventPatchDevice } from '../patch/types.js';
import type { ItemModel } from '../types/catalog.js';
import {
  computeCableRunLengthBreakdown,
  getRunCableCount,
  resolveEndpointPosition,
} from './geometry.js';
import { resolveEffectiveStagePlot } from './inheritance.js';
import { extractModelPowerProfile, verifyStagePlotPower } from './power-verifier.js';
import type {
  EffectiveStagePlot,
  EventStagePlot,
  EventStagePlotVerification,
  PowerCircuitSummary,
  StageCableRun,
  StagePlotCableRunVerification,
  StagePlotNode,
  StagePlotValidationIssue,
  StagePointFt,
  StagePowerDrop,
} from './types.js';

/** Inputs required by `verifyEventStagePlots`. */
export interface VerifyEventStagePlotsInput {
  readonly eventId: string;
  readonly acts: readonly EventAct[];
  readonly plots: readonly EventStagePlot[];
  readonly models: readonly ItemModel[];
  /** Packed or available cable inventory supply for length/connector matching. */
  readonly cableSupply: readonly InventoryCableSupply[];
  readonly connectors?: readonly ConnectorTypeRecord[];
}

const CAT_TRUNK_SIGNALS = new Set([
  'audio-analog-cat',
  'audio-digital-slink',
  'audio-digital-dante',
  'audio-digital-aes50',
]);

function defaultConnectorsForSignal(
  kind: StageCableRun['kind'],
  signalType: string,
): { readonly src: string; readonly dst: string } {
  if (kind === 'power' || signalType === 'power-ac') {
    return { src: 'nema-5-15-f', dst: 'nema-5-15-m' };
  }
  if (signalType === 'audio-speaker') return { src: 'speakon-nl4-f', dst: 'speakon-nl4-f' };
  if (CAT_TRUNK_SIGNALS.has(signalType)) return { src: 'ethercon-f', dst: 'ethercon-f' };
  if (signalType.startsWith('network-')) return { src: 'rj45-f', dst: 'rj45-f' };
  return { src: 'xlr-3m', dst: 'xlr-3f' };
}

function inferModelTrunkConnector(model: ItemModel | undefined): string | null {
  if (!model) return null;
  const syntheticDev = {
    role: model.specs.interconnect ? 'subsnake' : 'mixer',
  } as EventPatchDevice;
  return getDeviceChannelCapabilities(syntheticDev, model).upstreamTrunkConnector;
}

function inferRunEndpointConnectors(
  run: StageCableRun,
  nodesById: ReadonlyMap<string, StagePlotNode>,
  dropsById: ReadonlyMap<string, StagePowerDrop>,
  modelsById: ReadonlyMap<string, ItemModel>,
): { readonly src: string; readonly dst: string } {
  const fallback = defaultConnectorsForSignal(run.kind, run.signalType);
  let src = fallback.src;
  let dst = fallback.dst;

  const fromNode = run.fromEndpoint.kind === 'node' ? nodesById.get(run.fromEndpoint.id) : null;
  const fromModel = fromNode?.modelId ? modelsById.get(fromNode.modelId) : undefined;
  const toNode = nodesById.get(run.toEndpoint.id);
  const toModel = toNode?.modelId ? modelsById.get(toNode.modelId) : undefined;

  if (run.fromEndpoint.kind === 'power_drop') {
    const drop = dropsById.get(run.fromEndpoint.id);
    if (drop?.connectorType) src = drop.connectorType;
  } else if (fromModel && run.kind === 'power') {
    const prof = extractModelPowerProfile(fromModel);
    if (prof.outletConnectors[0]) src = prof.outletConnectors[0];
  }

  if (toModel && run.kind === 'power') {
    const prof = extractModelPowerProfile(toModel);
    if (prof.inletConnectors[0]) dst = prof.inletConnectors[0];
  }

  if (
    run.kind === 'signal' &&
    (Boolean(run.linkedDeviceId) || (fromNode?.kind === 'device' && toNode?.kind === 'device'))
  ) {
    const fromTrunk = inferModelTrunkConnector(fromModel);
    const toTrunk = inferModelTrunkConnector(toModel);
    if (fromTrunk) src = fromTrunk;
    if (toTrunk) dst = toTrunk;
    else if (
      fromTrunk &&
      (CAT_TRUNK_SIGNALS.has(run.signalType) || run.signalType.startsWith('network-'))
    ) {
      dst = fromTrunk;
    }
  }

  return { src, dst };
}

/**
 * Verifies all effective Stage Plots across an event's acts:
 * - Resolves `festival_base` inheritance per act
 * - Runs AC power tree verification (`verifyStagePlotPower`)
 * - Computes 3D cable length breakdowns and matches `cordOwner === 'ours'` runs
 *   (excluding corded power strips using their built-in cord) against `cableSupply`
 * - Reports Two-Tier Readiness overrides (`power-ac` when AC runs exist)
 */
export function verifyEventStagePlots(
  input: VerifyEventStagePlotsInput,
): EventStagePlotVerification {
  const connectors = input.connectors ?? DEFAULT_CONNECTOR_TYPES;
  const modelsById = new Map(input.models.map((m) => [m.id, m]));
  const plotByActId = new Map(input.plots.map((p) => [p.actId, p]));
  const baseAct = input.acts.find((a) => a.actKind === 'festival_base') ?? null;
  const basePlot = baseAct ? (plotByActId.get(baseAct.id) ?? null) : null;

  const circuits: PowerCircuitSummary[] = [];
  const issues: StagePlotValidationIssue[] = [];
  const runs: StagePlotCableRunVerification[] = [];
  const supersededKinds = new Set<string>();
  const supersededShortfalls = new Set<string>();

  for (const act of input.acts) {
    const ownPlot = plotByActId.get(act.id) ?? null;
    if (!ownPlot && (act.actKind === 'festival_base' || !basePlot)) continue;
    const effective: EffectiveStagePlot = resolveEffectiveStagePlot(act, ownPlot, basePlot);
    const powerRes = verifyStagePlotPower(effective, modelsById, connectors);
    circuits.push(...powerRes.circuits);
    issues.push(...powerRes.issues);

    const nodesById = new Map(effective.nodes.map((n) => [n.id, n]));
    const dropsById = new Map(effective.powerDrops.map((d) => [d.id, d]));
    const tapPosByKey = new Map<string, StagePointFt>();
    for (const taps of powerRes.tapsByRunId.values()) {
      for (const tap of taps) {
        tapPosByKey.set(`${tap.runId}:${tap.tapIndex}`, { xFt: tap.xFt, yFt: tap.yFt });
      }
    }

    const demands: CableRunDemand[] = [];
    const breakdownsByRunId = new Map<string, ReturnType<typeof computeCableRunLengthBreakdown>>();

    for (const run of effective.cableRuns) {
      const startPos = resolveEndpointPosition(run.fromEndpoint, nodesById, dropsById, tapPosByKey);
      const endPos = resolveEndpointPosition(run.toEndpoint, nodesById, dropsById, tapPosByKey);
      if (!startPos || !endPos) continue;
      const breakdown = computeCableRunLengthBreakdown({
        startPoint: startPos,
        endPoint: endPos,
        waypoints: run.waypoints,
        startElevationFt: startPos.elevationFt,
        endElevationFt: endPos.elevationFt,
        verticalExtraFt: run.verticalExtraFt,
        slackPercent: run.slackPercent,
        slackFt: run.slackFt,
      });
      breakdownsByRunId.set(run.id, breakdown);

      if (run.kind === 'power') supersededKinds.add('power-ac');

      const hasBuiltInCord = powerRes.builtInCordLengthByRunId.has(run.id);
      if (run.cordOwner === 'ours' && !hasBuiltInCord) {
        const ep = inferRunEndpointConnectors(run, nodesById, dropsById, modelsById);
        const count = getRunCableCount(run);
        for (let slot = 0; slot < count; slot += 1) {
          demands.push({
            id: slot === 0 ? run.id : `${run.id}__${slot}`,
            label: run.label || `${run.kind} run`,
            signalType:
              run.signalType || (run.kind === 'power' ? 'power-ac' : 'audio-analog-mic-line'),
            requiredLengthFt: breakdown.roundedUpFt,
            sourceConnectorType: ep.src,
            destinationConnectorType: ep.dst,
            preferredModelId: run.cableModelId,
          });
        }
      }
    }

    const matches = matchCableRunsToInventory(demands, input.cableSupply, connectors);
    const matchByRunId = new Map(matches.map((m) => [m.runId, m]));

    for (const run of effective.cableRuns) {
      const breakdown = breakdownsByRunId.get(run.id);
      if (!breakdown) continue;
      const count = getRunCableCount(run);
      const slotMatches = Array.from({ length: count }, (_, idx) =>
        matchByRunId.get(idx === 0 ? run.id : `${run.id}__${idx}`),
      ).filter((m): m is NonNullable<typeof m> => Boolean(m));
      const match =
        slotMatches.find((m) => m.status === 'missing') ??
        slotMatches.find((m) => m.status === 'too_short') ??
        slotMatches.find((m) => m.status === 'oversized_warning' || m.connectorWarning) ??
        slotMatches[0] ??
        null;
      const missingCount = slotMatches.filter((m) => m.status === 'missing').length;
      const shortCount = slotMatches.filter((m) => m.status === 'too_short').length;
      const countTag = count > 1 ? `${count}× ` : '';
      const builtInLen = powerRes.builtInCordLengthByRunId.get(run.id) ?? null;
      const connIssue = powerRes.connectorIssueByRunId.get(run.id) ?? null;
      const taps = powerRes.tapsByRunId.get(run.id) ?? [];

      let status: StagePlotCableRunVerification['status'] = 'ok';
      if (builtInLen != null && breakdown.roundedUpFt > builtInLen) {
        status = 'error';
        if (run.kind === 'power') supersededShortfalls.add('power-ac');
      } else if (match) {
        if (match.status === 'missing') {
          status = 'error';
          if (run.kind === 'power') supersededShortfalls.add('power-ac');
          const sigLabel =
            DEFAULT_SIGNAL_TYPES.find((s) => s.id === run.signalType)?.label ?? run.signalType;
          const detail =
            count > 1
              ? `${missingCount} of ${count} cables missing from event pack.`
              : 'no matching cable in event pack.';
          issues.push({
            code: 'cable_missing',
            severity: 'error',
            actId: act.id,
            actName: act.name,
            runId: run.id,
            message: `${countTag}${run.label || 'Cable run'} needs ${countTag}${breakdown.roundedUpFt} ft (${sigLabel}) — ${detail}`,
          });
        } else if (match.status === 'too_short') {
          status = 'error';
          if (run.kind === 'power') supersededShortfalls.add('power-ac');
          const detail = count > 1 ? ` (${shortCount} of ${count} too short)` : '';
          issues.push({
            code: 'cable_too_short',
            severity: 'error',
            actId: act.id,
            actName: act.name,
            runId: run.id,
            message: `${countTag}${run.label || 'Cable run'} needs ${breakdown.roundedUpFt} ft, longest available is ${match.longestAvailableFt ?? 0} ft${detail}.`,
          });
        } else if (match.status === 'oversized_warning' || match.connectorWarning) {
          status = 'warning';
          if (match.status === 'oversized_warning') {
            issues.push({
              code: 'cable_oversized',
              severity: 'warning',
              actId: act.id,
              actName: act.name,
              runId: run.id,
              message: `${countTag}${run.label || 'Cable run'} (${breakdown.roundedUpFt} ft) matched to oversized ${match.allocatedLengthFt} ft cable.`,
            });
          }
        }
      }
      if (connIssue && status === 'ok') status = 'warning';

      runs.push({
        actId: act.id,
        actName: act.name,
        runId: run.id,
        kind: run.kind,
        label: run.label,
        signalType: run.signalType,
        cordOwner: run.cordOwner,
        length: breakdown,
        builtInCordLengthFt: builtInLen,
        status,
        matchResult: match,
        connectorIssue: connIssue,
        taps,
      });
    }
  }

  return {
    eventId: input.eventId,
    circuits,
    runs,
    issues,
    supersededRequirementKinds: [...supersededKinds],
    supersededShortfalls: [...supersededShortfalls],
  };
}
