// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency interactive `<svg>` Stage Plot canvas (`<sm-stage-plot-canvas>`).
 * Supports pointer-capture drag-and-drop with snap-to-grid, keyboard arrow-key nudging,
 * click-to-route signal & AC power polylines, clickable multi-tap stringer taps,
 * and 2-point venue floorplan underlay calibration.
 */

import {
  computeStageNodeLabelLayouts,
  filterStagePlotForMode,
  findNearestSegmentIndex,
  type EffectiveStagePlot,
  type PowerCircuitSummary,
  type StageCableRunStartEndpoint,
  type StagePlotCableLabelMode,
  type StagePlotCableRunVerification,
  type StagePlotViewMode,
  type StagePointFt,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { emitSmEvent } from '../../../lib/events.js';
import {
  buildStageGridSvg,
  renderCanvasBanners,
  renderCanvasLegend,
  renderStageBackgroundSvg,
  renderStageOrientationLabels,
} from './stage-plot-canvas-bg.js';
import {
  renderRouteAndCalibOverlay,
  renderStageNodesAndDropsSvg,
} from './stage-plot-canvas-nodes.js';
import {
  renderCanvasCableRunLabels,
  renderCanvasCableRunStrokes,
} from './stage-plot-canvas-runs.js';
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

/**
 * Interactive SVG stage canvas (`<sm-stage-plot-canvas>`).
 *
 * @fires sm-zoom-change
 * @fires sm-select
 * @fires sm-move-item
 * @fires sm-insert-waypoint
 * @fires sm-move-waypoint
 * @fires sm-remove-waypoint
 * @fires sm-complete-route
 * @fires sm-cancel-route
 * @fires sm-cancel-calibrate
 * @fires sm-start-tap-route
 * @fires sm-calibrate-points
 */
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
    viewMode: { type: String },
    cableLabelMode: { type: String },
    mixerDeviceIds: { attribute: false },
    showUnderlay: { type: Boolean },
    snapToGrid: { type: Boolean },
    zoom: { type: Number },
    underlayUrl: { type: String },
    calibrating: { type: Boolean },
    calibP1: { state: true },
    draggingId: { state: true },
    routeWaypoints: { state: true },
    routeCursor: { state: true },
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
  public viewMode: StagePlotViewMode = 'combined';
  public cableLabelMode: StagePlotCableLabelMode = 'compact';
  public mixerDeviceIds: ReadonlySet<string> = new Set();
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
  private draggingWaypoint: { runId: string; index: number } | null = null;
  private routeWaypoints: StagePointFt[] = [];
  private routeCursor: StagePointFt | null = null;
  private lastRunClick: { id: string; at: number } = { id: '', at: 0 };
  private suppressNextSvgClick = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('routeMode') && !this.routeMode) {
      this.routeWaypoints = [];
      this.routeCursor = null;
    }
  }

  private readonly scale = 24;
  private readonly pad = 36;

  private clientToStageFt(clientX: number, clientY: number): StagePointFt | null {
    const svgEl = this.renderRoot.querySelector('svg');
    if (!svgEl || !this.effective) return null;
    const rect = svgEl.getBoundingClientRect();
    const p = this.effective.plot;
    const leftW = p.leftWingFt ?? 0;
    const backD = p.backstageDepthFt ?? 0;
    const totalW = (leftW + p.widthFt + (p.rightWingFt ?? 0)) * this.scale + this.pad * 2;
    const totalH = (backD + p.depthFt + p.fohDepthFt) * this.scale + this.pad * 2;
    return {
      xFt: (((clientX - rect.left) / rect.width) * totalW - this.pad) / this.scale - leftW,
      yFt: (((clientY - rect.top) / rect.height) * totalH - this.pad) / this.scale - backD,
    };
  }

  private clampAndSnap(xFt: number, yFt: number): StagePointFt {
    const p = this.effective!.plot;
    const grid = this.snapToGrid && p.gridSizeFt > 0 ? p.gridSizeFt / 2 : 0.1;
    const sx = Math.round(xFt / grid) * grid;
    const sy = Math.round(yFt / grid) * grid;
    const minX = -(p.leftWingFt ?? 0) + 0.5;
    const maxX = p.widthFt + (p.rightWingFt ?? 0) - 0.5;
    const minY = -(p.backstageDepthFt ?? 0) + 0.5;
    const maxY = p.depthFt + p.fohDepthFt - 0.5;
    return {
      xFt: Math.round(Math.max(minX, Math.min(maxX, sx)) * 10) / 10,
      yFt: Math.round(Math.max(minY, Math.min(maxY, sy)) * 10) / 10,
    };
  }

  private emitSelect(sel: StagePlotSelection): void {
    emitSmEvent(this, 'sm-select', sel);
  }

  private emitMove(kind: 'node' | 'power_drop', id: string, xFt: number, yFt: number): void {
    emitSmEvent(this, 'sm-move-item', { kind, id, xFt, yFt });
  }

  private emitCompleteRoute(targetKind: 'node' | 'power_drop', targetId: string): void {
    const waypoints = [...this.routeWaypoints];
    this.routeWaypoints = [];
    this.routeCursor = null;
    emitSmEvent(this, 'sm-complete-route', { targetKind, targetId, waypoints });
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

    if (
      this.routeMode &&
      (kind === 'node' || (kind === 'power_drop' && this.routeMode.kind === 'power'))
    ) {
      this.emitCompleteRoute(kind, id);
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
    this.suppressNextSvgClick = true;
    this.renderRoot.querySelector('svg')?.setPointerCapture(e.pointerId);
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
    this.draggingWaypoint = null;
    if (this.suppressNextSvgClick) {
      setTimeout(() => {
        this.suppressNextSvgClick = false;
      }, 0);
    }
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
      if (
        this.routeMode &&
        (kind === 'node' || (kind === 'power_drop' && this.routeMode.kind === 'power'))
      ) {
        this.emitCompleteRoute(kind, id);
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
    if (this.suppressNextSvgClick) {
      this.suppressNextSvgClick = false;
      return;
    }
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
        emitSmEvent(this, 'sm-calibrate-points', { p1Norm: p1, p2Norm: { x: nx, y: ny } });
      }
      return;
    }
    if (this.routeMode) {
      const pt = this.clientToStageFt(e.clientX, e.clientY);
      if (pt) this.routeWaypoints = [...this.routeWaypoints, this.clampAndSnap(pt.xFt, pt.yFt)];
      return;
    }
    this.emitSelect(null);
  }

  protected override render() {
    const eff = this.effective;
    if (!eff) return html``;

    const leftW = eff.plot.leftWingFt ?? 0;
    const rightW = eff.plot.rightWingFt ?? 0;
    const backD = eff.plot.backstageDepthFt ?? 0;
    const totalWidthFt = leftW + eff.plot.widthFt + rightW;
    const totalDepthFt = backD + eff.plot.depthFt + eff.plot.fohDepthFt;
    const wPx = Math.round(totalWidthFt * this.scale + this.pad * 2);
    const hPx = Math.round(totalDepthFt * this.scale + this.pad * 2);
    const sx = (xFt: number) => this.pad + (xFt + leftW) * this.scale;
    const sy = (yFt: number) => this.pad + (yFt + backD) * this.scale;

    const filtered = filterStagePlotForMode(eff, this.viewMode);
    const keepOrigin = <T extends { readonly origin: string }>(arr: readonly T[]) =>
      this.showBase ? arr : arr.filter((item) => item.origin !== 'inherited_base');
    const visibleNodes = keepOrigin(filtered.visibleNodes);
    const visibleDrops = keepOrigin(filtered.visibleDrops);
    const visibleRuns = keepOrigin(filtered.visibleRuns);

    const nodesById = new Map(eff.nodes.map((n) => [n.id, n]));
    const dropsById = new Map(eff.powerDrops.map((d) => [d.id, d]));
    const verByRunId = new Map(this.runVerifications.map((v) => [v.runId, v]));
    const tapPosByKey = new Map<string, StagePointFt>();
    for (const v of this.runVerifications) {
      for (const tap of v.taps) {
        tapPosByKey.set(`${tap.runId}:${tap.tapIndex}`, { xFt: tap.xFt, yFt: tap.yFt });
      }
    }

    const { nodeLabels, occupied: occupiedBoxes } = computeStageNodeLabelLayouts({
      visibleNodes: this.showStage ? visibleNodes : [],
      visibleDrops,
      unlabeledNodeIds: filtered.unlabeledNodeIds,
      unlabeledDropIds: filtered.unlabeledDropIds,
      scale: this.scale,
      sx,
      sy,
      stageWidthFt: eff.plot.widthFt,
      stageDepthFt: eff.plot.depthFt,
      fohDepthFt: eff.plot.fohDepthFt,
      backDepthFt: backD,
      canvasWidthPx: wPx,
      canvasHeightPx: hPx,
    });
    const circuitByDropId = new Map(this.circuits.map((c) => [c.powerDropId, c]));

    const runProps = {
      data: {
        runs: visibleRuns,
        nodesById,
        dropsById,
        tapPosByKey,
        verByRunId,
        occupiedBoxes,
      },
      view: {
        selection: this.selection,
        showSignal: this.showSignal && this.viewMode !== 'power_only',
        showPower:
          this.showPower && this.viewMode !== 'stage_setup' && this.viewMode !== 'signal_backbone',
        canEdit: this.canEdit,
        cableLabelMode: this.cableLabelMode,
      },
      sx,
      sy,
      actions: {
        onSelectRun: (runId: string, e?: MouseEvent, polyPts?: readonly StagePointFt[]) => {
          const now = Date.now();
          const isDbl =
            this.canEdit &&
            e &&
            polyPts &&
            this.lastRunClick.id === runId &&
            now - this.lastRunClick.at < 450;
          this.lastRunClick = { id: runId, at: isDbl ? 0 : now };
          if (isDbl) {
            const raw = this.clientToStageFt(e.clientX, e.clientY);
            if (raw) {
              const pt = this.clampAndSnap(raw.xFt, raw.yFt);
              const index = findNearestSegmentIndex(polyPts, pt);
              this.emitSelect({ kind: 'run', id: runId });
              emitSmEvent(this, 'sm-insert-waypoint', { runId, pt, index });
              return;
            }
          }
          this.emitSelect({ kind: 'run', id: runId });
        },
        onStartTapRoute: (runId: string, tapIndex: number, label: string) =>
          emitSmEvent(this, 'sm-start-tap-route', { runId, tapIndex, label }),
        onPointerDownWaypoint: (e: PointerEvent, runId: string, index: number) => {
          if (e.button !== 0) return;
          this.draggingWaypoint = { runId, index };
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
        },
        onPointerEndWaypoint: () => this.handlePointerEnd(),
        onRemoveWaypoint: (runId: string, index: number) =>
          emitSmEvent(this, 'sm-remove-waypoint', { runId, index }),
      },
    };
    const svgStyle =
      this.zoom === 1
        ? `width:100%;max-width:${wPx}px;height:auto;max-height:660px`
        : `width:${Math.round(wPx * this.zoom)}px;height:${Math.round(hPx * this.zoom)}px`;
    const gridLines = buildStageGridSvg({
      minXFt: -leftW,
      maxXFt: eff.plot.widthFt + rightW,
      minYFt: -backD,
      maxYFt: eff.plot.depthFt + eff.plot.fohDepthFt,
      gridSizeFt: eff.plot.gridSizeFt,
      sx,
      sy,
    });

    return html`
      <div class="canvas-shell">
        ${renderCanvasBanners({
          routeMode: this.routeMode,
          calibrating: this.calibrating,
          hasCalibP1: Boolean(this.calibP1),
          onCancelRoute: () => emitSmEvent(this, 'sm-cancel-route'),
          onCancelCalibrate: () => {
            this.calibP1 = null;
            emitSmEvent(this, 'sm-cancel-calibrate');
          },
        })}

        <div
          class="svg-viewport"
          @keydown=${(e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            this.emitSelect(null);
            if (this.routeMode) emitSmEvent(this, 'sm-cancel-route');
            if (this.calibrating) {
              this.calibP1 = null;
              emitSmEvent(this, 'sm-cancel-calibrate');
            }
          }}
        >
          <svg
            viewBox="0 0 ${wPx} ${hPx}"
            style=${svgStyle}
            role="group"
            aria-label="Interactive 2D Stage Plot Canvas"
            @click=${(e: MouseEvent) => this.handleSvgClick(e)}
            @wheel=${(e: WheelEvent) => {
              if (!e.ctrlKey && !e.metaKey) return;
              e.preventDefault();
              const next = Math.max(
                0.6,
                Math.min(2, Math.round((this.zoom + (e.deltaY < 0 ? 0.1 : -0.1)) * 100) / 100),
              );
              emitSmEvent(this, 'sm-zoom-change', next);
            }}
            @pointermove=${(e: PointerEvent) => {
              if (this.draggingId && this.dragKind) {
                this.handlePointerMoveItem(e);
                return;
              }
              const pt =
                this.draggingWaypoint || this.routeMode
                  ? this.clientToStageFt(e.clientX, e.clientY)
                  : null;
              if (!pt) return;
              const snapped = this.clampAndSnap(pt.xFt, pt.yFt);
              if (this.draggingWaypoint) {
                emitSmEvent(this, 'sm-move-waypoint', { ...this.draggingWaypoint, pt: snapped });
              } else {
                this.routeCursor = snapped;
              }
            }}
            @pointerup=${() => this.handlePointerEnd()}
            @lostpointercapture=${() => this.handlePointerEnd()}
          >
            ${renderStageBackgroundSvg({
              plot: eff.plot,
              pad: this.pad,
              scale: this.scale,
              showUnderlay: this.showUnderlay,
              underlayUrl: this.underlayUrl,
              sx,
              sy,
            })}
            ${gridLines}
            ${renderStageOrientationLabels({
              widthFt: eff.plot.widthFt,
              depthFt: eff.plot.depthFt,
              displayUnit: eff.plot.displayUnit,
              sx,
              sy,
            })}
            ${renderCanvasCableRunStrokes({
              ...runProps,
              view: { ...runProps.view, filterMode: 'unselected' },
            })}
            ${renderStageNodesAndDropsSvg({
              showPower: this.showPower,
              showStage: this.showStage,
              visibleDrops,
              visibleNodes,
              nodeLabels,
              unlabeledNodeIds: filtered.unlabeledNodeIds,
              unlabeledDropIds: filtered.unlabeledDropIds,
              mixerDeviceIds: this.mixerDeviceIds,
              circuitByDropId,
              selection: this.selection,
              draggingId: this.draggingId,
              canEdit: this.canEdit,
              scale: this.scale,
              sx,
              sy,
              onPointerDown: (e, kind, id, xFt, yFt) =>
                this.handlePointerDownItem(e, kind, id, xFt, yFt),
              onPointerMove: (e) => this.handlePointerMoveItem(e),
              onPointerEnd: () => this.handlePointerEnd(),
              onKeydown: (e, kind, id, xFt, yFt) => this.handleItemKeydown(e, kind, id, xFt, yFt),
            })}
            ${renderCanvasCableRunStrokes({
              ...runProps,
              view: { ...runProps.view, filterMode: 'selected' },
            })}
            ${renderCanvasCableRunLabels(runProps)}
            ${renderCanvasCableRunStrokes({
              ...runProps,
              view: { ...runProps.view, filterMode: 'selected_handles' },
            })}
            ${renderRouteAndCalibOverlay({
              effective: eff,
              routeMode: this.routeMode,
              routeWaypoints: this.routeWaypoints,
              routeCursor: this.routeCursor,
              nodesById,
              dropsById,
              tapPosByKey,
              calibrating: this.calibrating,
              calibP1: this.calibP1,
              sx,
              sy,
            })}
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
