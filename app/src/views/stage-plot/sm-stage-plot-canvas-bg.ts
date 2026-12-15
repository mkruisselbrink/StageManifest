// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure SVG & Lit render helpers for the Stage Plot background perimeter
 * (wings/backstage/FOH), grid lines, orientation labels, mode banners, and legend.
 */

import {
  formatStageDistance,
  type EffectiveStagePlot,
  type StagePlotDisplayUnit,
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
        Click node/drop to inspect or route · Double-click cable to add bend · Esc to deselect
      </span>
    </div>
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
