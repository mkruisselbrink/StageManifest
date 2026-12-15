// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Pure immutable draft mutation helpers for `<sm-event-stage-plot-tab>`. */

import {
  createId,
  JSON_SCHEMA_VERSION,
  suggestNodeElevationFt,
  type EffectiveStagePlot,
  type EventInputPatch,
  type EventPatchDevice,
  type EventStagePlot,
  type StageCableRun,
  type StagePlotNode,
  type StagePlotNodeKind,
  type StagePointFt,
  type StagePowerDrop,
  type StandTypeRecord,
} from '@stagemanifest/core';
import type { StagePlotRouteMode } from './sm-stage-plot-canvas.js';

/** Appends a generic stage node to a draft plot and returns `{ plot, id }`. */
export function addGenericStageNode(
  plot: EventStagePlot,
  kind: StagePlotNodeKind,
  label: string,
): { readonly plot: EventStagePlot; readonly id: string } {
  const id = createId();
  const stagger = (plot.nodes.items.length % 5) * 2;
  const node: StagePlotNode = {
    id,
    kind,
    label,
    xFt: Math.min(plot.widthFt - 2, Math.round(plot.widthFt / 2) - 4 + stagger),
    yFt: Math.min(plot.depthFt - 2, Math.round(plot.depthFt / 2) + (stagger % 4)),
    elevationFt: kind === 'speaker' ? 6 : 0,
    rotationDeg: 0,
    widthFt: kind === 'station' ? 4 : 2.5,
    depthFt: kind === 'station' ? 3 : 2,
    modelId: null,
    assignedUnitId: null,
    patchDeviceId: null,
    inputPatchIds: [],
    outputPatchIds: [],
    manualPowerWatts: null,
    owner: 'ours',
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

/** Appends a labeled Venue Power Drop to a draft plot. */
export function addVenuePowerDrop(plot: EventStagePlot): {
  readonly plot: EventStagePlot;
  readonly id: string;
} {
  const id = createId();
  const dropIdx = plot.powerDrops.items.length;
  const drop: StagePowerDrop = {
    id,
    label: `Stage Drop ${dropIdx + 1}`,
    xFt: Math.min(plot.widthFt - 2, 2 + (dropIdx % 4) * 4),
    yFt: Math.min(plot.depthFt - 2, 10 + Math.floor(dropIdx / 4) * 3),
    voltage: 120,
    breakerAmps: 20,
    connectorType: 'nema-5-15-f',
    outletCount: 2,
    circuitLabel: '',
    notes: '',
  };
  return {
    id,
    plot: {
      ...plot,
      powerDrops: { schemaVersion: JSON_SCHEMA_VERSION, items: [...plot.powerDrops.items, drop] },
    },
  };
}

/** Places a Patch Device (`mixer`/`stagebox`/`subsnake`) onto the Stage Plot. */
export function placePatchDeviceNode(
  plot: EventStagePlot,
  dev: EventPatchDevice,
  index = 0,
): { readonly plot: EventStagePlot; readonly id: string } {
  const id = createId();
  const isMixer = dev.role === 'mixer';
  const offset = (index % 5) * 3;
  const node: StagePlotNode = {
    id,
    kind: 'device',
    label: dev.label,
    xFt: isMixer
      ? Math.round(plot.widthFt / 2)
      : Math.min(plot.widthFt - 3, Math.round(plot.widthFt / 2) - 6 + offset),
    yFt: isMixer ? plot.depthFt + 10 : 8,
    elevationFt: isMixer ? 3 : 0,
    rotationDeg: 0,
    widthFt: isMixer ? 4 : 2.5,
    depthFt: 2,
    modelId: dev.modelId,
    assignedUnitId: dev.assignedUnitId,
    patchDeviceId: dev.id,
    inputPatchIds: [],
    outputPatchIds: [],
    manualPowerWatts: null,
    owner: 'ours',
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

/** Places a Patch Input channel onto the Stage Plot with stand-suggested elevation. */
export function placePatchInputNode(
  plot: EventStagePlot,
  inp: EventInputPatch,
  standTypes?: readonly StandTypeRecord[],
): { readonly plot: EventStagePlot; readonly id: string } {
  const id = createId();
  const node: StagePlotNode = {
    id,
    kind: 'input',
    label: inp.sourceName || `Ch ${inp.channelNumber}`,
    xFt: Math.min(plot.widthFt - 2, 4 + ((inp.channelNumber * 3) % 24)),
    yFt: 10,
    elevationFt: suggestNodeElevationFt(inp.standType, standTypes),
    rotationDeg: 0,
    widthFt: 2,
    depthFt: 2,
    modelId: inp.gearModelId,
    assignedUnitId: null,
    patchDeviceId: null,
    inputPatchIds: [inp.id],
    outputPatchIds: [],
    manualPowerWatts: null,
    owner: inp.gearOwner,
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

/** Creates a routed cable run (with optional waypoints and bidirectional power drop orientation). */
export function createRoutedCableRun(
  plot: EventStagePlot,
  effective: EffectiveStagePlot | null,
  routeMode: StagePlotRouteMode,
  target: { readonly kind: 'node' | 'power_drop'; readonly id: string },
  waypoints: readonly StagePointFt[] = [],
): { readonly plot: EventStagePlot; readonly id: string } | null {
  let from = routeMode.from;
  let toNodeId = target.id;
  let pts = [...waypoints];

  if (target.kind === 'power_drop') {
    if (routeMode.kind !== 'power' || from.kind !== 'node') return null;
    toNodeId = from.id;
    from = { kind: 'power_drop', id: target.id };
    pts = pts.reverse();
  } else if (from.kind === 'node' && from.id === toNodeId) {
    return null;
  }

  const fromNode = from.kind === 'node' ? effective?.nodes.find((n) => n.id === from.id) : null;
  const nodeInputIds = routeMode.kind === 'signal' ? (fromNode?.inputPatchIds ?? []) : [];
  const linkedInputPatchId = nodeInputIds[0] ?? null;
  const linkedInputPatchIds = nodeInputIds.length > 1 ? [...nodeInputIds] : undefined;
  const quantity = nodeInputIds.length > 1 ? nodeInputIds.length : 1;
  const linkedOutputPatchId =
    routeMode.kind === 'signal' && fromNode?.outputPatchIds.length === 1
      ? fromNode.outputPatchIds[0]!
      : null;
  const id = createId();
  const run: StageCableRun = {
    id,
    kind: routeMode.kind,
    label: routeMode.label,
    fromEndpoint: from,
    toEndpoint: { kind: 'node', id: toNodeId },
    waypoints: pts,
    verticalExtraFt: 0,
    slackPercent: 10,
    slackFt: 2,
    signalType: routeMode.kind === 'power' ? 'power-ac' : 'audio-analog-mic-line',
    cableModelId: null,
    linkedInputPatchId,
    ...(linkedInputPatchIds ? { linkedInputPatchIds } : {}),
    quantity,
    linkedOutputPatchId,
    linkedDeviceId: null,
    cordOwner: 'ours',
    notes: '',
  };
  return {
    id,
    plot: {
      ...plot,
      cableRuns: { schemaVersion: JSON_SCHEMA_VERSION, items: [...plot.cableRuns.items, run] },
    },
  };
}

/** Moves a node or power drop (materializing a base-layer override when dragging an inherited item). */
export function movePlotItem(
  plot: EventStagePlot,
  effective: EffectiveStagePlot | null,
  kind: 'node' | 'power_drop',
  id: string,
  xFt: number,
  yFt: number,
): EventStagePlot {
  if (kind === 'node') {
    const existing = plot.nodes.items.find((n) => n.id === id);
    if (!existing) {
      const base = effective?.nodes.find((n) => n.id === id);
      if (!base || (base.xFt === xFt && base.yFt === yFt)) return plot;
      return {
        ...plot,
        nodes: {
          schemaVersion: JSON_SCHEMA_VERSION,
          items: [...plot.nodes.items, { ...base, xFt, yFt }],
        },
      };
    }
    if (existing.xFt === xFt && existing.yFt === yFt) return plot;
    return {
      ...plot,
      nodes: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: plot.nodes.items.map((n) => (n.id === id ? { ...n, xFt, yFt } : n)),
      },
    };
  }
  const existingDrop = plot.powerDrops.items.find((d) => d.id === id);
  if (!existingDrop) {
    const base = effective?.powerDrops.find((d) => d.id === id);
    if (!base || (base.xFt === xFt && base.yFt === yFt)) return plot;
    return {
      ...plot,
      powerDrops: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: [...plot.powerDrops.items, { ...base, xFt, yFt }],
      },
    };
  }
  if (existingDrop.xFt === xFt && existingDrop.yFt === yFt) return plot;
  return {
    ...plot,
    powerDrops: {
      schemaVersion: JSON_SCHEMA_VERSION,
      items: plot.powerDrops.items.map((d) => (d.id === id ? { ...d, xFt, yFt } : d)),
    },
  };
}

/** Deletes an own-act item or suppresses an inherited/overridden `festival_base` item on this act. */
export function deletePlotItem(
  plot: EventStagePlot,
  kind: 'node' | 'power_drop' | 'run',
  id: string,
  effective?: EffectiveStagePlot | null,
): EventStagePlot {
  const origin =
    kind === 'node'
      ? effective?.nodes.find((n) => n.id === id)?.origin
      : kind === 'power_drop'
        ? effective?.powerDrops.find((d) => d.id === id)?.origin
        : effective?.cableRuns.find((r) => r.id === id)?.origin;
  const inOwn =
    kind === 'node'
      ? plot.nodes.items.some((n) => n.id === id)
      : kind === 'power_drop'
        ? plot.powerDrops.items.some((d) => d.id === id)
        : plot.cableRuns.items.some((r) => r.id === id);
  const shouldSuppress = !inOwn || (origin != null && origin !== 'act_only');
  const nextSuppressed = shouldSuppress
    ? [...new Set([...plot.suppressedBaseIds, id])]
    : plot.suppressedBaseIds;

  if (kind === 'node') {
    return {
      ...plot,
      suppressedBaseIds: nextSuppressed,
      nodes: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: plot.nodes.items.filter((n) => n.id !== id),
      },
      cableRuns: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: plot.cableRuns.items.filter(
          (r) =>
            r.toEndpoint.id !== id && !(r.fromEndpoint.kind === 'node' && r.fromEndpoint.id === id),
        ),
      },
    };
  }
  if (kind === 'power_drop') {
    return {
      ...plot,
      suppressedBaseIds: nextSuppressed,
      powerDrops: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: plot.powerDrops.items.filter((d) => d.id !== id),
      },
      cableRuns: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: plot.cableRuns.items.filter(
          (r) => !(r.fromEndpoint.kind === 'power_drop' && r.fromEndpoint.id === id),
        ),
      },
    };
  }
  return {
    ...plot,
    suppressedBaseIds: nextSuppressed,
    cableRuns: {
      schemaVersion: JSON_SCHEMA_VERSION,
      items: plot.cableRuns.items.filter((r) => r.id !== id),
    },
  };
}

