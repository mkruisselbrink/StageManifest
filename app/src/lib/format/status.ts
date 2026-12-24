// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Human-readable display formatters for unit/event statuses, roles, tracking
 * modes, binding modes, category spec schemas, and sortable ARIA attributes.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  formatStandTypeLabel,
  type ConnectorGender,
  type EventKind,
  type EventStatus,
  type SpecSchemaKey,
  type TrackingMode,
  type UnitBindingMode,
  type UnitStatus,
  type UserRole,
} from '@stagemanifest/core';
export { formatAttachmentKind } from '@stagemanifest/core';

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

/** Formats an `EventItemSource` (`manual`, `kit`, `requirement`, `wss_import`, `container_child`). */
export function formatItemSource(source: string): string {
  switch (source) {
    case 'manual':
      return 'Manually Added';
    case 'kit':
      return 'Kit';
    case 'requirement':
      return 'Stage Plot';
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
  if (fieldKey === 'standType') return formatStandTypeLabel(str);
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
