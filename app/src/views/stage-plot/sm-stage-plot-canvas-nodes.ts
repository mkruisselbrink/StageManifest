// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Helper color & human-readable label utilities for `<sm-stage-plot-canvas>`. */

import {
  formatStageDistance,
  resolveEndpointPosition,
  type EffectiveStagePlot,
  type PowerCircuitSummary,
  type StagePlotDisplayUnit,
  type StagePlotNode,
  type StagePlotNodeKind,
  type StagePointFt,
  type StagePowerDrop,
  type SvgLabelBox,
} from '@stagemanifest/core';
import { html, svg, type SVGTemplateResult, type TemplateResult } from 'lit';
import type { StagePlotRouteMode } from './sm-stage-plot-canvas.js';

/** Builds SVG grid lines for the stage + wings + backstage + FOH area. */
export function buildStageGridSvg(p: {
  readonly minXFt: number;
  readonly maxXFt: number;
  readonly minYFt: number;
  readonly maxYFt: number;
  readonly gridSizeFt: number;
  readonly sx: (xFt: number) => number;
  readonly sy: (yFt: number) => number;
}): readonly SVGTemplateResult[] {
  const lines: SVGTemplateResult[] = [];
  if (p.gridSizeFt <= 0) return lines;
  const step = p.gridSizeFt;
  for (let x = Math.ceil(p.minXFt / step) * step; x < p.maxXFt; x += step) {
    if (x <= p.minXFt) continue;
    lines.push(
      svg`<line x1=${p.sx(x)} y1=${p.sy(p.minYFt)} x2=${p.sx(x)} y2=${p.sy(p.maxYFt)} stroke="light-dark(#e2e8f0, #1e293b)" stroke-width="1" />`,
    );
  }
  for (let y = Math.ceil(p.minYFt / step) * step; y < p.maxYFt; y += step) {
    if (y <= p.minYFt) continue;
    lines.push(
      svg`<line x1=${p.sx(p.minXFt)} y1=${p.sy(y)} x2=${p.sx(p.maxXFt)} y2=${p.sy(y)} stroke="light-dark(#e2e8f0, #1e293b)" stroke-width="1" />`,
    );
  }
  return lines;
}

/** Renders UPSTAGE / STAGE LEFT / STAGE RIGHT orientation text on the SVG canvas. */
export function renderStageOrientationLabels(p: {
  readonly widthFt: number;
  readonly depthFt: number;
  readonly displayUnit: StagePlotDisplayUnit;
  readonly sx: (xFt: number) => number;
  readonly sy: (yFt: number) => number;
}): SVGTemplateResult {
  return svg`
    <text x=${p.sx(p.widthFt / 2)} y=${p.sy(0) - 8} text-anchor="middle" font-size="11" font-weight="700" fill="light-dark(#334155, #cbd5e1)">
      UPSTAGE — ${formatStageDistance(p.widthFt, p.displayUnit)} × ${formatStageDistance(p.depthFt, p.displayUnit)}
    </text>
    <text x=${p.sx(0) + 34} y=${p.sy(p.depthFt) + 16} font-size="10" font-weight="600" fill="light-dark(#64748b, #94a3b8)" stroke="light-dark(#f8fafc, #0f172a)" stroke-width="3" paint-order="stroke">STAGE LEFT</text>
    <text x=${p.sx(p.widthFt) - 8} y=${p.sy(p.depthFt) + 16} text-anchor="end" font-size="10" font-weight="600" fill="light-dark(#64748b, #94a3b8)">STAGE RIGHT</text>
  `;
}

/** Renders route-mode and 2-point calibration banners above the SVG viewport. */
export function renderCanvasBanners(p: {
  readonly routeMode: StagePlotRouteMode | null;
  readonly calibrating: boolean;
  readonly hasCalibP1: boolean;
  readonly onCancelRoute: () => void;
  readonly onCancelCalibrate: () => void;
}): TemplateResult {
  return html`
    ${
      p.routeMode
        ? html`
            <div class="mode-banner">
              <span>
                Routing
                <strong>${p.routeMode.kind === 'power' ? 'AC Power' : 'Signal'}</strong> from
                <strong>${p.routeMode.label}</strong> — click empty space to add bends, or click a
                destination node to finish.
              </span>
              <button type="button" class="btn btn-sm" @click=${p.onCancelRoute}>Cancel</button>
            </div>
          `
        : ''
    }
    ${
      p.calibrating
        ? html`
            <div class="mode-banner">
              <span>
                2-Point Scale Calibration:
                ${
                  p.hasCalibP1
                    ? 'Click the second reference point on the floorplan.'
                    : 'Click the first reference point on the floorplan.'
                }
              </span>
              <button type="button" class="btn btn-sm" @click=${p.onCancelCalibrate}>Cancel</button>
            </div>
          `
        : ''
    }
  `;
}

