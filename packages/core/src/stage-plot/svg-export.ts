// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure zero-dependency deterministic SVG renderer for Stage Plots.
 * Used for standalone SVG downloads and crisp `@media print` Advancing Packets.
 */

import {
  buildParallelRunKey,
  formatStageCableRunPillLabel,
  formatStageDistance,
  getRunCableCount,
  offsetParallelPolylineFt,
  placeNonOverlappingCableLabel,
  resolveEndpointPosition,
  type SvgLabelBox,
} from './geometry.js';
import type {
  EffectiveStagePlot,
  PowerCircuitSummary,
  StagePlotCableRunVerification,
  StagePlotNodeKind,
  StagePointFt,
} from './types.js';

function esc(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function nodeFill(kind: StagePlotNodeKind): string {
  switch (kind) {
    case 'station':
      return '#eef2ff';
    case 'input':
      return '#ecfeff';
    case 'speaker':
      return '#f5f3ff';
    case 'device':
      return '#f0fdfa';
    case 'power_distro':
      return '#ecfdf5';
    default:
      return '#f1f5f9';
  }
}

function nodeStroke(kind: StagePlotNodeKind): string {
  switch (kind) {
    case 'station':
      return '#4f46e5';
    case 'input':
      return '#0891b2';
    case 'speaker':
      return '#7c3aed';
    case 'device':
      return '#0f766e';
    case 'power_distro':
      return '#047857';
    default:
      return '#64748b';
  }
}

/** Optional print/export preset filtering which layers & runs appear in `renderStagePlotSvg`. */
export type StagePlotExportMode = 'combined' | 'stage_setup' | 'power_backbone';

/** Options controlling which layers appear in `renderStagePlotSvg`. */
export interface RenderStagePlotSvgOptions {
  readonly showStageNodes?: boolean;
  readonly showSignalRuns?: boolean;
  readonly showPowerRuns?: boolean;
  readonly showGrid?: boolean;
  readonly plotMode?: StagePlotExportMode;
  readonly runVerifications?: readonly StagePlotCableRunVerification[];
  readonly circuits?: readonly PowerCircuitSummary[];
}

function isCompactStageNode(node: {
  readonly kind: StagePlotNodeKind;
  readonly widthFt: number;
}): boolean {
  return (
    node.kind === 'input' ||
    node.kind === 'power_distro' ||
    (node.kind === 'device' && node.widthFt <= 2.5)
  );
}

/** Renders an `EffectiveStagePlot` into a standalone, print-safe SVG string. */
export function renderStagePlotSvg(
  effective: EffectiveStagePlot,
  options: RenderStagePlotSvgOptions = {},
): string {
  const mode = options.plotMode ?? 'combined';
  const showStage = options.showStageNodes ?? true;
  const showSignal = options.showSignalRuns ?? true;
  const showPower = options.showPowerRuns ?? (mode === 'stage_setup' ? false : true);
  const showGrid = options.showGrid ?? true;

  const scale = 24; // 24 px per foot
  const pad = 36;
  const leftW = effective.plot.leftWingFt ?? 0;
  const rightW = effective.plot.rightWingFt ?? 0;
  const backD = effective.plot.backstageDepthFt ?? 0;
  const totalWidthFt = leftW + effective.plot.widthFt + rightW;
  const totalDepthFt = backD + effective.plot.depthFt + effective.plot.fohDepthFt;
  const wPx = Math.round(totalWidthFt * scale + pad * 2);
  const hPx = Math.round(totalDepthFt * scale + pad * 2);
  const sx = (xFt: number) => Math.round((pad + (xFt + leftW) * scale) * 10) / 10;
  const sy = (yFt: number) => Math.round((pad + (yFt + backD) * scale) * 10) / 10;

  const nodesById = new Map(effective.nodes.map((n) => [n.id, n]));
  const dropsById = new Map(effective.powerDrops.map((d) => [d.id, d]));
  const runVerById = new Map((options.runVerifications ?? []).map((r) => [r.runId, r]));
  const tapPosByKey = new Map<string, StagePointFt>();
  for (const r of options.runVerifications ?? []) {
    for (const tap of r.taps) {
      tapPosByKey.set(`${tap.runId}:${tap.tapIndex}`, { xFt: tap.xFt, yFt: tap.yFt });
    }
  }

  const lines: string[] = [];
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wPx} ${hPx}" width="${wPx}" height="${hPx}" font-family="system-ui, -apple-system, sans-serif">`,
  );
  lines.push(`<rect x="0" y="0" width="${wPx}" height="${hPx}" fill="#ffffff" />`);

  // Outer off-stage perimeter (backstage, wings, FOH) + actual stage rectangle
  const stageW = effective.plot.widthFt * scale;
  const stageH = effective.plot.depthFt * scale;
  const fohH = effective.plot.fohDepthFt * scale;
  if (leftW > 0 || rightW > 0 || backD > 0 || fohH > 0) {
    lines.push(
      `<rect x="${pad}" y="${pad}" width="${totalWidthFt * scale}" height="${totalDepthFt * scale}" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" stroke-dasharray="6 4" rx="4" />`,
    );
  }
  lines.push(
    `<rect x="${sx(0)}" y="${sy(0)}" width="${stageW}" height="${stageH}" fill="#ffffff" stroke="#0f172a" stroke-width="2" rx="4" />`,
  );
  if (backD > 0) {
    lines.push(
      `<text x="${sx(effective.plot.widthFt / 2)}" y="${pad + 14}" text-anchor="middle" font-size="10" fill="#64748b" font-weight="600">BACKSTAGE (${esc(formatStageDistance(backD, effective.plot.displayUnit))})</text>`,
    );
  }
  if (leftW > 0) {
    lines.push(
      `<text x="${pad + (leftW * scale) / 2}" y="${sy(effective.plot.depthFt / 2)}" text-anchor="middle" font-size="10" fill="#64748b" font-weight="600">WING L</text>`,
    );
  }
  if (rightW > 0) {
    lines.push(
      `<text x="${sx(effective.plot.widthFt) + (rightW * scale) / 2}" y="${sy(effective.plot.depthFt / 2)}" text-anchor="middle" font-size="10" fill="#64748b" font-weight="600">WING R</text>`,
    );
  }
  if (fohH > 0) {
    lines.push(
      `<text x="${sx(effective.plot.widthFt / 2)}" y="${sy(effective.plot.depthFt) + 16}" text-anchor="middle" font-size="11" fill="#64748b" font-weight="600">AUDIENCE / FOH (${esc(formatStageDistance(effective.plot.fohDepthFt, effective.plot.displayUnit))})</text>`,
    );
  }

  // Grid lines aligned to stage origin (0, 0)
  if (showGrid && effective.plot.gridSizeFt > 0) {
    const step = effective.plot.gridSizeFt;
    const minX = -leftW;
    const maxX = effective.plot.widthFt + rightW;
    const minY = -backD;
    const maxY = effective.plot.depthFt + effective.plot.fohDepthFt;
    for (let x = Math.ceil(minX / step) * step; x < maxX; x += step) {
      if (x <= minX) continue;
      lines.push(
        `<line x1="${sx(x)}" y1="${pad}" x2="${sx(x)}" y2="${pad + totalDepthFt * scale}" stroke="#e2e8f0" stroke-width="1" />`,
      );
    }
    for (let y = Math.ceil(minY / step) * step; y < maxY; y += step) {
      if (y <= minY) continue;
      lines.push(
        `<line x1="${pad}" y1="${sy(y)}" x2="${pad + totalWidthFt * scale}" y2="${sy(y)}" stroke="#e2e8f0" stroke-width="1" />`,
      );
    }
  }

  // Stage orientation labels
  lines.push(
    `<text x="${sx(effective.plot.widthFt / 2)}" y="${sy(0) - 8}" text-anchor="middle" font-size="11" fill="#334155" font-weight="700">UPSTAGE — ${esc(formatStageDistance(effective.plot.widthFt, effective.plot.displayUnit))} × ${esc(formatStageDistance(effective.plot.depthFt, effective.plot.displayUnit))}</text>`,
  );
  lines.push(
    `<text x="${sx(0) + 34}" y="${sy(effective.plot.depthFt) + 16}" font-size="10" fill="#64748b" font-weight="600" stroke="#f8fafc" stroke-width="3" paint-order="stroke">STAGE LEFT</text>`,
  );
  lines.push(
    `<text x="${sx(effective.plot.widthFt) - 8}" y="${sy(effective.plot.depthFt) + 16}" text-anchor="end" font-size="10" fill="#64748b" font-weight="600">STAGE RIGHT</text>`,
  );

  const poweredNodeIds = new Set<string>();
  for (const r of effective.cableRuns) {
    if (r.kind === 'power') {
      if (r.fromEndpoint.kind === 'node') poweredNodeIds.add(r.fromEndpoint.id);
      poweredNodeIds.add(r.toEndpoint.id);
    }
  }
  const visibleNodes = effective.nodes.filter((n) => {
    if (!showStage) return false;
    if (mode === 'stage_setup') return n.kind !== 'power_distro';
    if (mode === 'power_backbone') {
      return (
        n.kind === 'power_distro' ||
        n.kind === 'device' ||
        n.kind === 'speaker' ||
        poweredNodeIds.has(n.id) ||
        (n.manualPowerWatts ?? 0) > 0
      );
    }
    return true;
  });
  const visibleRuns = effective.cableRuns.filter((run) => {
    if (run.kind === 'signal' && !showSignal) return false;
    if (run.kind === 'power' && !showPower) return false;
    if (mode === 'stage_setup' && run.kind === 'power') return false;
    if (mode === 'power_backbone' && run.kind === 'signal') {
      const fromNode = run.fromEndpoint.kind === 'node' ? nodesById.get(run.fromEndpoint.id) : null;
      const toNode = nodesById.get(run.toEndpoint.id);
      return (
        Boolean(run.linkedDeviceId) || (fromNode?.kind === 'device' && toNode?.kind === 'device')
      );
    }
    return true;
  });

  // Seed occupied bounding boxes with stage nodes & venue power drops so cable labels avoid them
  const occupied: SvgLabelBox[] = [];
  for (const node of visibleNodes) {
    const cx = sx(node.xFt);
    const cy = sy(node.yFt);
    if (isCompactStageNode(node)) {
      const pillW = Math.round(node.label.length * 5.6 + 10);
      occupied.push({ x: cx - Math.max(14, pillW / 2), y: cy - 13, w: Math.max(28, pillW), h: 40 });
    } else {
      const nw = Math.max(32, node.widthFt * scale);
      const nh = Math.max(24, node.depthFt * scale);
      occupied.push({
        x: cx - nw / 2,
        y: cy - nh / 2,
        w: nw,
        h: nh + (node.elevationFt > 0 ? 12 : 0),
      });
    }
  }
  if (showPower) {
    for (const drop of effective.powerDrops) {
      const cx = sx(drop.xFt);
      const cy = sy(drop.yFt);
      occupied.push({ x: cx - 24, y: cy - 14, w: 48, h: 42 });
    }
  }
  const circuitByDropId = new Map((options.circuits ?? []).map((c) => [c.powerDropId, c]));

  // Cable runs (strokes first, non-overlapping labels collected for top layer)
  const parallelTotals = new Map<string, number>();
  for (const run of visibleRuns) {
    if (run.waypoints.length === 0) {
      const k = buildParallelRunKey(run);
      parallelTotals.set(k, (parallelTotals.get(k) ?? 0) + 1);
    }
  }
  const parallelIdx = new Map<string, number>();
  const runLabelSvg: string[] = [];
  for (const run of visibleRuns) {
    const start = resolveEndpointPosition(run.fromEndpoint, nodesById, dropsById, tapPosByKey);
    const end = resolveEndpointPosition(run.toEndpoint, nodesById, dropsById, tapPosByKey);
    if (!start || !end) continue;
    const rawPts: StagePointFt[] = [start, ...run.waypoints, end];
    let polyPts: readonly StagePointFt[] = rawPts;
    if (run.waypoints.length === 0) {
      const k = buildParallelRunKey(run);
      const total = parallelTotals.get(k) ?? 1;
      const idx = parallelIdx.get(k) ?? 0;
      parallelIdx.set(k, idx + 1);
      polyPts = offsetParallelPolylineFt(rawPts, idx, total);
    }
    const pts = polyPts.map((p) => `${sx(p.xFt)},${sy(p.yFt)}`).join(' ');
    const ver = runVerById.get(run.id);
    const count = getRunCableCount(run);
    const stroke =
      ver?.status === 'error'
        ? '#dc2626'
        : ver?.status === 'warning'
          ? '#d97706'
          : run.kind === 'power'
            ? '#ea580c'
            : '#2563eb';
    const dash = run.kind === 'power' ? ' stroke-dasharray="7 3"' : '';
    const strokeW = count > 1 ? '4.2' : '2.2';
    lines.push(
      `<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="${strokeW}"${dash} stroke-linecap="round" stroke-linejoin="round" />`,
    );
    if (count > 1) {
      lines.push(
        `<polyline points="${pts}" fill="none" stroke="#ffffff" stroke-width="1.2"${dash} stroke-linecap="round" stroke-linejoin="round" />`,
      );
    }
    const text = formatStageCableRunPillLabel(run, ver?.length.roundedUpFt);
    if (text) {
      const pillW = Math.round(text.length * 5.6 + 12);
      const pillH = 15;
      const placed = placeNonOverlappingCableLabel({
        polylineFt: polyPts,
        pillWidthPx: pillW,
        pillHeightPx: pillH,
        sx,
        sy,
        occupied,
      });
      occupied.push(placed.box);
      runLabelSvg.push(
        `<g><rect x="${placed.box.x.toFixed(1)}" y="${placed.box.y.toFixed(1)}" width="${pillW}" height="${pillH}" rx="4" fill="#ffffff" stroke="${stroke}" stroke-width="0.9" /><text x="${placed.cx}" y="${placed.cy - 1}" text-anchor="middle" font-size="8.8" font-weight="700" fill="${stroke}">${esc(text)}</text></g>`,
      );
    }
    if (ver) {
      for (const tap of ver.taps) {
        lines.push(
          `<circle cx="${sx(tap.xFt)}" cy="${sy(tap.yFt)}" r="4" fill="#fff7ed" stroke="#ea580c" stroke-width="1.5" />`,
        );
      }
    }
  }

  // Venue Power Drops (colored by live circuit status)
  if (showPower) {
    for (const drop of effective.powerDrops) {
      const cx = sx(drop.xFt);
      const cy = sy(drop.yFt);
      const baseLabel = drop.label.includes(`${drop.breakerAmps}A`)
        ? drop.label
        : `${drop.label} (${drop.breakerAmps}A)`;
      const cStatus = circuitByDropId.get(drop.id)?.status ?? 'ok';
      const dropText =
        cStatus === 'overload_100pct'
          ? `${baseLabel} ✕`
          : cStatus === 'warning_80pct'
            ? `${baseLabel} ⚠`
            : baseLabel;
      const dStroke =
        cStatus === 'overload_100pct'
          ? '#dc2626'
          : cStatus === 'warning_80pct'
            ? '#d97706'
            : '#047857';
      const dFill =
        cStatus === 'overload_100pct'
          ? '#fef2f2'
          : cStatus === 'warning_80pct'
            ? '#fffbeb'
            : '#ecfdf5';
      const pillW = Math.round(dropText.length * 5.8 + 10);
      lines.push(
        `<polygon points="${cx},${cy - 11} ${cx + 11},${cy} ${cx},${cy + 11} ${cx - 11},${cy}" fill="${dFill}" stroke="${dStroke}" stroke-width="2" />`,
      );
      lines.push(
        `<text x="${cx}" y="${cy + 3.5}" text-anchor="middle" font-size="10" font-weight="700" fill="${dStroke}">⚡</text>`,
      );
      lines.push(
        `<rect x="${(cx - pillW / 2).toFixed(1)}" y="${(cy + 14).toFixed(1)}" width="${pillW}" height="14" rx="3" fill="#ffffff" stroke="${dStroke}" stroke-width="0.75" />`,
      );
      lines.push(
        `<text x="${cx}" y="${cy + 24}" text-anchor="middle" font-size="9" font-weight="700" fill="${dStroke}">${esc(dropText)}</text>`,
      );
    }
  }

  // Stage Nodes (sorted by elevation so taller items paint on top)
  const sortedNodes = [...visibleNodes].sort((a, b) => a.elevationFt - b.elevationFt);
  for (const node of sortedNodes) {
    const cx = sx(node.xFt);
    const cy = sy(node.yFt);
    const fill = node.color || nodeFill(node.kind);
    const stroke = nodeStroke(node.kind);
    const dash = node.origin === 'inherited_base' ? ' stroke-dasharray="4 2"' : '';
    const elevSuffix = node.elevationFt > 0 ? ` ↑${node.elevationFt}ft` : '';
    const rotAttr = node.rotationDeg ? ` transform="rotate(${node.rotationDeg})"` : '';
    lines.push(`<g transform="translate(${cx},${cy})">`);
    if (isCompactStageNode(node)) {
      const chBadge =
        node.kind === 'input' && node.inputPatchIds.length > 1
          ? `×${node.inputPatchIds.length}`
          : '';
      if (node.kind === 'input') {
        lines.push(
          `<circle cx="0" cy="0" r="10" fill="${fill}" stroke="${stroke}" stroke-width="2"${dash} />`,
        );
        lines.push(
          `<text x="0" y="3.2" text-anchor="middle" font-size="8.5" font-weight="700" fill="${stroke}">${chBadge || '●'}</text>`,
        );
      } else {
        const glyph = node.kind === 'power_distro' ? '⚡' : '⇄';
        lines.push(
          `<rect x="-12" y="-9" width="24" height="18" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="2"${dash}${rotAttr} />`,
        );
        lines.push(
          `<text x="0" y="3.5" text-anchor="middle" font-size="10" font-weight="700" fill="${stroke}">${glyph}</text>`,
        );
      }
      const pillText = `${node.label}${elevSuffix}`;
      const pillW = Math.round(pillText.length * 5.4 + 10);
      lines.push(
        `<rect x="${(-pillW / 2).toFixed(1)}" y="12" width="${pillW}" height="14" rx="3" fill="#ffffff" stroke="${stroke}" stroke-width="0.75" />`,
      );
      lines.push(
        `<text x="0" y="21.5" text-anchor="middle" font-size="8.8" font-weight="700" fill="#0f172a">${esc(pillText)}</text>`,
      );
    } else {
      const nw = Math.max(36, node.widthFt * scale);
      const nh = Math.max(24, node.depthFt * scale);
      lines.push(
        `<rect x="${-nw / 2}" y="${-nh / 2}" width="${nw}" height="${nh}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="2"${dash}${rotAttr} />`,
      );
      const labelNeedsPill = node.label.length * 6.2 + 10 > nw;
      if (labelNeedsPill) {
        const boxGlyph = node.kind === 'device' ? '⇄' : node.kind === 'speaker' ? '▶' : '◎';
        lines.push(
          `<text x="0" y="3.8" text-anchor="middle" font-size="11" font-weight="700" fill="${stroke}">${boxGlyph}</text>`,
        );
        const pillText = `${node.label}${elevSuffix}`;
        const pillW = Math.round(pillText.length * 5.4 + 10);
        lines.push(
          `<rect x="${(-pillW / 2).toFixed(1)}" y="${(nh / 2 + 2).toFixed(1)}" width="${pillW}" height="14" rx="3" fill="#ffffff" stroke="${stroke}" stroke-width="0.75" />`,
        );
        lines.push(
          `<text x="0" y="${(nh / 2 + 11.5).toFixed(1)}" text-anchor="middle" font-size="8.8" font-weight="700" fill="#0f172a">${esc(pillText)}</text>`,
        );
      } else {
        lines.push(
          `<text x="0" y="3.5" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">${esc(node.label)}</text>`,
        );
        if (node.elevationFt > 0) {
          lines.push(
            `<text x="0" y="${nh / 2 + 11}" text-anchor="middle" font-size="8.5" fill="#475569" stroke="#ffffff" stroke-width="3" paint-order="stroke">↑${node.elevationFt}ft</text>`,
          );
        }
      }
    }
    lines.push(`</g>`);
  }

  // Top layer: cable run labels with crisp halos so they are never covered by boxes
  lines.push(...runLabelSvg);

  lines.push(`</svg>`);
  return lines.join('\n');
}
