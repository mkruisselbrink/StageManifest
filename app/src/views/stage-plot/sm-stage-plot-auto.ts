// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Bulk placement, auto-routing from Patch List, Festival Base override revert/restore,
 * and cable-run waypoint mutation helpers for `<sm-event-stage-plot-tab>`.
 */

import {
  createId,
  JSON_SCHEMA_VERSION,
  suggestNodeElevationFt,
  type EffectiveStagePlot,
  type EventInputPatch,
  type EventOutputPatch,
  type EventPatchDevice,
  type EventStagePlot,
  type StageCableRun,
  type StagePlotNode,
  type StagePointFt,
} from '@stagemanifest/core';
import { placePatchDeviceNode, placePatchInputNode } from './sm-stage-plot-mutations.js';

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
): { readonly plot: EventStagePlot; readonly placedCount: number } {
  const placedDevIds = new Set(effective.nodes.map((n) => n.patchDeviceId).filter(Boolean));
  const placedInpIds = new Set(effective.nodes.flatMap((n) => n.inputPatchIds));
  const placedOutIds = new Set(effective.nodes.flatMap((n) => n.outputPatchIds));

  let next = plot;
  let placedCount = 0;

  const unplacedDevs = devices.filter((d) => !placedDevIds.has(d.id));
  unplacedDevs.forEach((dev, i) => {
    const res = placePatchDeviceNode(next, dev);
    const xFt =
      dev.role === 'mixer' ? Math.round(next.widthFt / 2) : Math.min(next.widthFt - 3, 4 + i * 6);
    const yFt =
      dev.role === 'mixer' ? next.depthFt + Math.min(10, Math.max(4, next.fohDepthFt - 4)) : 6;
    next = {
      ...res.plot,
      nodes: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: res.plot.nodes.items.map((n) => (n.id === res.id ? { ...n, xFt, yFt } : n)),
      },
    };
    placedCount += 1;
  });

  const unplacedInps = inputs.filter((p) => !placedInpIds.has(p.id));
  const cols = Math.max(3, Math.floor((next.widthFt - 6) / 4));
  unplacedInps.forEach((inp, i) => {
    const res = placePatchInputNode(next, inp);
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
            ? { ...n, xFt, yFt, elevationFt: suggestNodeElevationFt(inp.standType) }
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
  for (const r of effective.cableRuns) {
    if (r.kind === 'signal' && r.fromEndpoint.kind === 'node') {
      existingPairs.add(`${r.fromEndpoint.id}->${r.toEndpoint.id}`);
    }
  }
  const newRuns: StageCableRun[] = [];

  for (const inp of inputs) {
    const srcNode = nodeByInputId.get(inp.id);
    const destDevId = inp.entryDeviceId ?? inp.mixerDeviceId;
    const dstNode = destDevId ? nodeByDeviceId.get(destDevId) : undefined;
    if (!srcNode || !dstNode || srcNode.id === dstNode.id) continue;
    const key = `${srcNode.id}->${dstNode.id}`;
    if (existingPairs.has(key)) continue;
    existingPairs.add(key);
    newRuns.push({
      id: createId(),
      kind: 'signal',
      label: `${inp.sourceName || `Ch ${inp.channelNumber}`} XLR`,
      fromEndpoint: { kind: 'node', id: srcNode.id },
      toEndpoint: { kind: 'node', id: dstNode.id },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: 10,
      slackFt: 2,
      signalType: inp.signalType || 'audio-analog-mic-line',
      cableModelId: null,
      linkedInputPatchId: inp.id,
      linkedOutputPatchId: null,
      linkedDeviceId: null,
      cordOwner: 'ours',
      notes: '',
    });
  }

  for (const dev of devices) {
    if (!dev.upstreamDeviceId) continue;
    const srcNode = nodeByDeviceId.get(dev.id);
    const dstNode = nodeByDeviceId.get(dev.upstreamDeviceId);
    if (!srcNode || !dstNode || srcNode.id === dstNode.id) continue;
    const key = `${srcNode.id}->${dstNode.id}`;
    if (existingPairs.has(key)) continue;
    existingPairs.add(key);
    newRuns.push({
      id: createId(),
      kind: 'signal',
      label: `${dev.label} Trunk`,
      fromEndpoint: { kind: 'node', id: srcNode.id },
      toEndpoint: { kind: 'node', id: dstNode.id },
      waypoints: [],
      verticalExtraFt: 0,
      slackPercent: 10,
      slackFt: 5,
      signalType: 'audio-analog-mic-line',
      cableModelId: null,
      linkedInputPatchId: null,
      linkedOutputPatchId: null,
      linkedDeviceId: dev.id,
      cordOwner: 'ours',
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
