// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Dynamic container expansion during `planned` state and idempotent snapshot
 * materialization on `planned -> packing` (and mid-pack container additions).
 */

import { createId } from '../id.js';
import type { AssetUnit, BulkStock } from '../types/catalog.js';
import type { EventContainerOverride, EventItem, EventUnitAssignment } from '../types/events.js';

/** Implied serialized child unit discovered by expanding a container on an event. */
export interface ExpandedChildUnit {
  readonly parentEventItemId: string;
  readonly packContainerUnitId: string;
  readonly unit: AssetUnit;
  readonly isSwapped: boolean;
}

/** Implied bulk/consumable cargo discovered inside a container on an event. */
export interface ExpandedChildBulk {
  readonly parentEventItemId: string;
  readonly packContainerUnitId: string;
  readonly bulkStock: BulkStock;
}

/** Result of expanding all containers on a planned event. */
export interface EventContainerExpansion {
  readonly childUnits: readonly ExpandedChildUnit[];
  readonly childBulk: readonly ExpandedChildBulk[];
  readonly excludedUnitIds: ReadonlySet<string>;
  readonly excludedBulkStockIds: ReadonlySet<string>;
}

/** Inputs required for container expansion and snapshot materialization. */
export interface ExpandEventContainersInput {
  readonly eventId: string;
  readonly eventItems: readonly EventItem[];
  readonly assignments: readonly EventUnitAssignment[];
  readonly overrides: readonly EventContainerOverride[];
  readonly units: readonly AssetUnit[];
  readonly bulkStock: readonly BulkStock[];
}

/** New concrete rows to insert when materializing a packing snapshot (idempotent). */
export interface MaterializedPackSnapshot {
  readonly newEventItems: readonly EventItem[];
  readonly newAssignments: readonly EventUnitAssignment[];
  readonly updatedEventItemQuantities: ReadonlyArray<{
    readonly id: string;
    readonly quantity: number;
  }>;
}

/**
 * Recursively expands all containers bound on an event, applying `event_container_overrides`
 * (`exclude` and `swap`) and deduplicating units already explicitly assigned.
 */
export function expandPlannedEventContainers(
  input: ExpandEventContainersInput,
): EventContainerExpansion {
  const unitsById = new Map<string, AssetUnit>();
  const childrenByParent = new Map<string, AssetUnit[]>();
  for (const u of input.units) {
    unitsById.set(u.id, u);
    if (u.parentUnitId) {
      const list = childrenByParent.get(u.parentUnitId) ?? [];
      list.push(u);
      childrenByParent.set(u.parentUnitId, list);
    }
  }

  const bulkByContainer = new Map<string, BulkStock[]>();
  for (const pool of input.bulkStock) {
    if (pool.containerUnitId && pool.quantity > 0) {
      const list = bulkByContainer.get(pool.containerUnitId) ?? [];
      list.push(pool);
      bulkByContainer.set(pool.containerUnitId, list);
    }
  }

  const excludedUnitIds = new Set<string>();
  const excludedBulkStockIds = new Set<string>();
  const swapByTargetUnitId = new Map<string, string>();

  for (const ov of input.overrides) {
    if (ov.eventId !== input.eventId) continue;
    if (ov.action === 'exclude') {
      if (ov.targetUnitId) excludedUnitIds.add(ov.targetUnitId);
      if (ov.targetBulkStockId) excludedBulkStockIds.add(ov.targetBulkStockId);
    } else if (ov.action === 'swap' && ov.targetUnitId && ov.replacementUnitId) {
      swapByTargetUnitId.set(ov.targetUnitId, ov.replacementUnitId);
    }
  }

  const eventAssignments = input.assignments.filter((a) => a.eventId === input.eventId);
  const alreadyAssignedUnitIds = new Set<string>(eventAssignments.map((a) => a.unitId));
  const explicitlyAssignedUnitIds = new Set<string>(
    eventAssignments.filter((a) => a.bindingMode !== 'container_child').map((a) => a.unitId),
  );
  const alreadyMaterializedBulkIds = new Set<string>(
    input.eventItems
      .filter((item) => item.source === 'container_child' && item.sourceBulkStockId !== null)
      .map((item) => item.sourceBulkStockId!),
  );

  const visitedContainers = new Set<string>();
  const emittedUnitIds = new Set<string>();
  const childUnits: ExpandedChildUnit[] = [];
  const childBulk: ExpandedChildBulk[] = [];

  const walkContainer = (containerUnitId: string, rootEventItemId: string): void => {
    if (visitedContainers.has(containerUnitId)) return;
    visitedContainers.add(containerUnitId);

    for (const child of childrenByParent.get(containerUnitId) ?? []) {
      if (excludedUnitIds.has(child.id)) continue;

      const swapId = swapByTargetUnitId.get(child.id);
      const effectiveUnit = swapId ? unitsById.get(swapId) : child;
      if (!effectiveUnit) continue;

      if (!alreadyAssignedUnitIds.has(effectiveUnit.id) && !emittedUnitIds.has(effectiveUnit.id)) {
        emittedUnitIds.add(effectiveUnit.id);
        childUnits.push({
          parentEventItemId: rootEventItemId,
          packContainerUnitId: containerUnitId,
          unit: effectiveUnit,
          isSwapped: Boolean(swapId),
        });
      }

      // Recurse into nested containers unless the child is independently assigned
      // on this event (in which case the outer assignment loop walks it under its
      // own `eventItemId` without stealing `parentEventItemId`).
      if (!explicitlyAssignedUnitIds.has(effectiveUnit.id)) {
        walkContainer(effectiveUnit.id, rootEventItemId);
      }
    }

    for (const pool of bulkByContainer.get(containerUnitId) ?? []) {
      if (excludedBulkStockIds.has(pool.id)) continue;
      if (alreadyMaterializedBulkIds.has(pool.id)) continue;
      childBulk.push({
        parentEventItemId: rootEventItemId,
        packContainerUnitId: containerUnitId,
        bulkStock: pool,
      });
    }
  };

  for (const assignment of input.assignments) {
    if (assignment.eventId !== input.eventId) continue;
    walkContainer(assignment.unitId, assignment.eventItemId);
  }

  return { childUnits, childBulk, excludedUnitIds, excludedBulkStockIds };
}