/** Renders the compact color/style legend bar below the Stage Plot SVG. */
export function renderCanvasLegend(): TemplateResult {
  return html`
    <div class="canvas-bar" aria-label="Canvas legend">
      <span style="display:inline-flex;align-items:center;gap:0.75rem;flex-wrap:wrap">
        <span style="color:light-dark(#2563eb, #60a5fa);font-weight:600">━━ Signal</span>
        <span style="color:light-dark(#ea580c, #fb923c);font-weight:600">┄┄ AC Power</span>
        <span style="color:light-dark(#d97706, #fbbf24);font-weight:600">● Warning</span>
        <span style="color:light-dark(#dc2626, #f87171);font-weight:600">● Error / Short</span>
      </span>
      <span style="color:var(--sm-text-muted);font-size:0.78rem">
        Click node/drop to inspect or route · Drag or arrow keys to move · Esc to deselect
      </span>
    </div>
  `;
}

/** Returns light/dark fill and stroke tokens for a Stage Plot node kind. */
export function nodeColors(kind: StagePlotNodeKind): { fill: string; stroke: string } {
  switch (kind) {
    case 'station':
      return { fill: 'light-dark(#eef2ff, #1e1b4b)', stroke: 'light-dark(#4f46e5, #818cf8)' };
    case 'input':
      return { fill: 'light-dark(#ecfeff, #083344)', stroke: 'light-dark(#0891b2, #22d3ee)' };
    case 'speaker':
      return { fill: 'light-dark(#f5f3ff, #2e1065)', stroke: 'light-dark(#7c3aed, #a78bfa)' };
    case 'device':
      return { fill: 'light-dark(#f0fdfa, #042f2e)', stroke: 'light-dark(#0f766e, #2dd4bf)' };
    case 'power_distro':
      return { fill: 'light-dark(#ecfdf5, #064e3b)', stroke: 'light-dark(#047857, #34d399)' };
    default:
      return { fill: 'light-dark(#f1f5f9, #1e293b)', stroke: 'light-dark(#64748b, #94a3b8)' };
  }
}

/** Formats a `StagePlotNodeKind` into a human-readable ARIA label phrase. */
export function humanNodeKind(kind: StagePlotNodeKind): string {
  switch (kind) {
    case 'station':
      return 'stage station';
    case 'input':
      return 'mic or DI input';
    case 'speaker':
      return 'speaker';
    case 'device':
      return 'audio device';
    case 'power_distro':
      return 'power strip or PDU';
    default:
      return 'stage prop';
  }
}

/** Returns accessible light/dark fill & stroke colors for a Venue Power Drop by live circuit status. */
export function powerDropColors(status: PowerCircuitSummary['status']): {
  fill: string;
  stroke: string;
} {
  if (status === 'overload_100pct') {
    return {
      fill: 'light-dark(#fef2f2, #450a0a)',
      stroke: 'light-dark(#dc2626, #f87171)',
    };
  }
  if (status === 'warning_80pct') {
    return {
      fill: 'light-dark(#fffbeb, #451a03)',
      stroke: 'light-dark(#d97706, #fbbf24)',
    };
  }
  return {
    fill: 'light-dark(#ecfdf5, #064e3b)',
    stroke: 'light-dark(#047857, #34d399)',
  };
}

/** Formats a Venue Power Drop canvas label with optional warning/overload indicator. */
export function formatPowerDropCanvasLabel(
  drop: StagePowerDrop,
  status: PowerCircuitSummary['status'],
): { readonly label: string; readonly pillW: number } {
  const baseLabel = drop.label.includes(`${drop.breakerAmps}A`)
    ? drop.label
    : `${drop.label} (${drop.breakerAmps}A)`;
  const label =
    status === 'overload_100pct'
      ? `${baseLabel} ✕`
      : status === 'warning_80pct'
        ? `${baseLabel} ⚠`
        : baseLabel;
  return { label, pillW: Math.round(label.length * 5.8 + 10) };
}

