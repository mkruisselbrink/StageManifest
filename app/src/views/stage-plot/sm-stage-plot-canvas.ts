// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency interactive `<svg>` Stage Plot canvas (`<sm-stage-plot-canvas>`).
 * Supports pointer-capture drag-and-drop with snap-to-grid, keyboard arrow-key nudging,
 * click-to-route signal & AC power polylines, clickable multi-tap stringer taps,
 * and 2-point venue floorplan underlay calibration.
 */

import {
  formatStageDistance,
  type EffectiveStagePlot,
  type StageCableRunStartEndpoint,
  type StagePlotCableRunVerification,
  type StagePlotNodeKind,
  type StagePointFt,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement, svg } from 'lit';
import { renderCanvasCableRuns } from './sm-stage-plot-canvas-runs.js';
import { stagePlotStyles } from './sm-stage-plot.css.js';

export type StagePlotSelection =
  | { readonly kind: 'node'; readonly id: string }
  | { readonly kind: 'power_drop'; readonly id: string }
  | { readonly kind: 'run'; readonly id: string }
  | null;

export interface StagePlotRouteMode {
  readonly kind: 'signal' | 'power';
  readonly from: StageCableRunStartEndpoint;
  readonly label: string;
}

function nodeColors(kind: StagePlotNodeKind): { fill: string; stroke: string } {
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

/** Interactive SVG stage canvas (`<sm-stage-plot-canvas>`). */
export class SmStagePlotCanvas extends LitElement {
  public static override styles = [baseControlStyles, stagePlotStyles];

  public static override properties = {
    effective: { attribute: false },
    runVerifications: { attribute: false },
    selection: { attribute: false },
    routeMode: { attribute: false },
    canEdit: { type: Boolean },
    showStage: { type: Boolean },
    showSignal: { type: Boolean },
    showPower: { type: Boolean },
    showBase: { type: Boolean },
    showUnderlay: { type: Boolean },
    snapToGrid: { type: Boolean },
    zoom: { type: Number },
    underlayUrl: { type: String },
    calibrating: { type: Boolean },
    calibP1: { state: true },
    draggingId: { state: true },
  };

  public effective: EffectiveStagePlot | null = null;
  public runVerifications: readonly StagePlotCableRunVerification[] = [];
  public selection: StagePlotSelection = null;
  public routeMode: StagePlotRouteMode | null = null;
  public canEdit = false;
  public showStage = true;
  public showSignal = true;
  public showPower = true;
  public showBase = true;
  public showUnderlay = true;
  public snapToGrid = true;
  public zoom = 1;
  public underlayUrl = '';
  public calibrating = false;

  private calibP1: { x: number; y: number } | null = null;
  private draggingId: string | null = null;
  private dragKind: 'node' | 'power_drop' | null = null;
  private dragStartPt = { xFt: 0, yFt: 0 };
  private dragItemOrig = { xFt: 0, yFt: 0 };

  private readonly scale = 24;
  private readonly pad = 36;

  private clientToStageFt(clientX: number, clientY: number): StagePointFt | null {
    const svgEl = this.renderRoot.querySelector('svg');
    if (!svgEl) return null;
    const rect = svgEl.getBoundingClientRect();
    const eff = this.effective;
    if (!eff) return null;
    const totalW = eff.plot.widthFt * this.scale + this.pad * 2;
    const totalH = (eff.plot.depthFt + eff.plot.fohDepthFt) * this.scale + this.pad * 2;
    const pxX = ((clientX - rect.left) / rect.width) * totalW;
    const pxY = ((clientY - rect.top) / rect.height) * totalH;
    return {
      xFt: (pxX - this.pad) / this.scale,
      yFt: (pxY - this.pad) / this.scale,
    };
  }

  private clampAndSnap(xFt: number, yFt: number): StagePointFt {
    const eff = this.effective!;
    const grid = this.snapToGrid && eff.plot.gridSizeFt > 0 ? eff.plot.gridSizeFt / 2 : 0.1;
    const sx = Math.round(xFt / grid) * grid;
    const sy = Math.round(yFt / grid) * grid;
    return {
      xFt: Math.round(Math.max(0.5, Math.min(eff.plot.widthFt - 0.5, sx)) * 10) / 10,
      yFt:
        Math.round(Math.max(0.5, Math.min(eff.plot.depthFt + eff.plot.fohDepthFt - 0.5, sy)) * 10) /
        10,
    };
  }

  private emitSelect(sel: StagePlotSelection): void {
    this.dispatchEvent(
      new CustomEvent('sm-select', { detail: sel, bubbles: true, composed: true }),
    );
  }

  private emitMove(kind: 'node' | 'power_drop', id: string, xFt: number, yFt: number): void {
    this.dispatchEvent(
      new CustomEvent('sm-move-item', {
        detail: { kind, id, xFt, yFt },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitCompleteRoute(toNodeId: string): void {
    this.dispatchEvent(
      new CustomEvent('sm-complete-route', { detail: { toNodeId }, bubbles: true, composed: true }),
    );
  }

  private handlePointerDownItem(
    e: PointerEvent,
    kind: 'node' | 'power_drop',
    id: string,
    xFt: number,
    yFt: number,
  ): void {
    if (e.button !== 0) return;
    e.stopPropagation();

    if (this.routeMode && kind === 'node') {
      this.emitCompleteRoute(id);
      return;
    }

    this.emitSelect({ kind, id });
    if (!this.canEdit) return;
    const pt = this.clientToStageFt(e.clientX, e.clientY);
    if (!pt) return;
    this.draggingId = id;
    this.dragKind = kind;
    this.dragStartPt = pt;
    this.dragItemOrig = { xFt, yFt };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }

  private handlePointerMoveItem(e: PointerEvent): void {
    if (!this.draggingId || !this.dragKind) return;
    const pt = this.clientToStageFt(e.clientX, e.clientY);
    if (!pt) return;
    const next = this.clampAndSnap(
      this.dragItemOrig.xFt + (pt.xFt - this.dragStartPt.xFt),
      this.dragItemOrig.yFt + (pt.yFt - this.dragStartPt.yFt),
    );
    this.emitMove(this.dragKind, this.draggingId, next.xFt, next.yFt);
  }

  private handlePointerEnd(): void {
    this.draggingId = null;
    this.dragKind = null;
  }

  private handleItemKeydown(
    e: KeyboardEvent,
    kind: 'node' | 'power_drop',
    id: string,
    xFt: number,
    yFt: number,
  ): void {
    if (!this.canEdit) return;
    const step = e.shiftKey ? 2 : 0.5;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;
    e.preventDefault();
    const next = this.clampAndSnap(xFt + dx, yFt + dy);
    this.emitMove(kind, id, next.xFt, next.yFt);
  }

  private handleSvgClick(e: MouseEvent): void {
    if (this.calibrating && this.effective?.plot.underlayConfig) {
      const pt = this.clientToStageFt(e.clientX, e.clientY);
      if (!pt) return;
      const cfg = this.effective.plot.underlayConfig;
      const nx = Math.max(0, Math.min(1, (pt.xFt - cfg.offsetXFt) / Math.max(1, cfg.widthFt)));
      const ny = Math.max(0, Math.min(1, (pt.yFt - cfg.offsetYFt) / Math.max(1, cfg.heightFt)));
      if (!this.calibP1) {
        this.calibP1 = { x: nx, y: ny };
      } else {
        const p1 = this.calibP1;
        this.calibP1 = null;
        this.dispatchEvent(
          new CustomEvent('sm-calibrate-points', {
            detail: { p1Norm: p1, p2Norm: { x: nx, y: ny } },
            bubbles: true,
            composed: true,
          }),
        );
      }
      return;
    }
    this.emitSelect(null);
  }

  protected override render() {
    const eff = this.effective;
    if (!eff) return html``;

    const totalDepthFt = eff.plot.depthFt + eff.plot.fohDepthFt;
    const wPx = Math.round(eff.plot.widthFt * this.scale + this.pad * 2);
    const hPx = Math.round(totalDepthFt * this.scale + this.pad * 2);
    const sx = (xFt: number) => this.pad + xFt * this.scale;
    const sy = (yFt: number) => this.pad + yFt * this.scale;

    const visibleNodes = eff.nodes.filter((n) => this.showBase || n.origin !== 'inherited_base');
    const visibleDrops = eff.powerDrops.filter(
      (d) => this.showBase || d.origin !== 'inherited_base',
    );
    const visibleRuns = eff.cableRuns.filter((r) => this.showBase || r.origin !== 'inherited_base');

    const nodesById = new Map(eff.nodes.map((n) => [n.id, n]));
    const dropsById = new Map(eff.powerDrops.map((d) => [d.id, d]));
    const verByRunId = new Map(this.runVerifications.map((v) => [v.runId, v]));
    const tapPosByKey = new Map<string, StagePointFt>();
    for (const v of this.runVerifications) {
      for (const tap of v.taps) {
        tapPosByKey.set(`${tap.runId}:${tap.tapIndex}`, { xFt: tap.xFt, yFt: tap.yFt });
      }
    }

    const gridLines: unknown[] = [];
    if (eff.plot.gridSizeFt > 0) {
      for (let x = eff.plot.gridSizeFt; x < eff.plot.widthFt; x += eff.plot.gridSizeFt) {
        gridLines.push(
          svg`<line x1=${sx(x)} y1=${this.pad} x2=${sx(x)} y2=${sy(totalDepthFt)} stroke="light-dark(#e2e8f0, #1e293b)" stroke-width="1" />`,
        );
      }
      for (let y = eff.plot.gridSizeFt; y < totalDepthFt; y += eff.plot.gridSizeFt) {
        gridLines.push(
          svg`<line x1=${this.pad} y1=${sy(y)} x2=${sx(eff.plot.widthFt)} y2=${sy(y)} stroke="light-dark(#e2e8f0, #1e293b)" stroke-width="1" />`,
        );
      }
    }

    return html`
      <div class="canvas-shell">
        ${
          this.routeMode
            ? html`
                <div class="mode-banner">
                  <span>
                    Routing
                    <strong>${this.routeMode.kind === 'power' ? 'AC Power' : 'Signal'}</strong> from
                    <strong>${this.routeMode.label}</strong> — click a destination stage node.
                  </span>
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() =>
                      this.dispatchEvent(
                        new CustomEvent('sm-cancel-route', { bubbles: true, composed: true }),
                      )}
                  >
                    Cancel
                  </button>
                </div>
              `
            : ''
        }
        ${
          this.calibrating
            ? html`
                <div class="mode-banner">
                  <span>
                    2-Point Scale Calibration:
                    ${
                      this.calibP1
                        ? 'Click the second reference point on the floorplan.'
                        : 'Click the first reference point on the floorplan.'
                    }
                  </span>
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => {
                      this.calibP1 = null;
                      this.dispatchEvent(
                        new CustomEvent('sm-cancel-calibrate', { bubbles: true, composed: true }),
                      );
                    }}
                  >
                    Cancel
                  </button>
                </div>
              `
            : ''
        }

        <div class="svg-viewport">
          <svg
            viewBox="0 0 ${wPx} ${hPx}"
            width=${Math.round(wPx * this.zoom)}
            height=${Math.round(hPx * this.zoom)}
            role="img"
            aria-label="Interactive 2D Stage Plot Canvas"
            @click=${(e: MouseEvent) => this.handleSvgClick(e)}
          >
            <rect
              x=${this.pad}
              y=${this.pad}
              width=${eff.plot.widthFt * this.scale}
              height=${eff.plot.depthFt * this.scale}
              fill="light-dark(#ffffff, #0b1220)"
              stroke="light-dark(#0f172a, #64748b)"
              stroke-width="2"
              rx="4"
            />
            ${
              eff.plot.fohDepthFt > 0
                ? svg`
                  <rect
                    x=${this.pad}
                    y=${sy(eff.plot.depthFt)}
                    width=${eff.plot.widthFt * this.scale}
                    height=${eff.plot.fohDepthFt * this.scale}
                    fill="light-dark(#f8fafc, #0f172a)"
                    stroke="light-dark(#cbd5e1, #334155)"
                    stroke-width="1.5"
                    stroke-dasharray="6 4"
                  />
                  <text
                    x=${sx(eff.plot.widthFt / 2)}
                    y=${sy(eff.plot.depthFt) + 16}
                    text-anchor="middle"
                    font-size="11"
                    font-weight="600"
                    fill="light-dark(#64748b, #94a3b8)"
                  >
                    AUDIENCE / FOH (${formatStageDistance(eff.plot.fohDepthFt, eff.plot.displayUnit)})
                  </text>
                `
                : ''
            }
            ${
              this.showUnderlay && this.underlayUrl && eff.plot.underlayConfig
                ? svg`
                  <image
                    href=${this.underlayUrl}
                    x=${sx(eff.plot.underlayConfig.offsetXFt)}
                    y=${sy(eff.plot.underlayConfig.offsetYFt)}
                    width=${eff.plot.underlayConfig.widthFt * this.scale}
                    height=${eff.plot.underlayConfig.heightFt * this.scale}
                    opacity=${eff.plot.underlayConfig.opacity}
                    preserveAspectRatio="none"
                  />
                `
                : ''
            }
            ${gridLines}

            <text
              x=${sx(eff.plot.widthFt / 2)}
              y=${this.pad - 12}
              text-anchor="middle"
              font-size="11"
              font-weight="700"
              fill="light-dark(#334155, #cbd5e1)"
            >
              UPSTAGE — ${formatStageDistance(eff.plot.widthFt, eff.plot.displayUnit)} ×
              ${formatStageDistance(eff.plot.depthFt, eff.plot.displayUnit)}
            </text>
            <text
              x=${this.pad + 8}
              y=${sy(eff.plot.depthFt) - 8}
              font-size="10"
              font-weight="600"
              fill="light-dark(#64748b, #94a3b8)"
            >
              STAGE LEFT
            </text>
            <text
              x=${sx(eff.plot.widthFt) - 8}
              y=${sy(eff.plot.depthFt) - 8}
              text-anchor="end"
              font-size="10"
              font-weight="600"
              fill="light-dark(#64748b, #94a3b8)"
            >
              STAGE RIGHT
            </text>

            ${renderCanvasCableRuns({
              runs: visibleRuns,
              nodesById,
              dropsById,
              tapPosByKey,
              verByRunId,
              selection: this.selection,
              showSignal: this.showSignal,
              showPower: this.showPower,
              canEdit: this.canEdit,
              sx,
              sy,
              onSelectRun: (runId) => this.emitSelect({ kind: 'run', id: runId }),
              onStartTapRoute: (runId, tapIndex, label) => {
                this.dispatchEvent(
                  new CustomEvent('sm-start-tap-route', {
                    detail: { runId, tapIndex, label },
                    bubbles: true,
                    composed: true,
                  }),
                );
              },
            })}
            ${
              this.showPower
                ? visibleDrops.map((drop) => {
                    const cx = sx(drop.xFt);
                    const cy = sy(drop.yFt);
                    const isSel =
                      this.selection?.kind === 'power_drop' && this.selection.id === drop.id;
                    return svg`
                    <g
                      class="stage-node ${this.draggingId === drop.id ? 'dragging' : ''}"
                      tabindex="0"
                      role="button"
                      aria-label="${drop.label} venue power drop (${drop.breakerAmps}A)"
                      @pointerdown=${(e: PointerEvent) =>
                        this.handlePointerDownItem(e, 'power_drop', drop.id, drop.xFt, drop.yFt)}
                      @pointermove=${(e: PointerEvent) => this.handlePointerMoveItem(e)}
                      @pointerup=${() => this.handlePointerEnd()}
                      @lostpointercapture=${() => this.handlePointerEnd()}
                      @keydown=${(e: KeyboardEvent) =>
                        this.handleItemKeydown(e, 'power_drop', drop.id, drop.xFt, drop.yFt)}
                      @click=${(e: MouseEvent) => e.stopPropagation()}
                    >
                      <polygon
                        points="${cx},${cy - 12} ${cx + 12},${cy} ${cx},${cy + 12} ${cx - 12},${cy}"
                        fill="light-dark(#fff7ed, #431407)"
                        stroke=${isSel ? '#2563eb' : '#dc2626'}
                        stroke-width=${isSel ? 3 : 2}
                      />
                      <text x=${cx} y=${cy + 4} text-anchor="middle" font-size="11" font-weight="700" fill="#dc2626">⚡</text>
                      <text x=${cx} y=${cy + 24} text-anchor="middle" font-size="9.5" font-weight="700" fill="light-dark(#991b1b, #fca5a5)">
                        ${drop.label} (${drop.breakerAmps}A)
                      </text>
                    </g>
                  `;
                  })
                : ''
            }
            ${
              this.showStage
                ? visibleNodes.map((node) => {
                    const cx = sx(node.xFt);
                    const cy = sy(node.yFt);
                    const nw = Math.max(30, node.widthFt * this.scale);
                    const nh = Math.max(22, node.depthFt * this.scale);
                    const col = nodeColors(node.kind);
                    const isSel = this.selection?.kind === 'node' && this.selection.id === node.id;
                    const dash = node.origin === 'inherited_base' ? '4 2' : '';
                    return svg`
                    <g
                      class="stage-node ${this.draggingId === node.id ? 'dragging' : ''}"
                      transform="translate(${cx},${cy}) rotate(${node.rotationDeg})"
                      tabindex="0"
                      role="button"
                      aria-label="${node.label} (${node.kind}) — use arrow keys to nudge"
                      @pointerdown=${(e: PointerEvent) =>
                        this.handlePointerDownItem(e, 'node', node.id, node.xFt, node.yFt)}
                      @pointermove=${(e: PointerEvent) => this.handlePointerMoveItem(e)}
                      @pointerup=${() => this.handlePointerEnd()}
                      @lostpointercapture=${() => this.handlePointerEnd()}
                      @keydown=${(e: KeyboardEvent) =>
                        this.handleItemKeydown(e, 'node', node.id, node.xFt, node.yFt)}
                      @click=${(e: MouseEvent) => e.stopPropagation()}
                    >
                      ${
                        node.kind === 'input'
                          ? svg`<circle cx="0" cy="0" r=${Math.round(Math.min(nw, nh) / 2)} fill=${node.color || col.fill} stroke=${isSel ? '#2563eb' : col.stroke} stroke-width=${isSel ? 3 : 2} stroke-dasharray=${dash} />`
                          : svg`<rect x=${-nw / 2} y=${-nh / 2} width=${nw} height=${nh} rx="6" fill=${node.color || col.fill} stroke=${isSel ? '#2563eb' : col.stroke} stroke-width=${isSel ? 3 : 2} stroke-dasharray=${dash} />`
                      }
                      <text x="0" y="3.5" text-anchor="middle" font-size="10" font-weight="700" fill="light-dark(#0f172a, #f8fafc)">
                        ${node.label}
                      </text>
                      ${
                        node.elevationFt > 0
                          ? svg`<text x="0" y=${nh / 2 + 11} text-anchor="middle" font-size="8.5" fill="light-dark(#475569, #94a3b8)">↑${node.elevationFt}ft</text>`
                          : ''
                      }
                    </g>
                  `;
                  })
                : ''
            }
          </svg>
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-stage-plot-canvas')) {
  customElements.define('sm-stage-plot-canvas', SmStagePlotCanvas);
}
