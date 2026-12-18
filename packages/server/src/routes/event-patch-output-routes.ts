// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * REST CRUD routes for per-act Event Output / Mix Patches, including stereo
 * output-pair creation (`L` + `R`).
 */

import {
  createId,
  emptyVersionedList,
  type PatchRoutingHop,
  type VersionedList,
} from '@stagemanifest/core';
import { and, eq } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { eventActs, eventOutputPatches, events } from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { CreateOutputPatchSchema, PatchOutputPatchSchema } from '../http/schemas-patch.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { assertEventPatchMutable } from '../services/event-assignment-guards.js';
import {
  incrementOutputPortLabel,
  offsetRoutingHops,
  validateOutputPatchRefs,
} from '../services/event-patch-guards.js';

function nextFreeOutput(db: DatabaseAdapter, eventId: string, actId: string): number {
  const allActs = db.orm.select().from(eventActs).where(eq(eventActs.eventId, eventId)).all();
  const baseAct = allActs.find((a) => a.actKind === 'festival_base');
  const rows = db.orm
    .select({ actId: eventOutputPatches.actId, num: eventOutputPatches.outputNumber })
    .from(eventOutputPatches)
    .where(eq(eventOutputPatches.eventId, eventId))
    .all()
    .filter((r) => r.actId === actId || (baseAct && r.actId === baseAct.id));
  return rows.reduce((max, r) => Math.max(max, r.num), 0) + 1;
}