/** Computes SVG bounding boxes for visible nodes and power drops to avoid cable label collisions. */
export function buildOccupiedLabelBoxes(
  visibleNodes: readonly StagePlotNode[],
  visibleDrops: readonly StagePowerDrop[],
  opts: {
    readonly showStage: boolean;
    readonly showPower: boolean;
    readonly scale: number;
    readonly sx: (xFt: number) => number;
    readonly sy: (yFt: number) => number;
  },
): SvgLabelBox[] {
  const boxes: SvgLabelBox[] = [];
  if (opts.showStage) {
    for (const n of visibleNodes) {
      const nw = Math.max(30, n.widthFt * opts.scale, n.label.length * 6.6 + 18);
      const nh = Math.max(22, n.depthFt * opts.scale);
      boxes.push({
        x: opts.sx(n.xFt) - nw / 2,
        y: opts.sy(n.yFt) - nh / 2,
        w: nw,
        h: nh + (n.elevationFt > 0 ? 12 : 0),
      });
    }
  }
  if (opts.showPower) {
    for (const d of visibleDrops) {
      boxes.push({ x: opts.sx(d.xFt) - 24, y: opts.sy(d.yFt) - 14, w: 48, h: 42 });
    }
  }
  return boxes;
}

/** Renders the live dashed route preview polyline and calibration Point 1 crosshair overlay. */
export function renderRouteAndCalibOverlay(p: {
  readonly effective: EffectiveStagePlot;
  readonly routeMode: StagePlotRouteMode | null;
  readonly routeWaypoints: readonly StagePointFt[];
  readonly routeCursor: StagePointFt | null;
  readonly nodesById: ReadonlyMap<string, StagePlotNode>;
  readonly dropsById: ReadonlyMap<string, StagePowerDrop>;
  readonly tapPosByKey: ReadonlyMap<string, StagePointFt>;
  readonly calibrating: boolean;
  readonly calibP1: { readonly x: number; readonly y: number } | null;
  readonly sx: (xFt: number) => number;
  readonly sy: (yFt: number) => number;
}): SVGTemplateResult {
  const { sx, sy } = p;
  let routeSvg: SVGTemplateResult | string = '';
  if (p.routeMode) {
    const start = resolveEndpointPosition(
      p.routeMode.from,
      p.nodesById,
      p.dropsById,
      p.tapPosByKey,
    );
    if (start) {
      const pts = [start, ...p.routeWaypoints, ...(p.routeCursor ? [p.routeCursor] : [])];
      const poly = pts.map((pt) => `${sx(pt.xFt)},${sy(pt.yFt)}`).join(' ');
      const col = p.routeMode.kind === 'power' ? '#ea580c' : '#2563eb';
      routeSvg = svg`
        <polyline points=${poly} fill="none" stroke=${col} stroke-width="2" stroke-dasharray="5 4" pointer-events="none" />
        ${p.routeWaypoints.map((w) => svg`<circle cx=${sx(w.xFt)} cy=${sy(w.yFt)} r="4" fill="#ffffff" stroke=${col} stroke-width="1.5" pointer-events="none" />`)}
      `;
    }
  }
  let calibSvg: SVGTemplateResult | string = '';
  if (p.calibrating && p.calibP1 && p.effective.plot.underlayConfig) {
    const u = p.effective.plot.underlayConfig;
    const px = sx(u.offsetXFt + p.calibP1.x * u.widthFt);
    const py = sy(u.offsetYFt + p.calibP1.y * u.heightFt);
    calibSvg = svg`<g pointer-events="none"><circle cx=${px} cy=${py} r="6" fill="none" stroke="#dc2626" stroke-width="2" /><line x1=${px - 9} y1=${py} x2=${px + 9} y2=${py} stroke="#dc2626" stroke-width="1.5" /><line x1=${px} y1=${py - 9} x2=${px} y2=${py + 9} stroke="#dc2626" stroke-width="1.5" /></g>`;
  }
  return svg`${routeSvg}${calibSvg}`;
}

