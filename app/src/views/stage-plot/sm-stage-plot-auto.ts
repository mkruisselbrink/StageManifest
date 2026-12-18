// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Bulk placement, auto-routing from Patch List, Festival Base override revert/restore,
 * and cable-run waypoint mutation helpers for `<sm-event-stage-plot-tab>`.
 */

import {
  createId,
  getDeviceChannelCapabilities,
  getRunCableCount,
  getRunLinkedInputIds,
  JSON_SCHEMA_VERSION,
  suggestNodeElevationFt,
  type EffectiveStagePlot,
  type EventInputPatch,
  type EventOutputPatch,
  type EventPatchDevice,
  type EventStagePlot,
  type ItemModel,
  type StageCableRun,
  type StagePlotNode,
  type StagePointFt,
  type StandTypeRecord,
} from '@stagemanifest/core';
import { placePatchDeviceNode, placePatchInputNode } from './sm-stage-plot-mutations.js';

/** A single input channel or a shared-stand stereo/multi-mic group ready to place as one node. */
export interface PatchInputPlaceGroup {
  readonly primary: EventInputPatch;
  readonly inputs: readonly EventInputPatch[];
  readonly label: string;
}

function buildSharedInputGroupLabel(inputs: readonly EventInputPatch[]): string {
  if (inputs.length === 1) {
    const p = inputs[0]!;
    return p.sourceName || `Ch ${p.channelNumber}`;
  }
  const names = inputs.map((i) => (i.sourceName || `Ch ${i.channelNumber}`).trim());
  if (names.length === 2) {
    const m1 = names[0]!.match(/^(.*?)\s*\b(L|Left)\b$/i);
    const m2 = names[1]!.match(/^(.*?)\s*\b(R|Right)\b$/i);
    if (m1 && m2 && m1[1]!.trim().toLowerCase() === m2[1]!.trim().toLowerCase() && m1[1]!.trim()) {
      return `${m1[1]!.trim()} L/R`;
    }
  }
  return names.join(' + ');
}

/**
 * Groups unplaced Patch List inputs that share a stand (`sharedStandWithPatchId`)
 * so stereo pairs and shared booms place onto the Stage Plot as a single node.
 */
export function groupUnplacedPatchInputs(
  inputs: readonly EventInputPatch[],
  placedInputIds: ReadonlySet<string>,
): readonly PatchInputPlaceGroup[] {
  const unplaced = inputs.filter((p) => !placedInputIds.has(p.id));
  const byId = new Map(unplaced.map((p) => [p.id, p]));
  const rootFor = (p: EventInputPatch): string => {
    const seen = new Set<string>([p.id]);
    let cur = p;
    while (cur.sharedStandWithPatchId && byId.has(cur.sharedStandWithPatchId)) {
      if (seen.has(cur.sharedStandWithPatchId)) break;
      seen.add(cur.sharedStandWithPatchId);
      cur = byId.get(cur.sharedStandWithPatchId)!;
    }
    return cur.id;
  };
  const buckets = new Map<string, EventInputPatch[]>();
  for (const p of unplaced) {
    const r = rootFor(p);
    const list = buckets.get(r) ?? [];
    list.push(p);
    buckets.set(r, list);
  }
  return [...buckets.values()].map((group) => {
    const sorted = [...group].sort((a, b) => a.channelNumber - b.channelNumber);
    const primary = sorted[0]!;
    return { primary, inputs: sorted, label: buildSharedInputGroupLabel(sorted) };
  });
}

/** Formats a concise tray label for a single or shared-stand Patch List input group. */
export function formatPatchInputGroupLabel(grp: PatchInputPlaceGroup): string {
  if (grp.inputs.length <= 1) return `Ch ${grp.primary.channelNumber}: ${grp.label}`;
  const nums = grp.inputs.map((i) => i.channelNumber);
  const isContig = nums.every((n, idx) => idx === 0 || n === nums[idx - 1]! + 1);
  const range = isContig ? `${nums[0]}–${nums[nums.length - 1]}` : nums.join(', ');
  return `Ch ${range}: ${grp.label} (Shared Stand)`;
}

