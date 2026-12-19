// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Pure SVG render helpers for routed signal/power polylines, top-layer pill labels, and sibling keyboard-accessible stringer taps. */

import {
  buildParallelRunKey,
  formatStageCableLabel,
  formatStageCableRunPillLabel,
  getRunCableCount,
  getSignalRunVisualStyle,
  offsetParallelPolylineFt,
  placeNonOverlappingCableLabel,
  resolveEndpointPosition,
  type StageCableRun,
  type StagePlotCableLabelMode,
  type StagePlotCableRunVerification,
  type StagePlotNode,
  type StagePointFt,
  type StagePowerDrop,
  type SvgLabelBox,
} from '@stagemanifest/core';
import { svg, type SVGTemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import type { StagePlotSelection } from './sm-stage-plot-canvas.js';

/** Cable run geometry, endpoints, and verification lookups for canvas rendering. */
export interface CanvasCableRunData {
  readonly runs: readonly StageCableRun[];
  readonly nodesById: ReadonlyMap<string, StagePlotNode>;
  readonly dropsById: ReadonlyMap<string, StagePowerDrop>;
  readonly tapPosByKey: ReadonlyMap<string, StagePointFt>;
  readonly verByRunId: ReadonlyMap<string, StagePlotCableRunVerification>;
  readonly occupiedBoxes?: readonly SvgLabelBox[];
}

/** Visibility, selection, and label display state for canvas cable run rendering. */
export interface CanvasCableRunView {
  readonly selection: StagePlotSelection;
  readonly showSignal: boolean;
  readonly showPower: boolean;
  readonly canEdit: boolean;
  readonly cableLabelMode?: StagePlotCableLabelMode;
  readonly filterMode?: 'unselected' | 'selected' | 'selected_handles' | 'all';
}

/** Pointer and selection callbacks for canvas cable runs and waypoints. */
export interface CanvasCableRunActions {
  readonly onSelectRun: (runId: string, e?: MouseEvent, polyPts?: readonly StagePointFt[]) => void;
  readonly onStartTapRoute: (runId: string, tapIndex: number, label: string) => void;
  readonly onPointerDownWaypoint?: (e: PointerEvent, runId: string, index: number) => void;
  readonly onPointerEndWaypoint?: () => void;
  readonly onRemoveWaypoint?: (runId: string, index: number) => void;
}

/** Props shared by cable run stroke & label renderers. */
export interface CanvasCableRunsProps {
  readonly data: CanvasCableRunData;
  readonly view: CanvasCableRunView;
  readonly sx: (xFt: number) => number;
  readonly sy: (yFt: number) => number;
  readonly actions: CanvasCableRunActions;
}

function runStrokeColor(
  run: StageCableRun,
  ver: StagePlotCableRunVerification | undefined,
): string {
  const s = getSignalRunVisualStyle(run, ver?.status);
  return `light-dark(${s.strokeLight}, ${s.strokeDark})`;
}

function buildParallelSlotMap(
  runs: readonly StageCableRun[],
  showSignal: boolean,
  showPower: boolean,
): ReadonlyMap<string, { readonly index: number; readonly total: number }> {
  const groups = new Map<string, string[]>();
  for (const run of runs) {
    if (run.kind === 'signal' && !showSignal) continue;
    if (run.kind === 'power' && !showPower) continue;
    if (run.waypoints.length > 0) continue;
    const key = buildParallelRunKey(run);
    const list = groups.get(key) ?? [];
    list.push(run.id);
    groups.set(key, list);
  }
  const map = new Map<string, { index: number; total: number }>();
  for (const ids of groups.values()) {
    ids.forEach((id, index) => map.set(id, { index, total: ids.length }));
  }
  return map;
}

/** Renders routed signal & AC power polyline strokes + sibling keyboard-accessible stringer tap dots. */
export function renderCanvasCableRunStrokes(
  props: CanvasCableRunsProps,
): readonly (SVGTemplateResult | string)[] {
  const {
    data: { runs, nodesById, dropsById, tapPosByKey, verByRunId },
    view: { selection, showSignal, showPower, canEdit, filterMode },
    sx,
    sy,
    actions,
  } = props;
  const { onSelectRun, onStartTapRoute } = actions;

  const elements: (SVGTemplateResult | string)[] = [];
  const parallelSlots = buildParallelSlotMap(runs, showSignal, showPower);

  const mode = filterMode ?? 'all';
  for (const run of runs) {
    if (run.kind === 'signal' && !showSignal) continue;
    if (run.kind === 'power' && !showPower) continue;
    const isSelected = selection?.kind === 'run' && selection.id === run.id;
    if (mode === 'unselected' && isSelected) continue;
    if ((mode === 'selected' || mode === 'selected_handles') && !isSelected) continue;
    const start = resolveEndpointPosition(run.fromEndpoint, nodesById, dropsById, tapPosByKey);
    const end = resolveEndpointPosition(run.toEndpoint, nodesById, dropsById, tapPosByKey);
    if (!start || !end) continue;
    const rawPts: StagePointFt[] = [start, ...run.waypoints, end];
    const slot = parallelSlots.get(run.id);
    const polyPts =
      slot && slot.total > 1 ? offsetParallelPolylineFt(rawPts, slot.index, slot.total) : rawPts;
    const pts = polyPts.map((p) => `${sx(p.xFt)},${sy(p.yFt)}`).join(' ');
    const ver = verByRunId.get(run.id);
    const count = getRunCableCount(run);
    const vis = getSignalRunVisualStyle(run, ver?.status);
    const stroke = `light-dark(${vis.strokeLight}, ${vis.strokeDark})`;
    const lenTag = ver ? ` (${ver.length.roundedUpFt} ft)` : '';
    const kindText = run.kind === 'power' ? 'AC power run' : 'Signal run';
    const baseW =
      count > 1 ? (isSelected ? 5 : 4.2) : isSelected ? vis.baseWidth + 1 : vis.baseWidth;

    if (mode !== 'selected_handles') {
      elements.push(svg`
        <g
          class="stage-interactive sp-cursor-pointer"
          tabindex="0"
          role="button"
          aria-label="${formatStageCableRunPillLabel(run, ver?.length.roundedUpFt) || `${kindText}${lenTag}`}"
          @click=${(e: MouseEvent) => {
            e.stopPropagation();
            onSelectRun(run.id, e, rawPts);
          }}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectRun(run.id);
            }
          }}
        >
          <polyline points=${pts} fill="none" stroke="transparent" stroke-width="14" />
          ${
            isSelected
              ? svg`<polyline points=${pts} fill="none" stroke="light-dark(#2563eb, #60a5fa)" stroke-width=${count > 1 ? 10 : 8} stroke-opacity="0.32" stroke-linecap="round" stroke-linejoin="round" />`
              : ''
          }
          <polyline
            points=${pts}
            fill="none"
            stroke=${stroke}
            stroke-width=${baseW}
            stroke-dasharray=${run.kind === 'power' ? '7 3' : ''}
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          ${
            count > 1
              ? svg`<polyline
                  points=${pts}
                  fill="none"
                  stroke="light-dark(#ffffff, #0f172a)"
                  stroke-width="1.2"
                  stroke-dasharray=${run.kind === 'power' ? '7 3' : ''}
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />`
              : ''
          }
        </g>
      `);
    }

    // Render draggable waypoint handles on top layer (or in 'all' mode)
    if (isSelected && canEdit && (mode === 'selected_handles' || mode === 'all')) {
      run.waypoints.forEach((wp, idx) => {
        elements.push(svg`
          <circle
            class="stage-interactive sp-cursor-grab"
            cx=${sx(wp.xFt)}
            cy=${sy(wp.yFt)}
            r="5.5"
            fill="light-dark(#ffffff, #0f172a)"
            stroke="light-dark(#2563eb, #60a5fa)"
            stroke-width="2"
            tabindex="0"
            role="button"
            aria-label="Waypoint ${idx + 1} — drag to move, Delete or Shift+click to remove"
            @pointerdown=${(e: PointerEvent) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              if (e.shiftKey) {
                actions.onRemoveWaypoint?.(run.id, idx);
              } else {
                actions.onPointerDownWaypoint?.(e, run.id, idx);
              }
            }}
            @lostpointercapture=${() => actions.onPointerEndWaypoint?.()}
            @keydown=${(e: KeyboardEvent) => {
              if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                e.stopPropagation();
                actions.onRemoveWaypoint?.(run.id, idx);
              }
            }}
            @click=${(e: MouseEvent) => e.stopPropagation()}
          />
        `);
      });
    }

    if (mode === 'selected_handles') continue;

    // Render stringer tap buttons as siblings (never nested inside the run button)
    for (const tap of ver?.taps ?? []) {
      elements.push(svg`
        <circle
          class="stage-interactive sp-cursor-crosshair"
          cx=${sx(tap.xFt)}
          cy=${sy(tap.yFt)}
          r="5"
          tabindex="0"
          role="button"
          aria-label="${run.label || 'Stringer'} tap at ${tap.offsetFt} ft (${tap.usedOutlets} of ${tap.outletCount} outlets used)"
          fill="light-dark(#fff7ed, #431407)"
          stroke="light-dark(#ea580c, #fb923c)"
          stroke-width="1.8"
          @click=${(e: MouseEvent) => {
            e.stopPropagation();
            if (!canEdit) return;
            onStartTapRoute(run.id, tap.tapIndex, `${run.label || 'Stringer'} @ ${tap.offsetFt}ft`);
          }}
          @keydown=${(e: KeyboardEvent) => {
            if (!canEdit) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onStartTapRoute(
                run.id,
                tap.tapIndex,
                `${run.label || 'Stringer'} @ ${tap.offsetFt}ft`,
              );
            }
          }}
        >
          <title>Tap @ ${tap.offsetFt}ft (${tap.usedOutlets}/${tap.outletCount} outlets) — click to route power</title>
        </circle>
      `);
    }
  }

  return elements;
}

/** Renders cable run labels inside crisp rounded pills in a dedicated top SVG layer at the true polyline midpoint. */
export function renderCanvasCableRunLabels(props: CanvasCableRunsProps): SVGTemplateResult {
  const {
    data: { runs, nodesById, dropsById, tapPosByKey, verByRunId, occupiedBoxes },
    view: { selection, showSignal, showPower, cableLabelMode },
    sx,
    sy,
    actions: { onSelectRun },
  } = props;

  const occupied: SvgLabelBox[] = [...(occupiedBoxes ?? [])];
  const parallelSlots = buildParallelSlotMap(runs, showSignal, showPower);
  const orderedRuns = [...runs].sort((a, b) => {
    const aSel = selection?.kind === 'run' && selection.id === a.id ? 1 : 0;
    const bSel = selection?.kind === 'run' && selection.id === b.id ? 1 : 0;
    return aSel - bSel; // paint selected run pill last so it always appears on top
  });

  return svg`${repeat(
    orderedRuns,
    (run) => run.id,
    (run) => {
      if (run.kind === 'signal' && !showSignal) return '';
      if (run.kind === 'power' && !showPower) return '';
      const start = resolveEndpointPosition(run.fromEndpoint, nodesById, dropsById, tapPosByKey);
      const end = resolveEndpointPosition(run.toEndpoint, nodesById, dropsById, tapPosByKey);
      if (!start || !end) return '';
      const rawPts: StagePointFt[] = [start, ...run.waypoints, end];
      const slot = parallelSlots.get(run.id);
      const polyPts =
        slot && slot.total > 1 ? offsetParallelPolylineFt(rawPts, slot.index, slot.total) : rawPts;
      const ver = verByRunId.get(run.id);
      const isSelected = selection?.kind === 'run' && selection.id === run.id;
      const stroke = runStrokeColor(run, ver);
      const label = formatStageCableLabel(
        run,
        ver?.length.roundedUpFt,
        cableLabelMode ?? 'compact',
        isSelected,
      );
      if (!label) return '';

      const pillW = Math.round(label.length * 5.6 + 12);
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

      return svg`
      <g
        class="sp-cursor-pointer"
        @click=${(e: MouseEvent) => {
          e.stopPropagation();
          onSelectRun(run.id, e, rawPts);
        }}
      >
        <rect
          x=${placed.box.x}
          y=${placed.box.y}
          width=${pillW}
          height=${pillH}
          rx="4"
          fill="light-dark(#ffffff, #0f172a)"
          stroke=${isSelected ? 'light-dark(#2563eb, #60a5fa)' : stroke}
          stroke-width=${isSelected ? 1.8 : 0.9}
        />
        <text
          x=${placed.cx}
          y=${placed.cy - 1}
          text-anchor="middle"
          font-size="8.8"
          font-weight="700"
          fill=${stroke}
        >
          ${label}
        </text>
      </g>
    `;
    },
  )}`;
}
