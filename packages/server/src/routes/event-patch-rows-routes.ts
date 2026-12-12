// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * REST CRUD routes for per-act Event Input Patches, including stereo-pair creation
 * (`L` + `R` with optional structured shared stand), batch blank-channel creation,
 * smart 48V phantom power defaults, and delegation to `registerEventPatchOutputRoutes`.
 */

import {
  createId,
  emptyVersionedList,
  type PatchRoutingHop,
  type PatchStandType,
  type VersionedList,
} from '@stagemanifest/core';
import { and, eq } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { eventActs, eventInputPatches, events, itemModels } from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError, type AppHono } from '../http/router.js';
import { CreateInputPatchSchema, PatchInputPatchSchema } from '../http/schemas-patch.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { assertEventPatchMutable } from './event-assignment-guards.js';
import { offsetRoutingHops, validateInputPatchRefs } from './event-patch-guards.js';
import { registerEventPatchOutputRoutes } from './event-patch-output-routes.js';

function resolveAutoPhantom(
  db: DatabaseAdapter,
  gearModelId: string | null | undefined,
  explicitPhantom: boolean | undefined,
): boolean {
  if (explicitPhantom !== undefined) return explicitPhantom;
  if (!gearModelId) return false;
  const model = db.orm
    .select({ specs: itemModels.specs, ports: itemModels.ports })
    .from(itemModels)
    .where(eq(itemModels.id, gearModelId))
    .get();
  return (
    model?.specs.phantomPowerRequired === true ||
    (model?.ports.items.some((pt) => pt.phantomPowerRequired === true) ?? false)
  );
}

function nextFreeChannel(db: DatabaseAdapter, eventId: string, actId: string): number {
  const allActs = db.orm.select().from(eventActs).where(eq(eventActs.eventId, eventId)).all();
  const baseAct = allActs.find((a) => a.actKind === 'festival_base');
  const rows = db.orm
    .select({ actId: eventInputPatches.actId, ch: eventInputPatches.channelNumber })
    .from(eventInputPatches)
    .where(eq(eventInputPatches.eventId, eventId))
    .all()
    .filter((r) => r.actId === actId || (baseAct && r.actId === baseAct.id));
  return rows.reduce((max, r) => Math.max(max, r.ch), 0) + 1;
}

