// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Timezone-aware date/time display formatters and `<input type="datetime-local">`
 * conversions respecting `INSTANCE_TIMEZONE`.
 */

/** Extracts a short timezone abbreviation (e.g. `PDT`, `UTC`) for the given IANA timezone. */
export function formatTimezoneShort(timeZone?: string, refDate: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat(undefined, {
      ...(timeZone ? { timeZone } : {}),
      timeZoneName: 'short',
    }).formatToParts(refDate);
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? timeZone ?? 'Local';
  } catch {
    return timeZone ?? 'Local';
  }
}

function getTimeZoneDateParts(
  date: Date,
  timeZone?: string,
): { y: number; mo: number; d: number; h: number; mi: number; s: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    ...(timeZone ? { timeZone } : {}),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const rawHour = get('hour');
  return {
    y: get('year'),
    mo: get('month'),
    d: get('day'),
    h: rawHour === 24 ? 0 : rawHour,
    mi: get('minute'),
    s: get('second'),
  };
}

/** Returns today's calendar date (`YYYY-MM-DD`) in the configured `timeZone`. */
export function todayDateInTimeZone(timeZone?: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  try {
    const p = getTimeZoneDateParts(new Date(), timeZone);
    return `${p.y}-${pad(p.mo)}-${pad(p.d)}`;
  } catch {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }
}

/** Formats a UTC ISO timestamp as a `YYYY-MM-DDTHH:MM` string for `<input type="datetime-local">` in `timeZone`. */
export function formatIsoForDatetimeInput(iso: string, timeZone?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  try {
    const p = getTimeZoneDateParts(d, timeZone);
    return `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
  } catch {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}

/** Parses a `<input type="datetime-local">` value (`YYYY-MM-DDTHH:MM`) in `timeZone` to a canonical UTC ISO string. */
export function parseDatetimeInputInTimezone(localStr: string, timeZone?: string): string {
  const trimmed = localStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) {
    return new Date(trimmed).toISOString();
  }
  const y = Number(match[1]);
  const mo = Number(match[2]);
  const d = Number(match[3]);
  const h = Number(match[4]);
  const mi = Number(match[5]);
  const s = Number(match[6] ?? 0);
  if (!timeZone) {
    return new Date(y, mo - 1, d, h, mi, s).toISOString();
  }
  const targetUtcMs = Date.UTC(y, mo - 1, d, h, mi, s);
  let guess = targetUtcMs;
  try {
    for (let i = 0; i < 2; i++) {
      const wall = getTimeZoneDateParts(new Date(guess), timeZone);
      const wallMs = Date.UTC(wall.y, wall.mo - 1, wall.d, wall.h, wall.mi, wall.s);
      const diff = targetUtcMs - wallMs;
      guess += diff;
      if (diff === 0) break;
    }
    return new Date(guess).toISOString();
  } catch {
    return new Date(y, mo - 1, d, h, mi, s).toISOString();
  }
}

/** Formats a UTC ISO timestamp in the configured IANA `timeZone` (`INSTANCE_TIMEZONE`) with timezone abbreviation. */
export function formatDateTime(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
      ...(timeZone ? { timeZone } : {}),
    }).format(d);
  } catch {
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    });
  }
}

/** Formats a short calendar date (`Jul 18, 2026`), preserving date-only `YYYY-MM-DD` strings without UTC day-shift. */
export function formatShortDate(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const mid = new Date(`${iso}T12:00:00.000Z`);
    if (!Number.isNaN(mid.getTime())) {
      return new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(mid);
    }
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      ...(timeZone ? { timeZone } : {}),
    }).format(d);
  } catch {
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }
}

/** Formats a start–end date/time window cleanly in the configured `timeZone` with timezone abbreviation. */
export function formatDateRange(startIso: string, endIso: string, timeZone?: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startIso} – ${endIso}`;
  }
  const sameDay = formatShortDate(startIso, timeZone) === formatShortDate(endIso, timeZone);
  if (sameDay) {
    try {
      const startPart = new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        ...(timeZone ? { timeZone } : {}),
      }).format(start);
      const endTime = new Intl.DateTimeFormat(undefined, {
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short',
        ...(timeZone ? { timeZone } : {}),
      }).format(end);
      return `${startPart} – ${endTime}`;
    } catch {
      return `${formatDateTime(startIso, timeZone)} – ${formatDateTime(endIso, timeZone)}`;
    }
  }
  return `${formatDateTime(startIso, timeZone)} – ${formatDateTime(endIso, timeZone)}`;
}
