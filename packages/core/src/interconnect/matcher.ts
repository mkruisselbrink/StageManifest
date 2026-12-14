// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure interconnect helpers: connector mating checks, human-readable summaries,
 * derived display labels, and shortest-sufficient length-aware cable allocation.
 */

import { DEFAULT_CONNECTOR_TYPES } from './defaults.js';
import type {
  CableEnd,
  ConnectorMateStatus,
  ConnectorTypeRecord,
  InterconnectSpec,
} from './types.js';

/** Checks whether `connectorA` and `connectorB` mate cleanly, with warning, or not at all. */
export function checkConnectorMating(
  connectorA: string,
  connectorB: string,
  registry: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES,
): ConnectorMateStatus {
  const byId = new Map(registry.map((c) => [c.id, c]));
  const a = byId.get(connectorA);
  const b = byId.get(connectorB);
  if (!a || !b) return 'incompatible';
  if (a.matesWith.includes(b.id) || b.matesWith.includes(a.id)) return 'clean';
  if (a.warnMatesWith.includes(b.id) || b.warnMatesWith.includes(a.id)) return 'warn';
  return 'incompatible';
}

/** Derives a purely presentational label (`Adapter`, `Box`, `Stringer`, `Snake`, `Cable`) from physical properties. */
export function deriveInterconnectKindLabel(
  spec: InterconnectSpec,
): 'Adapter' | 'Box' | 'Stringer' | 'Snake' | 'Cable' {
  const countA = spec.endA.connectors.reduce((s, c) => s + c.count, 0);
  const countB = spec.endB.connectors.reduce((s, c) => s + c.count, 0);
  const hasChassis = spec.endA.form === 'chassis' || spec.endB.form === 'chassis';
  const length = spec.lengthFt ?? spec.lengthM ?? 0;

  if (length === 0 && hasChassis) return 'Box';
  if (length === 0) return 'Adapter';
  if (spec.signalTypes.includes('power-ac') && (spec.midTaps?.length ?? 0) > 0) return 'Stringer';
  if (Math.max(countA, countB) > 2 || hasChassis) return 'Snake';
  return 'Cable';
}

function formatEnd(end: CableEnd, labelById: ReadonlyMap<string, string>): string {
  if (end.connectors.length === 0) return end.form === 'chassis' ? 'Chassis' : '—';
  const parts = end.connectors.map((c) => {
    const label = labelById.get(c.connectorType) ?? c.connectorType;
    return c.count > 1 ? `${c.count}× ${label}` : label;
  });
  const body = parts.join(' + ');
  return end.form === 'chassis' ? `[${body}]` : body;
}

/** Formats a concise one-line interconnect summary (e.g. `XLR 3-pin Female ── 25 ft ── XLR 3-pin Male`). */
export function formatInterconnectSummary(
  spec: InterconnectSpec,
  registry: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES,
): string {
  const labelById = new Map(registry.map((c) => [c.id, c.label]));
  const a = formatEnd(spec.endA, labelById);
  const b = formatEnd(spec.endB, labelById);
  if (spec.lengthFt === 0 || (spec.lengthFt == null && spec.lengthM === 0)) return `${a} ↔ ${b}`;
  const len =
    spec.lengthFt != null ? `${spec.lengthFt} ft` : spec.lengthM != null ? `${spec.lengthM} m` : '';
  const lenText = len && spec.coiled ? `${len} coiled` : len;
  const tapSuffix =
    spec.midTaps && spec.midTaps.length > 0
      ? ` (+${spec.midTaps.length} mid-tap${spec.midTaps.length === 1 ? '' : 's'})`
      : '';
  return lenText ? `${a} ── ${lenText}${tapSuffix} ── ${b}` : `${a} ── ${b}`;
}

/** A single required cable run to verify against packed/available cable inventory. */
export interface CableRunDemand {
  readonly id: string;
  readonly label: string;
  readonly signalType: string;
  readonly requiredLengthFt: number;
  /** Connector on the source/start device (the cable's end must mate with this). */
  readonly sourceConnectorType: string;
  /** Connector on the destination device (the cable's other end must mate with this). */
  readonly destinationConnectorType: string;
  /** Optional explicitly chosen cable model to allocate preferentially when available. */
  readonly preferredModelId?: string | null;
}

/** One available cable model + quantity in the event pack list or warehouse stock. */
export interface InventoryCableSupply {
  readonly modelId: string;
  readonly modelName: string;
  readonly quantity: number;
  readonly interconnect: InterconnectSpec;
}

/** Allocation verdict for a single cable run. */
export type CableRunMatchStatus = 'ok' | 'oversized_warning' | 'too_short' | 'missing';

/** Per-run verification result produced by `matchCableRunsToInventory`. */
export interface CableRunMatchResult {
  readonly runId: string;
  readonly status: CableRunMatchStatus;
  readonly matchedModelId: string | null;
  readonly matchedModelName: string | null;
  readonly allocatedLengthFt: number | null;
  readonly connectorWarning: boolean;
  readonly longestAvailableFt: number | null;
}

