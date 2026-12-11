// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event CRUD, duplication, lifecycle state-machine transitions (`planned -> packing
 * <-> packed -> on_site -> returned`), and delegation to `registerEventItemsRoutes`.
 */

import {
  createId,
  normalizeInstant,
  validateEventTransition,
  type EventKind,
  type EventStatus,
} from '@stagemanifest/core';
import { authorize } from '../auth/permissions.js';
import { recordActivity, requireAuth } from '../http/auth-context.js';
import {
  loadCatalogGraph,
  mapEventContainerOverrideRow,
  mapEventItemRow,
  mapEventRequirementOverrideRow,
  mapEventRow,
  mapEventUnitAssignmentRow,
  type EventContainerOverrideRow,
  type EventItemRow,
  type EventRequirementOverrideRow,
  type EventRow,
  type EventUnitAssignmentRow,
} from '../http/mappers.js';
import { HttpError, readJsonBody, sendJson, sendNoContent, type Router } from '../http/router.js';
import { persistMaterializedSnapshot, registerEventItemsRoutes } from './event-items-routes.js';

/** Registers event CRUD, duplication, lifecycle transitions, items, assignments, and overrides. */
export function registerEventRoutes(router: Router): void {
  router.get('/api/events', (ctx) => {
    requireAuth(ctx, 'events:read');
    const status = ctx.url.searchParams.get('status');
    const kind = ctx.url.searchParams.get('kind');
    let rows = ctx.db.all<EventRow>('SELECT * FROM events ORDER BY start_at ASC').map(mapEventRow);
    if (status) rows = rows.filter((e) => e.status === status);
    if (kind) rows = rows.filter((e) => e.eventKind === kind);
    sendJson(ctx.res, 200, { events: rows });
  });

  router.get('/api/events/:id', (ctx) => {
    requireAuth(ctx, 'events:read');
    const row = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!row) throw new HttpError(404, 'not_found', 'Event not found.');
    const items = ctx.db
      .all<EventItemRow>(
        'SELECT * FROM event_items WHERE event_id = ? ORDER BY created_at ASC',
        row.id,
      )
      .map(mapEventItemRow);
    const assignments = ctx.db
      .all<EventUnitAssignmentRow>(
        'SELECT * FROM event_unit_assignments WHERE event_id = ?',
        row.id,
      )
      .map(mapEventUnitAssignmentRow);
    const containerOverrides = ctx.db
      .all<EventContainerOverrideRow>(
        'SELECT * FROM event_container_overrides WHERE event_id = ?',
        row.id,
      )
      .map(mapEventContainerOverrideRow);
    const waivers = ctx.db
      .all<EventRequirementOverrideRow>(
        'SELECT * FROM event_requirement_overrides WHERE event_id = ?',
        row.id,
      )
      .map(mapEventRequirementOverrideRow);
    sendJson(ctx.res, 200, {
      event: mapEventRow(row),
      items,
      assignments,
      containerOverrides,
      waivers,
    });
  });

  router.post('/api/events', async (ctx) => {
    const principal = requireAuth(ctx, 'events:plan_write');
    const body = await readJsonBody<{
      name?: string;
      eventKind?: EventKind;
      venue?: string;
      address?: string;
      client?: string;
      contactName?: string;
      contactPhone?: string;
      startAt?: string;
      endAt?: string;
      loadOutAt?: string | null;
      returnAt?: string | null;
      notes?: string;
      crewNotes?: string;
    }>(ctx.req);

    const name = (body.name ?? '').trim();
    if (!name || !body.startAt || !body.endAt) {
      throw new HttpError(400, 'invalid_input', 'Event name, startAt, and endAt are required.');
    }
    const startIso = normalizeInstant(body.startAt);
    const endIso = normalizeInstant(body.endAt);
    if (endIso <= startIso) {
      throw new HttpError(400, 'invalid_input', 'Event end time must be after start time.');
    }
    const id = createId();
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO events (
         id, name, event_kind, venue, address, client, contact_name, contact_phone,
         start_at, end_at, load_out_at, return_at, status, notes, crew_notes, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned', ?, ?, ?, ?)`,
      id,
      name,
      body.eventKind ?? 'gig',
      body.venue ?? '',
      body.address ?? '',
      body.client ?? '',
      body.contactName ?? '',
      body.contactPhone ?? '',
      startIso,
      endIso,
      body.loadOutAt ? normalizeInstant(body.loadOutAt) : null,
      body.returnAt ? normalizeInstant(body.returnAt) : null,
      body.notes ?? '',
      body.crewNotes ?? '',
      now,
      now,
    );
    recordActivity(ctx.db, {
      entityType: 'event',
      entityId: id,
      action: 'created',
      principal,
      summary: `Created event ${name}`,
    });
    const row = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', id)!;
    sendJson(ctx.res, 201, { event: mapEventRow(row) });
  });

  router.patch('/api/events/:id', async (ctx) => {
    const principal = requireAuth(ctx, 'events:plan_write');
    const existing = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!existing) throw new HttpError(404, 'not_found', 'Event not found.');
    const body = await readJsonBody<Record<string, unknown>>(ctx.req);

    const isClosed = existing.status === 'returned' || existing.status === 'cancelled';
    if (isClosed) {
      const restrictedKeys = [
        'name',
        'eventKind',
        'venue',
        'address',
        'client',
        'contactName',
        'contactPhone',
        'startAt',
        'endAt',
        'loadOutAt',
        'returnAt',
      ];
      const touchesLocked = restrictedKeys.some((k) => body[k] !== undefined);
      if (touchesLocked) {
        throw new HttpError(
          409,
          'event_closed',
          'Closed events only allow editing notes and crew notes.',
        );
      }
    }

    const nextStart =
      typeof body.startAt === 'string' ? normalizeInstant(body.startAt) : existing.start_at;
    const nextEnd = typeof body.endAt === 'string' ? normalizeInstant(body.endAt) : existing.end_at;
    if (nextEnd <= nextStart) {
      throw new HttpError(400, 'invalid_input', 'Event end time must be after start time.');
    }

    ctx.db.run(
      `UPDATE events SET
         name = ?, event_kind = ?, venue = ?, address = ?, client = ?,
         contact_name = ?, contact_phone = ?, start_at = ?, end_at = ?,
         load_out_at = ?, return_at = ?, notes = ?, crew_notes = ?, updated_at = ?
       WHERE id = ?`,
      typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
      typeof body.eventKind === 'string' ? body.eventKind : existing.event_kind,
      typeof body.venue === 'string' ? body.venue : existing.venue,
      typeof body.address === 'string' ? body.address : existing.address,
      typeof body.client === 'string' ? body.client : existing.client,
      typeof body.contactName === 'string' ? body.contactName : existing.contact_name,
      typeof body.contactPhone === 'string' ? body.contactPhone : existing.contact_phone,
      nextStart,
      nextEnd,
      body.loadOutAt !== undefined
        ? body.loadOutAt
          ? normalizeInstant(String(body.loadOutAt))
          : null
        : existing.load_out_at,
      body.returnAt !== undefined
        ? body.returnAt
          ? normalizeInstant(String(body.returnAt))
          : null
        : existing.return_at,
      typeof body.notes === 'string' ? body.notes : existing.notes,
      typeof body.crewNotes === 'string' ? body.crewNotes : existing.crew_notes,
      new Date().toISOString(),
      existing.id,
    );
    recordActivity(ctx.db, {
      entityType: 'event',
      entityId: existing.id,
      action: 'updated',
      principal,
      summary: `Updated event ${existing.name}`,
    });
    const updated = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', existing.id)!;
    sendJson(ctx.res, 200, { event: mapEventRow(updated) });
  });

  router.delete('/api/events/:id', (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const res = ctx.db.run('DELETE FROM events WHERE id = ?', ctx.params.id);
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Event not found.');
    sendNoContent(ctx.res);
  });

  router.post('/api/events/:id/duplicate', async (ctx) => {
    const principal = requireAuth(ctx, 'events:plan_write');
    const src = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!src) throw new HttpError(404, 'not_found', 'Event not found.');
    const body = await readJsonBody<{ name?: string; startAt?: string; endAt?: string }>(ctx.req);

    const newId = createId();
    const now = new Date().toISOString();
    ctx.db.transaction(() => {
      ctx.db.run(
        `INSERT INTO events (
           id, name, event_kind, venue, address, client, contact_name, contact_phone,
           start_at, end_at, load_out_at, return_at, status, notes, crew_notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'planned', ?, ?, ?, ?)`,
        newId,
        body.name?.trim() || `${src.name} (Copy)`,
        src.event_kind,
        src.venue,
        src.address,
        src.client,
        src.contact_name,
        src.contact_phone,
        body.startAt ? normalizeInstant(body.startAt) : src.start_at,
        body.endAt ? normalizeInstant(body.endAt) : src.end_at,
        src.notes,
        src.crew_notes,
        now,
        now,
      );
      const srcItems = ctx.db.all<EventItemRow>(
        "SELECT * FROM event_items WHERE event_id = ? AND source != 'container_child'",
        src.id,
      );
      const itemMap = new Map<string, string>();
      for (const item of srcItems) {
        const nextItemId = createId();
        itemMap.set(item.id, nextItemId);
        ctx.db.run(
          `INSERT INTO event_items (
             id, event_id, model_id, quantity, packed_quantity, returned_quantity,
             source, notes, created_at
           ) VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?)`,
          nextItemId,
          newId,
          item.model_id,
          item.quantity,
          item.source,
          item.notes,
          now,
        );
      }
      const pinned = ctx.db.all<EventUnitAssignmentRow>(
        "SELECT * FROM event_unit_assignments WHERE event_id = ? AND binding_mode = 'pinned'",
        src.id,
      );
      for (const a of pinned) {
        const mappedItem = itemMap.get(a.event_item_id);
        if (!mappedItem) continue;
        ctx.db.run(
          `INSERT OR IGNORE INTO event_unit_assignments
           (id, event_id, event_item_id, unit_id, binding_mode)
           VALUES (?, ?, ?, ?, 'pinned')`,
          createId(),
          newId,
          mappedItem,
          a.unit_id,
        );
      }
      recordActivity(ctx.db, {
        entityType: 'event',
        entityId: newId,
        action: 'duplicated',
        principal,
        summary: `Duplicated event from ${src.name}`,
      });
    });

    const created = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', newId)!;
    sendJson(ctx.res, 201, { event: mapEventRow(created) });
  });

  router.post('/api/events/:id/transition', async (ctx) => {
    const principal = requireAuth(ctx, 'events:pack_transition');
    const row = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!row) throw new HttpError(404, 'not_found', 'Event not found.');
    const body = await readJsonBody<{
      targetStatus?: EventStatus;
      confirmIncomplete?: boolean;
      markUnreturnedMissing?: boolean;
      deductUnreturnedBulk?: boolean;
    }>(ctx.req);
    if (!body.targetStatus) {
      throw new HttpError(400, 'invalid_input', 'targetStatus is required.');
    }
    if (
      (body.targetStatus === 'cancelled' || body.targetStatus === 'planned') &&
      !authorize('events:plan_write', principal)
    ) {
      throw new HttpError(
        403,
        'forbidden',
        `Only admins may transition an event to "${body.targetStatus}".`,
      );
    }

    const event = mapEventRow(row);
    const items = ctx.db
      .all<EventItemRow>('SELECT * FROM event_items WHERE event_id = ?', event.id)
      .map(mapEventItemRow);
    const assignments = ctx.db
      .all<EventUnitAssignmentRow>(
        'SELECT * FROM event_unit_assignments WHERE event_id = ?',
        event.id,
      )
      .map(mapEventUnitAssignmentRow);
    const graph = loadCatalogGraph(ctx.db, false);
    const modelsById = new Map(graph.models.map((m) => [m.id, m]));

    const check = validateEventTransition(event, body.targetStatus, items, assignments, modelsById);
    if (check.requiresAdminConfirmation) {
      if (!authorize('events:close_with_missing', principal)) {
        throw new HttpError(
          403,
          'admin_required_for_missing',
          'Only admins may close an event with unreturned items.',
          { incompleteItems: check.incompleteItems },
        );
      }
      if (!body.confirmIncomplete) {
        throw new HttpError(
          409,
          'confirmation_required',
          check.reason ?? 'Unreturned items require explicit confirmation.',
          { incompleteItems: check.incompleteItems },
        );
      }
    } else if (check.requiresConfirmation && !body.confirmIncomplete) {
      throw new HttpError(
        409,
        'confirmation_required',
        check.reason ?? 'Incomplete pack items require confirmation.',
        { incompleteItems: check.incompleteItems },
      );
    } else if (!check.ok && !check.requiresConfirmation) {
      throw new HttpError(409, 'invalid_transition', check.reason ?? 'Invalid event transition.', {
        incompleteItems: check.incompleteItems,
      });
    }

    const now = new Date().toISOString();
    ctx.db.transaction(() => {
      if (event.status === 'planned' && body.targetStatus === 'packing') {
        persistMaterializedSnapshot(ctx.db, event.id, now);
        ctx.db.run(
          'UPDATE events SET status = ?, packing_snapshot_at = COALESCE(packing_snapshot_at, ?), updated_at = ? WHERE id = ?',
          body.targetStatus,
          now,
          now,
          event.id,
        );
      } else if (event.status === 'packing' && body.targetStatus === 'planned') {
        ctx.db.run(
          "DELETE FROM event_unit_assignments WHERE event_id = ? AND binding_mode != 'pinned'",
          event.id,
        );
        ctx.db.run(
          'UPDATE event_unit_assignments SET packed_at = NULL, returned_at = NULL WHERE event_id = ?',
          event.id,
        );
        ctx.db.run(
          "DELETE FROM event_items WHERE event_id = ? AND source = 'container_child'",
          event.id,
        );
        ctx.db.run(
          'UPDATE event_items SET packed_quantity = 0, returned_quantity = 0 WHERE event_id = ?',
          event.id,
        );
        ctx.db.run(
          'UPDATE events SET status = ?, packing_snapshot_at = NULL, updated_at = ? WHERE id = ?',
          body.targetStatus,
          now,
          event.id,
        );
      } else {
        ctx.db.run(
          'UPDATE events SET status = ?, updated_at = ? WHERE id = ?',
          body.targetStatus!,
          now,
          event.id,
        );
      }

      if (body.targetStatus === 'returned') {
        if (body.markUnreturnedMissing && check.incompleteItems) {
          for (const inc of check.incompleteItems) {
            if (inc.kind === 'unit' && inc.unitId) {
              ctx.db.run(
                "UPDATE asset_units SET status = 'missing', updated_at = ? WHERE id = ?",
                now,
                inc.unitId,
              );
            }
          }
        }
        for (const item of items) {
          const model = modelsById.get(item.modelId);
          const isConsumable = model?.trackingMode === 'consumable';
          const isWriteOffBulk =
            model?.trackingMode === 'bulk' && Boolean(body.deductUnreturnedBulk);
          if (!isConsumable && !isWriteOffBulk) continue;
          const lostOrConsumed = Math.max(0, item.packedQuantity - item.returnedQuantity);
          if (lostOrConsumed <= 0) continue;
          let poolId = item.sourceBulkStockId;
          if (!poolId) {
            const pool = ctx.db.get<{ id: string }>(
              'SELECT id FROM bulk_stock WHERE model_id = ? AND quantity > 0 ORDER BY quantity DESC LIMIT 1',
              item.modelId,
            );
            poolId = pool?.id ?? null;
          }
          if (poolId) {
            ctx.db.run(
              'UPDATE bulk_stock SET quantity = MAX(0, quantity - ?), updated_at = ? WHERE id = ?',
              lostOrConsumed,
              now,
              poolId,
            );
            if (isWriteOffBulk) {
              recordActivity(ctx.db, {
                entityType: 'event',
                entityId: event.id,
                action: 'bulk_write_off',
                principal,
                summary: `Wrote off ${lostOrConsumed}× ${model.name} (unreturned on ${event.name})`,
                details: { modelId: item.modelId, bulkStockId: poolId, quantity: lostOrConsumed },
              });
            }
          }
        }
      }

      recordActivity(ctx.db, {
        entityType: 'event',
        entityId: event.id,
        action: 'status_changed',
        principal,
        summary: `Transitioned event ${event.name}: ${event.status} -> ${body.targetStatus}`,
        details: { from: event.status, to: body.targetStatus },
      });
    });

    const updated = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', event.id)!;
    sendJson(ctx.res, 200, { event: mapEventRow(updated) });
  });

  registerEventItemsRoutes(router);
}