/** Updates a node (materializing an inherited `festival_base` node into the act draft if needed). */
export function updatePlotNode(
  plot: EventStagePlot,
  effective: EffectiveStagePlot | null,
  id: string,
  patch: Partial<StagePlotNode>,
): EventStagePlot {
  const exists = plot.nodes.items.some((n) => n.id === id);
  if (!exists) {
    const base = effective?.nodes.find((n) => n.id === id);
    if (!base) return plot;
    return {
      ...plot,
      nodes: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: [...plot.nodes.items, { ...base, ...patch }],
      },
    };
  }
  return {
    ...plot,
    nodes: {
      schemaVersion: JSON_SCHEMA_VERSION,
      items: plot.nodes.items.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    },
  };
}

/** Updates a venue power drop (materializing an inherited `festival_base` drop into the act draft if needed). */
export function updatePlotDrop(
  plot: EventStagePlot,
  effective: EffectiveStagePlot | null,
  id: string,
  patch: Partial<StagePowerDrop>,
): EventStagePlot {
  const exists = plot.powerDrops.items.some((d) => d.id === id);
  if (!exists) {
    const base = effective?.powerDrops.find((d) => d.id === id);
    if (!base) return plot;
    return {
      ...plot,
      powerDrops: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: [...plot.powerDrops.items, { ...base, ...patch }],
      },
    };
  }
  return {
    ...plot,
    powerDrops: {
      schemaVersion: JSON_SCHEMA_VERSION,
      items: plot.powerDrops.items.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    },
  };
}

/** Updates a cable run (materializing an inherited `festival_base` run into the act draft if needed). */
export function updatePlotRun(
  plot: EventStagePlot,
  effective: EffectiveStagePlot | null,
  id: string,
  patch: Partial<StageCableRun>,
): EventStagePlot {
  const exists = plot.cableRuns.items.some((r) => r.id === id);
  if (!exists) {
    const base = effective?.cableRuns.find((r) => r.id === id);
    if (!base) return plot;
    return {
      ...plot,
      cableRuns: {
        schemaVersion: JSON_SCHEMA_VERSION,
        items: [...plot.cableRuns.items, { ...base, ...patch }],
      },
    };
  }
  return {
    ...plot,
    cableRuns: {
      schemaVersion: JSON_SCHEMA_VERSION,
      items: plot.cableRuns.items.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    },
  };
}
