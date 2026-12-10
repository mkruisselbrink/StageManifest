// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Canonical UTC ISO-8601 timestamp normalization, local calendar date helpers,
 * and event reservation window calculations (including raw-end overdue checks).
 */

/** Minimal event window fields needed to compute effective availability bounds. */
export interface EventWindowInput {
  readonly startAt: string;
  readonly endAt: string;
  readonly loadOutAt?: string | null;
  readonly returnAt?: string | null;
  readonly status: 'planned' | 'packing' | 'packed' | 'on_site' | 'returned' | 'cancelled';
}

/** Resolved effective availability window for an event. */
export interface EffectiveEventWindow {
  readonly start: string;
  readonly rawEnd: string;
  readonly bufferedEnd: string;
  readonly effectiveEnd: string;
  readonly isOverdue: boolean;
}

/**
 * Normalizes an ISO timestamp string or `Date` into canonical UTC `YYYY-MM-DDTHH:MM:SS.sssZ`
 * so SQLite TEXT lexicographic comparisons are exact.
 */
export function normalizeInstant(input: string | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ISO timestamp: "${String(input)}"`);
  }
  return date.toISOString();
}

/**
 * Returns the local calendar date as `YYYY-MM-DD` without UTC day-boundary drift.
 */
export function todayIsoDate(now: Date = new Date()): string {
  const y = String(now.getFullYear()).padStart(4, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Validates that `value` is a real calendar date in `YYYY-MM-DD` format.
 */
export function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Adds `hours` (may be fractional or zero) to a canonical UTC ISO timestamp.
 */
export function addHoursToInstant(iso: string, hours: number): string {
  const baseMs = Date.parse(normalizeInstant(iso));
  if (!Number.isFinite(hours)) {
    throw new Error(`Invalid hours offset: ${String(hours)}`);
  }
  return new Date(baseMs + Math.round(hours * 3_600_000)).toISOString();
}

/**
 * Computes an event's effective availability window.
 *
 * Overdue is evaluated strictly against the unbuffered `rawEnd` (`returnAt ?? endAt`)
 * while `packing | packed | on_site`, so gear inside a turnaround buffer is never falsely
 * flagged overdue. Overlap spacing uses `max(rawEnd + turnaroundBufferHours, overdue ? now : rawEnd)`.
 */
export function effectiveEventWindow(
  event: EventWindowInput,
  nowIso: string,
  turnaroundBufferHours: number = 0,
): EffectiveEventWindow {
  const start = normalizeInstant(event.loadOutAt ?? event.startAt);
  const rawEnd = normalizeInstant(event.returnAt ?? event.endAt);
  const now = normalizeInstant(nowIso);
  const buffer = Math.max(0, turnaroundBufferHours);
  const bufferedEnd = buffer > 0 ? addHoursToInstant(rawEnd, buffer) : rawEnd;

  const isPhysicallyOut =
    event.status === 'packing' || event.status === 'packed' || event.status === 'on_site';
  const isOverdue = isPhysicallyOut && rawEnd < now;
  const effectiveEnd = isOverdue && now > bufferedEnd ? now : bufferedEnd;

  return { start, rawEnd, bufferedEnd, effectiveEnd, isOverdue };
}

/**
 * Returns `true` if half-open intervals `[aStart, aEnd)` and `[bStart, bEnd)` overlap.
 * Back-to-back events (`aEnd === bStart`) do not overlap unless a turnaround buffer is applied.
 */
export function windowsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}