/** Places a single input or a shared-stand stereo/multi-mic group as one Stage Plot node. */
export function placePatchInputGroup(
  plot: EventStagePlot,
  group: PatchInputPlaceGroup,
  standTypes?: readonly StandTypeRecord[],
): { readonly plot: EventStagePlot; readonly id: string } {
  const base = placePatchInputNode(plot, group.primary, standTypes);
  if (group.inputs.length <= 1) return base;
  const inputIds = group.inputs.map((i) => i.id);
  return {
    id: base.id,
    plot: {
      ...base.plot,
      nodes: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: base.plot.nodes.items.map((n) =>
          n.id === base.id ? { ...n, label: group.label, inputPatchIds: inputIds } : n,
        ),
      },
    },
  };
}

/** Places an Output Patch destination (wedge, IEM, FOH main) onto the Stage Plot. */
export function placePatchOutputNode(
  plot: EventStagePlot,
  out: EventOutputPatch,
  index = 0,
): { readonly plot: EventStagePlot; readonly id: string } {
  const id = createId();
  const label = out.destinationLabel || out.busName || `Out ${out.outputNumber}`;
  const isSpeaker = /main|pa|wedge|mon|sub|fill/i.test(`${out.busName} ${out.destinationLabel}`);
  const node: StagePlotNode = {
    id,
    kind: isSpeaker ? 'speaker' : 'station',
    label,
    xFt: Math.min(plot.widthFt - 2, 5 + ((index * 4) % Math.max(8, plot.widthFt - 8))),
    yFt: Math.max(4, plot.depthFt - 2),
    elevationFt: /main|pa/i.test(`${out.busName} ${out.destinationLabel}`) ? 6 : 0,
    rotationDeg: 0,
    widthFt: 2.5,
    depthFt: 2,
    modelId: out.destinationModelId,
    assignedUnitId: null,
    patchDeviceId: null,
    inputPatchIds: [],
    outputPatchIds: [out.id],
    manualPowerWatts: null,
    owner: out.destinationOwner,
    notes: '',
  };
  return {
    id,
    plot: {
      ...plot,
      nodes: { schemaVersion: JSON_SCHEMA_VERSION, items: [...plot.nodes.items, node] },
    },
  };
}

/** Places all unplaced Patch Devices, Inputs, and Outputs in a clean staggered layout. */
export function placeAllUnplacedPatchItems(
  plot: EventStagePlot,
  effective: EffectiveStagePlot,
  devices: readonly EventPatchDevice[],
  inputs: readonly EventInputPatch[],
  outputs: readonly EventOutputPatch[],
  standTypes?: readonly StandTypeRecord[],
  modelsById?: ReadonlyMap<string, ItemModel>,
): { readonly plot: EventStagePlot; readonly placedCount: number } {
  const placedDevIds = new Set(effective.nodes.map((n) => n.patchDeviceId).filter(Boolean));
  const placedInpIds = new Set(effective.nodes.flatMap((n) => n.inputPatchIds));
  const placedOutIds = new Set(effective.nodes.flatMap((n) => n.outputPatchIds));
  const devicesById = new Map(devices.map((d) => [d.id, d]));

  let next = plot;
  let placedCount = 0;
  const mixerXFt = Math.round(next.widthFt / 2);
  const mixerYFt = next.depthFt + Math.min(10, Math.max(4, next.fohDepthFt - 4));
  let stageDevIdx = 0;

  for (const dev of devices.filter((d) => !placedDevIds.has(d.id))) {
    const caps = getDeviceChannelCapabilities(dev, modelsById?.get(dev.modelId));
    const up = dev.upstreamDeviceId ? devicesById.get(dev.upstreamDeviceId) : undefined;
    // Always collapse console-end built-in fanout tails (e.g. CAT Tails plugged into a mixer)
    if (
      dev.role === 'subsnake' &&
      caps.hasFixedBuiltInTrunk &&
      (up?.role === 'mixer' || up?.role === 'stagebox')
    ) {
      continue;
    }
    const res = placePatchDeviceNode(next, dev);
    const xFt = dev.role === 'mixer' ? mixerXFt : Math.min(next.widthFt - 3, 4 + stageDevIdx++ * 6);
    const yFt = dev.role === 'mixer' ? mixerYFt : 6;
    next = {
      ...res.plot,
      nodes: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: res.plot.nodes.items.map((n) => (n.id === res.id ? { ...n, xFt, yFt } : n)),
      },
    };
    placedCount += 1;
  }

  const unplacedGroups = groupUnplacedPatchInputs(inputs, placedInpIds);
  const cols = Math.max(3, Math.floor((next.widthFt - 6) / 4));
  unplacedGroups.forEach((grp, i) => {
    const res = placePatchInputGroup(next, grp, standTypes);
    const col = i % cols;
    const row = Math.floor(i / cols);
    const xFt = Math.min(next.widthFt - 2, 4 + col * 4);
    const yFt = Math.min(next.depthFt - 4, 6 + row * 4);
    next = {
      ...res.plot,
      nodes: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: res.plot.nodes.items.map((n) =>
          n.id === res.id
            ? {
                ...n,
                xFt,
                yFt,
                elevationFt: suggestNodeElevationFt(grp.primary.standType, standTypes),
              }
            : n,
        ),
      },
    };
    placedCount += 1;
  });

  const unplacedOuts = outputs.filter((o) => !placedOutIds.has(o.id));
  unplacedOuts.forEach((out, i) => {
    const res = placePatchOutputNode(next, out, i);
    next = res.plot;
    placedCount += 1;
  });

  return { plot: next, placedCount };
}

