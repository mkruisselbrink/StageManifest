// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Pure SVG render helpers for routed signal/power polylines, top-layer pill labels, and sibling keyboard-accessible stringer taps. */

import {
  placeNonOverlappingCableLabel,
  resolveEndpointPosition,
  type StageCableRun,
  type StagePlotCableRunVerification,
  type StagePlotNode,
  type StagePointFt,
  type StagePowerDrop,
  type SvgLabelBox,
} from '@stagemanifest/core';
import { svg, type SVGTemplateResult } from 'lit';
import type { StagePlotSelection } from './sm-stage-plot-canvas.js';

/** Props shared by cable run stroke & label renderers. */
export interface CanvasCableRunsProps {
  readonly runs: readonly StageCableRun[];
  readonly nodesById: ReadonlyMap<string, StagePlotNode>;
  readonly dropsById: ReadonlyMap<string, StagePowerDrop>;
  readonly tapPosByKey: ReadonlyMap<string, StagePointFt>;
  readonly verByRunId: ReadonlyMap<string, StagePlotCableRunVerification>;
  readonly selection: StagePlotSelection;
  readonly showSignal: boolean;
  readonly showPower: boolean;
  readonly canEdit: boolean;
  readonly sx: (xFt: number) => number;
  readonly sy: (yFt: number) => number;
  readonly onSelectRun: (runId: string) => void;
  readonly onStartTapRoute: (runId: string, tapIndex: number, label: string) => void;
  readonly onInsertWaypoint?: (runId: string, pt: StagePointFt) => void;
  readonly onPointerDownWaypoint?: (e: PointerEvent, runId: string, index: number) => void;
  readonly onRemoveWaypoint?: (runId: string, index: number) => void;
  readonly occupiedBoxes?: readonly SvgLabelBox[];
}

function runStrokeColor(
  run: StageCableRun,
  ver: StagePlotCableRunVerification | undefined,
): string {
  if (ver?.status === 'error') return 'light-dark(#dc2626, #f87171)';
  if (ver?.status === 'warning') return 'light-dark(#d97706, #fbbf24)';
  return run.kind === 'power' ? 'light-dark(#ea580c, #fb923c)' : 'light-dark(#2563eb, #60a5fa)';
}

