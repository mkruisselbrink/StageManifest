// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Multi-act & Festival Base Stage Plot inheritance resolver.
 * Merges a `festival_base` plot layer into an act's plot while respecting
 * per-act overrides (matching IDs) and explicit suppressions (`suppressedBaseIds`).
 */

import type { EventAct } from '../patch/types.js';
import { emptyVersionedList } from '../specs/types.js';
import type {
  EffectiveStageItemOrigin,
  EffectiveStagePlot,
  EventStagePlot,
  StageCableRun,
  StagePlotNode,
  StagePowerDrop,
} from './types.js';

/** Creates an empty default Stage Plot structure for an act that has not saved one yet. */
export function createEmptyStagePlot(
  eventId: string,
  actId: string,
  basePlot?: EventStagePlot | null,
): EventStagePlot {
  const now = new Date().toISOString();
  return {
    id: `draft-${actId}`,
    eventId,
    actId,
    widthFt: basePlot?.widthFt ?? 32,
    depthFt: basePlot?.depthFt ?? 20,
    fohDepthFt: basePlot?.fohDepthFt ?? 16,
    leftWingFt: basePlot?.leftWingFt ?? 0,
    rightWingFt: basePlot?.rightWingFt ?? 0,
    backstageDepthFt: basePlot?.backstageDepthFt ?? 0,
    displayUnit: basePlot?.displayUnit ?? 'ft',
    gridSizeFt: basePlot?.gridSizeFt ?? 2,
    underlayAttachmentId: basePlot?.underlayAttachmentId ?? null,
    underlayConfig: basePlot?.underlayConfig ?? null,
    nodes: emptyVersionedList(),
    powerDrops: emptyVersionedList(),
    cableRuns: emptyVersionedList(),
    suppressedBaseIds: [],
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}

function mergeById<T extends { readonly id: string }>(
  baseItems: readonly T[],
  actItems: readonly T[],
  suppressed: ReadonlySet<string>,
): readonly (T & { readonly origin: EffectiveStageItemOrigin })[] {
  const actById = new Map(actItems.map((item) => [item.id, item]));
  const baseIds = new Set(baseItems.map((item) => item.id));
  const out: (T & { readonly origin: EffectiveStageItemOrigin })[] = [];

  for (const base of baseItems) {
    if (suppressed.has(base.id)) continue;
    const override = actById.get(base.id);
    if (override) {
      out.push({ ...override, origin: 'overridden_base' });
    } else {
      out.push({ ...base, origin: 'inherited_base' });
    }
  }
  for (const act of actItems) {
    if (!baseIds.has(act.id)) {
      out.push({ ...act, origin: 'act_only' });
    }
  }
  return out;
}

/**
 * Resolves the effective Stage Plot for `act`, inheriting nodes, venue power drops,
 * cable runs, and default stage dimensions/underlay from `basePlot` when `act` is not
 * itself `festival_base`.
 */
export function resolveEffectiveStagePlot(
  act: EventAct,
  actPlot: EventStagePlot | null,
  basePlot: EventStagePlot | null,
): EffectiveStagePlot {
  const isBaseAct = act.actKind === 'festival_base';
  const effectiveBase = isBaseAct ? null : basePlot;
  const ownPlot = actPlot ?? createEmptyStagePlot(act.eventId, act.id, effectiveBase);
  const suppressed = new Set(ownPlot.suppressedBaseIds);

  const nodes: readonly (StagePlotNode & { readonly origin: EffectiveStageItemOrigin })[] =
    effectiveBase
      ? mergeById(effectiveBase.nodes.items, ownPlot.nodes.items, suppressed)
      : ownPlot.nodes.items.map((n) => ({ ...n, origin: 'act_only' as const }));

  const powerDrops: readonly (StagePowerDrop & { readonly origin: EffectiveStageItemOrigin })[] =
    effectiveBase
      ? mergeById(effectiveBase.powerDrops.items, ownPlot.powerDrops.items, suppressed)
      : ownPlot.powerDrops.items.map((d) => ({ ...d, origin: 'act_only' as const }));

  const rawCableRuns: readonly (StageCableRun & { readonly origin: EffectiveStageItemOrigin })[] =
    effectiveBase
      ? mergeById(effectiveBase.cableRuns.items, ownPlot.cableRuns.items, suppressed)
      : ownPlot.cableRuns.items.map((r) => ({ ...r, origin: 'act_only' as const }));

  // Exclude runs whose start or end endpoint was suppressed/hidden on this act
  const nodeIds = new Set(nodes.map((n) => n.id));
  const dropIds = new Set(powerDrops.map((d) => d.id));
  const pass1Runs = rawCableRuns.filter((r) => {
    if (!nodeIds.has(r.toEndpoint.id)) return false;
    if (r.fromEndpoint.kind === 'node') return nodeIds.has(r.fromEndpoint.id);
    if (r.fromEndpoint.kind === 'power_drop') return dropIds.has(r.fromEndpoint.id);
    return true;
  });
  const survivingRunIds = new Set(pass1Runs.map((r) => r.id));
  const cableRuns = pass1Runs.filter(
    (r) => r.fromEndpoint.kind !== 'run_tap' || survivingRunIds.has(r.fromEndpoint.runId),
  );

  const mergedPlot: EventStagePlot = effectiveBase
    ? {
        ...ownPlot,
        underlayAttachmentId: ownPlot.underlayAttachmentId ?? effectiveBase.underlayAttachmentId,
        underlayConfig: ownPlot.underlayConfig ?? effectiveBase.underlayConfig,
      }
    : ownPlot;

  return {
    plot: mergedPlot,
    actId: act.id,
    actName: act.name,
    actKind: act.actKind,
    hasBasePlot: Boolean(effectiveBase),
    nodes,
    powerDrops,
    cableRuns,
  };
}