/** Auto-creates signal runs for placed Patch List inputs, outputs, and device trunks. */
export function autoRoutePatchSignalRuns(
  plot: EventStagePlot,
  effective: EffectiveStagePlot,
  devices: readonly EventPatchDevice[],
  inputs: readonly EventInputPatch[],
  outputs: readonly EventOutputPatch[],
  modelsById?: ReadonlyMap<string, ItemModel>,
): { readonly plot: EventStagePlot; readonly addedCount: number } {
  const nodeByDeviceId = new Map<string, StagePlotNode>();
  const nodeByInputId = new Map<string, StagePlotNode>();
  const nodeByOutputId = new Map<string, StagePlotNode>();
  for (const n of effective.nodes) {
    if (n.patchDeviceId) nodeByDeviceId.set(n.patchDeviceId, n);
    for (const id of n.inputPatchIds) nodeByInputId.set(id, n);
    for (const id of n.outputPatchIds) nodeByOutputId.set(id, n);
  }

  const existingPairs = new Set<string>();
  const existingLinkedInputs = new Set<string>();
  for (const r of effective.cableRuns) {
    if (r.kind === 'signal' && r.fromEndpoint.kind === 'node') {
      existingPairs.add(`${r.fromEndpoint.id}->${r.toEndpoint.id}`);
      for (const id of getRunLinkedInputIds(r)) existingLinkedInputs.add(id);
    }
  }
  const newRuns: StageCableRun[] = [];

  // Group co-routed inputs sharing the same (fromNode, toNode, signalType) into a single bundled run
  const inputBundles = new Map<
    string,
    {
      srcNode: StagePlotNode;
      dstNode: StagePlotNode;
      signalType: string;
      inputs: EventInputPatch[];
    }
  >();
  for (const inp of inputs) {
    const srcNode = nodeByInputId.get(inp.id);
    const destDevId = inp.entryDeviceId ?? inp.mixerDeviceId;
    const dstNode = destDevId ? nodeByDeviceId.get(destDevId) : undefined;
    if (!srcNode || !dstNode || srcNode.id === dstNode.id) continue;
    if (existingLinkedInputs.has(inp.id)) continue;
    existingLinkedInputs.add(inp.id);
    const sig = inp.signalType || 'audio-analog-mic-line';
    const bKey = `${srcNode.id}->${dstNode.id}:${sig}`;
    const existing = inputBundles.get(bKey);
    if (existing) {
      existing.inputs.push(inp);
    } else {
      inputBundles.set(bKey, { srcNode, dstNode, signalType: sig, inputs: [inp] });
    }
  }

  for (const bundle of inputBundles.values()) {
    const sorted = [...bundle.inputs].sort((a, b) => a.channelNumber - b.channelNumber);
    const primary = sorted[0]!;
    const baseLabel = buildSharedInputGroupLabel(sorted);
    const suffix =
      !bundle.signalType || bundle.signalType === 'audio-analog-mic-line' ? ' XLR' : '';
    newRuns.push({
      id: createId(),
      kind: 'signal',
      label: `${baseLabel}${suffix}`,
      fromEndpoint: { kind: 'node', id: bundle.srcNode.id },
      toEndpoint: { kind: 'node', id: bundle.dstNode.id },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: 10,
      slackFt: 2,
      signalType: bundle.signalType,
      cableModelId: null,
      linkedInputPatchId: primary.id,
      ...(sorted.length > 1
        ? { linkedInputPatchIds: sorted.map((i) => i.id), quantity: sorted.length }
        : { quantity: 1 }),
      linkedOutputPatchId: null,
      linkedDeviceId: null,
      cordOwner: 'ours',
      notes: '',
    });
  }

  const devicesById = new Map(devices.map((d) => [d.id, d]));
  const resolvePlacedUpstreamNode = (startDevId: string): StagePlotNode | undefined => {
    const visited = new Set<string>();
    let curId: string | null = startDevId;
    while (curId && !visited.has(curId)) {
      visited.add(curId);
      const placed = nodeByDeviceId.get(curId);
      if (placed) return placed;
      const curDev = devicesById.get(curId);
      if (!curDev?.upstreamDeviceId) return undefined;
      const curCaps = getDeviceChannelCapabilities(curDev, modelsById?.get(curDev.modelId));
      if (!curCaps.hasFixedBuiltInTrunk) return undefined;
      curId = curDev.upstreamDeviceId;
    }
    return undefined;
  };

  for (const dev of devices) {
    if (!dev.upstreamDeviceId) continue;
    const srcNode = nodeByDeviceId.get(dev.id);
    const dstNode = resolvePlacedUpstreamNode(dev.upstreamDeviceId);
    if (!srcNode || !dstNode || srcNode.id === dstNode.id) continue;
    const key = `${srcNode.id}->${dstNode.id}`;
    if (existingPairs.has(key)) continue;
    existingPairs.add(key);
    const caps = getDeviceChannelCapabilities(dev, modelsById?.get(dev.modelId));
    const isBuiltInFanout = caps.hasFixedBuiltInTrunk;
    const sig = caps.upstreamTrunkSignal ?? 'audio-analog-mic-line';
    newRuns.push({
      id: createId(),
      kind: 'signal',
      label: isBuiltInFanout
        ? `${dev.label} Fanout`
        : sig === 'audio-analog-cat'
          ? `${dev.label} Cat6`
          : `${dev.label} Trunk`,
      fromEndpoint: { kind: 'node', id: srcNode.id },
      toEndpoint: { kind: 'node', id: dstNode.id },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: isBuiltInFanout ? 0 : 10,
      slackFt: isBuiltInFanout ? 0 : 5,
      signalType: sig,
      cableModelId: null,
      linkedInputPatchId: null,
      linkedOutputPatchId: null,
      linkedDeviceId: dev.id,
      cordOwner: isBuiltInFanout ? 'built_in' : 'ours',
      notes: '',
    });
  }

  for (const out of outputs) {
    const dstNode = nodeByOutputId.get(out.id);
    const srcDevId = out.returnDeviceId ?? out.mixerDeviceId;
    const srcNode = srcDevId ? nodeByDeviceId.get(srcDevId) : undefined;
    if (!srcNode || !dstNode || srcNode.id === dstNode.id) continue;
    const key = `${srcNode.id}->${dstNode.id}`;
    if (existingPairs.has(key)) continue;
    existingPairs.add(key);
    newRuns.push({
      id: createId(),
      kind: 'signal',
      label: out.destinationLabel || out.busName || `Out ${out.outputNumber}`,
      fromEndpoint: { kind: 'node', id: srcNode.id },
      toEndpoint: { kind: 'node', id: dstNode.id },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: 10,
      slackFt: 2,
      signalType: out.signalType || 'audio-analog-mic-line',
      cableModelId: null,
      linkedInputPatchId: null,
      linkedOutputPatchId: out.id,
      linkedDeviceId: null,
      cordOwner: 'ours',
      notes: '',
    });
  }

  if (newRuns.length === 0) return { plot, addedCount: 0 };
  return {
    addedCount: newRuns.length,
    plot: {
      ...plot,
      cableRuns: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: [...plot.cableRuns.items, ...newRuns],
      },
    },
  };
}