/** Renders routed signal & AC power polyline strokes + sibling keyboard-accessible stringer tap dots. */
export function renderCanvasCableRunStrokes(
  props: CanvasCableRunsProps,
): readonly (SVGTemplateResult | string)[] {
  const {
    runs,
    nodesById,
    dropsById,
    tapPosByKey,
    verByRunId,
    selection,
    showSignal,
    showPower,
    canEdit,
    sx,
    sy,
    onSelectRun,
    onStartTapRoute,
  } = props;

  const elements: (SVGTemplateResult | string)[] = [];

  for (const run of runs) {
    if (run.kind === 'signal' && !showSignal) continue;
    if (run.kind === 'power' && !showPower) continue;
    const start = resolveEndpointPosition(run.fromEndpoint, nodesById, dropsById, tapPosByKey);
    const end = resolveEndpointPosition(run.toEndpoint, nodesById, dropsById, tapPosByKey);
    if (!start || !end) continue;
    const pts = [start, ...run.waypoints, end].map((p) => `${sx(p.xFt)},${sy(p.yFt)}`).join(' ');
    const ver = verByRunId.get(run.id);
    const isSelected = selection?.kind === 'run' && selection.id === run.id;
    const stroke = runStrokeColor(run, ver);
    const lenTag = ver ? ` (${ver.length.roundedUpFt} ft)` : '';
    const kindText = run.kind === 'power' ? 'AC power run' : 'Signal run';

    elements.push(svg`
      <g
        class="stage-interactive"
        style="cursor:pointer"
        tabindex="0"
        role="button"
        aria-label="${run.label || kindText}${lenTag}"
        @click=${(e: MouseEvent) => {
          e.stopPropagation();
          onSelectRun(run.id);
        }}
        @dblclick=${(e: MouseEvent) => {
          if (!props.canEdit || !props.onInsertWaypoint) return;
          e.stopPropagation();
          const midX = (start.xFt + end.xFt) / 2;
          const midY = (start.yFt + end.yFt) / 2;
          props.onInsertWaypoint(run.id, {
            xFt: Math.round(midX * 10) / 10,
            yFt: Math.round(midY * 10) / 10,
          });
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
            ? svg`<polyline points=${pts} fill="none" stroke="light-dark(#2563eb, #60a5fa)" stroke-width="8" stroke-opacity="0.32" stroke-linecap="round" stroke-linejoin="round" />`
            : ''
        }
        <polyline
          points=${pts}
          fill="none"
          stroke=${stroke}
          stroke-width=${isSelected ? 3.2 : 2.2}
          stroke-dasharray=${run.kind === 'power' ? '7 3' : ''}
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </g>
    `);

    // Render draggable waypoint handles for the selected cable run
    if (isSelected && canEdit) {
      run.waypoints.forEach((wp, idx) => {
        elements.push(svg`
          <circle
            class="stage-interactive"
            cx=${sx(wp.xFt)}
            cy=${sy(wp.yFt)}
            r="5.5"
            fill="light-dark(#ffffff, #0f172a)"
            stroke="light-dark(#2563eb, #60a5fa)"
            stroke-width="2"
            style="cursor:grab"
            tabindex="0"
            role="button"
            aria-label="Waypoint ${idx + 1} — drag to move, Shift+click to remove"
            @pointerdown=${(e: PointerEvent) => {
              e.stopPropagation();
              if (e.shiftKey) {
                props.onRemoveWaypoint?.(run.id, idx);
              } else {
                props.onPointerDownWaypoint?.(e, run.id, idx);
              }
            }}
            @click=${(e: MouseEvent) => e.stopPropagation()}
          />
        `);
      });
    }

    // Render stringer tap buttons as siblings (never nested inside the run button)
    for (const tap of ver?.taps ?? []) {
      elements.push(svg`
        <circle
          class="stage-interactive"
          cx=${sx(tap.xFt)}
          cy=${sy(tap.yFt)}
          r="5"
          tabindex="0"
          role="button"
          aria-label="${run.label || 'Stringer'} tap at ${tap.offsetFt} ft (${tap.usedOutlets} of ${tap.outletCount} outlets used)"
          fill="light-dark(#fff7ed, #431407)"
          stroke="light-dark(#ea580c, #fb923c)"
          stroke-width="1.8"
          style="cursor:crosshair"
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
export function renderCanvasCableRunLabels(
  props: CanvasCableRunsProps,
): readonly (SVGTemplateResult | string)[] {
  const {
    runs,
    nodesById,
    dropsById,
    tapPosByKey,
    verByRunId,
    selection,
    showSignal,
    showPower,
    sx,
    sy,
    onSelectRun,
  } = props;

  const occupied: SvgLabelBox[] = [...(props.occupiedBoxes ?? [])];
  const orderedRuns = [...runs].sort((a, b) => {
    const aSel = selection?.kind === 'run' && selection.id === a.id ? 1 : 0;
    const bSel = selection?.kind === 'run' && selection.id === b.id ? 1 : 0;
    return aSel - bSel; // paint selected run pill last so it always appears on top
  });

  return orderedRuns.map((run) => {
    if (run.kind === 'signal' && !showSignal) return '';
    if (run.kind === 'power' && !showPower) return '';
    const start = resolveEndpointPosition(run.fromEndpoint, nodesById, dropsById, tapPosByKey);
    const end = resolveEndpointPosition(run.toEndpoint, nodesById, dropsById, tapPosByKey);
    if (!start || !end) return '';
    const polyPts: StagePointFt[] = [start, ...run.waypoints, end];
    const ver = verByRunId.get(run.id);
    const isSelected = selection?.kind === 'run' && selection.id === run.id;
    const stroke = runStrokeColor(run, ver);
    const lenTag = ver ? `${ver.length.roundedUpFt}ft` : '';
    const label = [run.label, lenTag].filter(Boolean).join(' · ');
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
        style="cursor:pointer"
        @click=${(e: MouseEvent) => {
          e.stopPropagation();
          onSelectRun(run.id);
        }}
        @dblclick=${(e: MouseEvent) => {
          if (!props.canEdit || !props.onInsertWaypoint) return;
          e.stopPropagation();
          const midX = (start.xFt + end.xFt) / 2;
          const midY = (start.yFt + end.yFt) / 2;
          props.onInsertWaypoint(run.id, {
            xFt: Math.round(midX * 10) / 10,
            yFt: Math.round(midY * 10) / 10,
          });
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
  });
}
