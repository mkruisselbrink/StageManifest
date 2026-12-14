// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Pure SVG render helper for routed signal/power polylines and stringer tap markers. */

import {
  resolveEndpointPosition,
  type StageCableRun,
  type StagePlotCableRunVerification,
  type StagePlotNode,
  type StagePointFt,
  type StagePowerDrop,
} from '@stagemanifest/core';
import { svg, type SVGTemplateResult } from 'lit';
import type { StagePlotSelection } from './sm-stage-plot-canvas.js';

/** Renders routed signal & AC power polylines + clickable multi-tap stringer markers. */
export function renderCanvasCableRuns(props: {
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
}): readonly (SVGTemplateResult | string)[] {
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

  return runs.map((run) => {
    if (run.kind === 'signal' && !showSignal) return '';
    if (run.kind === 'power' && !showPower) return '';
    const start = resolveEndpointPosition(run.fromEndpoint, nodesById, dropsById, tapPosByKey);
    const end = resolveEndpointPosition(run.toEndpoint, nodesById, dropsById, tapPosByKey);
    if (!start || !end) return '';
    const pts = [start, ...run.waypoints, end].map((p) => `${sx(p.xFt)},${sy(p.yFt)}`).join(' ');
    const ver = verByRunId.get(run.id);
    const isSelected = selection?.kind === 'run' && selection.id === run.id;
    const stroke =
      ver?.status === 'error'
        ? '#dc2626'
        : ver?.status === 'warning'
          ? '#d97706'
          : run.kind === 'power'
            ? '#ea580c'
            : '#2563eb';
    const midX = sx((start.xFt + end.xFt) / 2);
    const midY = sy((start.yFt + end.yFt) / 2) - 5;
    const lenTag = ver ? `${ver.length.roundedUpFt}ft` : '';
    return svg`
      <g
        style="cursor:pointer"
        @click=${(e: MouseEvent) => {
          e.stopPropagation();
          onSelectRun(run.id);
        }}
      >
        <polyline points=${pts} fill="none" stroke="transparent" stroke-width="12" />
        <polyline
          points=${pts}
          fill="none"
          stroke=${stroke}
          stroke-width=${isSelected ? 3.5 : 2.2}
          stroke-dasharray=${run.kind === 'power' ? '7 3' : ''}
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        ${
          run.label || lenTag
            ? svg`
                <text x=${midX} y=${midY} text-anchor="middle" font-size="9.5" font-weight="700" fill=${stroke}>
                  ${[run.label, lenTag].filter(Boolean).join(' · ')}
                </text>
              `
            : ''
        }
        ${(ver?.taps ?? []).map(
          (tap) => svg`
            <circle
              cx=${sx(tap.xFt)}
              cy=${sy(tap.yFt)}
              r="5"
              fill="light-dark(#fff7ed, #431407)"
              stroke="#ea580c"
              stroke-width="1.8"
              style="cursor:crosshair"
              @click=${(e: MouseEvent) => {
                e.stopPropagation();
                if (!canEdit) return;
                onStartTapRoute(
                  run.id,
                  tap.tapIndex,
                  `${run.label || 'Stringer'} @ ${tap.offsetFt}ft`,
                );
              }}
            >
              <title>Tap @ ${tap.offsetFt}ft (${tap.usedOutlets}/${tap.outletCount} outlets) — click to route power</title>
            </circle>
          `,
        )}
      </g>
    `;
  });
}