/** Registers per-act Output / Mix patch row CRUD endpoints on `app`. */
export function registerEventPatchOutputRoutes(app: AppHono): void {
  const canPlanWrite = requireAuthMiddleware('events:plan_write');

  app.post('/api/events/:id/acts/:actId/outputs', canPlanWrite, async (c) => {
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

    const body = await readValidatedJsonBody(c, CreateOutputPatchSchema);
    if (body.stereoPair && (body.basePatchId || body.overrideAction)) {
      throw new HttpError(
        400,
        'invalid_input',
        'Cannot combine Festival Base override fields with stereoPair.',
      );
    }
    const routingHops: VersionedList<PatchRoutingHop> = body.routingHops ?? emptyVersionedList();
    const baseRow = validateOutputPatchRefs(db, event.id, act, {
      mixerDeviceId: body.mixerDeviceId ?? null,
      returnDeviceId: body.returnDeviceId ?? null,
      routingHops,
      basePatchId: body.basePatchId ?? null,
      overrideAction: body.overrideAction ?? null,
    });
    const startOutput =
      body.outputNumber ?? baseRow?.outputNumber ?? nextFreeOutput(db, event.id, act.id);

    if (body.stereoPair) {
      const baseBus = body.busName.trim() || 'Stereo Out';
      const created = db.orm.transaction((tx) => {
        const left = tx
          .insert(eventOutputPatches)
          .values({
            id: createId(),
            eventId: event.id,
            actId: act.id,
            outputNumber: startOutput,
            busName: `${baseBus} L`,
            mixerDeviceId: body.mixerDeviceId ?? null,
            mixerOutputLabel: body.mixerOutputLabel || `Out ${startOutput}`,
            routingHops,
            returnDeviceId: body.returnDeviceId ?? null,
            returnChannel: body.returnChannel ?? null,
            destinationLabel: body.destinationLabel ? `${body.destinationLabel} L` : '',
            destinationModelId: body.destinationModelId ?? null,
            destinationOwner: body.destinationOwner,
            signalType: body.signalType,
            cableModelId: body.cableModelId ?? null,
            cableLengthFt: body.cableLengthFt ?? null,
            changeoverMode: body.changeoverMode,
            basePatchId: null,
            overrideAction: null,
            notes: body.notes,
            sortOrder: body.sortOrder ?? startOutput,
          })
          .returning()
          .get()!;
        const right = tx
          .insert(eventOutputPatches)
          .values({
            id: createId(),
            eventId: event.id,
            actId: act.id,
            outputNumber: startOutput + 1,
            busName: `${baseBus} R`,
            mixerDeviceId: body.mixerDeviceId ?? null,
            mixerOutputLabel: incrementOutputPortLabel(
              body.mixerOutputLabel,
              `Out ${startOutput + 1}`,
            ),
            routingHops: offsetRoutingHops(routingHops, 1),
            returnDeviceId: body.returnDeviceId ?? null,
            returnChannel: body.returnChannel != null ? body.returnChannel + 1 : null,
            destinationLabel: body.destinationLabel ? `${body.destinationLabel} R` : '',
            destinationModelId: body.destinationModelId ?? null,
            destinationOwner: body.destinationOwner,
            signalType: body.signalType,
            cableModelId: body.cableModelId ?? null,
            cableLengthFt: body.cableLengthFt ?? null,
            changeoverMode: body.changeoverMode,
            basePatchId: null,
            overrideAction: null,
            notes: body.notes,
            sortOrder: (body.sortOrder ?? startOutput) + 1,
          })
          .returning()
          .get()!;
        return [left, right] as const;
      });
      return c.json({ patch: created[0], patches: created }, 201);
    }

    const patch = db.orm
      .insert(eventOutputPatches)
      .values({
        id: createId(),
        eventId: event.id,
        actId: act.id,
        outputNumber: startOutput,
        busName: body.busName,
        mixerDeviceId: body.mixerDeviceId ?? null,
        mixerOutputLabel: body.mixerOutputLabel,
        routingHops,
        returnDeviceId: body.returnDeviceId ?? null,
        returnChannel: body.returnChannel ?? null,
        destinationLabel: body.destinationLabel,
        destinationModelId: body.destinationModelId ?? null,
        destinationOwner: body.destinationOwner,
        signalType: body.signalType,
        cableModelId: body.cableModelId ?? null,
        cableLengthFt: body.cableLengthFt ?? null,
        changeoverMode: body.changeoverMode,
        basePatchId: body.basePatchId ?? null,
        overrideAction: body.overrideAction ?? null,
        notes: body.notes,
        sortOrder: body.sortOrder ?? startOutput,
      })
      .returning()
      .get()!;
    return c.json({ patch, patches: [patch] }, 201);
  });

  app.patch('/api/events/:id/acts/:actId/outputs/:patchId', canPlanWrite, async (c) => {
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
      .from(eventOutputPatches)
      .where(
        and(
          eq(eventOutputPatches.id, c.req.param('patchId')),
          eq(eventOutputPatches.actId, c.req.param('actId')),
          eq(eventOutputPatches.eventId, event.id),
        ),
      )
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Output patch row not found.');

    const body = await readValidatedJsonBody(c, PatchOutputPatchSchema);
    const act = db.orm
      .select()
      .from(eventActs)
      .where(and(eq(eventActs.id, existing.actId), eq(eventActs.eventId, event.id)))
      .get()!;
    validateOutputPatchRefs(
      db,
      event.id,
      act,
      {
        mixerDeviceId:
          body.mixerDeviceId !== undefined ? body.mixerDeviceId : existing.mixerDeviceId,
        returnDeviceId:
          body.returnDeviceId !== undefined ? body.returnDeviceId : existing.returnDeviceId,
        routingHops: body.routingHops ?? existing.routingHops,
        basePatchId: body.basePatchId !== undefined ? body.basePatchId : existing.basePatchId,
        overrideAction:
          body.overrideAction !== undefined ? body.overrideAction : existing.overrideAction,
      },
      existing.id,
    );
    const updated = db.orm
      .update(eventOutputPatches)
      .set({
        outputNumber: body.outputNumber ?? existing.outputNumber,
        busName: body.busName !== undefined ? body.busName : existing.busName,
        mixerDeviceId:
          body.mixerDeviceId !== undefined ? body.mixerDeviceId : existing.mixerDeviceId,
        mixerOutputLabel:
          body.mixerOutputLabel !== undefined ? body.mixerOutputLabel : existing.mixerOutputLabel,
        routingHops: body.routingHops ?? existing.routingHops,
        returnDeviceId:
          body.returnDeviceId !== undefined ? body.returnDeviceId : existing.returnDeviceId,
        returnChannel:
          body.returnChannel !== undefined ? body.returnChannel : existing.returnChannel,
        destinationLabel:
          body.destinationLabel !== undefined ? body.destinationLabel : existing.destinationLabel,
        destinationModelId:
          body.destinationModelId !== undefined
            ? body.destinationModelId
            : existing.destinationModelId,
        destinationOwner: body.destinationOwner ?? existing.destinationOwner,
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
      .where(eq(eventOutputPatches.id, existing.id))
      .returning()
      .get()!;
    return c.json({ patch: updated }, 200);
  });

  app.delete('/api/events/:id/acts/:actId/outputs/:patchId', canPlanWrite, (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const res = db.orm
      .delete(eventOutputPatches)
      .where(
        and(
          eq(eventOutputPatches.id, c.req.param('patchId')),
          eq(eventOutputPatches.actId, c.req.param('actId')),
          eq(eventOutputPatches.eventId, event.id),
        ),
      )
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Output patch row not found.');
    return c.body(null, 204);
  });
}
