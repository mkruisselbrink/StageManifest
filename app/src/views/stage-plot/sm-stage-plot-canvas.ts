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
  type PowerCircuitSummary,
  type StageCableRunStartEndpoint,
  type StagePlotCableRunVerification,
  type StagePointFt,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement, svg } from 'lit';
import {
  buildOccupiedLabelBoxes,
  formatPowerDropCanvasLabel,
  humanNodeKind,
  nodeColors,
  powerDropColors,
  renderCanvasBanners,
  renderCanvasLegend,
  renderStageOrientationLabels,
} from './sm-stage-plot-canvas-nodes.js';
import {
  renderCanvasCableRunLabels,
  renderCanvasCableRunStrokes,
} from './sm-stage-plot-canvas-runs.js';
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

/** Interactive SVG stage canvas (`<sm-stage-plot-canvas>`). */
export class SmStagePlotCanvas extends LitElement {
  public static override styles = [baseControlStyles, stagePlotStyles];

  public static override properties = {
    effective: { attribute: false },
    runVerifications: { attribute: false },
    circuits: { attribute: false },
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
  public circuits: readonly PowerCircuitSummary[] = [];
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
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (this.routeMode && kind === 'node') {
        this.emitCompleteRoute(id);
      } else {
        this.emitSelect({ kind, id });
      }
      return;
    }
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

    const occupiedBoxes = buildOccupiedLabelBoxes(visibleNodes, visibleDrops, {
      showStage: this.showStage,
      showPower: this.showPower,
      scale: this.scale,
      sx,
      sy,
    });
    const circuitByDropId = new Map(this.circuits.map((c) => [c.powerDropId, c]));

    const runProps = {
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
      occupiedBoxes,
      onSelectRun: (runId: string) => this.emitSelect({ kind: 'run', id: runId }),
      onStartTapRoute: (runId: string, tapIndex: number, label: string) => {
        this.dispatchEvent(
          new CustomEvent('sm-start-tap-route', {
            detail: { runId, tapIndex, label },
            bubbles: true,
            composed: true,
          }),
        );
      },
    };
    const svgStyle =
      this.zoom === 1
        ? `width:100%;max-width:${wPx}px;height:auto;max-height:660px`
        : `width:${Math.round(wPx * this.zoom)}px;height:${Math.round(hPx * this.zoom)}px`;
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
        ${renderCanvasBanners({
          routeMode: this.routeMode,
          calibrating: this.calibrating,
          hasCalibP1: Boolean(this.calibP1),
          onCancelRoute: () =>
            this.dispatchEvent(
              new CustomEvent('sm-cancel-route', { bubbles: true, composed: true }),
            ),
          onCancelCalibrate: () => {
            this.calibP1 = null;
            this.dispatchEvent(
              new CustomEvent('sm-cancel-calibrate', { bubbles: true, composed: true }),
            );
          },
        })}

        <div
          class="svg-viewport"
          @keydown=${(e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            this.emitSelect(null);
            if (this.routeMode) {
              this.dispatchEvent(
                new CustomEvent('sm-cancel-route', { bubbles: true, composed: true }),
              );
            }
            if (this.calibrating) {
              this.calibP1 = null;
              this.dispatchEvent(
                new CustomEvent('sm-cancel-calibrate', { bubbles: true, composed: true }),
              );
            }
          }}
        >
          <svg
            viewBox="0 0 ${wPx} ${hPx}"
            style=${svgStyle}
            role="group"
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
            ${renderStageOrientationLabels({
              widthFt: eff.plot.widthFt,
              depthFt: eff.plot.depthFt,
              displayUnit: eff.plot.displayUnit,
              pad: this.pad,
              sx,
              sy,
            })}
            ${renderCanvasCableRunStrokes(runProps)}
            ${
              this.showPower
                ? visibleDrops.map((drop) => {
                    const cx = sx(drop.xFt);
                    const cy = sy(drop.yFt);
                    const isSel =
                      this.selection?.kind === 'power_drop' && this.selection.id === drop.id;
                    const cStatus = circuitByDropId.get(drop.id)?.status ?? 'ok';
                    const { label: dropText, pillW } = formatPowerDropCanvasLabel(drop, cStatus);
                    const { fill: dFill, stroke: dStroke } = powerDropColors(cStatus);
                    return svg`
                    <g
                      class="stage-node ${this.draggingId === drop.id ? 'dragging' : ''}"
                      tabindex="0"
                      role="button"
                      aria-label="${dropText} venue power drop${this.canEdit ? ' — press Enter to select or arrow keys to move' : ''}"
                      @pointerdown=${(e: PointerEvent) =>
                        this.handlePointerDownItem(e, 'power_drop', drop.id, drop.xFt, drop.yFt)}
                      @pointermove=${(e: PointerEvent) => this.handlePointerMoveItem(e)}
                      @pointerup=${() => this.handlePointerEnd()}
                      @lostpointercapture=${() => this.handlePointerEnd()}
                      @keydown=${(e: KeyboardEvent) =>
                        this.handleItemKeydown(e, 'power_drop', drop.id, drop.xFt, drop.yFt)}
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
              this.showStage
                ? visibleNodes.map((node) => {
                    const cx = sx(node.xFt);
                    const cy = sy(node.yFt);
                    const nw = Math.max(
                      30,
                      node.widthFt * this.scale,
                      node.label.length * 6.6 + 18,
                    );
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
                      aria-label="${node.label} (${humanNodeKind(node.kind)})${this.canEdit ? ' — press Enter to select or arrow keys to nudge' : ''}"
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
                          ? svg`<text x="0" y=${nh / 2 + 11} text-anchor="middle" font-size="9" fill="light-dark(#475569, #cbd5e1)" stroke="light-dark(#ffffff, #0b1220)" stroke-width="3" paint-order="stroke">↑${node.elevationFt}ft</text>`
                          : ''
                      }
                    </g>
                  `;
                  })
                : ''
            }
            ${renderCanvasCableRunLabels(runProps)}
          </svg>
        </div>
        ${renderCanvasLegend()}
      </div>
    `;
  }
}

if (!customElements.get('sm-stage-plot-canvas')) {
  customElements.define('sm-stage-plot-canvas', SmStagePlotCanvas);
}
