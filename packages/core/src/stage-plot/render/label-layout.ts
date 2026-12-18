// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared collision-free Stage Plot label layout solver, view-mode layer filtering,
 * distinct signal-type stroke styling, and compact cable pill formatting.
 * Used identically by the live interactive `<sm-stage-plot-canvas>` and `renderStagePlotSvg()`.
 */

import { formatStageCableRunPillLabel, getRunCableCount, type SvgLabelBox } from '../geometry.js';
import type {
  EffectiveStagePlot,
  StageCableRun,
  StagePlotCableLabelMode,
  StagePlotCableRunVerification,
  StagePlotNode,
  StagePlotNodeKind,
  StagePlotNodeLabelPosition,
  StagePlotViewMode,
  StagePowerDrop,
} from '../types.js';

const CAT_DIGITAL_SIGNALS = new Set([
  'audio-analog-cat',
  'audio-digital-slink',
  'audio-digital-dante',
  'audio-digital-aes50',
]);

/** Placed external label pill geometry for a Stage Plot node. */
export interface PlacedNodeLabel {
  readonly box: SvgLabelBox;
  readonly cx: number;
  readonly cy: number;
  readonly text: string;
  readonly anchor: Exclude<StagePlotNodeLabelPosition, 'auto'>;
  readonly leaderLine: {
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
  } | null;
}

/** Filtered visible Stage Plot entities and unlabeled-icon IDs for a `StagePlotViewMode`. */
export interface StagePlotModeFilterResult {
  readonly visibleNodes: EffectiveStagePlot['nodes'];
  readonly visibleDrops: EffectiveStagePlot['powerDrops'];
  readonly visibleRuns: EffectiveStagePlot['cableRuns'];
  readonly unlabeledNodeIds: ReadonlySet<string>;
  readonly unlabeledDropIds: ReadonlySet<string>;
  readonly effectiveFohDepthFt: number;
}

/** Returns true if a signal run is an inter-device backbone trunk (e.g. CAT Box → Mixer). */
export function isInterDeviceTrunkRun(
  run: StageCableRun,
  nodesById: ReadonlyMap<string, StagePlotNode>,
): boolean {
  if (run.kind !== 'signal') return false;
  if (run.linkedDeviceId) return true;
  const fromNode = run.fromEndpoint.kind === 'node' ? nodesById.get(run.fromEndpoint.id) : null;
  const toNode = nodesById.get(run.toEndpoint.id);
  return fromNode?.kind === 'device' && toNode?.kind === 'device';
}

/** Returns true if `node` renders as a compact symbol + external label pill. */
export function isCompactStagePlotNode(node: {
  readonly kind: StagePlotNodeKind;
  readonly widthFt: number;
}): boolean {
  return (
    node.kind === 'input' ||
    node.kind === 'power_distro' ||
    (node.kind === 'device' && node.widthFt <= 2.5)
  );
}

