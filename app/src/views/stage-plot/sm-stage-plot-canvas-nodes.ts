// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Helper color & human-readable label utilities for `<sm-stage-plot-canvas>`. */

import {
  formatStageDistance,
  type PowerCircuitSummary,
  type StagePlotDisplayUnit,
  type StagePlotNode,
  type StagePlotNodeKind,
  type StagePowerDrop,
  type SvgLabelBox,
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
    <text x=${p.pad + 34} y=${p.sy(p.depthFt) + 16} font-size="10" font-weight="600" fill="light-dark(#64748b, #94a3b8)" stroke="light-dark(#f8fafc, #0f172a)" stroke-width="3" paint-order="stroke">STAGE LEFT</text>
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
