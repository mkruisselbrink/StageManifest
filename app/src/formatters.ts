// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared human-readable display formatters for unit statuses, derived location
 * states, event statuses, tracking modes, and category spec schema keys.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  type EventKind,
  type EventStatus,
  type SpecSchemaKey,
  type TrackingMode,
  type UnitStatus,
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
      return 'Readiness';
    case 'wss':
      return 'WSS';
    case 'container_child':
      return 'Container';
    default:
      return source.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/** Formats a UTC ISO timestamp in the configured IANA `timeZone` (`INSTANCE_TIMEZONE`). */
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
      ...(timeZone ? { timeZone } : {}),
    }).format(d);
  } catch {
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
}

/** Formats a short calendar date (`Jul 18, 2026`) in the configured `timeZone`. */
export function formatShortDate(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return '—';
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

/** Formats a start–end date/time window cleanly in the configured `timeZone`. */
export function formatDateRange(startIso: string, endIso: string, timeZone?: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startIso} – ${endIso}`;
  }
  const sameDay = formatShortDate(startIso, timeZone) === formatShortDate(endIso, timeZone);
  if (sameDay) {
    try {
      const endTime = new Intl.DateTimeFormat(undefined, {
        hour: 'numeric',
        minute: '2-digit',
        ...(timeZone ? { timeZone } : {}),
      }).format(end);
      return `${formatDateTime(startIso, timeZone)} – ${endTime}`;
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