/** Filters visible nodes, drops, runs, and permanent label pills for a `StagePlotViewMode`. */
export function filterStagePlotForMode(
  effective: EffectiveStagePlot,
  mode: StagePlotViewMode,
): StagePlotModeFilterResult {
  const nodesById = new Map(effective.nodes.map((n) => [n.id, n]));
  const powerRuns = effective.cableRuns.filter((r) => r.kind === 'power');
  const activePowerDropIds = new Set<string>();
  const activePowerNodeIds = new Set<string>();
  for (const r of powerRuns) {
    if (r.fromEndpoint.kind === 'power_drop') activePowerDropIds.add(r.fromEndpoint.id);
    if (r.fromEndpoint.kind === 'node') activePowerNodeIds.add(r.fromEndpoint.id);
    activePowerNodeIds.add(r.toEndpoint.id);
  }

  const unlabeledNodeIds = new Set<string>();
  const unlabeledDropIds = new Set<string>();

  let visibleNodes: EffectiveStagePlot['nodes'][number][];
  let visibleDrops: EffectiveStagePlot['powerDrops'][number][];
  let visibleRuns: EffectiveStagePlot['cableRuns'][number][];

  if (mode === 'stage_setup') {
    visibleRuns = effective.cableRuns.filter(
      (r) => r.kind === 'signal' && !isInterDeviceTrunkRun(r, nodesById),
    );
    visibleNodes = effective.nodes.filter(
      (n) => n.kind !== 'power_distro' || activePowerNodeIds.has(n.id),
    );
    visibleDrops = effective.powerDrops.filter((d) => activePowerDropIds.has(d.id));
    for (const n of visibleNodes) {
      if (n.kind === 'device' || n.kind === 'power_distro') unlabeledNodeIds.add(n.id);
    }
    for (const d of visibleDrops) unlabeledDropIds.add(d.id);
  } else if (mode === 'signal_backbone') {
    visibleRuns = effective.cableRuns.filter((r) => isInterDeviceTrunkRun(r, nodesById));
    const trunkEndpointIds = new Set<string>();
    for (const r of visibleRuns) {
      if (r.fromEndpoint.kind === 'node') trunkEndpointIds.add(r.fromEndpoint.id);
      trunkEndpointIds.add(r.toEndpoint.id);
    }
    visibleNodes = effective.nodes.filter((n) => n.kind === 'device' || trunkEndpointIds.has(n.id));
    visibleDrops = [];
  } else if (mode === 'power_only') {
    visibleRuns = powerRuns;
    visibleDrops = [...effective.powerDrops];
    visibleNodes = effective.nodes.filter(
      (n) => n.kind === 'power_distro' || activePowerNodeIds.has(n.id),
    );
  } else if (mode === 'power_backbone') {
    visibleRuns = effective.cableRuns.filter(
      (r) => r.kind === 'power' || isInterDeviceTrunkRun(r, nodesById),
    );
    visibleDrops = [...effective.powerDrops];
    visibleNodes = effective.nodes.filter(
      (n) => n.kind === 'device' || n.kind === 'power_distro' || activePowerNodeIds.has(n.id),
    );
  } else {
    visibleNodes = [...effective.nodes];
    visibleDrops = [...effective.powerDrops];
    visibleRuns = [...effective.cableRuns];
  }

  // On stage_setup, crop unused deep FOH margin if no visible stage nodes/drops sit in FOH
  let effectiveFohDepthFt = effective.plot.fohDepthFt;
  if (mode === 'stage_setup' && effectiveFohDepthFt > 2) {
    const maxY = Math.max(
      effective.plot.depthFt,
      ...visibleNodes.map((n) => n.yFt),
      ...visibleDrops.map((d) => d.yFt),
    );
    if (maxY <= effective.plot.depthFt + 0.5) {
      effectiveFohDepthFt = 2;
    }
  }

  return {
    visibleNodes,
    visibleDrops,
    visibleRuns,
    unlabeledNodeIds,
    unlabeledDropIds,
    effectiveFohDepthFt,
  };
}

/** Returns light & dark stroke colors and dash pattern for a Stage Plot cable run. */
export function getSignalRunVisualStyle(
  run: StageCableRun,
  status?: StagePlotCableRunVerification['status'],
): {
  readonly strokeLight: string;
  readonly strokeDark: string;
  readonly dash: string;
  readonly baseWidth: number;
} {
  const isPower = run.kind === 'power' || run.signalType === 'power-ac';
  const isCatDigital =
    !isPower && (CAT_DIGITAL_SIGNALS.has(run.signalType) || run.signalType.startsWith('network-'));
  const isSpeaker = !isPower && run.signalType === 'audio-speaker';
  const dash = isPower ? '7 3' : '';
  const baseWidth = isCatDigital ? 2.8 : isSpeaker ? 2.8 : 2.2;

  if (status === 'error') {
    return { strokeLight: '#dc2626', strokeDark: '#f87171', dash, baseWidth };
  }
  if (status === 'warning') {
    return { strokeLight: '#d97706', strokeDark: '#fbbf24', dash, baseWidth };
  }
  if (isPower) {
    return { strokeLight: '#ea580c', strokeDark: '#fb923c', dash, baseWidth };
  }
  if (isCatDigital) {
    return { strokeLight: '#7c3aed', strokeDark: '#a78bfa', dash, baseWidth };
  }
  if (isSpeaker) {
    return { strokeLight: '#4f46e5', strokeDark: '#818cf8', dash, baseWidth };
  }
  return { strokeLight: '#2563eb', strokeDark: '#60a5fa', dash, baseWidth };
}

