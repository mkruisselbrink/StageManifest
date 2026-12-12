// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Structured port, requirement, capability, and internal container satisfaction types.
 */

/** Physical signal/power port declared on an `ItemModel` (used for cable, power, and Event Patch List verification). */
export interface ModelPort {
  readonly direction: 'in' | 'out' | 'bidirectional';
  readonly connector: string;
  /** Primary signal type carried by this port (retained for single-signal compatibility). */
  readonly signal: string;
  /** Optional full list of signal types supported by a multi-mode/combo port. */
  readonly signals?: readonly string[];
  readonly count: number;
  readonly phantomPowerRequired?: boolean;
  /** Human port name (for `count === 1`) or bank prefix (for `count > 1`, e.g. `"Aux"` -> `"Aux 1–8"`). */
  readonly label?: string;
  /** Starting channel number when `count > 1` and `label` is set (defaults to `1`, e.g. `5` -> `"In 5–8"`). */
  readonly startNumber?: number;
}

/** Formats a port's human label, appending `start–end` when `count > 1` (e.g. `"In 5–8"`). */
export function formatPortLabel(
  port: Pick<ModelPort, 'label' | 'count' | 'startNumber'>,
): string | null {
  const trimmed = port.label?.trim() ?? '';
  if (!trimmed) return null;
  const count = Math.max(1, Math.trunc(port.count));
  if (count <= 1) return trimmed;
  if (port.startNumber === undefined && /\d+\s*[–-]\s*\d+$/.test(trimmed)) {
    return trimmed;
  }
  const start = Math.max(1, Math.trunc(port.startNumber ?? 1));
  return `${trimmed} ${start}–${start + count - 1}`;
}

/** Expands a `ModelPort` bank into individual numbered port names (e.g. `["In 5", "In 6", "In 7", "In 8"]`). */
export function expandPortNames(
  port: Pick<ModelPort, 'label' | 'count' | 'startNumber'>,
): readonly string[] {
  const trimmed = port.label?.trim() ?? '';
  const count = Math.max(1, Math.trunc(port.count));
  if (count <= 1) return [trimmed || 'Port 1'];
  const start = Math.max(1, Math.trunc(port.startNumber ?? 1));
  const prefix = trimmed || 'Port';
  return Array.from({ length: count }, (_, i) => `${prefix} ${start + i}`);
}

/** Returns the deduplicated list of signal type IDs supported by a `ModelPort`. */
export function getPortSignals(port: Pick<ModelPort, 'signal' | 'signals'>): readonly string[] {
  const raw = port.signals && port.signals.length > 0 ? port.signals : [port.signal];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of raw) {
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/** Cable, power, stand, battery, or mate requirement declared per unit of an `ItemModel`. */
export interface ModelRequirement {
  /** Logical requirement kind from the canonical vocabulary (e.g. `'xlr-cable'`, `'iec-c13-power'`). */
  readonly kind: string;
  /** Human-readable label shown in the Event Readiness panel. */
  readonly label?: string;
  /** Quantity required per 1 unit of this model (must be >= 1). */
  readonly quantity: number;
  /** If true, satisfied automatically when mounted inside a container providing `kind` internally. */
  readonly satisfiableInternally?: boolean;
}

/** Capability provided per 1 unit of an `ItemModel` to satisfy event requirements. */
export interface ModelCapability {
  /** Primary canonical requirement kind provided (e.g. `'xlr-cable'`, `'cat-box-send'`). */
  readonly kind: string;
  /** Optional additional requirement kinds this item can satisfy (allocated via exact max-flow). */
  readonly satisfiesKinds?: readonly string[];
  /** Capacity provided per 1 unit of this model (e.g. `1` for an XLR cable, `6` for a power strip). */
  readonly capacity: number;
}

/** Requirement satisfied internally for mounted children inside a container/rack. */
export interface InternalProvision {
  readonly kind: string;
  /** Optional outlet/channel cap (e.g. `8` for an 8-outlet rack power strip; omit for unlimited). */
  readonly capacity?: number;
}
