// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event item, kit application, unit assignment check-off, container override,
 * and idempotent packing-snapshot materialization routes.
 */

import { canWritePackedCheckoffs, canWriteReturnCheckoffs, createId } from '@stagemanifest/core';
import { requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import {
  mapEventItemRow,
  mapKitItemRow,
  type EventItemRow,
  type EventRow,
  type EventUnitAssignmentRow,
  type KitItemRow,
} from '../http/mappers.js';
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
    const ev = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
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
      if (unit.model_id !== body.modelId) {
        throw new HttpError(400, 'model_mismatch', 'Pinned unit does not match item modelId.');
      }
      const dup = db.get<{ id: string }>(
        'SELECT id FROM event_unit_assignments WHERE event_id = ? AND unit_id = ?',
        ev.id,
        unit.id,
      );
      if (dup) {
        throw new HttpError(409, 'already_assigned', 'Unit is already assigned to this event.');
      }
    }

    db.transaction(() => {
      db.run(
        `INSERT INTO event_items (id, event_id, model_id, quantity, source, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        itemId,
        ev.id,
        body.modelId,
        qty,
        body.source,
        body.notes,
        now,
      );
      if (body.pinnedUnitId) {
        db.run(
          `INSERT INTO event_unit_assignments (id, event_id, event_item_id, unit_id, binding_mode, override_blocking_issue)
           VALUES (?, ?, ?, ?, 'pinned', ?)`,
          createId(),
          ev.id,
          itemId,
          body.pinnedUnitId,
          body.overrideBlockingIssue ? 1 : 0,
        );
        if (ev.status === 'packing') {
          persistMaterializedSnapshot(db, ev.id, now);
        }
      }
    });
    const item = db.get<EventItemRow>('SELECT * FROM event_items WHERE id = ?', itemId)!;
    return c.json({ item: mapEventItemRow(item) }, 201);
  });

  app.patch('/api/events/:id/items/:itemId', async (c) => {
    requireAuth(c, 'events:pack_checkoff');
    const db = c.get('db');
    const ev = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const existing = db.get<EventItemRow>(
      'SELECT * FROM event_items WHERE id = ? AND event_id = ?',
      c.req.param('itemId'),
      ev.id,
    );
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
        : existing.packed_quantity;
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
        : Math.min(existing.returned_quantity, nextPacked);

    const nextQuantity =
      body.quantity !== undefined ? Math.max(1, Math.trunc(body.quantity)) : existing.quantity;
    if (body.quantity !== undefined) {
      const assignedCount =
        db.get<{ c: number }>(
          'SELECT COUNT(*) AS c FROM event_unit_assignments WHERE event_item_id = ?',
          existing.id,
        )?.c ?? 0;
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

    db.run(
      `UPDATE event_items
       SET quantity = ?, packed_quantity = ?, returned_quantity = ?, source_bulk_stock_id = ?, notes = ?
       WHERE id = ?`,
      nextQuantity,
      nextPacked,
      nextReturned,
      body.sourceBulkStockId !== undefined ? body.sourceBulkStockId : existing.source_bulk_stock_id,
      body.notes !== undefined ? body.notes : existing.notes,
      existing.id,
    );
    const updated = db.get<EventItemRow>('SELECT * FROM event_items WHERE id = ?', existing.id)!;
    return c.json({ item: mapEventItemRow(updated) }, 200);
  });

  app.delete('/api/events/:id/items/:itemId', canPlanWrite, (c) => {
    const db = c.get('db');
    const ev = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const existing = db.get<EventItemRow>(
      'SELECT * FROM event_items WHERE id = ? AND event_id = ?',
      c.req.param('itemId'),
      ev.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Event item not found.');
    if (existing.source === 'container_child') {
      throw new HttpError(
        409,
        'container_child_item',
        'Container child items must be excluded via Container Exclusions rather than deleted.',
      );
    }
    const packedAssign = db.get<{ id: string }>(
      'SELECT id FROM event_unit_assignments WHERE event_item_id = ? AND packed_at IS NOT NULL',
      existing.id,
    );
    if (packedAssign || existing.packed_quantity > 0) {
      throw new HttpError(
        409,
        'item_already_packed',
        'Unpack units/quantities on this line before removing it from the event.',
      );
    }
    db.transaction(() => {
      if (ev.status === 'packing') {
        const bound = db.all<EventUnitAssignmentRow>(
          'SELECT * FROM event_unit_assignments WHERE event_item_id = ?',
          existing.id,
        );
        for (const a of bound) {
          removeMaterializedDescendantsForContainer(db, ev.id, a.unit_id, {
            includeRootAsChild: false,
            requireUnpacked: true,
          });
        }
      }
      db.run('DELETE FROM event_items WHERE id = ? AND event_id = ?', existing.id, ev.id);
    });
    return c.body(null, 204);
  });

  app.post('/api/events/:id/apply-kit', canPlanWrite, async (c) => {
    const db = c.get('db');
    const ev = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readValidatedJsonBody(c, ApplyKitSchema);
    const kitItems = db
      .all<KitItemRow>('SELECT * FROM kit_items WHERE kit_id = ?', body.kitId)
      .map(mapKitItemRow);
    if (kitItems.length === 0)
      throw new HttpError(404, 'not_found', 'Kit has no items or does not exist.');

    const now = new Date().toISOString();
    db.transaction(() => {
      for (const ki of kitItems) {
        const itemId = createId();
        db.run(
          `INSERT INTO event_items (id, event_id, model_id, quantity, source, notes, created_at)
           VALUES (?, ?, ?, ?, 'kit', ?, ?)`,
          itemId,
          ev.id,
          ki.modelId,
          ki.quantity,
          ki.notes,
          now,
        );
        if (ki.pinnedUnitId) {
          db.run(
            `INSERT OR IGNORE INTO event_unit_assignments (id, event_id, event_item_id, unit_id, binding_mode)
             VALUES (?, ?, ?, ?, 'pinned')`,
            createId(),
            ev.id,
            itemId,
            ki.pinnedUnitId,
          );
        }
      }
      if (ev.status === 'packing') {
        persistMaterializedSnapshot(db, ev.id, now);
      }
    });
    return c.json({ appliedCount: kitItems.length }, 200);
  });

  registerEventAssignmentRoutes(app);
  registerEventOverrideRoutes(app);
}
