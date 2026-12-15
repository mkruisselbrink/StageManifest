// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure geometry, 3D verticality length math, multi-tap stringer polyline interpolation,
 * 2-point underlay scale calibration, and `.wss-project.json` speaker position extraction.
 */

import type { PatchStandType } from '../patch/types.js';
import type { WssProjectBundle } from '../wss/wss-types.js';
import type {
  CableRunLengthBreakdown,
  StageCableRun,
  StagePlotDisplayUnit,
  StagePlotNode,
  StagePointFt,
  StagePowerDrop,
} from './types.js';

const FT_PER_METER = 3.280839895013123;

/** Converts feet to meters (rounded to 2 decimal places). */
export function ftToM(ft: number): number {
  return Math.round((ft / FT_PER_METER) * 100) / 100;
}

/** Converts meters to feet (rounded to 2 decimal places). */
export function mToFt(m: number): number {
  return Math.round(m * FT_PER_METER * 100) / 100;
}

/** Formats a canonical feet distance into the active display unit (`ft` or `m`). */
export function formatStageDistance(ft: number, unit: StagePlotDisplayUnit): string {
  if (unit === 'm') return `${ftToM(ft).toFixed(1)} m`;
  return `${Math.round(ft * 10) / 10} ft`;
}

/** Suggests a sensible default elevation (in feet) when placing a Patch List input on a Stage Plot. */
export function suggestNodeElevationFt(standType: PatchStandType | null | undefined): number {
  switch (standType) {
    case 'extra_tall':
      return 10;
    case 'speaker':
      return 6;
    case 'tall_boom':
    case 'straight':
    case 'stereo_bar':
      return 5;
    case 'short_boom':
    case 'desktop':
    case 'laptop':
      return 3;
    case 'clip_clamp':
      return 2.5;
    case 'low_kick':
      return 1;
    default:
      return 0;
  }
}

/** Computes the total 2D Euclidean length of a polyline in feet. */
export function computePolylineHorizontalFt(points: readonly StagePointFt[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i]!.xFt - points[i - 1]!.xFt;
    const dy = points[i]!.yFt - points[i - 1]!.yFt;
    total += Math.hypot(dx, dy);
  }
  return Math.round(total * 100) / 100;
}

/**
 * Returns the 0-based segment index in `points` (`[start, ...waypoints, end]`)
 * closest to `target`, which equals the insertion index into `waypoints`.
 */
export function findNearestSegmentIndex(
  points: readonly StagePointFt[],
  target: StagePointFt,
): number {
  if (points.length < 2) return 0;
  let bestIdx = 0;
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const dx = b.xFt - a.xFt;
    const dy = b.yFt - a.yFt;
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq <= 1e-9
        ? 0
        : Math.max(0, Math.min(1, ((target.xFt - a.xFt) * dx + (target.yFt - a.yFt) * dy) / lenSq));
    const px = a.xFt + t * dx;
    const py = a.yFt + t * dy;
    const dSq = (target.xFt - px) ** 2 + (target.yFt - py) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Interpolates the `(xFt, yFt)` point at `distanceFt` along a polyline.
 * Clamps to the start/end point if `distanceFt` is out of bounds.
 */
export function interpolatePolylineAtDistance(
  points: readonly StagePointFt[],
  distanceFt: number,
): StagePointFt {
  if (points.length === 0) return { xFt: 0, yFt: 0 };
  if (points.length === 1 || distanceFt <= 0) return points[0]!;
  let remaining = distanceFt;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const segLen = Math.hypot(b.xFt - a.xFt, b.yFt - a.yFt);
    if (segLen <= 1e-6) continue;
    if (remaining <= segLen) {
      const t = remaining / segLen;
      return {
        xFt: Math.round((a.xFt + (b.xFt - a.xFt) * t) * 100) / 100,
        yFt: Math.round((a.yFt + (b.yFt - a.yFt) * t) * 100) / 100,
      };
    }
    remaining -= segLen;
  }
  return points[points.length - 1]!;
}

/** Axis-aligned 2D bounding box in SVG pixel coordinates used for label collision avoidance. */
export interface SvgLabelBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

function boxesOverlap(a: SvgLabelBox, b: SvgLabelBox, pad = 3): boolean {
  return (
    a.x - pad < b.x + b.w && a.x + a.w + pad > b.x && a.y - pad < b.y + b.h && a.y + a.h + pad > b.y
  );
}