/** Checks whether a flying-end cable spec cleanly (or with warning) bridges `srcConn` and `dstConn`. */
export function cableMatchesEndpoints(
  spec: InterconnectSpec,
  srcConn: string,
  dstConn: string,
  registry: readonly ConnectorTypeRecord[],
): { ok: boolean; warn: boolean } {
  if (spec.endA.form !== 'flying' || spec.endB.form !== 'flying') return { ok: false, warn: false };
  const aConns = spec.endA.connectors.map((c) => c.connectorType);
  const bConns = spec.endB.connectors.map((c) => c.connectorType);

  const checkOrientation = (first: readonly string[], second: readonly string[]) => {
    let bestFirst: ConnectorMateStatus = 'incompatible';
    for (const c of first) {
      const st = checkConnectorMating(c, srcConn, registry);
      if (st === 'clean') bestFirst = 'clean';
      else if (st === 'warn' && bestFirst === 'incompatible') bestFirst = 'warn';
    }
    let bestSecond: ConnectorMateStatus = 'incompatible';
    for (const c of second) {
      const st = checkConnectorMating(c, dstConn, registry);
      if (st === 'clean') bestSecond = 'clean';
      else if (st === 'warn' && bestSecond === 'incompatible') bestSecond = 'warn';
    }
    if (bestFirst === 'incompatible' || bestSecond === 'incompatible') {
      return { ok: false, warn: false };
    }
    return { ok: true, warn: bestFirst === 'warn' || bestSecond === 'warn' };
  };

  const fwd = checkOrientation(aConns, bConns);
  const rev = checkOrientation(bConns, aConns);
  if (fwd.ok && !fwd.warn) return fwd;
  if (rev.ok && !rev.warn) return rev;
  if (fwd.ok) return fwd;
  return rev;
}

/**
 * Allocates shortest-sufficient matching cables from `supply` to `runs` (processing longest
 * runs first so short runs don't consume long cables unnecessarily). Flags `oversized_warning`
 * when the allocated cable is more than `2.5x` the required length (and >= 25 ft excess).
 */
export function matchCableRunsToInventory(
  runs: readonly CableRunDemand[],
  supply: readonly InventoryCableSupply[],
  registry: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES,
): readonly CableRunMatchResult[] {
  const remaining = supply.map((s) => ({ ...s, left: Math.max(0, s.quantity) }));
  const sortedRuns = [...runs].sort((a, b) => b.requiredLengthFt - a.requiredLengthFt);
  const resultsById = new Map<string, CableRunMatchResult>();

  for (const run of sortedRuns) {
    const compatible = remaining
      .filter((s) => s.left > 0 && s.interconnect.signalTypes.includes(run.signalType))
      .map((s) => ({
        item: s,
        len:
          s.interconnect.lengthFt ??
          (s.interconnect.lengthM != null ? s.interconnect.lengthM * 3.28084 : 0),
        mate: cableMatchesEndpoints(
          s.interconnect,
          run.sourceConnectorType,
          run.destinationConnectorType,
          registry,
        ),
      }))
      .filter((x) => x.mate.ok);

    const sufficient = compatible
      .filter((x) => x.len >= run.requiredLengthFt)
      .sort((a, b) => {
        if (run.preferredModelId) {
          const aPref = a.item.modelId === run.preferredModelId;
          const bPref = b.item.modelId === run.preferredModelId;
          if (aPref !== bPref) return aPref ? -1 : 1;
        }
        if (a.mate.warn !== b.mate.warn) return a.mate.warn ? 1 : -1;
        return a.len - b.len;
      });

    if (sufficient.length > 0) {
      const chosen = sufficient[0];
      chosen.item.left -= 1;
      const excess = chosen.len - run.requiredLengthFt;
      const isOversized = chosen.len > run.requiredLengthFt * 2.5 && excess >= 25;
      resultsById.set(run.id, {
        runId: run.id,
        status: isOversized ? 'oversized_warning' : 'ok',
        matchedModelId: chosen.item.modelId,
        matchedModelName: chosen.item.modelName,
        allocatedLengthFt: chosen.len,
        connectorWarning: chosen.mate.warn,
        longestAvailableFt: chosen.len,
      });
    } else if (compatible.length > 0) {
      const longest = Math.max(...compatible.map((c) => c.len));
      resultsById.set(run.id, {
        runId: run.id,
        status: 'too_short',
        matchedModelId: null,
        matchedModelName: null,
        allocatedLengthFt: null,
        connectorWarning: false,
        longestAvailableFt: longest,
      });
    } else {
      resultsById.set(run.id, {
        runId: run.id,
        status: 'missing',
        matchedModelId: null,
        matchedModelName: null,
        allocatedLengthFt: null,
        connectorWarning: false,
        longestAvailableFt: null,
      });
    }
  }

  return runs.map((r) => resultsById.get(r.id)!);
}
