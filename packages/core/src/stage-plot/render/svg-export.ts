// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure zero-dependency deterministic SVG renderer for Stage Plots.
 * Used for standalone SVG downloads and crisp `@media print` Advancing Packets,
 * sharing `label-layout.ts` 1:1 with the interactive canvas editor.
 */

import {
  buildParallelRunKey,
  formatStageDistance,
  getRunCableCount,
  offsetParallelPolylineFt,
  placeNonOverlappingCableLabel,
  resolveEndpointPosition,
} from '../geometry.js';
import {
  computeStageNodeLabelLayouts,
  filterStagePlotForMode,
  formatStageCableLabel,
  getSignalRunVisualStyle,
  isCompactStagePlotNode,
} from './label-layout.js';
import type {
  EffectiveStagePlot,
  PowerCircuitSummary,
  StagePlotCableLabelMode,
  StagePlotCableRunVerification,
  StagePlotNode,
  StagePlotNodeKind,
  StagePlotViewMode,
  StagePointFt,
} from '../types.js';

function esc(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const SAFE_SVG_COLOR_RE =
  /^(?:#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|(?:rgb|rgba|hsl|hsla)\(\s*[\d.,%\s/]+\s*\)|[a-zA-Z]{3,20})$/;

function safeSvgColor(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  return SAFE_SVG_COLOR_RE.test(trimmed) ? trimmed : fallback;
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

/** Print/export layer preset filtering which layers & runs appear in `renderStagePlotSvg`. */
export type StagePlotExportMode = StagePlotViewMode;

/** Options controlling which layers appear in `renderStagePlotSvg`. */
export interface RenderStagePlotSvgOptions {
  readonly showStageNodes?: boolean;
  readonly showSignalRuns?: boolean;
  readonly showPowerRuns?: boolean;
  readonly showGrid?: boolean;
  readonly plotMode?: StagePlotExportMode;
  readonly cableLabelMode?: StagePlotCableLabelMode;
  readonly mixerDeviceIds?: ReadonlySet<string>;
  readonly runVerifications?: readonly StagePlotCableRunVerification[];
  readonly circuits?: readonly PowerCircuitSummary[];
}

function renderDeviceGlyphSvg(
  node: StagePlotNode,
  stroke: string,
  fill: string,
  dash: string,
  rotAttr: string,
  isMixer: boolean,
): string {
  if (isMixer) {
    return [
      `<rect x="-15" y="-11" width="30" height="22" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="2"${dash}${rotAttr} />`,
      `<line x1="-8" y1="-6" x2="-8" y2="6" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round" />`,
      `<rect x="-10.5" y="-3" width="5" height="3" rx="1" fill="${stroke}" />`,
      `<line x1="0" y1="-6" x2="0" y2="6" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round" />`,
      `<rect x="-2.5" y="1" width="5" height="3" rx="1" fill="${stroke}" />`,
      `<line x1="8" y1="-6" x2="8" y2="6" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round" />`,
      `<rect x="5.5" y="-4" width="5" height="3" rx="1" fill="${stroke}" />`,
    ].join('');
  }
  return [
    `<rect x="-12" y="-9" width="24" height="18" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="1.9"${dash}${rotAttr} />`,
    `<circle cx="-5" cy="-3" r="1.7" fill="${stroke}" />`,
    `<circle cx="5" cy="-3" r="1.7" fill="${stroke}" />`,
    `<circle cx="-5" cy="3" r="1.7" fill="${stroke}" />`,
    `<circle cx="5" cy="3" r="1.7" fill="${stroke}" />`,
  ].join('');
}

/** Renders an `EffectiveStagePlot` into a standalone, print-safe SVG string. */
export function renderStagePlotSvg(
  effective: EffectiveStagePlot,
  options: RenderStagePlotSvgOptions = {},
): string {
  const mode = options.plotMode ?? 'combined';
  const cableLabelMode = options.cableLabelMode ?? 'compact';
  const showStage = options.showStageNodes ?? true;
  const showSignal = options.showSignalRuns ?? true;
  const showPower =
    options.showPowerRuns ?? (mode === 'stage_setup' || mode === 'signal_backbone' ? false : true);
  const showGrid = options.showGrid ?? true;

  const filtered = filterStagePlotForMode(effective, mode);
  const visibleNodes = showStage ? filtered.visibleNodes : [];
  const visibleDrops =
    mode === 'stage_setup' ? filtered.visibleDrops : showPower ? filtered.visibleDrops : [];
  const visibleRuns = filtered.visibleRuns.filter((r) =>
    r.kind === 'signal' ? showSignal : showPower,
  );

  const scale = 24;
  const pad = 36;
  const legendH = 26;
  const leftW = effective.plot.leftWingFt ?? 0;
  const rightW = effective.plot.rightWingFt ?? 0;
  const backD = effective.plot.backstageDepthFt ?? 0;
  const fohD = filtered.effectiveFohDepthFt;
  const totalWidthFt = leftW + effective.plot.widthFt + rightW;
  const totalDepthFt = backD + effective.plot.depthFt + fohD;
  const wPx = Math.round(totalWidthFt * scale + pad * 2);
  const plotHPx = Math.round(totalDepthFt * scale + pad * 2);
  const hPx = plotHPx + legendH;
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

  const stageW = effective.plot.widthFt * scale;
  const stageH = effective.plot.depthFt * scale;
  const fohH = fohD * scale;
  if (leftW > 0 || rightW > 0 || backD > 0 || fohH > 0) {
    lines.push(
      `<rect x="${pad}" y="${pad}" width="${totalWidthFt * scale}" height="${totalDepthFt * scale}" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" stroke-dasharray="6 4" rx="4" />`,
    );
  }
  lines.push(
    `<rect x="${sx(0)}" y="${sy(0)}" width="${stageW}" height="${stageH}" fill="#ffffff" stroke="#0f172a" stroke-width="2" rx="4" />`,
  );

  if (showGrid && effective.plot.gridSizeFt > 0) {
    const step = effective.plot.gridSizeFt;
    for (let x = Math.ceil(-leftW / step) * step; x < effective.plot.widthFt + rightW; x += step) {
      if (x <= -leftW) continue;
      lines.push(
        `<line x1="${sx(x)}" y1="${pad}" x2="${sx(x)}" y2="${pad + totalDepthFt * scale}" stroke="#e2e8f0" stroke-width="1" />`,
      );
    }
    for (let y = Math.ceil(-backD / step) * step; y < effective.plot.depthFt + fohD; y += step) {
      if (y <= -backD) continue;
      lines.push(
        `<line x1="${pad}" y1="${sy(y)}" x2="${pad + totalWidthFt * scale}" y2="${sy(y)}" stroke="#e2e8f0" stroke-width="1" />`,
      );
    }
  }

  if (backD > 0) {
    lines.push(
      `<text x="${sx(effective.plot.widthFt / 2)}" y="${pad + 14}" text-anchor="middle" font-size="9.5" fill="#64748b" font-weight="600">BACKSTAGE (${esc(formatStageDistance(backD, effective.plot.displayUnit))})</text>`,
    );
  }
  if (leftW > 0) {
    lines.push(
      `<text x="${pad + (leftW * scale) / 2}" y="${sy(effective.plot.depthFt / 2)}" text-anchor="middle" font-size="9.5" fill="#64748b" font-weight="600">WING L</text>`,
    );
  }
  if (rightW > 0) {
    lines.push(
      `<text x="${sx(effective.plot.widthFt) + (rightW * scale) / 2}" y="${sy(effective.plot.depthFt / 2)}" text-anchor="middle" font-size="9.5" fill="#64748b" font-weight="600">WING R</text>`,
    );
  }
  lines.push(
    `<text x="${sx(effective.plot.widthFt / 2)}" y="${sy(0) + 14}" text-anchor="middle" font-size="10.5" fill="#334155" font-weight="700">UPSTAGE — ${esc(formatStageDistance(effective.plot.widthFt, effective.plot.displayUnit))} × ${esc(formatStageDistance(effective.plot.depthFt, effective.plot.displayUnit))}</text>`,
  );
  lines.push(
    `<text x="${sx(0) + 14}" y="${sy(effective.plot.depthFt) + 14}" font-size="9.5" fill="#64748b" font-weight="600">STAGE LEFT</text>`,
  );
  lines.push(
    `<text x="${sx(effective.plot.widthFt) - 14}" y="${sy(effective.plot.depthFt) + 14}" text-anchor="end" font-size="9.5" fill="#64748b" font-weight="600">STAGE RIGHT</text>`,
  );
  if (fohH > 0) {
    lines.push(
      `<text x="${sx(effective.plot.widthFt / 2)}" y="${sy(effective.plot.depthFt) + 32}" text-anchor="middle" font-size="9.5" fill="#94a3b8" font-weight="600">AUDIENCE / FOH (${esc(formatStageDistance(fohD, effective.plot.displayUnit))})</text>`,
    );
  }

  // Compute collision-free node label placements first so cable pills avoid them
  const { nodeLabels, occupied } = computeStageNodeLabelLayouts({
    visibleNodes,
    visibleDrops,
    unlabeledNodeIds: filtered.unlabeledNodeIds,
    unlabeledDropIds: filtered.unlabeledDropIds,
    scale,
    sx,
    sy,
    stageWidthFt: effective.plot.widthFt,
    stageDepthFt: effective.plot.depthFt,
    fohDepthFt: fohD,
    backDepthFt: backD,
    canvasWidthPx: wPx,
    canvasHeightPx: plotHPx,
  });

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
  let hasXlr = false;
  let hasCat = false;
  let hasPower = false;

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
    const style = getSignalRunVisualStyle(run, ver?.status);
    if (run.kind === 'power') hasPower = true;
    else if (style.strokeLight === '#7c3aed') hasCat = true;
    else hasXlr = true;

    const dash = style.dash ? ` stroke-dasharray="${style.dash}"` : '';
    const strokeW = count > 1 ? '4.2' : String(style.baseWidth);
    lines.push(
      `<polyline points="${pts}" fill="none" stroke="${style.strokeLight}" stroke-width="${strokeW}"${dash} stroke-linecap="round" stroke-linejoin="round" />`,
    );
    if (count > 1) {
      lines.push(
        `<polyline points="${pts}" fill="none" stroke="#ffffff" stroke-width="1.2"${dash} stroke-linecap="round" stroke-linejoin="round" />`,
      );
    }
    const text = formatStageCableLabel(run, ver?.length.roundedUpFt, cableLabelMode);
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
        `<g><rect x="${placed.box.x.toFixed(1)}" y="${placed.box.y.toFixed(1)}" width="${pillW}" height="${pillH}" rx="4" fill="#ffffff" stroke="${style.strokeLight}" stroke-width="0.95" /><text x="${placed.cx}" y="${placed.cy - 1}" text-anchor="middle" font-size="8.8" font-weight="700" fill="${style.strokeLight}">${esc(text)}</text></g>`,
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

  // Venue Power Drops
  for (const drop of visibleDrops) {
    const cx = sx(drop.xFt);
    const cy = sy(drop.yFt);
    const cStatus = circuitByDropId.get(drop.id)?.status ?? 'ok';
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
    lines.push(
      `<polygon points="${cx},${cy - 11} ${cx + 11},${cy} ${cx},${cy + 11} ${cx - 11},${cy}" fill="${dFill}" stroke="${dStroke}" stroke-width="2" />`,
    );
    lines.push(
      `<text x="${cx}" y="${cy + 3.5}" text-anchor="middle" font-size="10" font-weight="700" fill="${dStroke}">⚡</text>`,
    );
    if (!filtered.unlabeledDropIds.has(drop.id)) {
      const baseLabel = drop.label.includes(`${drop.breakerAmps}A`)
        ? drop.label
        : `${drop.label} (${drop.breakerAmps}A)`;
      const dropText =
        cStatus === 'overload_100pct'
          ? `${baseLabel} ✕`
          : cStatus === 'warning_80pct'
            ? `${baseLabel} ⚠`
            : baseLabel;
      const pillW = Math.round(dropText.length * 5.8 + 10);
      lines.push(
        `<rect x="${(cx - pillW / 2).toFixed(1)}" y="${(cy + 14).toFixed(1)}" width="${pillW}" height="14" rx="3" fill="#ffffff" stroke="${dStroke}" stroke-width="0.75" />`,
      );
      lines.push(
        `<text x="${cx}" y="${cy + 24}" text-anchor="middle" font-size="9" font-weight="700" fill="${dStroke}">${esc(dropText)}</text>`,
      );
    }
  }

  // Stage Nodes (icons first, then collision-free node label pills on top)
  const nodeLabelSvg: string[] = [];
  const sortedNodes = [...visibleNodes].sort((a, b) => a.elevationFt - b.elevationFt);
  for (const node of sortedNodes) {
    const cx = sx(node.xFt);
    const cy = sy(node.yFt);
    const isUnlabeled = filtered.unlabeledNodeIds.has(node.id);
    const fill =
      isUnlabeled && node.kind === 'device'
        ? '#f1f5f9'
        : safeSvgColor(node.color, nodeFill(node.kind));
    const stroke = isUnlabeled && node.kind === 'device' ? '#64748b' : nodeStroke(node.kind);
    const dash = node.origin === 'inherited_base' ? ' stroke-dasharray="4 2"' : '';
    const rotAttr =
      node.rotationDeg && Number.isFinite(node.rotationDeg)
        ? ` transform="rotate(${node.rotationDeg})"`
        : '';
    const isMixer =
      node.kind === 'device' &&
      Boolean(
        (node.patchDeviceId && options.mixerDeviceIds?.has(node.patchDeviceId)) ||
        /mixer|mixpre|console|sq-|x32|m32|wing|recorder/i.test(node.label),
      );

    lines.push(`<g transform="translate(${cx},${cy})">`);
    if (isCompactStagePlotNode(node)) {
      const chBadge =
        node.kind === 'input' && node.inputPatchIds.length > 1
          ? `×${node.inputPatchIds.length}`
          : '';
      if (node.kind === 'input') {
        lines.push(
          `<circle cx="0" cy="0" r="10.5" fill="${fill}" stroke="${stroke}" stroke-width="2"${dash} />`,
        );
        lines.push(
          `<text x="0" y="3.2" text-anchor="middle" font-size="8.5" font-weight="700" fill="${stroke}">${chBadge || '●'}</text>`,
        );
      } else if (node.kind === 'device') {
        lines.push(renderDeviceGlyphSvg(node, stroke, fill, dash, rotAttr, isMixer));
      } else {
        lines.push(
          `<rect x="-12" y="-9" width="24" height="18" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="2"${dash}${rotAttr} />`,
        );
        lines.push(
          `<text x="0" y="3.5" text-anchor="middle" font-size="10" font-weight="700" fill="${stroke}">⚡</text>`,
        );
      }
    } else {
      const nw = Math.max(36, node.widthFt * scale);
      const nh = Math.max(24, node.depthFt * scale);
      lines.push(
        `<rect x="${-nw / 2}" y="${-nh / 2}" width="${nw}" height="${nh}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="2"${dash}${rotAttr} />`,
      );
      if (nodeLabels.has(node.id)) {
        const boxGlyph = node.kind === 'device' ? '⇄' : node.kind === 'speaker' ? '▶' : '◎';
        lines.push(
          `<text x="0" y="3.8" text-anchor="middle" font-size="11" font-weight="700" fill="${stroke}">${boxGlyph}</text>`,
        );
      } else if (!isUnlabeled) {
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

    const placedLbl = nodeLabels.get(node.id);
    if (placedLbl) {
      if (placedLbl.leaderLine) {
        const ll = placedLbl.leaderLine;
        nodeLabelSvg.push(
          `<line x1="${ll.x1}" y1="${ll.y1}" x2="${ll.x2}" y2="${ll.y2}" stroke="${stroke}" stroke-width="0.9" stroke-dasharray="2 2" opacity="0.65" />`,
        );
      }
      nodeLabelSvg.push(
        `<g><rect x="${placedLbl.box.x.toFixed(1)}" y="${placedLbl.box.y.toFixed(1)}" width="${placedLbl.box.w}" height="${placedLbl.box.h}" rx="3.5" fill="#ffffff" stroke="${stroke}" stroke-width="0.9" /><text x="${placedLbl.cx}" y="${placedLbl.cy}" text-anchor="middle" font-size="8.8" font-weight="700" fill="#0f172a">${esc(placedLbl.text)}</text></g>`,
      );
    }
  }

  lines.push(...nodeLabelSvg);
  lines.push(...runLabelSvg);

  // Compact bottom legend strip reflecting active mode & line types
  const modeTitle =
    mode === 'stage_setup'
      ? 'STAGE & MICS'
      : mode === 'signal_backbone'
        ? 'SIGNAL BACKBONE'
        : mode === 'power_only'
          ? 'AC POWER'
          : 'STAGE PLOT';
  let lx = pad;
  const ly = plotHPx + 15;
  lines.push(
    `<text x="${lx}" y="${ly}" font-size="8.8" font-weight="700" fill="#475569">${modeTitle}:</text>`,
  );
  lx += modeTitle.length * 6 + 14;
  if (hasXlr) {
    lines.push(
      `<line x1="${lx}" y1="${ly - 3}" x2="${lx + 20}" y2="${ly - 3}" stroke="#2563eb" stroke-width="2.5" />`,
    );
    lines.push(`<text x="${lx + 25}" y="${ly}" font-size="8.5" fill="#475569">XLR / Analog</text>`);
    lx += 94;
  }
  if (hasCat) {
    lines.push(
      `<line x1="${lx}" y1="${ly - 3}" x2="${lx + 20}" y2="${ly - 3}" stroke="#7c3aed" stroke-width="2.8" />`,
    );
    lines.push(
      `<text x="${lx + 25}" y="${ly}" font-size="8.5" fill="#475569">Cat6 / Digital Trunk</text>`,
    );
    lx += 120;
  }
  if (hasPower) {
    lines.push(
      `<line x1="${lx}" y1="${ly - 3}" x2="${lx + 20}" y2="${ly - 3}" stroke="#ea580c" stroke-width="2.2" stroke-dasharray="6 3" />`,
    );
    lines.push(`<text x="${lx + 25}" y="${ly}" font-size="8.5" fill="#475569">AC Power</text>`);
  }

  lines.push(`</svg>`);
  return lines.join('\n');
}