/** Registers per-act Input and Output patch row CRUD endpoints on `app`. */
export function registerEventPatchRowRoutes(app: AppHono): void {
  const canPlanWrite = requireAuthMiddleware('events:plan_write');

  app.post('/api/events/:id/acts/:actId/inputs', canPlanWrite, async (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const act = db.orm
      .select()
      .from(eventActs)
      .where(and(eq(eventActs.id, c.req.param('actId')), eq(eventActs.eventId, event.id)))
      .get();
    if (!act) throw new HttpError(404, 'not_found', 'Act not found.');

    const body = await readValidatedJsonBody(c, CreateInputPatchSchema);
    if (body.stereoPair && body.count && body.count > 1) {
      throw new HttpError(400, 'invalid_input', 'Cannot combine stereoPair with batch count > 1.');
    }
    if (
      (body.stereoPair || (body.count && body.count > 1)) &&
      (body.basePatchId || body.overrideAction)
    ) {
      throw new HttpError(
        400,
        'invalid_input',
        'Cannot combine Festival Base override fields with stereoPair or batch count > 1.',
      );
    }
    const routingHops: VersionedList<PatchRoutingHop> = body.routingHops ?? emptyVersionedList();
    const baseRow = validateInputPatchRefs(db, event.id, act, {
      entryDeviceId: body.entryDeviceId ?? null,
      mixerDeviceId: body.mixerDeviceId ?? null,
      routingHops,
      sharedStandWithPatchId: body.sharedStandWithPatchId ?? null,
      basePatchId: body.basePatchId ?? null,
      overrideAction: body.overrideAction ?? null,
    });
    const startChannel =
      body.channelNumber ?? baseRow?.channelNumber ?? nextFreeChannel(db, event.id, act.id);
    const phantom48v = resolveAutoPhantom(db, body.gearModelId, body.phantom48v);
    const standType = body.standType as PatchStandType;

    // 1. Stereo pair helper: inserts L and R adjacent rows (optionally linking R's shared stand to L)
    if (body.stereoPair) {
      const baseName = body.sourceName.trim() || 'Stereo';
      const created = db.orm.transaction((tx) => {
        const leftId = createId();
        const left = tx
          .insert(eventInputPatches)
          .values({
            id: leftId,
            eventId: event.id,
            actId: act.id,
            channelNumber: startChannel,
            sourceName: `${baseName} L`,
            gearModelId: body.gearModelId ?? null,
            gearOwner: body.gearOwner,
            phantom48v,
            standType,
            standNote: body.standNote,
            sharedStandWithPatchId: body.sharedStandWithPatchId ?? null,
            standOwner: body.standOwner,
            entryDeviceId: body.entryDeviceId ?? null,
            entryChannel: body.entryChannel ?? null,
            routingHops,
            mixerDeviceId: body.mixerDeviceId ?? null,
            mixerChannel: body.mixerChannel ?? null,
            signalType: body.signalType,
            cableModelId: body.cableModelId ?? null,
            cableLengthFt: body.cableLengthFt ?? null,
            changeoverMode: body.changeoverMode,
            basePatchId: null,
            overrideAction: null,
            notes: body.notes,
            sortOrder: body.sortOrder ?? startChannel,
          })
          .returning()
          .get()!;

        const right = tx
          .insert(eventInputPatches)
          .values({
            id: createId(),
            eventId: event.id,
            actId: act.id,
            channelNumber: startChannel + 1,
            sourceName: `${baseName} R`,
            gearModelId: body.gearModelId ?? null,
            gearOwner: body.gearOwner,
            phantom48v,
            standType,
            standNote: body.shareStandForStereo ? '' : body.standNote,
            sharedStandWithPatchId: body.shareStandForStereo ? leftId : null,
            standOwner: body.standOwner,
            entryDeviceId: body.entryDeviceId ?? null,
            entryChannel: body.entryChannel != null ? body.entryChannel + 1 : null,
            routingHops: offsetRoutingHops(routingHops, 1),
            mixerDeviceId: body.mixerDeviceId ?? null,
            mixerChannel: body.mixerChannel != null ? body.mixerChannel + 1 : null,
            signalType: body.signalType,
            cableModelId: body.cableModelId ?? null,
            cableLengthFt: body.cableLengthFt ?? null,
            changeoverMode: body.changeoverMode,
            basePatchId: null,
            overrideAction: null,
            notes: body.notes,
            sortOrder: (body.sortOrder ?? startChannel) + 1,
          })
          .returning()
          .get()!;
        return [left, right] as const;
      });
      return c.json({ patch: created[0], patches: created }, 201);
    }

    // 2. Batch blank-channel helper
    if (body.count && body.count > 1) {
      const count = body.count;
      const created = db.orm.transaction((tx) => {
        const rows = [];
        for (let i = 0; i < count; i++) {
          const ch = startChannel + i;
          rows.push(
            tx
              .insert(eventInputPatches)
              .values({
                id: createId(),
                eventId: event.id,
                actId: act.id,
                channelNumber: ch,
                sourceName: body.sourceName ? `${body.sourceName} ${i + 1}` : '',
                gearModelId: body.gearModelId ?? null,
                gearOwner: body.gearOwner,
                phantom48v,
                standType,
                standNote: body.standNote,
                sharedStandWithPatchId: null,
                standOwner: body.standOwner,
                entryDeviceId: body.entryDeviceId ?? null,
                entryChannel: body.entryChannel != null ? body.entryChannel + i : null,
                routingHops: offsetRoutingHops(routingHops, i),
                mixerDeviceId: body.mixerDeviceId ?? null,
                mixerChannel: body.mixerChannel != null ? body.mixerChannel + i : null,
                signalType: body.signalType,
                cableModelId: body.cableModelId ?? null,
                cableLengthFt: body.cableLengthFt ?? null,
                changeoverMode: body.changeoverMode,
                basePatchId: null,
                overrideAction: null,
                notes: body.notes,
                sortOrder: (body.sortOrder ?? startChannel) + i,
              })
              .returning()
              .get()!,
          );
        }
        return rows;
      });
      return c.json({ patch: created[0], patches: created }, 201);
    }

    // 3. Single input patch row (including festival_base replace/unused overrides)
    const patch = db.orm
      .insert(eventInputPatches)
      .values({
        id: createId(),
        eventId: event.id,
        actId: act.id,
        channelNumber: startChannel,
        sourceName: body.sourceName,
        gearModelId: body.gearModelId ?? null,
        gearOwner: body.gearOwner,
        phantom48v,
        standType,
        standNote: body.standNote,
        sharedStandWithPatchId: body.sharedStandWithPatchId ?? null,
        standOwner: body.standOwner,
        entryDeviceId: body.entryDeviceId ?? null,
        entryChannel: body.entryChannel ?? null,
        routingHops,
        mixerDeviceId: body.mixerDeviceId ?? null,
        mixerChannel: body.mixerChannel ?? null,
        signalType: body.signalType,
        cableModelId: body.cableModelId ?? null,
        cableLengthFt: body.cableLengthFt ?? null,
        changeoverMode: body.changeoverMode,
        basePatchId: body.basePatchId ?? null,
        overrideAction: body.overrideAction ?? null,
        notes: body.notes,
        sortOrder: body.sortOrder ?? startChannel,
      })
      .returning()
      .get()!;
    return c.json({ patch, patches: [patch] }, 201);
  });

  app.patch('/api/events/:id/acts/:actId/inputs/:patchId', canPlanWrite, async (c) => {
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
      .from(eventInputPatches)
      .where(
        and(
          eq(eventInputPatches.id, c.req.param('patchId')),
          eq(eventInputPatches.actId, c.req.param('actId')),
          eq(eventInputPatches.eventId, event.id),
        ),
      )
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Input patch row not found.');

    const body = await readValidatedJsonBody(c, PatchInputPatchSchema);
    const act = db.orm
      .select()
      .from(eventActs)
      .where(and(eq(eventActs.id, existing.actId), eq(eventActs.eventId, event.id)))
      .get()!;
    validateInputPatchRefs(
      db,
      event.id,
      act,
      {
        entryDeviceId:
          body.entryDeviceId !== undefined ? body.entryDeviceId : existing.entryDeviceId,
        mixerDeviceId:
          body.mixerDeviceId !== undefined ? body.mixerDeviceId : existing.mixerDeviceId,
        routingHops: body.routingHops ?? existing.routingHops,
        sharedStandWithPatchId:
          body.sharedStandWithPatchId !== undefined
            ? body.sharedStandWithPatchId
            : existing.sharedStandWithPatchId,
        basePatchId: body.basePatchId !== undefined ? body.basePatchId : existing.basePatchId,
        overrideAction:
          body.overrideAction !== undefined ? body.overrideAction : existing.overrideAction,
      },
      existing.id,
    );

    const updated = db.orm
      .update(eventInputPatches)
      .set({
        channelNumber: body.channelNumber ?? existing.channelNumber,
        sourceName: body.sourceName !== undefined ? body.sourceName : existing.sourceName,
        gearModelId: body.gearModelId !== undefined ? body.gearModelId : existing.gearModelId,
        gearOwner: body.gearOwner ?? existing.gearOwner,
        phantom48v: body.phantom48v !== undefined ? body.phantom48v : existing.phantom48v,
        standType:
          body.standType !== undefined ? (body.standType as PatchStandType) : existing.standType,
        standNote: body.standNote !== undefined ? body.standNote : existing.standNote,
        sharedStandWithPatchId:
          body.sharedStandWithPatchId !== undefined
            ? body.sharedStandWithPatchId
            : existing.sharedStandWithPatchId,
        standOwner: body.standOwner ?? existing.standOwner,
        entryDeviceId:
          body.entryDeviceId !== undefined ? body.entryDeviceId : existing.entryDeviceId,
        entryChannel: body.entryChannel !== undefined ? body.entryChannel : existing.entryChannel,
        routingHops: body.routingHops ?? existing.routingHops,
        mixerDeviceId:
          body.mixerDeviceId !== undefined ? body.mixerDeviceId : existing.mixerDeviceId,
        mixerChannel: body.mixerChannel !== undefined ? body.mixerChannel : existing.mixerChannel,
        signalType: body.signalType ?? existing.signalType,
        cableModelId: body.cableModelId !== undefined ? body.cableModelId : existing.cableModelId,
        cableLengthFt:
          body.cableLengthFt !== undefined ? body.cableLengthFt : existing.cableLengthFt,
        changeoverMode: body.changeoverMode ?? existing.changeoverMode,
        basePatchId: body.basePatchId !== undefined ? body.basePatchId : existing.basePatchId,
        overrideAction:
          body.overrideAction !== undefined ? body.overrideAction : existing.overrideAction,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        sortOrder: body.sortOrder ?? existing.sortOrder,
      })
      .where(eq(eventInputPatches.id, existing.id))
      .returning()
      .get()!;
    return c.json({ patch: updated }, 200);
  });

  app.delete('/api/events/:id/acts/:actId/inputs/:patchId', canPlanWrite, (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const res = db.orm
      .delete(eventInputPatches)
      .where(
        and(
          eq(eventInputPatches.id, c.req.param('patchId')),
          eq(eventInputPatches.actId, c.req.param('actId')),
          eq(eventInputPatches.eventId, event.id),
        ),
      )
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Input patch row not found.');
    return c.body(null, 204);
  });

  registerEventPatchOutputRoutes(app);
}
