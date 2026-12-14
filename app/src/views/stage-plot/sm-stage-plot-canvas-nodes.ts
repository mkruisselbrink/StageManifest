// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Helper color & human-readable label utilities for `<sm-stage-plot-canvas>`. */

import {
  formatStageDistance,
  type StagePlotDisplayUnit,
  type StagePlotNodeKind,
} from '@stagemanifest/core';
import { html, svg, type SVGTemplateResult, type TemplateResult } from 'lit';
import type { StagePlotRouteMode } from './sm-stage-plot-canvas.js';

/** Renders UPSTAGE / STAGE LEFT / STAGE RIGHT orientation text on the SVG canvas. */
export function renderStageOrientationLabels(p: {
  readonly widthFt: number;
  readonly depthFt: number;
  readonly displayUnit: StagePlotDisplayUnit;
  readonly pad: number;
  readonly sx: (xFt: number) => number;
  readonly sy: (yFt: number) => number;
}): SVGTemplateResult {
  return svg`
    <text x=${p.sx(p.widthFt / 2)} y=${p.pad - 12} text-anchor="middle" font-size="11" font-weight="700" fill="light-dark(#334155, #cbd5e1)">
      UPSTAGE — ${formatStageDistance(p.widthFt, p.displayUnit)} × ${formatStageDistance(p.depthFt, p.displayUnit)}
    </text>
    <text x=${p.pad + 8} y=${p.sy(p.depthFt) - 8} font-size="10" font-weight="600" fill="light-dark(#64748b, #94a3b8)">STAGE LEFT</text>
    <text x=${p.sx(p.widthFt) - 8} y=${p.sy(p.depthFt) - 8} text-anchor="end" font-size="10" font-weight="600" fill="light-dark(#64748b, #94a3b8)">STAGE RIGHT</text>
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
                <strong>${p.routeMode.label}</strong> — click a destination stage node.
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
        Drag nodes or use arrow keys · Esc to deselect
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
      return { fill: 'light-dark(#fef3c7, #451a03)', stroke: 'light-dark(#d97706, #fbbf24)' };
    case 'power_distro':
      return { fill: 'light-dark(#fef2f2, #450a0a)', stroke: 'light-dark(#dc2626, #f87171)' };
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
