// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared human-readable display formatters for unit statuses, derived location
 * states, event statuses, tracking modes, and category spec schema keys.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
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

/** Formats a category `SpecSchemaKey` using its friendly registry label. */
export function formatSchemaLabel(key: SpecSchemaKey | null | undefined): string {
  if (!key) return '—';
  return CATEGORY_SPEC_SCHEMAS[key]?.label ?? key.replace(/_/g, ' ');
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