/** Formats a cable pill label according to `mode` (`'compact'`, `'full'`, `'selected'`, `'off'`). */
export function formatStageCableLabel(
  run: StageCableRun,
  lengthFt: number | undefined,
  mode: StagePlotCableLabelMode = 'compact',
  isSelected = false,
): string {
  if (mode === 'off') return '';
  if (mode === 'selected' && !isSelected) return '';
  if (mode === 'full') return formatStageCableRunPillLabel(run, lengthFt);

  const count = getRunCableCount(run);
  const countPrefix = count > 1 ? `${count}× ` : '';
  const lenSuffix = lengthFt != null ? ` · ${lengthFt}ft` : '';
  let shortKind = 'XLR';
  if (run.kind === 'power' || run.signalType === 'power-ac') shortKind = 'AC';
  else if (run.signalType === 'audio-analog-cat') shortKind = 'Cat6';
  else if (run.signalType === 'audio-digital-slink') shortKind = 'SLink';
  else if (run.signalType === 'audio-digital-dante') shortKind = 'Dante';
  else if (run.signalType === 'audio-digital-aes50') shortKind = 'AES50';
  else if (run.signalType.startsWith('network-')) shortKind = 'Net';
  else if (run.signalType === 'audio-speaker') shortKind = 'Spk';
  else if (run.signalType === 'audio-analog-inst') shortKind = 'TS';
  return `${countPrefix}${shortKind}${lenSuffix}`;
}

function boxOverlapArea(a: SvgLabelBox, b: SvgLabelBox, pad = 3): number {
  const ox = Math.max(0, Math.min(a.x + a.w + pad, b.x + b.w) - Math.max(a.x - pad, b.x));
  const oy = Math.max(0, Math.min(a.y + a.h + pad, b.y + b.h) - Math.max(a.y - pad, b.y));
  return ox * oy;
}

