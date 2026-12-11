// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared human-readable display formatters for unit statuses, derived location
 * states, event statuses, tracking modes, and category spec schema keys.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  type AttachmentKind,
  type ConnectorGender,
  type EventKind,
  type EventStatus,
  type SpecSchemaKey,
  type TrackingMode,
  type UnitBindingMode,
  type UnitStatus,
  type UserRole,
} from '@stagemanifest/core';

/** Formats a stored `UnitStatus` for display badges. */
export function formatUnitStatus(status: UnitStatus | string): string {
  switch (status) {
    case 'available':
      return 'Available';
    case 'needs_repair':
      return 'Needs Repair';
    case 'missing':
      return 'Missing';
    case 'retired':
      return 'Retired';
    default:
      return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Formats a derived unit location state (`in_container`, `at_location`, etc.). */
export function formatLocationState(state: string): string {
  switch (state) {
    case 'in_container':
      return 'In Container';
    case 'at_location':
      return 'At Location';
    case 'on_event':
      return 'On Event';
    case 'packed_for_event':
      return 'Packed for Event';
    case 'unassigned':
      return 'Unassigned';
    default:
      return state.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Formats an `EventStatus` for display badges. */
export function formatEventStatus(status: EventStatus | string): string {
  switch (status) {
    case 'planned':
      return 'Planned';
    case 'packing':
      return 'Packing';
    case 'packed':
      return 'Packed';
    case 'on_site':
      return 'On Site';
    case 'returned':
      return 'Returned';
    case 'cancelled':
      return 'Cancelled';
    default:
      return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Formats a `TrackingMode` (`serialized`, `bulk`, `consumable`). */
export function formatTrackingMode(mode: TrackingMode | string): string {
  switch (mode) {
    case 'serialized':
      return 'Serialized';
    case 'bulk':
      return 'Bulk';
    case 'consumable':
      return 'Consumable';
    default:
      return mode;
  }
}

/** Formats an `EventKind` (`gig`, `loan`, `repair`). */
export function formatEventKind(kind: EventKind | string): string {
  switch (kind) {
    case 'gig':
      return 'Gig';
    case 'loan':
      return 'Loan';
    case 'repair':
      return 'Repair';
    default:
      return kind.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Formats a container `mountKind` (`mounted`, `stored`, `attached`). */
export function formatMountKind(kind: string | null | undefined): string {
  if (!kind) return '—';
  switch (kind) {
    case 'mounted':
      return 'Mounted';
    case 'stored':
      return 'Stored';
    case 'attached':
      return 'Attached';
    default:
      return kind.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Formats an `EventItemSource` (`manual`, `kit`, `requirement`, `wss`, `container_child`). */
export function formatItemSource(source: string): string {
  switch (source) {
    case 'manual':
      return 'Manual';
    case 'kit':
      return 'Kit';
    case 'requirement':
    case 'auto_requirement':
      return 'Readiness';
    case 'wss':
    case 'wss_import':
      return 'WSS Import';
    case 'container_child':
      return 'Container';
    default:
      return source.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Formats a `UserRole` (`admin` -> `Admin`, `crew` -> `Crew`). */
export function formatUserRole(role: UserRole | string): string {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'crew':
      return 'Crew';
    default:
      return role.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Formats a `UnitBindingMode` (`assigned`, `pinned`, `container_child`). */
export function formatBindingMode(mode: UnitBindingMode | string): string {
  switch (mode) {
    case 'assigned':
      return 'Assigned';
    case 'pinned':
      return 'Pinned';
    case 'container_child':
      return 'Container Child';
    default:
      return mode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Formats an `AttachmentKind` (`photo`, `manual_pdf`, `datasheet_pdf`, `wss_speaker`, `receipt`, `other`). */
export function formatAttachmentKind(kind: AttachmentKind | string): string {
  switch (kind) {
    case 'photo':
      return 'Photo';
    case 'manual_pdf':
      return 'Manual (PDF)';
    case 'datasheet_pdf':
      return 'Datasheet (PDF)';
    case 'wss_speaker':
      return 'WebSpeakerSim';
    case 'gll_summary':
      return 'GLL Summary';
    case 'receipt':
      return 'Receipt';
    case 'other':
      return 'Other';
    default:
      return kind.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Formats a `ConnectorGender` (`male`, `female`, `hermaphroditic`). */
export function formatConnectorGender(gender: ConnectorGender | string): string {
  switch (gender) {
    case 'male':
      return 'Male';
    case 'female':
      return 'Female';
    case 'hermaphroditic':
      return 'Hermaphroditic';
    default:
      return gender.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Returns the shared badge class for a `UnitStatus` (`Missing` uses `badge-danger` everywhere). */
export function unitStatusBadgeClass(status: UnitStatus | string): string {
  switch (status) {
    case 'available':
      return 'badge-ok';
    case 'needs_repair':
      return 'badge-warn';
    case 'missing':
      return 'badge-danger';
    default:
      return '';
  }
}

/** Returns the shared semantic badge class for an `EventStatus`. */
export function eventStatusBadgeClass(status: EventStatus | string): string {
  switch (status) {
    case 'packing':
      return 'badge-warn';
    case 'packed':
      return 'badge-accent';
    case 'on_site':
      return 'badge-info';
    case 'returned':
      return 'badge-ok';
    case 'cancelled':
      return 'badge-danger';
    default:
      return '';
  }
}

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

/** Formats a category `SpecSchemaKey` using its friendly registry label. */
export function formatSchemaLabel(key: SpecSchemaKey | null | undefined): string {
  if (!key) return '—';
  return CATEGORY_SPEC_SCHEMAS[key]?.label ?? key.replace(/_/g, ' ');
}

const SPEC_ENUM_LABELS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  role: {
    main: 'Main / FOH',
    sub: 'Subwoofer',
    monitor: 'Monitor / Wedge',
    fill: 'Fill / Delay',
  },
  wirelessType: {
    'mic-tx': 'Mic Transmitter',
    'mic-rx': 'Mic Receiver',
    'iem-tx': 'IEM Transmitter',
    'iem-rx': 'IEM Receiver',
    antenna: 'Antenna',
    distro: 'RF Distro',
    capsule: 'Mic Capsule',
    other: 'Other',
  },
};

/** Formats a structured AV specification value, humanizing known enum tokens. */
export function formatSpecValue(fieldKey: string, val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (Array.isArray(val)) return val.map((item) => formatSpecValue(fieldKey, item)).join(', ');
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  const str = String(val);
  return SPEC_ENUM_LABELS[fieldKey]?.[str] ?? str;
}

/** Returns ARIA `aria-sort` attribute value for a sortable table column. */
export function ariaSortValue(
  activeKey: string,
  colKey: string,
  dir: 'asc' | 'desc',
): 'ascending' | 'descending' | 'none' {
  if (activeKey !== colKey) return 'none';
  return dir === 'asc' ? 'ascending' : 'descending';
}
