// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Derives a serialized unit's current operational whereabouts ("Where is it now?").
 */

import type { AssetUnit, Location } from '../types/catalog.js';
import type { EventUnitAssignment, StageEvent } from '../types/events.js';

/** Derived physical/operational state of a serialized unit. */
export type DerivedUnitLocationState =
  | 'on_site'
  | 'packed'
  | 'packing'
  | 'missing'
  | 'needs_repair'
  | 'retired'
  | 'in_container'
  | 'at_location'
  | 'unassigned';

/** Human- and UI-friendly whereabouts summary for a single unit. */
export interface DerivedUnitLocation {
  readonly state: DerivedUnitLocationState;
  readonly activeEvent: Pick<StageEvent, 'id' | 'name' | 'status'> | null;
  /** Ancestor container chain ordered from immediate parent to outermost container. */
  readonly containerChain: readonly Pick<AssetUnit, 'id' | 'assetTag' | 'name'>[];
  readonly homeLocation: Pick<Location, 'id' | 'name'> | null;
}

/** Lookup context for `deriveUnitLocation`. */
export interface UnitLocationContext {
  readonly unitsById: ReadonlyMap<string, AssetUnit>;
  readonly locationsById: ReadonlyMap<string, Location>;
  readonly eventsById: ReadonlyMap<string, StageEvent>;
  readonly assignments: readonly EventUnitAssignment[];
}

function buildContainerChain(
  unit: AssetUnit,
  unitsById: ReadonlyMap<string, AssetUnit>,
): Pick<AssetUnit, 'id' | 'assetTag' | 'name'>[] {
  const chain: Pick<AssetUnit, 'id' | 'assetTag' | 'name'>[] = [];
  const seen = new Set<string>([unit.id]);
  let parentId = unit.parentUnitId;
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = unitsById.get(parentId);
    if (!parent) break;
    chain.push({ id: parent.id, assetTag: parent.assetTag, name: parent.name });
    parentId = parent.parentUnitId;
  }
  return chain;
}

/**
 * Computes a serialized unit's current derived location and status.
 * Precedence: active event (`on_site` > `packed` > `packing`) -> unit status (`missing` | `needs_repair` | `retired`)
 * -> mounted/stored parent container -> home location -> unassigned.
 */
export function deriveUnitLocation(unit: AssetUnit, ctx: UnitLocationContext): DerivedUnitLocation {
  const containerChain = buildContainerChain(unit, ctx.unitsById);
  const outermostParentId =
    containerChain.length > 0 ? containerChain[containerChain.length - 1].id : unit.id;
  // Nested units always inherit home location from their outermost container.
  const effectiveLocId =
    containerChain.length > 0
      ? (ctx.unitsById.get(outermostParentId)?.homeLocationId ?? null)
      : unit.homeLocationId;
  const loc = effectiveLocId ? (ctx.locationsById.get(effectiveLocId) ?? null) : null;
  const homeLocation = loc ? { id: loc.id, name: loc.name } : null;

  const activePriority: Readonly<Record<string, number>> = {
    on_site: 3,
    packed: 2,
    packing: 1,
  };

  let bestEvent: StageEvent | null = null;
  let bestPrio = 0;

  for (const a of ctx.assignments) {
    if (a.unitId !== unit.id || a.returnedAt !== null) continue;
    const ev = ctx.eventsById.get(a.eventId);
    if (!ev) continue;
    const prio = activePriority[ev.status] ?? 0;
    if (prio > bestPrio) {
      bestPrio = prio;
      bestEvent = ev;
    }
  }

  if (bestEvent) {
    const state = bestEvent.status as 'on_site' | 'packed' | 'packing';
    return {
      state,
      activeEvent: { id: bestEvent.id, name: bestEvent.name, status: bestEvent.status },
      containerChain,
      homeLocation,
    };
  }

  if (unit.status === 'missing' || unit.status === 'needs_repair' || unit.status === 'retired') {
    return {
      state: unit.status,
      activeEvent: null,
      containerChain,
      homeLocation,
    };
  }

  if (containerChain.length > 0) {
    return {
      state: 'in_container',
      activeEvent: null,
      containerChain,
      homeLocation,
    };
  }

  if (homeLocation) {
    return {
      state: 'at_location',
      activeEvent: null,
      containerChain,
      homeLocation,
    };
  }

  return {
    state: 'unassigned',
    activeEvent: null,
    containerChain,
    homeLocation: null,
  };
}
