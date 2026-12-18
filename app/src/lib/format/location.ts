// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Human-readable formatting for derived unit location states and container mount relations. */

import type { MountKind } from '@stagemanifest/core';

/** Formats a derived unit location state (`in_container`, `at_location`, etc.), respecting `mountKind`. */
export function formatLocationState(state: string, mountKind?: MountKind | null): string {
  switch (state) {
    case 'in_container':
      if (mountKind === 'attached') return 'Attached';
      if (mountKind === 'mounted') return 'Mounted';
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

/** Returns the natural preposition for a unit's parent relation (`Attached to`, `Mounted in`, or `Inside`). */
export function formatParentRelationPrefix(mountKind?: MountKind | null): string {
  if (mountKind === 'attached') return 'Attached to';
  if (mountKind === 'mounted') return 'Mounted in';
  return 'Inside';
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
