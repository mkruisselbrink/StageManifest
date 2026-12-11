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
  materializeEventPackSnapshot,
  type ContainerOverrideAction,
  type EventItemSource,
  type UnitBindingMode,
} from '@stagemanifest/core';
import type { DatabaseAdapter } from '../db/adapter.js';
import { requireAuth } from '../http/auth-context.js';
import {
  loadCatalogGraph,
  mapEventContainerOverrideRow,
  mapEventItemRow,
  mapEventUnitAssignmentRow,
  mapKitItemRow,
  type EventContainerOverrideRow,
  type EventItemRow,
  type EventRow,
  type EventUnitAssignmentRow,
  type KitItemRow,
} from '../http/mappers.js';
import { HttpError, readJsonBody, sendJson, sendNoContent, type Router } from '../http/router.js';

/** Idempotently materializes container child rows into `event_items` and `event_unit_assignments`. */
export function persistMaterializedSnapshot(
  db: DatabaseAdapter,
  eventId: string,
  nowIso: string,
): void {
  const graph = loadCatalogGraph(db, false);
  const eventItems = db
    .all<EventItemRow>('SELECT * FROM event_items WHERE event_id = ?', eventId)
    .map(mapEventItemRow);
  const assignments = db
    .all<EventUnitAssignmentRow>('SELECT * FROM event_unit_assignments WHERE event_id = ?', eventId)
    .map(mapEventUnitAssignmentRow);
  const overrides = db
    .all<EventContainerOverrideRow>(
      'SELECT * FROM event_container_overrides WHERE event_id = ?',
      eventId,
    )
    .map(mapEventContainerOverrideRow);

  const snap = materializeEventPackSnapshot(
    {
      eventId,
      eventItems,
      assignments,
      overrides,
      units: graph.units,
      bulkStock: graph.bulkStock,
    },
    nowIso,
  );

  for (const item of snap.newEventItems) {
    db.run(
      `INSERT INTO event_items (
         id, event_id, model_id, quantity, packed_quantity, returned_quantity,
         pack_container_unit_id, source, parent_event_item_id, source_bulk_stock_id, notes, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      item.id,
      item.eventId,
      item.modelId,
      item.quantity,
      item.packedQuantity,
      item.returnedQuantity,
      item.packContainerUnitId,
      item.source,
      item.parentEventItemId,
      item.sourceBulkStockId,
      item.notes,
      item.createdAt,
    );
  }
  for (const a of snap.newAssignments) {
    db.run(
      `INSERT OR IGNORE INTO event_unit_assignments (
         id, event_id, event_item_id, unit_id, binding_mode, pack_container_unit_id,
         override_blocking_issue, packed_at, returned_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      a.id,
      a.eventId,
      a.eventItemId,
      a.unitId,
      a.bindingMode,
      a.packContainerUnitId,
      a.overrideBlockingIssue ? 1 : 0,
      a.packedAt,
      a.returnedAt,
    );
  }
}

/** Registers event item, kit application, assignment, and container-override routes. */
export function registerEventItemsRoutes(router: Router): void {
  router.post('/api/events/:id/items', async (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const body = await readJsonBody<{
      modelId?: string;
      quantity?: number;
      source?: EventItemSource;
      notes?: string;
      pinnedUnitId?: string | null;
    }>(ctx.req);
    if (!body.modelId) throw new HttpError(400, 'invalid_input', 'modelId is required.');
    const qty = Math.max(1, Math.trunc(body.quantity ?? 1));
    const itemId = createId();
    const now = new Date().toISOString();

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
          `INSERT INTO event_unit_assignments (id, event_id, event_item_id, unit_id, binding_mode)
           VALUES (?, ?, ?, ?, 'pinned')`,
          createId(),
          ev.id,
          itemId,
          body.pinnedUnitId,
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
        body.sourceBulkStockId !== undefined);
    requireAuth(ctx, isCheckoffOnly ? 'events:pack_checkoff' : 'events:plan_write');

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

    ctx.db.run(
      `UPDATE event_items
       SET quantity = ?, packed_quantity = ?, returned_quantity = ?, source_bulk_stock_id = ?, notes = ?
       WHERE id = ?`,
      body.quantity !== undefined ? Math.max(1, Math.trunc(body.quantity)) : existing.quantity,
      body.packedQuantity !== undefined
        ? Math.max(0, Math.trunc(body.packedQuantity))
        : existing.packed_quantity,
      body.returnedQuantity !== undefined
        ? Math.max(0, Math.trunc(body.returnedQuantity))
        : existing.returned_quantity,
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
    const res = ctx.db.run(
      'DELETE FROM event_items WHERE id = ? AND event_id = ?',
      ctx.params.itemId,
      ctx.params.id,
    );
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Event item not found.');
    sendNoContent(ctx.res);
  });

  router.post('/api/events/:id/apply-kit', async (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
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

  router.post('/api/events/:id/assignments', async (ctx) => {
    requireAuth(ctx, 'events:pack_checkoff');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const body = await readJsonBody<{
      unitId?: string;
      eventItemId?: string;
      bindingMode?: UnitBindingMode;
      overrideBlockingIssue?: boolean;
      packed?: boolean;
    }>(ctx.req);
    if (!body.unitId) throw new HttpError(400, 'invalid_input', 'unitId is required.');

    const unit = ctx.db.get<{ id: string; model_id: string }>(
      'SELECT id, model_id FROM asset_units WHERE id = ?',
      body.unitId,
    );
    if (!unit) throw new HttpError(404, 'not_found', 'Unit not found.');
    if (body.packed && !canWritePackedCheckoffs(ev.status)) {
      throw new HttpError(
        409,
        'checkoff_window_closed',
        'Cannot mark packed outside packing state.',
      );
    }

    const now = new Date().toISOString();
    const assignment = ctx.db.transaction(() => {
      let targetItemId = body.eventItemId;
      if (!targetItemId) {
        const existingItem = ctx.db.get<EventItemRow>(
          'SELECT * FROM event_items WHERE event_id = ? AND model_id = ? ORDER BY created_at ASC LIMIT 1',
          ev.id,
          unit.model_id,
        );
        if (existingItem) {
          targetItemId = existingItem.id;
          const assignedCount =
            ctx.db.get<{ c: number }>(
              'SELECT COUNT(*) AS c FROM event_unit_assignments WHERE event_item_id = ?',
              existingItem.id,
            )?.c ?? 0;
          if (assignedCount + 1 > existingItem.quantity) {
            ctx.db.run(
              'UPDATE event_items SET quantity = ? WHERE id = ?',
              assignedCount + 1,
              existingItem.id,
            );
          }
        } else {
          targetItemId = createId();
          ctx.db.run(
            `INSERT INTO event_items (id, event_id, model_id, quantity, source, created_at)
             VALUES (?, ?, ?, 1, 'manual', ?)`,
            targetItemId,
            ev.id,
            unit.model_id,
            now,
          );
        }
      }

      const id = createId();
      ctx.db.run(
        `INSERT INTO event_unit_assignments
         (id, event_id, event_item_id, unit_id, binding_mode, override_blocking_issue, packed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id,
        ev.id,
        targetItemId,
        unit.id,
        body.bindingMode ?? 'assigned',
        body.overrideBlockingIssue ? 1 : 0,
        body.packed ? now : null,
      );

      if (ev.status === 'packing') {
        persistMaterializedSnapshot(ctx.db, ev.id, now);
      }
      return ctx.db.get<EventUnitAssignmentRow>(
        'SELECT * FROM event_unit_assignments WHERE id = ?',
        id,
      )!;
    });

    sendJson(ctx.res, 201, { assignment: mapEventUnitAssignmentRow(assignment) });
  });

  router.patch('/api/events/:id/assignments/:assignmentId', async (ctx) => {
    requireAuth(ctx, 'events:pack_checkoff');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const existing = ctx.db.get<EventUnitAssignmentRow>(
      'SELECT * FROM event_unit_assignments WHERE id = ? AND event_id = ?',
      ctx.params.assignmentId,
      ev.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Assignment not found.');

    const body = await readJsonBody<{
      packed?: boolean;
      returned?: boolean;
      overrideBlockingIssue?: boolean;
    }>(ctx.req);

    const now = new Date().toISOString();
    let nextPackedAt = existing.packed_at;
    let nextReturnedAt = existing.returned_at;

    if (body.packed !== undefined) {
      if (!canWritePackedCheckoffs(ev.status)) {
        throw new HttpError(
          409,
          'checkoff_window_closed',
          'Packed check-offs are only writable in packing state.',
        );
      }
      nextPackedAt = body.packed ? now : null;
    }
    if (body.returned !== undefined) {
      if (!canWriteReturnCheckoffs(ev.status)) {
        throw new HttpError(
          409,
          'checkoff_window_closed',
          'Return check-offs are only writable in packed or on_site state.',
        );
      }
      nextReturnedAt = body.returned ? now : null;
    }

    ctx.db.run(
      `UPDATE event_unit_assignments
       SET packed_at = ?, returned_at = ?, override_blocking_issue = ?
       WHERE id = ?`,
      nextPackedAt,
      nextReturnedAt,
      body.overrideBlockingIssue !== undefined
        ? body.overrideBlockingIssue
          ? 1
          : 0
        : existing.override_blocking_issue,
      existing.id,
    );
    const updated = ctx.db.get<EventUnitAssignmentRow>(
      'SELECT * FROM event_unit_assignments WHERE id = ?',
      existing.id,
    )!;
    sendJson(ctx.res, 200, { assignment: mapEventUnitAssignmentRow(updated) });
  });

  router.delete('/api/events/:id/assignments/:assignmentId', (ctx) => {
    requireAuth(ctx, 'events:pack_checkoff');
    const res = ctx.db.run(
      'DELETE FROM event_unit_assignments WHERE id = ? AND event_id = ?',
      ctx.params.assignmentId,
      ctx.params.id,
    );
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Assignment not found.');
    sendNoContent(ctx.res);
  });

  router.put('/api/events/:id/container-overrides', async (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const body = await readJsonBody<{
      targetUnitId?: string | null;
      targetBulkStockId?: string | null;
      action?: ContainerOverrideAction;
      replacementUnitId?: string | null;
      reason?: string;
    }>(ctx.req);

    if (!body.action || (!body.targetUnitId && !body.targetBulkStockId)) {
      throw new HttpError(
        400,
        'invalid_input',
        'action and targetUnitId or targetBulkStockId required.',
      );
    }
    const id = createId();
    const now = new Date().toISOString();
    ctx.db.transaction(() => {
      if (body.targetUnitId) {
        ctx.db.run(
          'DELETE FROM event_container_overrides WHERE event_id = ? AND target_unit_id = ?',
          ev.id,
          body.targetUnitId,
        );
      } else if (body.targetBulkStockId) {
        ctx.db.run(
          'DELETE FROM event_container_overrides WHERE event_id = ? AND target_bulk_stock_id = ?',
          ev.id,
          body.targetBulkStockId,
        );
      }
      ctx.db.run(
        `INSERT INTO event_container_overrides
         (id, event_id, target_unit_id, target_bulk_stock_id, action, replacement_unit_id, reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        ev.id,
        body.targetUnitId ?? null,
        body.targetBulkStockId ?? null,
        body.action!,
        body.replacementUnitId ?? null,
        body.reason ?? '',
        now,
      );
      if (ev.status === 'packing' && body.action === 'exclude') {
        if (body.targetUnitId) {
          ctx.db.run(
            "DELETE FROM event_unit_assignments WHERE event_id = ? AND unit_id = ? AND binding_mode = 'container_child'",
            ev.id,
            body.targetUnitId,
          );
        }
        if (body.targetBulkStockId) {
          ctx.db.run(
            "DELETE FROM event_items WHERE event_id = ? AND source_bulk_stock_id = ? AND source = 'container_child'",
            ev.id,
            body.targetBulkStockId,
          );
        }
      }
    });

    const row = ctx.db.get<EventContainerOverrideRow>(
      'SELECT * FROM event_container_overrides WHERE id = ?',
      id,
    )!;
    sendJson(ctx.res, 200, { override: mapEventContainerOverrideRow(row) });
  });

  router.delete('/api/events/:id/container-overrides/:overrideId', (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const res = ctx.db.run(
      'DELETE FROM event_container_overrides WHERE id = ? AND event_id = ?',
      ctx.params.overrideId,
      ctx.params.id,
    );
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Container override not found.');
    sendNoContent(ctx.res);
  });
}