/**
 * Picks a deterministic non-overlapping center `(cx, cy)` in SVG pixel space for a cable-run
 * label pill by sampling fractions along the polyline (`0.5, 0.35, 0.65, 0.25, 0.75`) and
 * vertical offsets (`0, -18, +18, -32, +32`) against previously placed boxes & stage nodes.
 */
export function placeNonOverlappingCableLabel(input: {
  readonly polylineFt: readonly StagePointFt[];
  readonly pillWidthPx: number;
  readonly pillHeightPx: number;
  readonly sx: (xFt: number) => number;
  readonly sy: (yFt: number) => number;
  readonly occupied: readonly SvgLabelBox[];
}): { readonly cx: number; readonly cy: number; readonly box: SvgLabelBox } {
  const totalLen = computePolylineHorizontalFt(input.polylineFt);
  const fracs = [0.5, 0.35, 0.65, 0.25, 0.75];
  const yOffsets = [0, -18, 18, -32, 32];

  let fallback: { cx: number; cy: number; box: SvgLabelBox } | null = null;
  for (const frac of fracs) {
    const pt = interpolatePolylineAtDistance(input.polylineFt, totalLen * frac);
    const baseX = input.sx(pt.xFt);
    const baseY = input.sy(pt.yFt) - 6;
    for (const dy of yOffsets) {
      const cx = Math.round(baseX * 10) / 10;
      const cy = Math.round((baseY + dy) * 10) / 10;
      const box: SvgLabelBox = {
        x: cx - input.pillWidthPx / 2,
        y: cy - input.pillHeightPx + 3,
        w: input.pillWidthPx,
        h: input.pillHeightPx,
      };
      if (!fallback) fallback = { cx, cy, box };
      if (!input.occupied.some((occ) => boxesOverlap(box, occ))) {
        return { cx, cy, box };
      }
    }
  }
  return fallback!;
}

/**
 * Computes full 3D-aware cable run length breakdown:
 * - Horizontal polyline distance (`start -> waypoints -> end`)
 * - Vertical endpoint rise/drop: `|zA - zB|` when stacked/co-located (`horizontalFt <= 2`),
 *   otherwise `zA + zB` (down one stand/mount to the stage floor, across, and up the other)
 * - Optional mid-run `verticalExtraFt` (e.g. doorway/truss arch)
 * - Configurable slack (`slackPercent` of raw length + fixed `slackFt`)
 */
export function computeCableRunLengthBreakdown(input: {
  readonly startPoint: StagePointFt;
  readonly endPoint: StagePointFt;
  readonly waypoints: readonly StagePointFt[];
  readonly startElevationFt: number;
  readonly endElevationFt: number;
  readonly verticalExtraFt: number;
  readonly slackPercent: number;
  readonly slackFt: number;
}): CableRunLengthBreakdown {
  const polyline: StagePointFt[] = [input.startPoint, ...input.waypoints, input.endPoint];
  const horizontalFt = computePolylineHorizontalFt(polyline);
  const zA = Math.max(0, input.startElevationFt);
  const zB = Math.max(0, input.endElevationFt);
  const verticalEndpointFt = horizontalFt <= 2 ? Math.abs(zA - zB) : zA + zB;
  const verticalExtraFt = Math.max(0, input.verticalExtraFt);
  const rawFt = horizontalFt + verticalEndpointFt + verticalExtraFt;
  const pctSlack = rawFt * (Math.max(0, input.slackPercent) / 100);
  const slackFt = Math.round((pctSlack + Math.max(0, input.slackFt)) * 100) / 100;
  const totalFt = Math.round((rawFt + slackFt) * 100) / 100;
  const roundedUpFt = Math.max(1, Math.ceil(totalFt));
  return {
    horizontalFt,
    verticalEndpointFt: Math.round(verticalEndpointFt * 100) / 100,
    verticalExtraFt: Math.round(verticalExtraFt * 100) / 100,
    slackFt,
    totalFt,
    roundedUpFt,
  };
}

/**
 * Resolves the `(xFt, yFt, elevationFt)` of a cable run's start or end endpoint
 * (supporting nodes, venue power drops, and already-resolved tap positions).
 */
