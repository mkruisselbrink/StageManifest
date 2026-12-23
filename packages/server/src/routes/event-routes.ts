// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event CRUD, duplication, lifecycle state-machine transitions (`planned -> packing
 * <-> packed -> on_site -> returned`), and delegation to `registerEventItemsRoutes`.
 */

import { createId, normalizeInstant, validateEventTransition } from '@stagemanifest/core';
import { and, asc, desc, eq, gt, ne, sql } from 'drizzle-orm';
import { authorize } from '../auth/permissions.js';
import {
  assetUnits,
  bulkStock,
  eventContainerOverrides,
  eventItems,
  eventRequirementOverrides,
  events,
  eventUnitAssignments,
} from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { loadCatalogGraph } from '../http/mappers.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import {
  CreateEventSchema,
  DuplicateEventSchema,
  PatchEventSchema,
  TransitionEventSchema,
} from '../http/schemas-events.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { persistMaterializedSnapshot } from './event-items-routes.js';
import { cloneEventPatchData } from '../services/event-patch-loader.js';
import { cloneEventEmbeddedDocuments } from '../services/event-readiness-service.js';

function parseEventWindow(raw: {
  startAt: string;
  endAt: string;
  loadOutAt: string | null;
  returnAt: string | null;
}): { startAt: string; endAt: string; loadOutAt: string | null; returnAt: string | null } {
  let startAt: string;
  let endAt: string;
  let loadOutAt: string | null = null;
  let returnAt: string | null = null;
  try {
    startAt = normalizeInstant(raw.startAt);
    endAt = normalizeInstant(raw.endAt);
    if (raw.loadOutAt) loadOutAt = normalizeInstant(raw.loadOutAt);
    if (raw.returnAt) returnAt = normalizeInstant(raw.returnAt);
  } catch {
    throw new HttpError(400, 'invalid_input', 'Invalid ISO-8601 timestamp on event.');
  }
  if (endAt <= startAt) {
    throw new HttpError(400, 'invalid_input', 'Event end time must be after start time.');
  }
  if (loadOutAt && loadOutAt > startAt) {
    throw new HttpError(400, 'invalid_input', 'Load-out time cannot be after event start time.');
  }
  if (returnAt && returnAt < endAt) {
    throw new HttpError(400, 'invalid_input', 'Return time cannot be earlier than event end time.');
  }
  return { startAt, endAt, loadOutAt, returnAt };
}

/** Registers event CRUD, duplication, lifecycle transitions, items, assignments, and overrides. */
export function registerEventRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('events:read');
  const canPlanWrite = requireAuthMiddleware('events:plan_write');

  app.get('/api/events', canRead, (c) => {
    const db = c.get('db');
    const status = c.req.query('status') ?? null;
    const kind = c.req.query('kind') ?? null;
    let rows = db.orm.select().from(events).orderBy(asc(events.startAt)).all();
    if (status) rows = rows.filter((e) => e.status === status);
    if (kind) rows = rows.filter((e) => e.eventKind === kind);
    return c.json({ events: rows }, 200);
  });

  app.get('/api/events/:id', canRead, (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    const items = db.orm
      .select()
      .from(eventItems)
      .where(eq(eventItems.eventId, event.id))
      .orderBy(asc(eventItems.createdAt))
      .all();
    const assignments = db.orm
      .select()
      .from(eventUnitAssignments)
      .where(eq(eventUnitAssignments.eventId, event.id))
      .all();
    const containerOverrides = db.orm
      .select()
      .from(eventContainerOverrides)
      .where(eq(eventContainerOverrides.eventId, event.id))
      .all();
    const waivers = db.orm
      .select()
      .from(eventRequirementOverrides)
      .where(eq(eventRequirementOverrides.eventId, event.id))
      .all();
    return c.json({ event, items, assignments, containerOverrides, waivers }, 200);
  });

  app.post('/api/events', async (c) => {
    const principal = requireAuth(c, 'events:plan_write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateEventSchema);
    const win = parseEventWindow({
      startAt: body.startAt,
      endAt: body.endAt,
      loadOutAt: body.loadOutAt ?? null,
      returnAt: body.returnAt ?? null,
    });
    const id = createId();
    const now = new Date().toISOString();
    const created = db.orm
      .insert(events)
      .values({
        id,
        name: body.name,
        eventKind: body.eventKind,
        venue: body.venue,
        address: body.address,
        client: body.client,
        contactName: body.contactName,
        contactPhone: body.contactPhone,
        startAt: win.startAt,
        endAt: win.endAt,
        loadOutAt: win.loadOutAt,
        returnAt: win.returnAt,
        status: 'planned',
        notes: body.notes,
        crewNotes: body.crewNotes,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get()!;
    recordActivity(db, {
      entityType: 'event',
      entityId: id,
      action: 'created',
      principal,
      summary: `Created event ${body.name}`,
    });
    return c.json({ event: created }, 201);
  });

  app.patch('/api/events/:id', async (c) => {
    const principal = requireAuth(c, 'events:plan_write');
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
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

    const win = parseEventWindow({
      startAt: body.startAt ?? existing.startAt,
      endAt: body.endAt ?? existing.endAt,
      loadOutAt: body.loadOutAt !== undefined ? body.loadOutAt : existing.loadOutAt,
      returnAt: body.returnAt !== undefined ? body.returnAt : existing.returnAt,
    });

    const updated = db.orm
      .update(events)
      .set({
        name: body.name ?? existing.name,
        eventKind: body.eventKind ?? existing.eventKind,
        venue: body.venue !== undefined ? body.venue : existing.venue,
        address: body.address !== undefined ? body.address : existing.address,
        client: body.client !== undefined ? body.client : existing.client,
        contactName: body.contactName !== undefined ? body.contactName : existing.contactName,
        contactPhone: body.contactPhone !== undefined ? body.contactPhone : existing.contactPhone,
        startAt: win.startAt,
        endAt: win.endAt,
        loadOutAt: win.loadOutAt,
        returnAt: win.returnAt,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        crewNotes: body.crewNotes !== undefined ? body.crewNotes : existing.crewNotes,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(events.id, existing.id))
      .returning()
      .get()!;
    recordActivity(db, {
      entityType: 'event',
      entityId: existing.id,
      action: 'updated',
      principal,
      summary: `Updated event ${existing.name}`,
    });
    return c.json({ event: updated }, 200);
  });

  app.delete('/api/events/:id', canPlanWrite, (c) => {
    const res = c
      .get('db')
      .orm.delete(events)
      .where(eq(events.id, c.req.param('id')))
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Event not found.');
    return c.body(null, 204);
  });

  app.post('/api/events/:id/duplicate', async (c) => {
    const principal = requireAuth(c, 'events:plan_write');
    const db = c.get('db');
    const src = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!src) throw new HttpError(404, 'not_found', 'Event not found.');
    const body = await readValidatedJsonBody(c, DuplicateEventSchema);

    const newId = createId();
    const now = new Date().toISOString();
    let nextStartAt = src.startAt;
    let nextEndAt = src.endAt;
    try {
      if (body.startAt) nextStartAt = normalizeInstant(body.startAt);
      if (body.endAt) nextEndAt = normalizeInstant(body.endAt);
    } catch {
      throw new HttpError(400, 'invalid_input', 'Invalid ISO-8601 date for duplicated event.');
    }
    if (nextEndAt <= nextStartAt) {
      throw new HttpError(400, 'invalid_input', 'Event end time must be after start time.');
    }
    const datesChanged = nextStartAt !== src.startAt || nextEndAt !== src.endAt;
    const created = db.orm.transaction((tx) => {
      const ev = tx
        .insert(events)
        .values({
          id: newId,
          name: body.name?.trim() || `${src.name} (Copy)`,
          eventKind: src.eventKind,
          venue: src.venue,
          address: src.address,
          client: src.client,
          contactName: src.contactName,
          contactPhone: src.contactPhone,
          startAt: nextStartAt,
          endAt: nextEndAt,
          loadOutAt: null,
          returnAt: null,
          status: 'planned',
          notes: src.notes,
          crewNotes: src.crewNotes,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
        .get()!;

      const srcItems = tx
        .select()
        .from(eventItems)
        .where(and(eq(eventItems.eventId, src.id), ne(eventItems.source, 'container_child')))
        .all();
      const itemMap = new Map<string, string>();
      for (const item of srcItems) {
        const nextItemId = createId();
        itemMap.set(item.id, nextItemId);
        tx.insert(eventItems)
          .values({
            id: nextItemId,
            eventId: newId,
            modelId: item.modelId,
            quantity: item.quantity,
            packedQuantity: 0,
            returnedQuantity: 0,
            source: item.source,
            notes: item.notes,
            createdAt: now,
          })
          .run();
      }
      const pinned = tx
        .select()
        .from(eventUnitAssignments)
        .where(
          and(
            eq(eventUnitAssignments.eventId, src.id),
            eq(eventUnitAssignments.bindingMode, 'pinned'),
          ),
        )
        .all();
      for (const a of pinned) {
        const mappedItem = itemMap.get(a.eventItemId);
        if (!mappedItem) continue;
        tx.insert(eventUnitAssignments)
          .values({
            id: createId(),
            eventId: newId,
            eventItemId: mappedItem,
            unitId: a.unitId,
            bindingMode: 'pinned',
          })
          .onConflictDoNothing()
          .run();
      }
      cloneEventPatchData(tx, src.id, newId, now, datesChanged);
      cloneEventEmbeddedDocuments(tx, src.id, newId, now, principal.userId);
      recordActivity(db, {
        entityType: 'event',
        entityId: newId,
        action: 'duplicated',
        principal,
        summary: `Duplicated event from ${src.name}`,
      });
      return ev;
    });

    return c.json({ event: created }, 201);
  });

  app.post('/api/events/:id/transition', async (c) => {
    const principal = requireAuth(c, 'events:pack_transition');
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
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

    const items = db.orm.select().from(eventItems).where(eq(eventItems.eventId, event.id)).all();
    const assignments = db.orm
      .select()
      .from(eventUnitAssignments)
      .where(eq(eventUnitAssignments.eventId, event.id))
      .all();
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
    const updated = db.orm.transaction((tx) => {
      if (event.status === 'planned' && body.targetStatus === 'packing') {
        persistMaterializedSnapshot(db, event.id, now);
        tx.update(events)
          .set({
            status: body.targetStatus,
            packingSnapshotAt: sql`COALESCE(${events.packingSnapshotAt}, ${now})`,
            updatedAt: now,
          })
          .where(eq(events.id, event.id))
          .run();
      } else if (event.status === 'packing' && body.targetStatus === 'planned') {
        tx.delete(eventUnitAssignments)
          .where(
            and(
              eq(eventUnitAssignments.eventId, event.id),
              ne(eventUnitAssignments.bindingMode, 'pinned'),
            ),
          )
          .run();
        tx.update(eventUnitAssignments)
          .set({ packedAt: null, returnedAt: null })
          .where(eq(eventUnitAssignments.eventId, event.id))
          .run();
        tx.delete(eventItems)
          .where(and(eq(eventItems.eventId, event.id), eq(eventItems.source, 'container_child')))
          .run();
        tx.update(eventItems)
          .set({ packedQuantity: 0, returnedQuantity: 0 })
          .where(eq(eventItems.eventId, event.id))
          .run();
        tx.update(events)
          .set({ status: body.targetStatus, packingSnapshotAt: null, updatedAt: now })
          .where(eq(events.id, event.id))
          .run();
      } else {
        tx.update(events)
          .set({ status: body.targetStatus, updatedAt: now })
          .where(eq(events.id, event.id))
          .run();
      }

      if (body.targetStatus === 'returned') {
        if (body.markUnreturnedMissing && check.incompleteItems) {
          for (const inc of check.incompleteItems) {
            if (inc.kind === 'unit' && inc.unitId) {
              tx.update(assetUnits)
                .set({ status: 'missing', updatedAt: now })
                .where(eq(assetUnits.id, inc.unitId))
                .run();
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
            const pool = tx
              .select({ id: bulkStock.id })
              .from(bulkStock)
              .where(and(eq(bulkStock.modelId, item.modelId), gt(bulkStock.quantity, 0)))
              .orderBy(desc(bulkStock.quantity))
              .limit(1)
              .get();
            poolId = pool?.id ?? null;
          }
          if (poolId) {
            tx.update(bulkStock)
              .set({
                quantity: sql`MAX(0, ${bulkStock.quantity} - ${lostOrConsumed})`,
                updatedAt: now,
              })
              .where(eq(bulkStock.id, poolId))
              .run();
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
      return tx.select().from(events).where(eq(events.id, event.id)).get()!;
    });

    return c.json({ event: updated }, 200);
  });
}
