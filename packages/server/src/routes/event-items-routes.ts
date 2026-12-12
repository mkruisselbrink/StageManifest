// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event item, kit application, unit assignment check-off, container override,
 * and idempotent packing-snapshot materialization routes.
 */

import { canWritePackedCheckoffs, canWriteReturnCheckoffs, createId } from '@stagemanifest/core';
import { and, count, eq, isNotNull } from 'drizzle-orm';
import { eventItems, events, eventUnitAssignments, kitItems } from '../db/schema.js';
import { requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError, type AppHono } from '../http/router.js';
import {
  ApplyKitSchema,
  CreateEventItemSchema,
  PatchEventItemSchema,
} from '../http/schemas-events.js';
import { readValidatedJsonBody } from '../http/validation.js';
import {
  assertEventPlanMutable,
  assertUnitAssignableOrPackable,
} from './event-assignment-guards.js';
import { registerEventAssignmentRoutes } from './event-assignment-routes.js';
import {
  persistMaterializedSnapshot,
  registerEventOverrideRoutes,
  removeMaterializedDescendantsForContainer,
} from './event-snapshot-routes.js';

export { persistMaterializedSnapshot };

/** Registers event item, kit application, assignment, and container-override routes. */
export function registerEventItemsRoutes(app: AppHono): void {
  const canPlanWrite = requireAuthMiddleware('events:plan_write');

  app.post('/api/events/:id/items', canPlanWrite, async (c) => {
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readValidatedJsonBody(c, CreateEventItemSchema);
    const qty = body.quantity;
    const itemId = createId();
    const now = new Date().toISOString();

    if (body.pinnedUnitId) {
      const unit = assertUnitAssignableOrPackable(db, ev, body.pinnedUnitId, {
        overrideBlockingIssue: body.overrideBlockingIssue,
        overrideConflict: body.overrideConflict,
      });
      if (unit.modelId !== body.modelId) {
        throw new HttpError(400, 'model_mismatch', 'Pinned unit does not match item modelId.');
      }
      const dup = db.orm
        .select({ id: eventUnitAssignments.id })
        .from(eventUnitAssignments)
        .where(
          and(eq(eventUnitAssignments.eventId, ev.id), eq(eventUnitAssignments.unitId, unit.id)),
        )
        .get();
      if (dup) {
        throw new HttpError(409, 'already_assigned', 'Unit is already assigned to this event.');
      }
    }

    const item = db.orm.transaction((tx) => {
      const created = tx
        .insert(eventItems)
        .values({
          id: itemId,
          eventId: ev.id,
          modelId: body.modelId,
          quantity: qty,
          source: body.source,
          notes: body.notes,
          createdAt: now,
        })
        .returning()
        .get()!;
      if (body.pinnedUnitId) {
        tx.insert(eventUnitAssignments)
          .values({
            id: createId(),
            eventId: ev.id,
            eventItemId: itemId,
            unitId: body.pinnedUnitId,
            bindingMode: 'pinned',
            overrideBlockingIssue: body.overrideBlockingIssue,
          })
          .run();
        if (ev.status === 'packing') {
          persistMaterializedSnapshot(db, ev.id, now);
        }
      }
      return created;
    });
    return c.json({ item }, 201);
  });

  app.patch('/api/events/:id/items/:itemId', async (c) => {
    requireAuth(c, 'events:pack_checkoff');
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const existing = db.orm
      .select()
      .from(eventItems)
      .where(and(eq(eventItems.id, c.req.param('itemId')), eq(eventItems.eventId, ev.id)))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Event item not found.');

    const body = await readValidatedJsonBody(c, PatchEventItemSchema);

    const isCheckoffOnly =
      body.quantity === undefined &&
      body.notes === undefined &&
      (body.packedQuantity !== undefined ||
        body.returnedQuantity !== undefined ||
        (body.sourceBulkStockId !== undefined && canWritePackedCheckoffs(ev.status)));
    if (!isCheckoffOnly) {
      requireAuth(c, 'events:plan_write');
      assertEventPlanMutable(ev);
    }

    if (
      body.sourceBulkStockId !== undefined &&
      ev.status !== 'planned' &&
      !canWritePackedCheckoffs(ev.status)
    ) {
      throw new HttpError(
        409,
        'checkoff_window_closed',
        'Bulk stock source can only be changed while planned or packing.',
      );
    }

    if (body.packedQuantity !== undefined && !canWritePackedCheckoffs(ev.status)) {
      throw new HttpError(
        409,
        'checkoff_window_closed',
        'Packed quantities can only be updated while packing.',
      );
    }
    if (body.returnedQuantity !== undefined && !canWriteReturnCheckoffs(ev.status)) {
      throw new HttpError(
        409,
        'checkoff_window_closed',
        'Returned quantities can only be updated while packed or on_site.',
      );
    }

    const nextPacked =
      body.packedQuantity !== undefined
        ? Math.max(0, Math.trunc(body.packedQuantity))
        : existing.packedQuantity;
    if (body.returnedQuantity !== undefined && Math.trunc(body.returnedQuantity) > nextPacked) {
      throw new HttpError(
        400,
        'invalid_input',
        `Returned quantity cannot exceed packed quantity (${nextPacked}).`,
      );
    }
    const nextReturned =
      body.returnedQuantity !== undefined
        ? Math.max(0, Math.trunc(body.returnedQuantity))
        : Math.min(existing.returnedQuantity, nextPacked);

    const nextQuantity =
      body.quantity !== undefined ? Math.max(1, Math.trunc(body.quantity)) : existing.quantity;
    if (body.quantity !== undefined) {
      const assignedCount =
        db.orm
          .select({ c: count() })
          .from(eventUnitAssignments)
          .where(eq(eventUnitAssignments.eventItemId, existing.id))
          .get()?.c ?? 0;
      if (nextQuantity < assignedCount) {
        throw new HttpError(
          409,
          'quantity_below_assigned',
          `Cannot reduce quantity below ${assignedCount} assigned unit(s); unassign units first.`,
        );
      }
      if (nextQuantity < nextPacked) {
        throw new HttpError(
          409,
          'quantity_below_packed',
          `Cannot reduce quantity below ${nextPacked} packed item(s); reduce packed count first.`,
        );
      }
    }

    const updated = db.orm
      .update(eventItems)
      .set({
        quantity: nextQuantity,
        packedQuantity: nextPacked,
        returnedQuantity: nextReturned,
        sourceBulkStockId:
          body.sourceBulkStockId !== undefined
            ? body.sourceBulkStockId
            : existing.sourceBulkStockId,
        notes: body.notes !== undefined ? body.notes : existing.notes,
      })
      .where(eq(eventItems.id, existing.id))
      .returning()
      .get()!;
    return c.json({ item: updated }, 200);
  });

  app.delete('/api/events/:id/items/:itemId', canPlanWrite, (c) => {
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const existing = db.orm
      .select()
      .from(eventItems)
      .where(and(eq(eventItems.id, c.req.param('itemId')), eq(eventItems.eventId, ev.id)))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Event item not found.');
    if (existing.source === 'container_child') {
      throw new HttpError(
        409,
        'container_child_item',
        'Container child items must be excluded via Container Exclusions rather than deleted.',
      );
    }
    const packedAssign = db.orm
      .select({ id: eventUnitAssignments.id })
      .from(eventUnitAssignments)
      .where(
        and(
          eq(eventUnitAssignments.eventItemId, existing.id),
          isNotNull(eventUnitAssignments.packedAt),
        ),
      )
      .get();
    if (packedAssign || existing.packedQuantity > 0) {
      throw new HttpError(
        409,
        'item_already_packed',
        'Unpack units/quantities on this line before removing it from the event.',
      );
    }
    db.orm.transaction((tx) => {
      if (ev.status === 'packing') {
        const bound = tx
          .select()
          .from(eventUnitAssignments)
          .where(eq(eventUnitAssignments.eventItemId, existing.id))
          .all();
        for (const a of bound) {
          removeMaterializedDescendantsForContainer(db, ev.id, a.unitId, {
            includeRootAsChild: false,
            requireUnpacked: true,
          });
        }
      }
      tx.delete(eventItems)
        .where(and(eq(eventItems.id, existing.id), eq(eventItems.eventId, ev.id)))
        .run();
    });
    return c.body(null, 204);
  });

  app.post('/api/events/:id/apply-kit', canPlanWrite, async (c) => {
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readValidatedJsonBody(c, ApplyKitSchema);
    const itemsFromKit = db.orm.select().from(kitItems).where(eq(kitItems.kitId, body.kitId)).all();
    if (itemsFromKit.length === 0)
      throw new HttpError(404, 'not_found', 'Kit has no items or does not exist.');

    const now = new Date().toISOString();
    db.orm.transaction((tx) => {
      for (const ki of itemsFromKit) {
        const itemId = createId();
        tx.insert(eventItems)
          .values({
            id: itemId,
            eventId: ev.id,
            modelId: ki.modelId,
            quantity: ki.quantity,
            source: 'kit',
            notes: ki.notes,
            createdAt: now,
          })
          .run();
        if (ki.pinnedUnitId) {
          tx.insert(eventUnitAssignments)
            .values({
              id: createId(),
              eventId: ev.id,
              eventItemId: itemId,
              unitId: ki.pinnedUnitId,
              bindingMode: 'pinned',
            })
            .onConflictDoNothing()
            .run();
        }
      }
      if (ev.status === 'packing') {
        persistMaterializedSnapshot(db, ev.id, now);
      }
    });
    return c.json({ appliedCount: itemsFromKit.length }, 200);
  });

  registerEventAssignmentRoutes(app);
  registerEventOverrideRoutes(app);
}