export function resolveEndpointPosition(
  endpoint: StageCableRun['fromEndpoint'],
  nodesById: ReadonlyMap<string, StagePlotNode>,
  dropsById: ReadonlyMap<string, StagePowerDrop>,
  tapPosByKey?: ReadonlyMap<string, StagePointFt>,
): { xFt: number; yFt: number; elevationFt: number } | null {
  if (endpoint.kind === 'node') {
    const node = nodesById.get(endpoint.id);
    if (!node) return null;
    return { xFt: node.xFt, yFt: node.yFt, elevationFt: node.elevationFt };
  }
  if (endpoint.kind === 'power_drop') {
    const drop = dropsById.get(endpoint.id);
    if (!drop) return null;
    return { xFt: drop.xFt, yFt: drop.yFt, elevationFt: 0 };
  }
  const tap = tapPosByKey?.get(`${endpoint.runId}:${endpoint.tapIndex}`);
  if (!tap) return null;
  return { xFt: tap.xFt, yFt: tap.yFt, elevationFt: 0 };
}

/**
 * Computes underlay width & height in stage feet from two normalized `(0..1)` image points
 * and the real-world distance between them in feet.
 */
export function computeTwoPointUnderlaySize(input: {
  readonly imageWidthPx: number;
  readonly imageHeightPx: number;
  readonly p1Norm: { readonly x: number; readonly y: number };
  readonly p2Norm: { readonly x: number; readonly y: number };
  readonly realDistanceFt: number;
}): { readonly widthFt: number; readonly heightFt: number } | null {
  if (input.imageWidthPx <= 0 || input.imageHeightPx <= 0 || input.realDistanceFt <= 0) {
    return null;
  }
  const dxPx = (input.p2Norm.x - input.p1Norm.x) * input.imageWidthPx;
  const dyPx = (input.p2Norm.y - input.p1Norm.y) * input.imageHeightPx;
  const distPx = Math.hypot(dxPx, dyPx);
  if (distPx < 1) return null;
  const ftPerPx = input.realDistanceFt / distPx;
  return {
    widthFt: Math.round(input.imageWidthPx * ftPerPx * 100) / 100,
    heightFt: Math.round(input.imageHeightPx * ftPerPx * 100) / 100,
  };
}

/** Extracted 2D stage position for one speaker or sub cabinet from a `.wss-project.json` bundle. */
export interface WssStageSpeakerPosition {
  readonly wssId: string;
  readonly name: string;
  readonly speakerId: string;
  readonly xFt: number;
  readonly yFt: number;
  readonly elevationFt: number;
  readonly rotationDeg: number;
  readonly isSub: boolean;
}

/**
 * Extracts active (non-muted) speaker & sub-array cabinet positions from a `.wss-project.json`
 * bundle and maps them into StageManifest canonical stage coordinates:
 * - WSS `x` (meters, left/right of center) -> Stage `xFt = stageWidthFt / 2 + mToFt(x)`
 * - WSS `y` (meters, depth forward from stage front) -> Stage `yFt = stageDepthFt + mToFt(y)`
 *   (clamped gracefully into the canvas bounds).
 */
export function extractWssSpeakerPositions(
  bundle: WssProjectBundle,
  stageWidthFt: number,
  stageDepthFt: number,
): readonly WssStageSpeakerPosition[] {
  const out: WssStageSpeakerPosition[] = [];
  const halfW = stageWidthFt / 2;

  for (const ps of bundle.scene.pointSources) {
    if (ps.muted) continue;
    const baseX = halfW + mToFt(ps.position.x);
    const baseY = stageDepthFt + mToFt(ps.position.y);
    const elev = Math.max(0, Math.round(mToFt(ps.position.z) * 10) / 10);
    out.push({
      wssId: ps.id,
      name: ps.mirrorLeftRight ? `${ps.name} (R)` : ps.name,
      speakerId: ps.speakerId,
      xFt: Math.round(baseX * 10) / 10,
      yFt: Math.round(baseY * 10) / 10,
      elevationFt: elev,
      rotationDeg: ps.orientation.azimuthDeg,
      isSub: false,
    });
    if (ps.mirrorLeftRight && Math.abs(ps.position.x) > 0.01) {
      out.push({
        wssId: `${ps.id}-mirror`,
        name: `${ps.name} (L)`,
        speakerId: ps.speakerId,
        xFt: Math.round((halfW - mToFt(ps.position.x)) * 10) / 10,
        yFt: Math.round(baseY * 10) / 10,
        elevationFt: elev,
        rotationDeg: -ps.orientation.azimuthDeg,
        isSub: false,
      });
    }
  }

  for (const sub of bundle.scene.subArrays) {
    if (sub.muted || sub.boxCount <= 0) continue;
    const totalSpanM = (sub.boxCount - 1) * sub.spacingM;
    const rad = (sub.azimuthDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    for (let i = 0; i < sub.boxCount; i += 1) {
      const offsetM = i * sub.spacingM - totalSpanM / 2;
      const xM = sub.origin.x + offsetM * cos;
      const yM = sub.origin.y + offsetM * sin;
      out.push({
        wssId: `${sub.id}-box-${i + 1}`,
        name: sub.boxCount > 1 ? `${sub.name} #${i + 1}` : sub.name,
        speakerId: sub.speakerId,
        xFt: Math.round((halfW + mToFt(xM)) * 10) / 10,
        yFt: Math.round((stageDepthFt + mToFt(yM)) * 10) / 10,
        elevationFt: Math.max(0, Math.round(mToFt(sub.origin.z) * 10) / 10),
        rotationDeg: sub.azimuthDeg,
        isSub: true,
      });
    }
  }

  return out;
}

/** Returns all unique Patch List input channel IDs linked to a Stage Plot cable run. */
export function getRunLinkedInputIds(run: StageCableRun): readonly string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const add = (id: string | null | undefined) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    ids.push(id);
  };
  for (const id of run.linkedInputPatchIds ?? []) add(id);
  add(run.linkedInputPatchId);
  return ids;
}