/** Splits a bundled multi-cable run (`quantity > 1`) into individual 1× cable runs. */
export function splitBundledCableRun(
  plot: EventStagePlot,
  effective: EffectiveStagePlot | null,
  runId: string,
  inputPatches: readonly EventInputPatch[],
): { readonly plot: EventStagePlot; readonly firstId: string } | null {
  const target =
    plot.cableRuns.items.find((r) => r.id === runId) ??
    effective?.cableRuns.find((r) => r.id === runId);
  if (!target) return null;
  const count = getRunCableCount(target);
  if (count <= 1) return null;
  const linkedIds = getRunLinkedInputIds(target);
  const inputById = new Map(inputPatches.map((p) => [p.id, p]));
  const splitRuns: StageCableRun[] = Array.from({ length: count }, (_, idx) => {
    const inpId = linkedIds[idx] ?? null;
    const inp = inpId ? inputById.get(inpId) : undefined;
    const suffix =
      !target.signalType || target.signalType === 'audio-analog-mic-line' ? ' XLR' : '';
    const label = inp
      ? `${inp.sourceName || `Ch ${inp.channelNumber}`}${suffix}`
      : target.label
        ? `${target.label} #${idx + 1}`
        : `Cable #${idx + 1}`;
    return {
      ...target,
      id: idx === 0 ? target.id : createId(),
      label,
      quantity: 1,
      linkedInputPatchId: inpId,
      linkedInputPatchIds: inpId ? [inpId] : undefined,
    };
  });
  const existsInDraft = plot.cableRuns.items.some((r) => r.id === runId);
  const nextItems = existsInDraft
    ? plot.cableRuns.items.flatMap((r) => (r.id === runId ? splitRuns : [r]))
    : [...plot.cableRuns.items, ...splitRuns];
  return {
    firstId: splitRuns[0]!.id,
    plot: {
      ...plot,
      cableRuns: { schemaVersion: JSON_SCHEMA_VERSION, items: nextItems },
    },
  };
}