/**
 * Idempotently materializes expanded container children into concrete `EventItem` and
 * `EventUnitAssignment` rows on `planned -> packing` (or mid-pack container edits).
 * Skips any unit or bulk pool already materialized so re-entering `packing` never duplicates rows.
 */
export function materializeEventPackSnapshot(
  input: ExpandEventContainersInput,
  nowIso: string,
  idGenerator: () => string = createId,
): MaterializedPackSnapshot {
  const expanded = expandPlannedEventContainers(input);
  const newEventItems: EventItem[] = [];
  const newAssignments: EventUnitAssignment[] = [];
  const updatedEventItemQuantities: Array<{ readonly id: string; readonly quantity: number }> = [];

  // Group implied child units by (parentEventItemId, modelId) for clean line items.
  const childUnitGroups = new Map<string, ExpandedChildUnit[]>();
  for (const cu of expanded.childUnits) {
    const key = `${cu.parentEventItemId}::${cu.unit.modelId}`;
    const list = childUnitGroups.get(key) ?? [];
    list.push(cu);
    childUnitGroups.set(key, list);
  }

  for (const group of childUnitGroups.values()) {
    const first = group[0];
    const existingItem = input.eventItems.find(
      (i) =>
        i.eventId === input.eventId &&
        i.source === 'container_child' &&
        i.parentEventItemId === first.parentEventItemId &&
        i.modelId === first.unit.modelId,
    );

    const itemId = existingItem ? existingItem.id : idGenerator();
    if (!existingItem) {
      newEventItems.push({
        id: itemId,
        eventId: input.eventId,
        modelId: first.unit.modelId,
        quantity: group.length,
        packedQuantity: 0,
        returnedQuantity: 0,
        packContainerUnitId: first.packContainerUnitId,
        source: 'container_child',
        parentEventItemId: first.parentEventItemId,
        sourceBulkStockId: null,
        notes: '',
        createdAt: nowIso,
      });
    } else {
      const existingCount = input.assignments.filter(
        (a) => a.eventItemId === existingItem.id,
      ).length;
      const neededQty = existingCount + group.length;
      if (neededQty > existingItem.quantity) {
        updatedEventItemQuantities.push({ id: existingItem.id, quantity: neededQty });
      }
    }

    for (const entry of group) {
      newAssignments.push({
        id: idGenerator(),
        eventId: input.eventId,
        eventItemId: itemId,
        unitId: entry.unit.id,
        bindingMode: 'container_child',
        packContainerUnitId: entry.packContainerUnitId,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      });
    }
  }

  for (const cb of expanded.childBulk) {
    newEventItems.push({
      id: idGenerator(),
      eventId: input.eventId,
      modelId: cb.bulkStock.modelId,
      quantity: cb.bulkStock.quantity,
      packedQuantity: 0,
      returnedQuantity: 0,
      packContainerUnitId: cb.packContainerUnitId,
      source: 'container_child',
      parentEventItemId: cb.parentEventItemId,
      sourceBulkStockId: cb.bulkStock.id,
      notes: '',
      createdAt: nowIso,
    });
  }

  return { newEventItems, newAssignments, updatedEventItemQuantities };
}
