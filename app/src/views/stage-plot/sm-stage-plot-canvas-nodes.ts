// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Helper color & human-readable label utilities for `<sm-stage-plot-canvas>`. */

import {
  isCompactStagePlotNode,
  resolveEndpointPosition,
  type EffectiveStagePlot,
  type PlacedNodeLabel,
  type PowerCircuitSummary,
  type StagePlotNode,
  type StagePlotNodeKind,
  type StagePointFt,
  type StagePowerDrop,
} from '@stagemanifest/core';
import { svg, type SVGTemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import type { StagePlotRouteMode } from './sm-stage-plot-canvas.js';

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

/** Renders Venue Power Drops and Stage Nodes with distinct glyphs and collision-free labels. */
export function renderStageNodesAndDropsSvg(p: {
  readonly showPower: boolean;
  readonly showStage: boolean;
  readonly visibleDrops: readonly (StagePowerDrop & { readonly origin?: string })[];
  readonly visibleNodes: readonly (StagePlotNode & { readonly origin?: string })[];
  readonly nodeLabels: ReadonlyMap<string, PlacedNodeLabel>;
  readonly unlabeledNodeIds: ReadonlySet<string>;
  readonly unlabeledDropIds: ReadonlySet<string>;
  readonly mixerDeviceIds?: ReadonlySet<string>;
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
  const renderDrop = (drop: StagePowerDrop) => {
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
        <title>${dropText}</title>
        <polygon points="${cx},${cy - 12} ${cx + 12},${cy} ${cx},${cy + 12} ${cx - 12},${cy}" fill=${dFill} stroke=${isSel ? 'light-dark(#2563eb, #60a5fa)' : dStroke} stroke-width=${isSel ? 3 : 2} />
        <text x=${cx} y=${cy + 4} text-anchor="middle" font-size="11" font-weight="700" fill=${dStroke}>⚡</text>
        ${
          !p.unlabeledDropIds.has(drop.id) || isSel
            ? svg`
                <rect x=${cx - pillW / 2} y=${cy + 14} width=${pillW} height="15" rx="3.5" fill="light-dark(#ffffff, #0b1220)" stroke=${dStroke} stroke-width="0.8" />
                <text x=${cx} y=${cy + 24.5} text-anchor="middle" font-size="9" font-weight="700" fill=${dStroke}>${dropText}</text>
              `
            : ''
        }
      </g>
    `;
  };
  const unselectedDrops = p.visibleDrops.filter(
    (d) => !(p.selection?.kind === 'power_drop' && p.selection.id === d.id),
  );
  const selectedDrops = p.visibleDrops.filter(
    (d) => p.selection?.kind === 'power_drop' && p.selection.id === d.id,
  );

  return svg`
    ${repeat(unselectedDrops, (d) => d.id, renderDrop)}
    ${(() => {
      if (!p.showStage) return '';
      const ordered = [...p.visibleNodes].sort((a, b) => {
        const aSel = p.selection?.kind === 'node' && p.selection.id === a.id ? 1 : 0;
        const bSel = p.selection?.kind === 'node' && p.selection.id === b.id ? 1 : 0;
        if (aSel !== bSel) return aSel - bSel;
        return a.elevationFt - b.elevationFt;
      });
      const allPts = [
        ...p.visibleNodes.map((n) => ({ id: n.id, xFt: n.xFt, yFt: n.yFt })),
        ...(p.showPower ? p.visibleDrops.map((d) => ({ id: d.id, xFt: d.xFt, yFt: d.yFt })) : []),
      ];
      return repeat(
        ordered,
        (node) => node.id,
        (node, idx) => {
          const cx = sx(node.xFt);
          const cy = sy(node.yFt);
          const col = nodeColors(node.kind);
          const isSel = p.selection?.kind === 'node' && p.selection.id === node.id;
          const dash = node.origin === 'inherited_base' ? '4 2' : '';
          const compact = isCompactStagePlotNode(node);
          const isUnlabeled = p.unlabeledNodeIds.has(node.id);
          const iconFill =
            isUnlabeled && node.kind === 'device'
              ? 'light-dark(#f1f5f9, #1e293b)'
              : node.color || col.fill;
          const iconStroke =
            isUnlabeled && node.kind === 'device' ? 'light-dark(#64748b, #94a3b8)' : col.stroke;
          const nw = compact ? 24 : Math.max(36, node.widthFt * p.scale);
          const nh = compact ? 18 : Math.max(24, node.depthFt * p.scale);
          const elevSuffix = node.elevationFt > 0 ? ` ↑${node.elevationFt}ft` : '';
          const stackCount = allPts.filter(
            (o) => Math.hypot(o.xFt - node.xFt, o.yFt - node.yFt) <= 1.5,
          ).length;
          const isTopOfStack =
            stackCount > 1 &&
            !ordered
              .slice(idx + 1)
              .some((n2) => Math.hypot(n2.xFt - node.xFt, n2.yFt - node.yFt) <= 1.5);
          const placedLbl = p.nodeLabels.get(node.id);
          const pillText = `${node.label}${elevSuffix}`;
          const pillW = Math.round(pillText.length * 5.5 + 12);
          const chBadge =
            node.kind === 'input' && node.inputPatchIds.length > 1
              ? `×${node.inputPatchIds.length}`
              : '';
          const isMixer =
            node.kind === 'device' &&
            Boolean(
              (node.patchDeviceId && p.mixerDeviceIds?.has(node.patchDeviceId)) ||
              /mixer|mixpre|console|sq-|x32|m32|wing|recorder/i.test(node.label),
            );
          const boxGlyph =
            node.kind === 'power_distro' ? '⚡' : node.kind === 'speaker' ? '▶' : '◎';

          return svg`
          <g
            class="stage-node ${p.draggingId === node.id ? 'dragging' : ''}"
            transform="translate(${cx},${cy})"
            tabindex="0"
            role="button"
            aria-label="${node.label} (${humanNodeKind(node.kind)})${stackCount > 1 ? ` — ${stackCount} stacked at this spot` : ''}${p.canEdit ? ' — press Enter to select or arrow keys to nudge' : ''}"
            @pointerdown=${(e: PointerEvent) => p.onPointerDown(e, 'node', node.id, node.xFt, node.yFt)}
            @pointermove=${(e: PointerEvent) => p.onPointerMove(e)}
            @pointerup=${() => p.onPointerEnd()}
            @lostpointercapture=${() => p.onPointerEnd()}
            @keydown=${(e: KeyboardEvent) => p.onKeydown(e, 'node', node.id, node.xFt, node.yFt)}
            @click=${(e: MouseEvent) => e.stopPropagation()}
          >
            <title>${pillText}</title>
            <g transform=${node.rotationDeg ? `rotate(${node.rotationDeg})` : ''}>
              ${
                compact && node.kind === 'input'
                  ? svg`<circle cx="0" cy="0" r="10.5" fill=${iconFill} stroke=${isSel ? '#2563eb' : iconStroke} stroke-width=${isSel ? 3 : 2} stroke-dasharray=${dash} />`
                  : compact && node.kind === 'device' && isMixer
                    ? svg`
                        <rect x="-15" y="-11" width="30" height="22" rx="4" fill=${iconFill} stroke=${isSel ? '#2563eb' : iconStroke} stroke-width=${isSel ? 3 : 2} stroke-dasharray=${dash} />
                        <line x1="-8" y1="-6" x2="-8" y2="6" stroke=${iconStroke} stroke-width="1.5" stroke-linecap="round" />
                        <rect x="-10.5" y="-3" width="5" height="3" rx="1" fill=${iconStroke} />
                        <line x1="0" y1="-6" x2="0" y2="6" stroke=${iconStroke} stroke-width="1.5" stroke-linecap="round" />
                        <rect x="-2.5" y="1" width="5" height="3" rx="1" fill=${iconStroke} />
                        <line x1="8" y1="-6" x2="8" y2="6" stroke=${iconStroke} stroke-width="1.5" stroke-linecap="round" />
                        <rect x="5.5" y="-4" width="5" height="3" rx="1" fill=${iconStroke} />
                      `
                    : compact && node.kind === 'device'
                      ? svg`
                          <rect x="-12" y="-9" width="24" height="18" rx="4" fill=${iconFill} stroke=${isSel ? '#2563eb' : iconStroke} stroke-width=${isSel ? 3 : 1.9} stroke-dasharray=${dash} />
                          <circle cx="-5" cy="-3" r="1.7" fill=${iconStroke} />
                          <circle cx="5" cy="-3" r="1.7" fill=${iconStroke} />
                          <circle cx="-5" cy="3" r="1.7" fill=${iconStroke} />
                          <circle cx="5" cy="3" r="1.7" fill=${iconStroke} />
                        `
                      : compact
                        ? svg`<rect x="-12" y="-9" width="24" height="18" rx="4" fill=${iconFill} stroke=${isSel ? '#2563eb' : iconStroke} stroke-width=${isSel ? 3 : 2} stroke-dasharray=${dash} />`
                        : svg`<rect x=${-nw / 2} y=${-nh / 2} width=${nw} height=${nh} rx="6" fill=${iconFill} stroke=${isSel ? '#2563eb' : iconStroke} stroke-width=${isSel ? 3 : 2} stroke-dasharray=${dash} />`
              }
            </g>
            ${
              compact && node.kind === 'input'
                ? svg`<text x="0" y="3.2" text-anchor="middle" font-size="8.5" font-weight="700" fill=${iconStroke}>${chBadge || '●'}</text>`
                : compact && node.kind === 'device'
                  ? ''
                  : compact || placedLbl
                    ? svg`<text x="0" y="3.8" text-anchor="middle" font-size="11" font-weight="700" fill=${iconStroke}>${boxGlyph}</text>`
                    : ''
            }
            ${
              !compact && !placedLbl && !isUnlabeled
                ? svg`
                    <text x="0" y="3.5" text-anchor="middle" font-size="10" font-weight="700" fill="light-dark(#0f172a, #f8fafc)">${node.label}</text>
                    ${
                      node.elevationFt > 0
                        ? svg`<text x="0" y=${nh / 2 + 11} text-anchor="middle" font-size="9" fill="light-dark(#475569, #cbd5e1)" stroke="light-dark(#ffffff, #0b1220)" stroke-width="3" paint-order="stroke">↑${node.elevationFt}ft</text>`
                        : ''
                    }
                  `
                : isUnlabeled && isSel
                  ? svg`
                      <rect x=${-pillW / 2} y=${nh / 2 + 4} width=${pillW} height="15" rx="3.5" fill="light-dark(#ffffff, #0b1220)" stroke="#2563eb" stroke-width="1.4" />
                      <text x="0" y=${nh / 2 + 14.5} text-anchor="middle" font-size="8.8" font-weight="700" fill="light-dark(#0f172a, #f8fafc)">${pillText}</text>
                    `
                  : ''
            }
            ${
              isTopOfStack
                ? svg`
                    <g transform="translate(${nw / 2 + 2},${-nh / 2 - 2})">
                      <rect x="-9" y="-7" width="18" height="13" rx="6.5" fill="light-dark(#1e293b, #e2e8f0)" />
                      <text x="0" y="2.5" text-anchor="middle" font-size="8" font-weight="700" fill="light-dark(#ffffff, #0f172a)">×${stackCount}</text>
                    </g>
                  `
                : ''
            }
          </g>
        `;
        },
      );
    })()}
    ${repeat(
      p.showStage ? p.visibleNodes.filter((n) => p.nodeLabels.has(n.id)) : [],
      (n) => `lbl-${n.id}`,
      (node) => {
        const lbl = p.nodeLabels.get(node.id)!;
        const col = nodeColors(node.kind);
        const isSel = p.selection?.kind === 'node' && p.selection.id === node.id;
        return svg`
          <g style="pointer-events:none">
            ${
              lbl.leaderLine
                ? svg`<line x1=${lbl.leaderLine.x1} y1=${lbl.leaderLine.y1} x2=${lbl.leaderLine.x2} y2=${lbl.leaderLine.y2} stroke=${col.stroke} stroke-width="0.9" stroke-dasharray="2 2" opacity="0.65" />`
                : ''
            }
            <rect
              x=${lbl.box.x}
              y=${lbl.box.y}
              width=${lbl.box.w}
              height=${lbl.box.h}
              rx="3.5"
              fill="light-dark(#ffffff, #0b1220)"
              stroke=${isSel ? '#2563eb' : col.stroke}
              stroke-width=${isSel ? 1.5 : 0.85}
            />
            <text
              x=${lbl.cx}
              y=${lbl.cy}
              text-anchor="middle"
              font-size="8.8"
              font-weight="700"
              fill="light-dark(#0f172a, #f8fafc)"
            >
              ${lbl.text}
            </text>
          </g>
        `;
      },
    )}
    ${repeat(selectedDrops, (d) => d.id, renderDrop)}
  `;
}