/** Renders Venue Power Drops and Stage Nodes SVG elements with pointer/keyboard handlers. */
export function renderStageNodesAndDropsSvg(p: {
  readonly showPower: boolean;
  readonly showStage: boolean;
  readonly visibleDrops: readonly (StagePowerDrop & { readonly origin?: string })[];
  readonly visibleNodes: readonly (StagePlotNode & { readonly origin?: string })[];
  readonly circuitByDropId: ReadonlyMap<string, PowerCircuitSummary>;
  readonly selection: { readonly kind: string; readonly id: string } | null;
  readonly draggingId: string | null;
  readonly canEdit: boolean;
  readonly scale: number;
  readonly sx: (xFt: number) => number;
  readonly sy: (yFt: number) => number;
  readonly onPointerDown: (
    e: PointerEvent,
    kind: 'node' | 'power_drop',
    id: string,
    xFt: number,
    yFt: number,
  ) => void;
  readonly onPointerMove: (e: PointerEvent) => void;
  readonly onPointerEnd: () => void;
  readonly onKeydown: (
    e: KeyboardEvent,
    kind: 'node' | 'power_drop',
    id: string,
    xFt: number,
    yFt: number,
  ) => void;
}): SVGTemplateResult {
  const { sx, sy } = p;
  return svg`
    ${
      p.showPower
        ? p.visibleDrops.map((drop) => {
            const cx = sx(drop.xFt);
            const cy = sy(drop.yFt);
            const isSel = p.selection?.kind === 'power_drop' && p.selection.id === drop.id;
            const cStatus = p.circuitByDropId.get(drop.id)?.status ?? 'ok';
            const { label: dropText, pillW } = formatPowerDropCanvasLabel(drop, cStatus);
            const { fill: dFill, stroke: dStroke } = powerDropColors(cStatus);
            return svg`
              <g
                class="stage-node ${p.draggingId === drop.id ? 'dragging' : ''}"
                tabindex="0"
                role="button"
                aria-label="${dropText} venue power drop${p.canEdit ? ' — press Enter to select or arrow keys to move' : ''}"
                @pointerdown=${(e: PointerEvent) => p.onPointerDown(e, 'power_drop', drop.id, drop.xFt, drop.yFt)}
                @pointermove=${(e: PointerEvent) => p.onPointerMove(e)}
                @pointerup=${() => p.onPointerEnd()}
                @lostpointercapture=${() => p.onPointerEnd()}
                @keydown=${(e: KeyboardEvent) => p.onKeydown(e, 'power_drop', drop.id, drop.xFt, drop.yFt)}
                @click=${(e: MouseEvent) => e.stopPropagation()}
              >
                <polygon points="${cx},${cy - 12} ${cx + 12},${cy} ${cx},${cy + 12} ${cx - 12},${cy}" fill=${dFill} stroke=${isSel ? 'light-dark(#2563eb, #60a5fa)' : dStroke} stroke-width=${isSel ? 3 : 2} />
                <text x=${cx} y=${cy + 4} text-anchor="middle" font-size="11" font-weight="700" fill=${dStroke}>⚡</text>
                <rect x=${cx - pillW / 2} y=${cy + 14} width=${pillW} height="15" rx="3.5" fill="light-dark(#ffffff, #0b1220)" stroke=${dStroke} stroke-width="0.8" />
                <text x=${cx} y=${cy + 24.5} text-anchor="middle" font-size="9" font-weight="700" fill=${dStroke}>${dropText}</text>
              </g>
            `;
          })
        : ''
    }
    ${
      p.showStage
        ? p.visibleNodes.map((node) => {
            const cx = sx(node.xFt);
            const cy = sy(node.yFt);
            const nw = Math.max(30, node.widthFt * p.scale, node.label.length * 6.6 + 18);
            const nh = Math.max(22, node.depthFt * p.scale);
            const col = nodeColors(node.kind);
            const isSel = p.selection?.kind === 'node' && p.selection.id === node.id;
            const dash = node.origin === 'inherited_base' ? '4 2' : '';
            return svg`
              <g
                class="stage-node ${p.draggingId === node.id ? 'dragging' : ''}"
                transform="translate(${cx},${cy}) rotate(${node.rotationDeg})"
                tabindex="0"
                role="button"
                aria-label="${node.label} (${humanNodeKind(node.kind)})${p.canEdit ? ' — press Enter to select or arrow keys to nudge' : ''}"
                @pointerdown=${(e: PointerEvent) => p.onPointerDown(e, 'node', node.id, node.xFt, node.yFt)}
                @pointermove=${(e: PointerEvent) => p.onPointerMove(e)}
                @pointerup=${() => p.onPointerEnd()}
                @lostpointercapture=${() => p.onPointerEnd()}
                @keydown=${(e: KeyboardEvent) => p.onKeydown(e, 'node', node.id, node.xFt, node.yFt)}
                @click=${(e: MouseEvent) => e.stopPropagation()}
              >
                ${
                  node.kind === 'input'
                    ? svg`<circle cx="0" cy="0" r=${Math.round(Math.min(nw, nh) / 2)} fill=${node.color || col.fill} stroke=${isSel ? '#2563eb' : col.stroke} stroke-width=${isSel ? 3 : 2} stroke-dasharray=${dash} />`
                    : svg`<rect x=${-nw / 2} y=${-nh / 2} width=${nw} height=${nh} rx="6" fill=${node.color || col.fill} stroke=${isSel ? '#2563eb' : col.stroke} stroke-width=${isSel ? 3 : 2} stroke-dasharray=${dash} />`
                }
                <text x="0" y="3.5" text-anchor="middle" font-size="10" font-weight="700" fill="light-dark(#0f172a, #f8fafc)">${node.label}</text>
                ${
                  node.elevationFt > 0
                    ? svg`<text x="0" y=${nh / 2 + 11} text-anchor="middle" font-size="9" fill="light-dark(#475569, #cbd5e1)" stroke="light-dark(#ffffff, #0b1220)" stroke-width="3" paint-order="stroke">↑${node.elevationFt}ft</text>`
                    : ''
                }
              </g>
            `;
          })
        : ''
    }
  `;
}

