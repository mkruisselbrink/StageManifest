// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event item, kit application, unit assignment check-off, container override,
 * and idempotent packing-snapshot materialization routes.
 */

import {
  canWritePackedCheckoffs,
  canWriteReturnCheckoffs,
  createId,
  type EventItemSource,
} from '@stagemanifest/core';
import { requireAuth } from '../http/auth-context.js';
import {
  mapEventItemRow,
  mapKitItemRow,
  type EventItemRow,
  type EventRow,
  type EventUnitAssignmentRow,
  type KitItemRow,
} from '../http/mappers.js';
import { HttpError, readJsonBody, sendJson, sendNoContent, type Router } from '../http/router.js';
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
export function registerEventItemsRoutes(router: Router): void {
  router.post('/api/events/:id/items', async (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readJsonBody<{
      modelId?: string;
      quantity?: number;
      source?: EventItemSource;
      notes?: string;
      pinnedUnitId?: string | null;
      overrideBlockingIssue?: boolean;
      overrideConflict?: boolean;
    }>(ctx.req);
    if (!body.modelId) throw new HttpError(400, 'invalid_input', 'modelId is required.');
    const qty = Math.max(1, Math.trunc(body.quantity ?? 1));
    const itemId = createId();
    const now = new Date().toISOString();

    if (body.pinnedUnitId) {
      const unit = assertUnitAssignableOrPackable(ctx.db, ev, body.pinnedUnitId, {
        overrideBlockingIssue: body.overrideBlockingIssue,
        overrideConflict: body.overrideConflict,
      });
      if (unit.model_id !== body.modelId) {
        throw new HttpError(400, 'model_mismatch', 'Pinned unit does not match item modelId.');
      }
      const dup = ctx.db.get<{ id: string }>(
        'SELECT id FROM event_unit_assignments WHERE event_id = ? AND unit_id = ?',
        ev.id,
        unit.id,
      );
      if (dup) {
        throw new HttpError(409, 'already_assigned', 'Unit is already assigned to this event.');
      }
    }

    ctx.db.transaction(() => {
      ctx.db.run(
        `INSERT INTO event_items (id, event_id, model_id, quantity, source, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        itemId,
        ev.id,
        body.modelId!,
        qty,
        body.source ?? 'manual',
        body.notes ?? '',
        now,
      );
      if (body.pinnedUnitId) {
        ctx.db.run(
          `INSERT INTO event_unit_assignments (id, event_id, event_item_id, unit_id, binding_mode, override_blocking_issue)
           VALUES (?, ?, ?, ?, 'pinned', ?)`,
          createId(),
          ev.id,
          itemId,
          body.pinnedUnitId,
          body.overrideBlockingIssue ? 1 : 0,
        );
        if (ev.status === 'packing') {
          persistMaterializedSnapshot(ctx.db, ev.id, now);
        }
      }
    });
    const item = ctx.db.get<EventItemRow>('SELECT * FROM event_items WHERE id = ?', itemId)!;
    sendJson(ctx.res, 201, { item: mapEventItemRow(item) });
  });

  router.patch('/api/events/:id/items/:itemId', async (ctx) => {
    requireAuth(ctx, 'events:pack_checkoff');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const existing = ctx.db.get<EventItemRow>(
      'SELECT * FROM event_items WHERE id = ? AND event_id = ?',
      ctx.params.itemId,
      ev.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Event item not found.');

    const body = await readJsonBody<{
      quantity?: number;
      packedQuantity?: number;
      returnedQuantity?: number;
      sourceBulkStockId?: string | null;
      notes?: string;
    }>(ctx.req);

    const isCheckoffOnly =
      body.quantity === undefined &&
      body.notes === undefined &&
      (body.packedQuantity !== undefined ||
        body.returnedQuantity !== undefined ||
        (body.sourceBulkStockId !== undefined && canWritePackedCheckoffs(ev.status)));
    if (!isCheckoffOnly) {
      requireAuth(ctx, 'events:plan_write');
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
        ctx.db.get<{ c: number }>(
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

    ctx.db.run(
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
    const updated = ctx.db.get<EventItemRow>(
      'SELECT * FROM event_items WHERE id = ?',
      existing.id,
    )!;
    sendJson(ctx.res, 200, { item: mapEventItemRow(updated) });
  });

  router.delete('/api/events/:id/items/:itemId', (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const existing = ctx.db.get<EventItemRow>(
      'SELECT * FROM event_items WHERE id = ? AND event_id = ?',
      ctx.params.itemId,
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
    const packedAssign = ctx.db.get<{ id: string }>(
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
    ctx.db.transaction(() => {
      if (ev.status === 'packing') {
        const bound = ctx.db.all<EventUnitAssignmentRow>(
          'SELECT * FROM event_unit_assignments WHERE event_item_id = ?',
          existing.id,
        );
        for (const a of bound) {
          removeMaterializedDescendantsForContainer(ctx.db, ev.id, a.unit_id, {
            includeRootAsChild: false,
            requireUnpacked: true,
          });
        }
      }
      ctx.db.run('DELETE FROM event_items WHERE id = ? AND event_id = ?', existing.id, ev.id);
    });
    sendNoContent(ctx.res);
  });

  router.post('/api/events/:id/apply-kit', async (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readJsonBody<{ kitId?: string }>(ctx.req);
    if (!body.kitId) throw new HttpError(400, 'invalid_input', 'kitId is required.');
    const kitItems = ctx.db
      .all<KitItemRow>('SELECT * FROM kit_items WHERE kit_id = ?', body.kitId)
      .map(mapKitItemRow);
    if (kitItems.length === 0)
      throw new HttpError(404, 'not_found', 'Kit has no items or does not exist.');

    const now = new Date().toISOString();
    ctx.db.transaction(() => {
      for (const ki of kitItems) {
        const itemId = createId();
        ctx.db.run(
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
          ctx.db.run(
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
        persistMaterializedSnapshot(ctx.db, ev.id, now);
      }
    });
    sendJson(ctx.res, 200, { appliedCount: kitItems.length });
  });

  registerEventAssignmentRoutes(router);
  registerEventOverrideRoutes(router);
}
