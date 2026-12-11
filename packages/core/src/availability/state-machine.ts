// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event lifecycle state machine (`planned -> packing <-> packed -> on_site -> returned`
 * + `on_site -> packing` & `cancelled`), check-off write windows, and return validation.
 */

import type { ItemModel } from '../types/catalog.js';
import type { EventItem, EventStatus, EventUnitAssignment, StageEvent } from '../types/events.js';

/** Allowed status transitions keyed by current `EventStatus`. */
export const ALLOWED_EVENT_TRANSITIONS: Readonly<Record<EventStatus, readonly EventStatus[]>> = {
  planned: ['packing', 'cancelled'],
  packing: ['planned', 'packed', 'cancelled'],
  packed: ['packing', 'on_site', 'returned', 'cancelled'],
  on_site: ['packing', 'returned'],
  returned: [],
  cancelled: [],
};

/** Returns `true` if `from -> to` is an allowed event lifecycle transition. */
export function canTransitionEventStatus(from: EventStatus, to: EventStatus): boolean {
  return ALLOWED_EVENT_TRANSITIONS[from].includes(to);
}

/** Returns `true` if `packedAt` / `packedQuantity` writes are permitted in `status` (P2.4). */
export function canWritePackedCheckoffs(status: EventStatus): boolean {
  return status === 'packing';
}

/** Returns `true` if `returnedAt` / `returnedQuantity` writes are permitted in `status` (P2.4). */
export function canWriteReturnCheckoffs(status: EventStatus): boolean {
  return status === 'packed' || status === 'on_site';
}

/** Summary of items not yet checked off when attempting `packing -> packed` or `-> returned`. */
export interface IncompleteCheckoffItem {
  readonly kind: 'unit' | 'bulk';
  readonly eventItemId: string;
  readonly assignmentId?: string;
  readonly unitId?: string;
  readonly modelId: string;
  readonly expectedQuantity: number;
  readonly actualQuantity: number;
}

/** Validation outcome for an event lifecycle transition. */
export interface EventTransitionValidation {
  readonly ok: boolean;
  readonly requiresConfirmation?: boolean;
  readonly requiresAdminConfirmation?: boolean;
  readonly reason?: string;
  readonly incompleteItems?: readonly IncompleteCheckoffItem[];
}

/**
 * Validates transitioning `event` to `targetStatus`, checking allowed edges,
 * pack completion (`packing -> packed`), and unreturned items (`-> returned`).
 */
export function validateEventTransition(
  event: StageEvent,
  targetStatus: EventStatus,
  items: readonly EventItem[],
  assignments: readonly EventUnitAssignment[],
  modelsById: ReadonlyMap<string, ItemModel>,
  options: { readonly acknowledgedIncomplete?: boolean } = {},
): EventTransitionValidation {
  if (!canTransitionEventStatus(event.status, targetStatus)) {
    return {
      ok: false,
      reason: `Cannot transition event from "${event.status}" to "${targetStatus}".`,
    };
  }

  if (event.status === 'packing' && targetStatus === 'packed') {
    const incomplete: IncompleteCheckoffItem[] = [];
    for (const a of assignments) {
      if (a.eventId !== event.id || a.packedAt !== null) continue;
      const item = items.find((i) => i.id === a.eventItemId);
      incomplete.push({
        kind: 'unit',
        eventItemId: a.eventItemId,
        assignmentId: a.id,
        unitId: a.unitId,
        modelId: item?.modelId ?? '',
        expectedQuantity: 1,
        actualQuantity: 0,
      });
    }
    for (const item of items) {
      if (item.eventId !== event.id) continue;
      const model = modelsById.get(item.modelId);
      if (!model || model.trackingMode === 'serialized') {
        const assignedCount = assignments.filter(
          (a) => a.eventId === event.id && a.eventItemId === item.id,
        ).length;
        if (assignedCount < item.quantity) {
          incomplete.push({
            kind: 'unit',
            eventItemId: item.id,
            modelId: item.modelId,
            expectedQuantity: item.quantity,
            actualQuantity: assignedCount,
          });
        }
      } else if (item.packedQuantity < item.quantity) {
        incomplete.push({
          kind: 'bulk',
          eventItemId: item.id,
          modelId: item.modelId,
          expectedQuantity: item.quantity,
          actualQuantity: item.packedQuantity,
        });
      }
    }
    if (incomplete.length > 0 && !options.acknowledgedIncomplete) {
      return {
        ok: false,
        requiresConfirmation: true,
        reason: `${incomplete.length} item(s) have not been checked off as packed.`,
        incompleteItems: incomplete,
      };
    }
  }

  if (targetStatus === 'returned') {
    const unreturned: IncompleteCheckoffItem[] = [];
    for (const a of assignments) {
      // Only units that actually left the warehouse (packedAt !== null) expect return.
      if (a.eventId !== event.id || a.packedAt === null || a.returnedAt !== null) continue;
      const item = items.find((i) => i.id === a.eventItemId);
      unreturned.push({
        kind: 'unit',
        eventItemId: a.eventItemId,
        assignmentId: a.id,
        unitId: a.unitId,
        modelId: item?.modelId ?? '',
        expectedQuantity: 1,
        actualQuantity: 0,
      });
    }
    for (const item of items) {
      if (item.eventId !== event.id) continue;
      const model = modelsById.get(item.modelId);
      // Consumables auto-decrement on return; only reusable bulk expects full return.
      if (model?.trackingMode === 'bulk' && item.returnedQuantity < item.packedQuantity) {
        unreturned.push({
          kind: 'bulk',
          eventItemId: item.id,
          modelId: item.modelId,
          expectedQuantity: item.packedQuantity,
          actualQuantity: item.returnedQuantity,
        });
      }
    }
    if (unreturned.length > 0 && !options.acknowledgedIncomplete) {
      return {
        ok: false,
        requiresConfirmation: true,
        requiresAdminConfirmation: true,
        reason: `${unreturned.length} item(s) have not been returned.`,
        incompleteItems: unreturned,
      };
    }
  }

  return { ok: true };
}