/** Render the off-stage perimeter (wings/backstage/FOH), stage boundary, and optional venue floorplan underlay. */
export function renderStageBackgroundSvg(p: {
  readonly plot: EffectiveStagePlot['plot'];
  readonly pad: number;
  readonly scale: number;
  readonly showUnderlay: boolean;
  readonly underlayUrl: string;
  readonly sx: (ft: number) => number;
  readonly sy: (ft: number) => number;
}): TemplateResult {
  const { plot, pad, scale, showUnderlay, underlayUrl, sx, sy } = p;
  const leftW = plot.leftWingFt ?? 0;
  const rightW = plot.rightWingFt ?? 0;
  const backD = plot.backstageDepthFt ?? 0;
  const totalW = leftW + plot.widthFt + rightW;
  const totalD = backD + plot.depthFt + plot.fohDepthFt;
  const hasMargins = leftW > 0 || rightW > 0 || backD > 0 || plot.fohDepthFt > 0;
  return svg`
    ${
      hasMargins
        ? svg`
          <rect
            x=${pad}
            y=${pad}
            width=${totalW * scale}
            height=${totalD * scale}
            fill="light-dark(#f8fafc, #0f172a)"
            stroke="light-dark(#cbd5e1, #334155)"
            stroke-width="1.5"
            stroke-dasharray="6 4"
            rx="4"
          />
        `
        : ''
    }
    <rect
      x=${sx(0)}
      y=${sy(0)}
      width=${plot.widthFt * scale}
      height=${plot.depthFt * scale}
      fill="light-dark(#ffffff, #0b1220)"
      stroke="light-dark(#0f172a, #64748b)"
      stroke-width="2"
      rx="4"
    />
    ${
      backD > 0
        ? svg`<text x=${sx(plot.widthFt / 2)} y=${pad + 14} text-anchor="middle" font-size="10" font-weight="600" fill="light-dark(#64748b, #94a3b8)">BACKSTAGE (${formatStageDistance(backD, plot.displayUnit)})</text>`
        : ''
    }
    ${
      leftW > 0
        ? svg`<text x=${pad + (leftW * scale) / 2} y=${sy(plot.depthFt / 2)} text-anchor="middle" font-size="10" font-weight="600" fill="light-dark(#64748b, #94a3b8)">WING L</text>`
        : ''
    }
    ${
      rightW > 0
        ? svg`<text x=${sx(plot.widthFt) + (rightW * scale) / 2} y=${sy(plot.depthFt / 2)} text-anchor="middle" font-size="10" font-weight="600" fill="light-dark(#64748b, #94a3b8)">WING R</text>`
        : ''
    }
    ${
      plot.fohDepthFt > 0
        ? svg`
          <text
            x=${sx(plot.widthFt / 2)}
            y=${sy(plot.depthFt) + 16}
            text-anchor="middle"
            font-size="11"
            font-weight="600"
            fill="light-dark(#64748b, #94a3b8)"
          >
            AUDIENCE / FOH (${formatStageDistance(plot.fohDepthFt, plot.displayUnit)})
          </text>
        `
        : ''
    }
    ${
      showUnderlay && underlayUrl && plot.underlayConfig
        ? svg`
          <image
            href=${underlayUrl}
            x=${sx(plot.underlayConfig.offsetXFt)}
            y=${sy(plot.underlayConfig.offsetYFt)}
            width=${plot.underlayConfig.widthFt * scale}
            height=${plot.underlayConfig.heightFt * scale}
            opacity=${plot.underlayConfig.opacity}
            preserveAspectRatio="none"
          />
        `
        : ''
    }
  `;
}