/** Returns the physical cable count for a run (1 for single cables, N for stereo/multi-channel bundles). */
export function getRunCableCount(run: StageCableRun): number {
  const linkedCount = getRunLinkedInputIds(run).length;
  const qty =
    typeof run.quantity === 'number' && Number.isFinite(run.quantity)
      ? Math.floor(run.quantity)
      : 1;
  return Math.max(1, qty, linkedCount);
}

/** Formats a cable run pill label with a `N× ` bundle prefix when `quantity > 1`. */
export function formatStageCableRunPillLabel(run: StageCableRun, roundedUpFt?: number): string {
  const count = getRunCableCount(run);
  const rawLabel = run.label.trim();
  const hasPrefix = count > 1 && new RegExp(`^${count}\\s*[×x](?=\\s|$)`, 'i').test(rawLabel);
  const baseLabel =
    count > 1 && !hasPrefix ? (rawLabel ? `${count}× ${rawLabel}` : `${count}×`) : rawLabel;
  const lenTag = roundedUpFt != null ? `${roundedUpFt}ft` : '';
  return [baseLabel, lenTag].filter(Boolean).join(' · ');
}

function serializeEndpointKey(ep: StageCableRun['fromEndpoint']): string {
  return ep.kind === 'run_tap' ? `tap:${ep.runId}:${ep.tapIndex}` : `${ep.kind}:${ep.id}`;
}

/** Canonical unordered endpoint-pair key for detecting parallel runs between the same two points. */
export function buildParallelRunKey(run: StageCableRun): string {
  const a = serializeEndpointKey(run.fromEndpoint);
  const b = serializeEndpointKey(run.toEndpoint);
  return a < b ? `${a}<->${b}` : `${b}<->${a}`;
}

/**
 * Gently bows straight parallel runs sharing the exact same start & end endpoints
 * so their strokes remain visually distinct and clickable without overlapping.
 */
export function offsetParallelPolylineFt(
  pts: readonly StagePointFt[],
  slotIndex: number,
  slotCount: number,
  spacingFt = 0.55,
): readonly StagePointFt[] {
  if (slotCount <= 1 || pts.length !== 2) return pts;
  const a = pts[0]!;
  const b = pts[1]!;
  const dx = b.xFt - a.xFt;
  const dy = b.yFt - a.yFt;
  const len = Math.hypot(dx, dy);
  if (len < 0.25) return pts;
  const offset = (slotIndex - (slotCount - 1) / 2) * spacingFt;
  if (Math.abs(offset) < 0.01) return pts;
  // Canonicalize perpendicular normal so opposite-direction runs (A->B vs B->A) fan to opposite sides
  const flip = dx < 0 || (dx === 0 && dy < 0) ? -1 : 1;
  const nx = (-dy / len) * flip;
  const ny = (dx / len) * flip;
  const midX = (a.xFt + b.xFt) / 2 + nx * offset;
  const midY = (a.yFt + b.yFt) / 2 + ny * offset;
  return [a, { xFt: Math.round(midX * 100) / 100, yFt: Math.round(midY * 100) / 100 }, b];
}