/** Removes an act-level override so the item reverts to its inherited `festival_base` state. */
export function revertPlotItemOverride(
  plot: EventStagePlot,
  kind: 'node' | 'power_drop' | 'run',
  id: string,
): EventStagePlot {
  if (kind === 'node') {
    return {
      ...plot,
      nodes: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: plot.nodes.items.filter((n) => n.id !== id),
      },
    };
  }
  if (kind === 'power_drop') {
    return {
      ...plot,
      powerDrops: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: plot.powerDrops.items.filter((d) => d.id !== id),
      },
    };
  }
  return {
    ...plot,
    cableRuns: {
      schemaVersion: JSON_SCHEMA_VERSION,
      items: plot.cableRuns.items.filter((r) => r.id !== id),
    },
  };
}

/** Restores a suppressed `festival_base` item ID back onto the active act plot. */
export function restoreSuppressedBaseItem(plot: EventStagePlot, id: string): EventStagePlot {
  return {
    ...plot,
    suppressedBaseIds: plot.suppressedBaseIds.filter((sid) => sid !== id),
  };
}

function sameWaypoints(a: readonly StagePointFt[], b: readonly StagePointFt[]): boolean {
  return a.length === b.length && a.every((pt, i) => pt.xFt === b[i]!.xFt && pt.yFt === b[i]!.yFt);
}

/** Updates, inserts, or removes a waypoint on a cable run (materializing an act override if needed). */
export function mutateRunWaypoints(
  plot: EventStagePlot,
  effective: EffectiveStagePlot | null,
  runId: string,
  updater: (waypoints: readonly StagePointFt[]) => readonly StagePointFt[],
): EventStagePlot {
  const existing = plot.cableRuns.items.find((r) => r.id === runId);
  if (!existing) {
    const base = effective?.cableRuns.find((r) => r.id === runId);
    if (!base) return plot;
    const nextWp = updater(base.waypoints);
    if (sameWaypoints(base.waypoints, nextWp)) return plot;
    return {
      ...plot,
      cableRuns: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: [...plot.cableRuns.items, { ...base, waypoints: nextWp }],
      },
    };
  }
  const nextWp = updater(existing.waypoints);
  if (sameWaypoints(existing.waypoints, nextWp)) return plot;
  return {
    ...plot,
    cableRuns: {
      schemaVersion: JSON_SCHEMA_VERSION,
      items: plot.cableRuns.items.map((r) => (r.id === runId ? { ...r, waypoints: nextWp } : r)),
    },
  };
}
