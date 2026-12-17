// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * User-editable Wireless System Families taxonomy registry (`wireless_families`),
 * seeded starter records (including cross-compatible pairs like EW-D ↔ EW-DX),
 * and connected-component compatibility group resolution for RF Overview and
 * Event Wireless Readiness.
 */

import { normalizeSystemFamily } from '../specs/schema-registry.js';

/** User-editable Wireless System Family taxonomy record (seeded from `DEFAULT_WIRELESS_FAMILIES`). */
export interface WirelessFamilyRecord {
  /** Canonical normalized slug (e.g. `'sennheiser-ew-d'`, `'sennheiser-ew-dx'`). */
  readonly id: string;
  /** Human-readable display label (e.g. `'Sennheiser EW-D'`). */
  readonly label: string;
  /** Bidirectional list of compatible `WirelessFamilyRecord.id` values. */
  readonly compatibleWith: readonly string[];
  readonly isBuiltin: boolean;
  readonly sortOrder: number;
  readonly notes: string;
}

/** Starter Wireless System Families seeded idempotently into SQLite `wireless_families`. */
export const DEFAULT_WIRELESS_FAMILIES: readonly WirelessFamilyRecord[] = [
  {
    id: 'sennheiser-ew-d',
    label: 'Sennheiser EW-D',
    compatibleWith: ['sennheiser-ew-dx'],
    isBuiltin: true,
    sortOrder: 10,
    notes: 'Compatible with Sennheiser EW-DX transmitters/receivers in matching frequency bands.',
  },
  {
    id: 'sennheiser-ew-dx',
    label: 'Sennheiser EW-DX',
    compatibleWith: ['sennheiser-ew-d'],
    isBuiltin: true,
    sortOrder: 20,
    notes: 'Compatible with Sennheiser EW-D transmitters/receivers in matching frequency bands.',
  },
  {
    id: 'sennheiser-ew-g3',
    label: 'Sennheiser EW G3',
    compatibleWith: ['sennheiser-ew-g4'],
    isBuiltin: true,
    sortOrder: 30,
    notes: 'Analog Evolution Wireless G3; compatible with EW G4 in matching bands.',
  },
  {
    id: 'sennheiser-ew-g4',
    label: 'Sennheiser EW G4',
    compatibleWith: ['sennheiser-ew-g3'],
    isBuiltin: true,
    sortOrder: 40,
    notes: 'Analog Evolution Wireless G4; compatible with EW G3 in matching bands.',
  },
  {
    id: 'sennheiser-ew-iem-g4',
    label: 'Sennheiser EW IEM G4',
    compatibleWith: [],
    isBuiltin: true,
    sortOrder: 50,
    notes: 'Evolution Wireless G4 In-Ear Monitoring system.',
  },
  {
    id: 'shure-ulx-d',
    label: 'Shure ULX-D',
    compatibleWith: [],
    isBuiltin: true,
    sortOrder: 60,
    notes: '',
  },
  {
    id: 'shure-qlx-d',
    label: 'Shure QLX-D',
    compatibleWith: [],
    isBuiltin: true,
    sortOrder: 70,
    notes: '',
  },
  {
    id: 'shure-axient-digital',
    label: 'Shure Axient Digital',
    compatibleWith: [],
    isBuiltin: true,
    sortOrder: 80,
    notes: '',
  },
  {
    id: 'shure-slx-d',
    label: 'Shure SLX-D',
    compatibleWith: [],
    isBuiltin: true,
    sortOrder: 90,
    notes: '',
  },
  {
    id: 'shure-psm300',
    label: 'Shure PSM 300',
    compatibleWith: [],
    isBuiltin: true,
    sortOrder: 100,
    notes: '',
  },
  {
    id: 'shure-psm900',
    label: 'Shure PSM 900',
    compatibleWith: ['shure-psm1000'],
    isBuiltin: true,
    sortOrder: 110,
    notes: 'Compatible with Shure PSM 1000 in matching frequency bands.',
  },
  {
    id: 'shure-psm1000',
    label: 'Shure PSM 1000',
    compatibleWith: ['shure-psm900'],
    isBuiltin: true,
    sortOrder: 120,
    notes: 'Compatible with Shure PSM 900 in matching frequency bands.',
  },
  {
    id: 'xvive-u4',
    label: 'Xvive U4',
    compatibleWith: [],
    isBuiltin: true,
    sortOrder: 130,
    notes: '2.4 GHz wireless IEM system.',
  },
];

/** Resolved compatibility group for a wireless system family. */
export interface WirelessCompatibilityGroup {
  /** Deterministic key for the connected component (sorted IDs joined by `'+'`). */
  readonly groupKey: string;
  /** Sorted normalized family IDs in this compatibility group. */
  readonly memberIds: readonly string[];
}

/** Pre-computed undirected connected-component lookup for wireless family compatibility. */
export interface WirelessCompatibilityMap {
  readonly groupByFamilyId: ReadonlyMap<string, WirelessCompatibilityGroup>;
  readonly labelByFamilyId: ReadonlyMap<string, string>;
}

/**
 * Builds an undirected connected-component map from `WirelessFamilyRecord.compatibleWith`.
 * Treats links symmetrically so compatibility is reflexive, symmetric, and transitive.
 */
export function buildWirelessCompatibilityMap(
  families: readonly WirelessFamilyRecord[] = [],
): WirelessCompatibilityMap {
  const adjacency = new Map<string, Set<string>>();
  const labelByFamilyId = new Map<string, string>();

  const ensureNode = (rawId: string): string | null => {
    const id = normalizeSystemFamily(rawId);
    if (!id || id === 'any') return null;
    if (!adjacency.has(id)) adjacency.set(id, new Set<string>());
    return id;
  };

  for (const fam of families) {
    const id = ensureNode(fam.id);
    if (!id) continue;
    labelByFamilyId.set(id, fam.label.trim() || fam.id);
    for (const compatRaw of fam.compatibleWith) {
      const other = ensureNode(compatRaw);
      if (!other || other === id) continue;
      adjacency.get(id)!.add(other);
      adjacency.get(other)!.add(id);
    }
  }

  const visited = new Set<string>();
  const groupByFamilyId = new Map<string, WirelessCompatibilityGroup>();

  for (const startId of adjacency.keys()) {
    if (visited.has(startId)) continue;
    const queue: string[] = [startId];
    visited.add(startId);
    const members: string[] = [];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      members.push(curr);
      for (const next of adjacency.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }

    members.sort((a, b) => a.localeCompare(b));
    const group: WirelessCompatibilityGroup = {
      groupKey: members.join('+'),
      memberIds: members,
    };
    for (const m of members) {
      groupByFamilyId.set(m, group);
    }
  }

  return { groupByFamilyId, labelByFamilyId };
}

/**
 * Resolves a raw `systemFamily` string to its canonical compatibility group key.
 * When `compatMap` has no entry for the normalized family, returns the normalized family itself.
 */
export function resolveWirelessFamilyGroupKey(
  rawSystemFamily: string | null | undefined,
  compatMap?: WirelessCompatibilityMap,
): string {
  const normalized = normalizeSystemFamily(rawSystemFamily);
  if (!compatMap || normalized === 'any') return normalized;
  return compatMap.groupByFamilyId.get(normalized)?.groupKey ?? normalized;
}
