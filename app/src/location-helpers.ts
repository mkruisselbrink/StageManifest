// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Location hierarchy formatting and session-scoped default home location helpers.
 */

import type { AssetUnit, Location } from '@stagemanifest/core';

const LAST_LOCATION_STORAGE_KEY = 'sm-last-location-id';

/** Builds a full `Parent › Child` path string for a location ID. */
export function formatLocationPath(
  locationId: string | null | undefined,
  locations: readonly Location[],
): string {
  if (!locationId) return '—';
  const byId = new Map(locations.map((l) => [l.id, l]));
  const parts: string[] = [];
  const seen = new Set<string>();
  let cur = byId.get(locationId);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    parts.unshift(cur.name);
    cur = cur.parentLocationId ? byId.get(cur.parentLocationId) : undefined;
  }
  return parts.length > 0 ? parts.join(' › ') : '—';
}

/** Returns locations sorted hierarchically (parents before children, alphabetical within siblings). */
export function sortLocationsHierarchically(
  locations: readonly Location[],
): ReadonlyArray<{ readonly location: Location; readonly path: string; readonly depth: number }> {
  const byId = new Map(locations.map((l) => [l.id, l]));
  const items = locations.map((loc) => {
    const parts: string[] = [];
    const seen = new Set<string>();
    let cur: Location | undefined = loc;
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      parts.unshift(cur.name);
      cur = cur.parentLocationId ? byId.get(cur.parentLocationId) : undefined;
    }
    return {
      location: loc,
      path: parts.join(' › '),
      depth: Math.max(0, parts.length - 1),
    };
  });
  return items.sort((a, b) => a.path.localeCompare(b.path));
}

/** Saves the last selected location ID in `sessionStorage` for ergonomic form defaults. */
export function rememberLastLocationId(locationId: string | null): void {
  try {
    if (locationId) {
      sessionStorage.setItem(LAST_LOCATION_STORAGE_KEY, locationId);
    }
  } catch {
    // Ignore restricted storage environments
  }
}

/**
 * Picks the best default `Home Location` ID for new units / stock pools:
 * 1. Last location chosen in this browser session (if still present), else
 * 2. First top-level root location (`parentLocationId === null`, alphabetical), else
 * 3. First available location, or `''`.
 */
export function getDefaultHomeLocationId(locations: readonly Location[]): string {
  if (locations.length === 0) return '';
  try {
    const remembered = sessionStorage.getItem(LAST_LOCATION_STORAGE_KEY);
    if (remembered && locations.some((l) => l.id === remembered)) {
      return remembered;
    }
  } catch {
    // Ignore storage failures
  }
  const roots = locations
    .filter((l) => l.parentLocationId === null)
    .sort((a, b) => a.name.localeCompare(b.name));
  if (roots.length > 0) return roots[0]!.id;
  return [...locations].sort((a, b) => a.name.localeCompare(b.name))[0]!.id;
}

/** Walks up a unit's parent container chain to find the inherited `homeLocationId`. */
export function resolveInheritedLocationId(
  parentUnitId: string | null | undefined,
  unitsById: ReadonlyMap<string, AssetUnit>,
): string {
  const seen = new Set<string>();
  let cur = parentUnitId ? unitsById.get(parentUnitId) : undefined;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    if (!cur.parentUnitId) return cur.homeLocationId ?? '';
    cur = unitsById.get(cur.parentUnitId);
  }
  return '';
}
