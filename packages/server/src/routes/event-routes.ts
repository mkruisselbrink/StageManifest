// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event CRUD, duplication, lifecycle state-machine transitions (`planned -> packing
 * <-> packed -> on_site -> returned`), and delegation to `registerEventItemsRoutes`.
 */

import { createId, normalizeInstant, validateEventTransition } from '@stagemanifest/core';
import { authorize } from '../auth/permissions.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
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
import { HttpError, type AppHono } from '../http/router.js';
import {
  CreateEventSchema,
  DuplicateEventSchema,
  PatchEventSchema,
  TransitionEventSchema,
} from '../http/schemas-events.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { persistMaterializedSnapshot, registerEventItemsRoutes } from './event-items-routes.js';

/** Registers event CRUD, duplication, lifecycle transitions, items, assignments, and overrides. */
export function registerEventRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('events:read');
  const canPlanWrite = requireAuthMiddleware('events:plan_write');

  app.get('/api/events', canRead, (c) => {
    const db = c.get('db');
    const status = c.req.query('status') ?? null;
    const kind = c.req.query('kind') ?? null;
    let rows = db.all<EventRow>('SELECT * FROM events ORDER BY start_at ASC').map(mapEventRow);
    if (status) rows = rows.filter((e) => e.status === status);
    if (kind) rows = rows.filter((e) => e.eventKind === kind);
    return c.json({ events: rows }, 200);
  });

  app.get('/api/events/:id', canRead, (c) => {
    const db = c.get('db');
    const row = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!row) throw new HttpError(404, 'not_found', 'Event not found.');
    const items = db
      .all<EventItemRow>(
        'SELECT * FROM event_items WHERE event_id = ? ORDER BY created_at ASC',
        row.id,
      )
      .map(mapEventItemRow);
    const assignments = db
      .all<EventUnitAssignmentRow>(
        'SELECT * FROM event_unit_assignments WHERE event_id = ?',
        row.id,
      )
      .map(mapEventUnitAssignmentRow);
    const containerOverrides = db
      .all<EventContainerOverrideRow>(
        'SELECT * FROM event_container_overrides WHERE event_id = ?',
        row.id,
      )
      .map(mapEventContainerOverrideRow);
    const waivers = db
      .all<EventRequirementOverrideRow>(
        'SELECT * FROM event_requirement_overrides WHERE event_id = ?',
        row.id,
      )
      .map(mapEventRequirementOverrideRow);
    return c.json(
      { event: mapEventRow(row), items, assignments, containerOverrides, waivers },
      200,
    );
  });

  app.post('/api/events', async (c) => {
    const principal = requireAuth(c, 'events:plan_write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateEventSchema);
    const name = body.name;
    let startIso: string;
    let endIso: string;
    try {
      startIso = normalizeInstant(body.startAt);
      endIso = normalizeInstant(body.endAt);
    } catch {
      throw new HttpError(400, 'invalid_input', 'Invalid event startAt or endAt timestamp.');
    }
    if (endIso <= startIso) {
      throw new HttpError(400, 'invalid_input', 'Event end time must be after start time.');
    }
    const id = createId();
    const now = new Date().toISOString();
    db.run(
      `INSERT INTO events (
         id, name, event_kind, venue, address, client, contact_name, contact_phone,
         start_at, end_at, load_out_at, return_at, status, notes, crew_notes, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned', ?, ?, ?, ?)`,
      id,
      name,
      body.eventKind,
      body.venue,
      body.address,
      body.client,
      body.contactName,
      body.contactPhone,
      startIso,
      endIso,
      body.loadOutAt ? normalizeInstant(body.loadOutAt) : null,
      body.returnAt ? normalizeInstant(body.returnAt) : null,
      body.notes,
      body.crewNotes,
      now,
      now,
    );
    recordActivity(db, {
      entityType: 'event',
      entityId: id,
      action: 'created',
      principal,
      summary: `Created event ${name}`,
    });
    const row = db.get<EventRow>('SELECT * FROM events WHERE id = ?', id)!;
    return c.json({ event: mapEventRow(row) }, 201);
  });

  app.patch('/api/events/:id', async (c) => {
    const principal = requireAuth(c, 'events:plan_write');
    const db = c.get('db');
    const existing = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!existing) throw new HttpError(404, 'not_found', 'Event not found.');
    const body = await readValidatedJsonBody(c, PatchEventSchema);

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
      ] as const;
      const touchesLocked = restrictedKeys.some((k) => body[k] !== undefined);
      if (touchesLocked) {
        throw new HttpError(
          409,
          'event_closed',
          'Closed events only allow editing notes and crew notes.',
        );
      }
    }

    const nextStart = body.startAt ? normalizeInstant(body.startAt) : existing.start_at;
    const nextEnd = body.endAt ? normalizeInstant(body.endAt) : existing.end_at;
    if (nextEnd <= nextStart) {
      throw new HttpError(400, 'invalid_input', 'Event end time must be after start time.');
    }

    db.run(
      `UPDATE events SET
         name = ?, event_kind = ?, venue = ?, address = ?, client = ?,
         contact_name = ?, contact_phone = ?, start_at = ?, end_at = ?,
         load_out_at = ?, return_at = ?, notes = ?, crew_notes = ?, updated_at = ?
       WHERE id = ?`,
      body.name ?? existing.name,
      body.eventKind ?? existing.event_kind,
      body.venue !== undefined ? body.venue : existing.venue,
      body.address !== undefined ? body.address : existing.address,
      body.client !== undefined ? body.client : existing.client,
      body.contactName !== undefined ? body.contactName : existing.contact_name,
      body.contactPhone !== undefined ? body.contactPhone : existing.contact_phone,
      nextStart,
      nextEnd,
      body.loadOutAt !== undefined
        ? body.loadOutAt
          ? normalizeInstant(body.loadOutAt)
          : null
        : existing.load_out_at,
      body.returnAt !== undefined
        ? body.returnAt
          ? normalizeInstant(body.returnAt)
          : null
        : existing.return_at,
      body.notes !== undefined ? body.notes : existing.notes,
      body.crewNotes !== undefined ? body.crewNotes : existing.crew_notes,
      new Date().toISOString(),
      existing.id,
    );
    recordActivity(db, {
      entityType: 'event',
      entityId: existing.id,
      action: 'updated',
      principal,
      summary: `Updated event ${existing.name}`,
    });
    const updated = db.get<EventRow>('SELECT * FROM events WHERE id = ?', existing.id)!;
    return c.json({ event: mapEventRow(updated) }, 200);
  });

  app.delete('/api/events/:id', canPlanWrite, (c) => {
    const res = c.get('db').run('DELETE FROM events WHERE id = ?', c.req.param('id'));
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Event not found.');
    return c.body(null, 204);
  });

  app.post('/api/events/:id/duplicate', async (c) => {
    const principal = requireAuth(c, 'events:plan_write');
    const db = c.get('db');
    const src = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!src) throw new HttpError(404, 'not_found', 'Event not found.');
    const body = await readValidatedJsonBody(c, DuplicateEventSchema);

    const newId = createId();
    const now = new Date().toISOString();
    db.transaction(() => {
      db.run(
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
      const srcItems = db.all<EventItemRow>(
        "SELECT * FROM event_items WHERE event_id = ? AND source != 'container_child'",
        src.id,
      );
      const itemMap = new Map<string, string>();
      for (const item of srcItems) {
        const nextItemId = createId();
        itemMap.set(item.id, nextItemId);
        db.run(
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
      const pinned = db.all<EventUnitAssignmentRow>(
        "SELECT * FROM event_unit_assignments WHERE event_id = ? AND binding_mode = 'pinned'",
        src.id,
      );
      for (const a of pinned) {
        const mappedItem = itemMap.get(a.event_item_id);
        if (!mappedItem) continue;
        db.run(
          `INSERT OR IGNORE INTO event_unit_assignments
           (id, event_id, event_item_id, unit_id, binding_mode)
           VALUES (?, ?, ?, ?, 'pinned')`,
          createId(),
          newId,
          mappedItem,
          a.unit_id,
        );
      }
      recordActivity(db, {
        entityType: 'event',
        entityId: newId,
        action: 'duplicated',
        principal,
        summary: `Duplicated event from ${src.name}`,
      });
    });

    const created = db.get<EventRow>('SELECT * FROM events WHERE id = ?', newId)!;
    return c.json({ event: mapEventRow(created) }, 201);
  });

  app.post('/api/events/:id/transition', async (c) => {
    const principal = requireAuth(c, 'events:pack_transition');
    const db = c.get('db');
    const row = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!row) throw new HttpError(404, 'not_found', 'Event not found.');
    const body = await readValidatedJsonBody(c, TransitionEventSchema);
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
    const items = db
      .all<EventItemRow>('SELECT * FROM event_items WHERE event_id = ?', event.id)
      .map(mapEventItemRow);
    const assignments = db
      .all<EventUnitAssignmentRow>(
        'SELECT * FROM event_unit_assignments WHERE event_id = ?',
        event.id,
      )
      .map(mapEventUnitAssignmentRow);
    const graph = loadCatalogGraph(db, false);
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
    db.transaction(() => {
      if (event.status === 'planned' && body.targetStatus === 'packing') {
        persistMaterializedSnapshot(db, event.id, now);
        db.run(
          'UPDATE events SET status = ?, packing_snapshot_at = COALESCE(packing_snapshot_at, ?), updated_at = ? WHERE id = ?',
          body.targetStatus,
          now,
          now,
          event.id,
        );
      } else if (event.status === 'packing' && body.targetStatus === 'planned') {
        db.run(
          "DELETE FROM event_unit_assignments WHERE event_id = ? AND binding_mode != 'pinned'",
          event.id,
        );
        db.run(
          'UPDATE event_unit_assignments SET packed_at = NULL, returned_at = NULL WHERE event_id = ?',
          event.id,
        );
        db.run(
          "DELETE FROM event_items WHERE event_id = ? AND source = 'container_child'",
          event.id,
        );
        db.run(
          'UPDATE event_items SET packed_quantity = 0, returned_quantity = 0 WHERE event_id = ?',
          event.id,
        );
        db.run(
          'UPDATE events SET status = ?, packing_snapshot_at = NULL, updated_at = ? WHERE id = ?',
          body.targetStatus,
          now,
          event.id,
        );
      } else {
        db.run(
          'UPDATE events SET status = ?, updated_at = ? WHERE id = ?',
          body.targetStatus,
          now,
          event.id,
        );
      }

      if (body.targetStatus === 'returned') {
        if (body.markUnreturnedMissing && check.incompleteItems) {
          for (const inc of check.incompleteItems) {
            if (inc.kind === 'unit' && inc.unitId) {
              db.run(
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
            const pool = db.get<{ id: string }>(
              'SELECT id FROM bulk_stock WHERE model_id = ? AND quantity > 0 ORDER BY quantity DESC LIMIT 1',
              item.modelId,
            );
            poolId = pool?.id ?? null;
          }
          if (poolId) {
            db.run(
              'UPDATE bulk_stock SET quantity = MAX(0, quantity - ?), updated_at = ? WHERE id = ?',
              lostOrConsumed,
              now,
              poolId,
            );
            if (isWriteOffBulk) {
              recordActivity(db, {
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

      recordActivity(db, {
        entityType: 'event',
        entityId: event.id,
        action: 'status_changed',
        principal,
        summary: `Transitioned event ${event.name}: ${event.status} -> ${body.targetStatus}`,
        details: { from: event.status, to: body.targetStatus },
      });
    });

    const updated = db.get<EventRow>('SELECT * FROM events WHERE id = ?', event.id)!;
    return c.json({ event: mapEventRow(updated) }, 200);
  });

  registerEventItemsRoutes(app);
}
