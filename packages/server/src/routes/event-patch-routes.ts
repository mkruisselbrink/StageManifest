// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * REST routes for Event Patch Sheets, Cross-Act Peak Rollups & Pack List Sync,
 * Acts / Festival Base management & cloning, and Named Multi-Hop Patch Devices.
 */

import { createId, normalizeInstant } from '@stagemanifest/core';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import {
  eventActs,
  eventInputPatches,
  eventItems,
  eventOutputPatches,
  eventPatchDevices,
  events,
  itemModels,
} from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError, type AppHono } from '../http/router.js';
import {
  CloneActSchema,
  CreateActSchema,
  CreatePatchDeviceSchema,
  PatchActSchema,
  PatchPatchDeviceSchema,
  SyncPatchRollupSchema,
} from '../http/schemas-patch.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { assertEventPatchMutable, assertEventPlanMutable } from './event-assignment-guards.js';
import { loadEventPatchSheet } from './event-patch-loader.js';
import { registerEventPatchRowRoutes } from './event-patch-rows-routes.js';

/** Registers all Event Patch List, Act, Device, Row, and Rollup Sync routes. */
export function registerEventPatchRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('events:read');
  const canPlanWrite = requireAuthMiddleware('events:plan_write');

  // --- Patch Sheet & Cross-Act Rollup ---

  app.get('/api/events/:id/patch-sheet', canRead, (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    return c.json(loadEventPatchSheet(db, event), 200);
  });

  app.get('/api/events/:id/patch-rollup', canRead, (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    const sheet = loadEventPatchSheet(db, event);
    return c.json({ rollup: sheet.rollup, validation: sheet.validation }, 200);
  });

  app.post('/api/events/:id/patch-rollup/sync', async (c) => {
    const principal = requireAuth(c, 'events:plan_write');
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(event);

    const body = await readValidatedJsonBody(c, SyncPatchRollupSchema);
    const now = new Date().toISOString();

    const syncedItems = db.orm.transaction((tx) => {
      const results: Array<{ readonly modelId: string; readonly addedQty: number }> = [];
      for (const reqItem of body.items) {
        const model = tx
          .select({ id: itemModels.id })
          .from(itemModels)
          .where(eq(itemModels.id, reqItem.modelId))
          .get();
        if (!model) {
          throw new HttpError(404, 'not_found', `Model not found: ${reqItem.modelId}`);
        }
        const existing = tx
          .select()
          .from(eventItems)
          .where(
            and(
              eq(eventItems.eventId, event.id),
              eq(eventItems.modelId, reqItem.modelId),
              inArray(eventItems.source, ['manual', 'requirement']),
              isNull(eventItems.parentEventItemId),
            ),
          )
          .get();
        if (existing) {
          tx.update(eventItems)
            .set({
              quantity: existing.quantity + reqItem.quantityToAdd,
              notes: existing.notes || reqItem.notes || 'From Patch List',
            })
            .where(eq(eventItems.id, existing.id))
            .run();
        } else {
          tx.insert(eventItems)
            .values({
              id: createId(),
              eventId: event.id,
              modelId: reqItem.modelId,
              quantity: reqItem.quantityToAdd,
              source: 'requirement',
              notes: reqItem.notes ?? 'From Patch List',
              createdAt: now,
            })
            .run();
        }
        results.push({ modelId: reqItem.modelId, addedQty: reqItem.quantityToAdd });
      }
      recordActivity(db, {
        entityType: 'event',
        entityId: event.id,
        action: 'patch_synced',
        principal,
        summary: `Synced ${results.length} item line(s) from Patch List into ${event.name}`,
      });
      return results;
    });

    const updatedItems = db.orm
      .select()
      .from(eventItems)
      .where(eq(eventItems.eventId, event.id))
      .all();
    return c.json(
      { syncedCount: syncedItems.length, synced: syncedItems, items: updatedItems },
      200,
    );
  });

  // --- Acts & Festival Base ---

  app.post('/api/events/:id/acts', canPlanWrite, async (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const body = await readValidatedJsonBody(c, CreateActSchema);
    const existingActs = db.orm
      .select()
      .from(eventActs)
      .where(eq(eventActs.eventId, event.id))
      .all();
    if (
      body.actKind === 'festival_base' &&
      existingActs.some((a) => a.actKind === 'festival_base')
    ) {
      throw new HttpError(
        409,
        'festival_base_exists',
        'This event already has a Festival Base patch layer.',
      );
    }

    const nextSort =
      body.sortOrder ??
      (body.actKind === 'festival_base'
        ? 0
        : existingActs.reduce((max, a) => Math.max(max, a.sortOrder), 0) + 1);

    const act = db.orm
      .insert(eventActs)
      .values({
        id: createId(),
        eventId: event.id,
        name: body.name,
        actKind: body.actKind,
        sortOrder: nextSort,
        setStartAt: body.setStartAt ? normalizeInstant(body.setStartAt) : null,
        setEndAt: body.setEndAt ? normalizeInstant(body.setEndAt) : null,
        notes: body.notes,
        createdAt: new Date().toISOString(),
      })
      .returning()
      .get()!;
    return c.json({ act }, 201);
  });

  app.patch('/api/events/:id/acts/:actId', canPlanWrite, async (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const existing = db.orm
      .select()
      .from(eventActs)
      .where(and(eq(eventActs.id, c.req.param('actId')), eq(eventActs.eventId, event.id)))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Act not found.');

    const body = await readValidatedJsonBody(c, PatchActSchema);
    const updated = db.orm
      .update(eventActs)
      .set({
        name: body.name ?? existing.name,
        sortOrder: body.sortOrder ?? existing.sortOrder,
        setStartAt:
          body.setStartAt !== undefined
            ? body.setStartAt
              ? normalizeInstant(body.setStartAt)
              : null
            : existing.setStartAt,
        setEndAt:
          body.setEndAt !== undefined
            ? body.setEndAt
              ? normalizeInstant(body.setEndAt)
              : null
            : existing.setEndAt,
        notes: body.notes !== undefined ? body.notes : existing.notes,
      })
      .where(eq(eventActs.id, existing.id))
      .returning()
      .get()!;
    return c.json({ act: updated }, 200);
  });

  app.delete('/api/events/:id/acts/:actId', canPlanWrite, (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const res = db.orm
      .delete(eventActs)
      .where(and(eq(eventActs.id, c.req.param('actId')), eq(eventActs.eventId, event.id)))
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Act not found.');
    return c.body(null, 204);
  });

  app.post('/api/events/:id/acts/:actId/clone', canPlanWrite, async (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const srcAct = db.orm
      .select()
      .from(eventActs)
      .where(and(eq(eventActs.id, c.req.param('actId')), eq(eventActs.eventId, event.id)))
      .get();
    if (!srcAct) throw new HttpError(404, 'not_found', 'Act not found.');

    const body = await readValidatedJsonBody(c, CloneActSchema);
    const now = new Date().toISOString();

    const clonedAct = db.orm.transaction((tx) => {
      const allActs = tx.select().from(eventActs).where(eq(eventActs.eventId, event.id)).all();
      const nextSort = allActs.reduce((max, a) => Math.max(max, a.sortOrder), 0) + 1;
      const nextActId = createId();
      const insertedAct = tx
        .insert(eventActs)
        .values({
          id: nextActId,
          eventId: event.id,
          name: body.name?.trim() || `${srcAct.name} (Copy)`,
          actKind: 'act',
          sortOrder: nextSort,
          setStartAt: body.setStartAt ? normalizeInstant(body.setStartAt) : srcAct.setStartAt,
          setEndAt: body.setEndAt ? normalizeInstant(body.setEndAt) : srcAct.setEndAt,
          notes: body.notes !== undefined ? body.notes : srcAct.notes,
          createdAt: now,
        })
        .returning()
        .get()!;

      const srcInputs = tx
        .select()
        .from(eventInputPatches)
        .where(eq(eventInputPatches.actId, srcAct.id))
        .orderBy(asc(eventInputPatches.channelNumber), asc(eventInputPatches.sortOrder))
        .all();
      const inputIdMap = new Map<string, string>();
      for (const inp of srcInputs) {
        const nextId = createId();
        inputIdMap.set(inp.id, nextId);
        tx.insert(eventInputPatches)
          .values({
            ...inp,
            id: nextId,
            actId: nextActId,
            sharedStandWithPatchId: null,
            basePatchId: srcAct.actKind === 'festival_base' ? null : inp.basePatchId,
            overrideAction: srcAct.actKind === 'festival_base' ? null : inp.overrideAction,
          })
          .run();
      }
      for (const inp of srcInputs) {
        if (!inp.sharedStandWithPatchId) continue;
        const mappedId = inputIdMap.get(inp.id);
        const mappedShared =
          inputIdMap.get(inp.sharedStandWithPatchId) ?? inp.sharedStandWithPatchId;
        if (mappedId) {
          tx.update(eventInputPatches)
            .set({ sharedStandWithPatchId: mappedShared })
            .where(eq(eventInputPatches.id, mappedId))
            .run();
        }
      }

      const srcOutputs = tx
        .select()
        .from(eventOutputPatches)
        .where(eq(eventOutputPatches.actId, srcAct.id))
        .orderBy(asc(eventOutputPatches.outputNumber), asc(eventOutputPatches.sortOrder))
        .all();
      for (const out of srcOutputs) {
        tx.insert(eventOutputPatches)
          .values({
            ...out,
            id: createId(),
            actId: nextActId,
            basePatchId: srcAct.actKind === 'festival_base' ? null : out.basePatchId,
            overrideAction: srcAct.actKind === 'festival_base' ? null : out.overrideAction,
          })
          .run();
      }

      return insertedAct;
    });

    return c.json({ act: clonedAct }, 201);
  });

  // --- Named Multi-Hop Patch Devices ---

  app.post('/api/events/:id/patch-devices', canPlanWrite, async (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const body = await readValidatedJsonBody(c, CreatePatchDeviceSchema);
    const existing = db.orm
      .select()
      .from(eventPatchDevices)
      .where(eq(eventPatchDevices.eventId, event.id))
      .all();
    const nextSort = body.sortOrder ?? existing.length;

    const device = db.orm
      .insert(eventPatchDevices)
      .values({
        id: createId(),
        eventId: event.id,
        role: body.role,
        label: body.label,
        modelId: body.modelId,
        assignedUnitId: body.assignedUnitId ?? null,
        upstreamDeviceId: body.upstreamDeviceId ?? null,
        upstreamStartChannel: body.upstreamStartChannel ?? null,
        upstreamReturnStartChannel: body.upstreamReturnStartChannel ?? null,
        trunkLengthFt: body.trunkLengthFt ?? null,
        sortOrder: nextSort,
        notes: body.notes,
        createdAt: new Date().toISOString(),
      })
      .returning()
      .get()!;
    return c.json({ device }, 201);
  });

  app.patch('/api/events/:id/patch-devices/:deviceId', canPlanWrite, async (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const existing = db.orm
      .select()
      .from(eventPatchDevices)
      .where(
        and(
          eq(eventPatchDevices.id, c.req.param('deviceId')),
          eq(eventPatchDevices.eventId, event.id),
        ),
      )
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Patch device not found.');

    const body = await readValidatedJsonBody(c, PatchPatchDeviceSchema);
    if (body.upstreamDeviceId === existing.id) {
      throw new HttpError(400, 'invalid_input', 'A device cannot connect upstream to itself.');
    }

    const updated = db.orm
      .update(eventPatchDevices)
      .set({
        role: body.role ?? existing.role,
        label: body.label ?? existing.label,
        modelId: body.modelId ?? existing.modelId,
        assignedUnitId:
          body.assignedUnitId !== undefined ? body.assignedUnitId : existing.assignedUnitId,
        upstreamDeviceId:
          body.upstreamDeviceId !== undefined ? body.upstreamDeviceId : existing.upstreamDeviceId,
        upstreamStartChannel:
          body.upstreamStartChannel !== undefined
            ? body.upstreamStartChannel
            : existing.upstreamStartChannel,
        upstreamReturnStartChannel:
          body.upstreamReturnStartChannel !== undefined
            ? body.upstreamReturnStartChannel
            : existing.upstreamReturnStartChannel,
        trunkLengthFt:
          body.trunkLengthFt !== undefined ? body.trunkLengthFt : existing.trunkLengthFt,
        sortOrder: body.sortOrder ?? existing.sortOrder,
        notes: body.notes !== undefined ? body.notes : existing.notes,
      })
      .where(eq(eventPatchDevices.id, existing.id))
      .returning()
      .get()!;
    return c.json({ device: updated }, 200);
  });

  app.delete('/api/events/:id/patch-devices/:deviceId', canPlanWrite, (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const res = db.orm
      .delete(eventPatchDevices)
      .where(
        and(
          eq(eventPatchDevices.id, c.req.param('deviceId')),
          eq(eventPatchDevices.eventId, event.id),
        ),
      )
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Patch device not found.');
    return c.body(null, 204);
  });

  registerEventPatchRowRoutes(app);
}
