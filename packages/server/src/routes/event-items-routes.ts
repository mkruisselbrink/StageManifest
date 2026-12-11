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
  type UnitBindingMode,
} from '@stagemanifest/core';
import { recordActivity, requireAuth } from '../http/auth-context.js';
import {
  mapEventItemRow,
  mapEventUnitAssignmentRow,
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
import {
  persistMaterializedSnapshot,
  registerEventOverrideRoutes,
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
        (body.sourceBulkStockId !== undefined && canWritePackedCheckoffs(ev.status)));
    requireAuth(ctx, isCheckoffOnly ? 'events:pack_checkoff' : 'events:plan_write');
    if (!isCheckoffOnly) {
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
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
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

  router.post('/api/events/:id/assignments', async (ctx) => {
    const principal = requireAuth(ctx, 'events:pack_checkoff');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    if (ev.status === 'planned') {
      requireAuth(ctx, 'events:plan_write');
    } else if (ev.status !== 'packing') {
      throw new HttpError(
        409,
        'checkoff_window_closed',
        'Unit assignments can only be added while planned or packing.',
      );
    }
    const body = await readJsonBody<{
      unitId?: string;
      eventItemId?: string;
      bindingMode?: UnitBindingMode;
      overrideBlockingIssue?: boolean;
      overrideConflict?: boolean;
      allowAutoGrow?: boolean;
      packed?: boolean;
    }>(ctx.req);
    if (!body.unitId) throw new HttpError(400, 'invalid_input', 'unitId is required.');

    if (body.packed && !canWritePackedCheckoffs(ev.status)) {
      throw new HttpError(
        409,
        'checkoff_window_closed',
        'Cannot mark packed outside packing state.',
      );
    }

    const unit = assertUnitAssignableOrPackable(ctx.db, ev, body.unitId, {
      overrideBlockingIssue: body.overrideBlockingIssue,
      overrideConflict: body.overrideConflict,
    });

    const now = new Date().toISOString();
    const assignment = ctx.db.transaction(() => {
      let targetItemId = body.eventItemId;
      if (!targetItemId) {
        const matchingItems = ctx.db.all<EventItemRow>(
          'SELECT * FROM event_items WHERE event_id = ? AND model_id = ? ORDER BY created_at ASC',
          ev.id,
          unit.model_id,
        );
        let chosenItem: EventItemRow | undefined;
        let chosenAssigned = 0;
        for (const candidate of matchingItems) {
          const assignedCount =
            ctx.db.get<{ c: number }>(
              'SELECT COUNT(*) AS c FROM event_unit_assignments WHERE event_item_id = ?',
              candidate.id,
            )?.c ?? 0;
          chosenItem = candidate;
          chosenAssigned = assignedCount;
          if (assignedCount < candidate.quantity) break;
        }
        if (chosenItem) {
          targetItemId = chosenItem.id;
          if (chosenAssigned + 1 > chosenItem.quantity) {
            if (!body.allowAutoGrow) {
              throw new HttpError(
                409,
                'unplanned_unit_scan',
                `Planned quantity (${chosenItem.quantity}) is already assigned. Add an extra unit to this event?`,
                {
                  unitId: unit.id,
                  assetTag: unit.asset_tag,
                  modelId: unit.model_id,
                  currentQuantity: chosenItem.quantity,
                  assignedCount: chosenAssigned,
                },
              );
            }
            ctx.db.run(
              'UPDATE event_items SET quantity = ? WHERE id = ?',
              chosenAssigned + 1,
              chosenItem.id,
            );
          }
        } else {
          if (!body.allowAutoGrow) {
            throw new HttpError(
              409,
              'unplanned_unit_scan',
              `Unit ${unit.asset_tag} is not on this event's gear list. Add it to the event and pack it?`,
              {
                unitId: unit.id,
                assetTag: unit.asset_tag,
                modelId: unit.model_id,
                currentQuantity: 0,
                assignedCount: 0,
              },
            );
          }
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

      if (body.overrideBlockingIssue || body.overrideConflict) {
        const reasons: string[] = [];
        if (body.overrideBlockingIssue) reasons.push('blocking issue / repair status');
        if (body.overrideConflict) reasons.push('scheduling conflict');
        recordActivity(ctx.db, {
          entityType: 'event',
          entityId: ev.id,
          action: 'override_pack',
          principal,
          summary: `Overrode ${reasons.join(' & ')} to assign/pack unit ${unit.asset_tag} on ${ev.name}`,
        });
      }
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
    const principal = requireAuth(ctx, 'events:pack_checkoff');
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
      overrideConflict?: boolean;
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
      if (body.packed) {
        assertUnitAssignableOrPackable(ctx.db, ev, existing.unit_id, {
          overrideBlockingIssue:
            body.overrideBlockingIssue ?? Boolean(existing.override_blocking_issue),
          overrideConflict: body.overrideConflict,
        });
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
      if (body.returned && !existing.packed_at) {
        throw new HttpError(
          409,
          'unit_not_packed',
          'Cannot mark a unit returned when it was never packed.',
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
    if (body.packed && (body.overrideBlockingIssue || body.overrideConflict)) {
      const unitRow = ctx.db.get<{ asset_tag: string }>(
        'SELECT asset_tag FROM asset_units WHERE id = ?',
        existing.unit_id,
      );
      const reasons: string[] = [];
      if (body.overrideBlockingIssue) reasons.push('blocking issue / repair status');
      if (body.overrideConflict) reasons.push('scheduling conflict');
      recordActivity(ctx.db, {
        entityType: 'event',
        entityId: ev.id,
        action: 'override_pack',
        principal,
        summary: `Overrode ${reasons.join(' & ')} to pack unit ${unitRow?.asset_tag ?? existing.unit_id} on ${ev.name}`,
      });
    }
    const updated = ctx.db.get<EventUnitAssignmentRow>(
      'SELECT * FROM event_unit_assignments WHERE id = ?',
      existing.id,
    )!;
    sendJson(ctx.res, 200, { assignment: mapEventUnitAssignmentRow(updated) });
  });

  router.delete('/api/events/:id/assignments/:assignmentId', (ctx) => {
    requireAuth(ctx, 'events:pack_checkoff');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const existing = ctx.db.get<EventUnitAssignmentRow>(
      'SELECT * FROM event_unit_assignments WHERE id = ? AND event_id = ?',
      ctx.params.assignmentId,
      ev.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Assignment not found.');
    if (ev.status === 'planned') {
      requireAuth(ctx, 'events:plan_write');
    } else if (ev.status !== 'packing') {
      throw new HttpError(
        409,
        'checkoff_window_closed',
        'Assignments cannot be removed after packing is complete.',
      );
    }
    if (existing.packed_at !== null) {
      throw new HttpError(
        409,
        'unit_already_packed',
        'Unpack this unit before removing its assignment.',
      );
    }
    if (existing.binding_mode === 'container_child') {
      throw new HttpError(
        409,
        'container_child_assignment',
        'Container children must be excluded via Container Exclusions rather than unassigned.',
      );
    }
    if (existing.binding_mode === 'pinned' && ev.status === 'packing') {
      requireAuth(ctx, 'events:plan_write');
    }
    ctx.db.run(
      'DELETE FROM event_unit_assignments WHERE id = ? AND event_id = ?',
      existing.id,
      ev.id,
    );
    sendNoContent(ctx.res);
  });

  registerEventOverrideRoutes(router);
}
