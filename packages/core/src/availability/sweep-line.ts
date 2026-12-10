// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Exact sweep-line peak concurrent demand calculator for non-transitive event overlaps.
 */

/** Demand interval `[start, end)` contributing `quantity` concurrent units. */
export interface DemandInterval {
  readonly eventId: string;
  readonly start: string;
  readonly end: string;
  readonly quantity: number;
}

/** Result of a sweep-line concurrency query over a target interval. */
export interface ConcurrentDemandResult {
  readonly peakDemand: number;
  readonly peakAt: string | null;
  readonly peakEventIds: readonly string[];
}

/**
 * Computes the exact maximum concurrent demand across all `intervals` at any point
 * overlapping `[targetStart, targetEnd)`.
 *
 * Uses half-open intervals `[start, end)` so ends are processed before starts at identical
 * timestamps (back-to-back events with zero buffer do not stack).
 */
export function maxConcurrentDemand(
  intervals: readonly DemandInterval[],
  targetStart: string,
  targetEnd: string,
): ConcurrentDemandResult {
  if (targetStart >= targetEnd || intervals.length === 0) {
    return { peakDemand: 0, peakAt: null, peakEventIds: [] };
  }

  interface Boundary {
    readonly at: string;
    readonly delta: number;
    readonly eventId: string;
  }

  const boundaries: Boundary[] = [];
  for (const iv of intervals) {
    if (iv.quantity <= 0 || iv.start >= iv.end) continue;
    // Clamp to target window [targetStart, targetEnd)
    const clippedStart = iv.start < targetStart ? targetStart : iv.start;
    const clippedEnd = iv.end > targetEnd ? targetEnd : iv.end;
    if (clippedStart >= clippedEnd) continue;

    boundaries.push({ at: clippedStart, delta: iv.quantity, eventId: iv.eventId });
    boundaries.push({ at: clippedEnd, delta: -iv.quantity, eventId: iv.eventId });
  }

  if (boundaries.length === 0) {
    return { peakDemand: 0, peakAt: null, peakEventIds: [] };
  }

  // Sort by timestamp ascending; at equal timestamps process negative deltas (ends) BEFORE starts.
  boundaries.sort((a, b) => {
    if (a.at !== b.at) return a.at < b.at ? -1 : 1;
    return a.delta - b.delta;
  });

  let current = 0;
  const activeCounts = new Map<string, number>();
  let peakDemand = 0;
  let peakAt: string | null = null;
  let peakEventIds: string[] = [];

  let i = 0;
  while (i < boundaries.length) {
    const at = boundaries[i].at;
    while (i < boundaries.length && boundaries[i].at === at) {
      const b = boundaries[i];
      current += b.delta;
      const nextEvCount = (activeCounts.get(b.eventId) ?? 0) + b.delta;
      if (nextEvCount <= 0) {
        activeCounts.delete(b.eventId);
      } else {
        activeCounts.set(b.eventId, nextEvCount);
      }
      i++;
    }

    if (current > peakDemand) {
      peakDemand = current;
      peakAt = at;
      peakEventIds = Array.from(activeCounts.keys()).sort();
    }
  }

  return { peakDemand, peakAt, peakEventIds };
}