/** Computes non-overlapping external label pill positions for all visible nodes. */
export function computeStageNodeLabelLayouts(input: {
  readonly visibleNodes: readonly StagePlotNode[];
  readonly visibleDrops: readonly StagePowerDrop[];
  readonly unlabeledNodeIds: ReadonlySet<string>;
  readonly unlabeledDropIds: ReadonlySet<string>;
  readonly scale: number;
  readonly sx: (xFt: number) => number;
  readonly sy: (yFt: number) => number;
  readonly stageWidthFt: number;
  readonly stageDepthFt: number;
  readonly fohDepthFt: number;
  readonly backDepthFt: number;
  readonly canvasWidthPx: number;
  readonly canvasHeightPx: number;
}): {
  readonly nodeLabels: ReadonlyMap<string, PlacedNodeLabel>;
  readonly occupied: SvgLabelBox[];
} {
  const { sx, sy, scale, stageWidthFt, stageDepthFt, fohDepthFt, backDepthFt } = input;
  const occupied: SvgLabelBox[] = [];

  // 1. Seed perimeter text obstacles so node/cable labels never clobber UPSTAGE / FOH / STAGE L/R
  occupied.push({ x: sx(stageWidthFt / 2) - 85, y: sy(0) + 2, w: 170, h: 16 });
  if (backDepthFt > 0) {
    occupied.push({ x: sx(stageWidthFt / 2) - 60, y: sy(-backDepthFt) + 2, w: 120, h: 14 });
  }
  occupied.push({ x: sx(0) + 12, y: sy(stageDepthFt) + 3, w: 80, h: 14 });
  occupied.push({ x: sx(stageWidthFt) - 92, y: sy(stageDepthFt) + 3, w: 80, h: 14 });
  if (fohDepthFt > 0) {
    occupied.push({ x: sx(stageWidthFt / 2) - 70, y: sy(stageDepthFt) + 18, w: 140, h: 16 });
  }

  // 2. Seed all node icon bodies and power drops as obstacles
  const nodeGeoms = input.visibleNodes.map((node) => {
    const cx = sx(node.xFt);
    const cy = sy(node.yFt);
    const compact = isCompactStagePlotNode(node);
    const nw = compact ? 26 : Math.max(36, node.widthFt * scale);
    const nh = compact ? 20 : Math.max(24, node.depthFt * scale);
    const elevSuffix = node.elevationFt > 0 ? ` ↑${node.elevationFt}ft` : '';
    const pillText = `${node.label}${elevSuffix}`;
    const labelNeedsPill = compact || node.label.length * 6.2 + 10 > nw;
    occupied.push({ x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh });
    return { node, cx, cy, nw, nh, pillText, labelNeedsPill };
  });

  for (const drop of input.visibleDrops) {
    const cx = sx(drop.xFt);
    const cy = sy(drop.yFt);
    const h = input.unlabeledDropIds.has(drop.id) ? 24 : 42;
    occupied.push({ x: cx - 20, y: cy - 12, w: 40, h });
  }

  // 3. Place external node label pills avoiding all icon bodies, perimeter headers, and prior labels
  const nodeLabels = new Map<string, PlacedNodeLabel>();
  const pillH = 15;
  const gap = 4;

  for (const g of nodeGeoms) {
    if (!g.labelNeedsPill || input.unlabeledNodeIds.has(g.node.id)) continue;
    const pillW = Math.round(g.pillText.length * 5.5 + 12);
    const hw = g.nw / 2;
    const hh = g.nh / 2;
    const makeCand = (
      anchor: Exclude<StagePlotNodeLabelPosition, 'auto'>,
      x: number,
      y: number,
      nudged = false,
    ) => {
      const clampedX = Math.max(6, Math.min(input.canvasWidthPx - pillW - 6, x));
      const clampedY = Math.max(6, Math.min(input.canvasHeightPx - pillH - 6, y));
      const box: SvgLabelBox = { x: clampedX, y: clampedY, w: pillW, h: pillH };
      const lcx = clampedX + pillW / 2;
      const lcy = clampedY + pillH / 2;
      return {
        box,
        cx: Math.round(lcx * 10) / 10,
        cy: Math.round((lcy + 3.2) * 10) / 10,
        text: g.pillText,
        anchor,
        leaderLine: nudged ? { x1: g.cx, y1: g.cy, x2: lcx, y2: lcy } : null,
      };
    };

    const bySide: Record<Exclude<StagePlotNodeLabelPosition, 'auto'>, PlacedNodeLabel> = {
      bottom: makeCand('bottom', g.cx - pillW / 2, g.cy + hh + gap),
      top: makeCand('top', g.cx - pillW / 2, g.cy - hh - gap - pillH),
      right: makeCand('right', g.cx + hw + gap + 2, g.cy - pillH / 2),
      left: makeCand('left', g.cx - hw - gap - 2 - pillW, g.cy - pillH / 2),
    };

    const pref = g.node.labelPosition ?? 'auto';
    let chosen: PlacedNodeLabel;
    if (pref !== 'auto') {
      chosen = bySide[pref];
    } else {
      const candidates: PlacedNodeLabel[] = [
        bySide.bottom,
        bySide.top,
        bySide.right,
        bySide.left,
        makeCand('right', g.cx + hw + gap + 2, g.cy - hh - pillH / 2, true),
        makeCand('left', g.cx - hw - gap - 2 - pillW, g.cy - hh - pillH / 2, true),
        makeCand('bottom', g.cx - pillW / 2, g.cy + hh + gap + pillH + 4, true),
        makeCand('top', g.cx - pillW / 2, g.cy - hh - gap - pillH * 2 - 4, true),
      ];
      chosen = candidates[0]!;
      let bestCost = Number.POSITIVE_INFINITY;
      for (const cand of candidates) {
        let overlap = 0;
        for (const box of occupied) overlap += boxOverlapArea(cand.box, box, 2);
        if (overlap === 0) {
          chosen = cand;
          break;
        }
        if (overlap < bestCost) {
          bestCost = overlap;
          chosen = cand;
        }
      }
    }

    nodeLabels.set(g.node.id, chosen);
    occupied.push(chosen.box);
  }

  return { nodeLabels, occupied };
}
