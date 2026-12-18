// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event unit assignment and pack/return check-off routes (`/api/events/:id/assignments*`),
 * enforcing role boundaries, conflict & override guards, and container descendant cleanup.
 */

import { canWritePackedCheckoffs, canWriteReturnCheckoffs, createId } from '@stagemanifest/core';
import { and, asc, count, eq, ne } from 'drizzle-orm';
import { assetUnits, eventItems, events, eventUnitAssignments } from '../db/schema.js';
import { recordActivity, requireAuth } from '../http/auth-context.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { CreateAssignmentSchema, PatchAssignmentSchema } from '../http/schemas-events.js';
import { readValidatedJsonBody } from '../http/validation.js';
import {
  assertEventPlanMutable,
  assertUnitAssignableOrPackable,
} from '../services/event-assignment-guards.js';
import {
  persistMaterializedSnapshot,
  removeMaterializedDescendantsForContainer,
} from './event-snapshot-routes.js';

/** Registers `/api/events/:id/assignments*` routes on `app`. */
export function registerEventAssignmentRoutes(app: AppHono): void {
  app.post('/api/events/:id/assignments', async (c) => {
    const principal = requireAuth(c, 'events:pack_checkoff');
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    if (ev.status === 'planned') {
      requireAuth(c, 'events:plan_write');
    } else if (ev.status !== 'packing') {
      throw new HttpError(
        409,
        'checkoff_window_closed',
        'Unit assignments can only be added while planned or packing.',
      );
    }
    const body = await readValidatedJsonBody(c, CreateAssignmentSchema);
    const bindingMode = body.bindingMode;
    if (bindingMode === 'pinned') {
      requireAuth(c, 'events:plan_write');
    }

    if (body.packed && !canWritePackedCheckoffs(ev.status)) {
      throw new HttpError(
        409,
        'checkoff_window_closed',
        'Cannot mark packed outside packing state.',
      );
    }

    const unit = assertUnitAssignableOrPackable(db, ev, body.unitId, {
      overrideBlockingIssue: body.overrideBlockingIssue,
      overrideConflict: body.overrideConflict,
    });

    const now = new Date().toISOString();
    const assignment = db.orm.transaction((tx) => {
      let targetItemId = body.eventItemId;
      if (targetItemId) {
        const explicitItem = tx
          .select()
          .from(eventItems)
          .where(and(eq(eventItems.id, targetItemId), eq(eventItems.eventId, ev.id)))
          .get();
        if (!explicitItem) {
          throw new HttpError(404, 'not_found', 'Event item not found on this event.');
        }
        if (explicitItem.source === 'container_child') {
          throw new HttpError(
            409,
            'container_child_item',
            'Cannot bind directly to a container child item.',
          );
        }
        if (explicitItem.modelId !== unit.modelId) {
          throw new HttpError(
            400,
            'model_mismatch',
            'Assigned unit does not belong to the specified event item model.',
          );
        }
        const assignedCount =
          tx
            .select({ c: count() })
            .from(eventUnitAssignments)
            .where(eq(eventUnitAssignments.eventItemId, explicitItem.id))
            .get()?.c ?? 0;
        if (assignedCount + 1 > explicitItem.quantity) {
          if (!body.allowAutoGrow) {
            throw new HttpError(
              409,
              'line_capacity_reached',
              `Planned quantity (${explicitItem.quantity}) is already assigned; increase quantity first.`,
              {
                unitId: unit.id,
                assetTag: unit.assetTag,
                modelId: unit.modelId,
                currentQuantity: explicitItem.quantity,
                assignedCount,
              },
            );
          }
          tx.update(eventItems)
            .set({ quantity: assignedCount + 1 })
            .where(eq(eventItems.id, explicitItem.id))
            .run();
        }
      } else {
        const matchingItems = tx
          .select()
          .from(eventItems)
          .where(
            and(
              eq(eventItems.eventId, ev.id),
              eq(eventItems.modelId, unit.modelId),
              ne(eventItems.source, 'container_child'),
            ),
          )
          .orderBy(asc(eventItems.createdAt))
          .all();
        let chosenItem: (typeof matchingItems)[number] | undefined;
        let chosenAssigned = 0;
        for (const candidate of matchingItems) {
          const assignedCount =
            tx
              .select({ c: count() })
              .from(eventUnitAssignments)
              .where(eq(eventUnitAssignments.eventItemId, candidate.id))
              .get()?.c ?? 0;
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
                  assetTag: unit.assetTag,
                  modelId: unit.modelId,
                  currentQuantity: chosenItem.quantity,
                  assignedCount: chosenAssigned,
                },
              );
            }
            tx.update(eventItems)
              .set({ quantity: chosenAssigned + 1 })
              .where(eq(eventItems.id, chosenItem.id))
              .run();
          }
        } else {
          if (!body.allowAutoGrow) {
            throw new HttpError(
              409,
              'unplanned_unit_scan',
              `Unit ${unit.assetTag} is not on this event's gear list. Add it to the event and pack it?`,
              {
                unitId: unit.id,
                assetTag: unit.assetTag,
                modelId: unit.modelId,
                currentQuantity: 0,
                assignedCount: 0,
              },
            );
          }
          targetItemId = createId();
          tx.insert(eventItems)
            .values({
              id: targetItemId,
              eventId: ev.id,
              modelId: unit.modelId,
              quantity: 1,
              source: 'manual',
              createdAt: now,
            })
            .run();
        }
      }

      const created = tx
        .insert(eventUnitAssignments)
        .values({
          id: createId(),
          eventId: ev.id,
          eventItemId: targetItemId,
          unitId: unit.id,
          bindingMode,
          overrideBlockingIssue: body.overrideBlockingIssue,
          packedAt: body.packed ? now : null,
        })
        .returning()
        .get()!;

      if (body.overrideBlockingIssue || body.overrideConflict) {
        const reasons: string[] = [];
        if (body.overrideBlockingIssue) reasons.push('blocking issue / repair status');
        if (body.overrideConflict) reasons.push('scheduling conflict');
        recordActivity(db, {
          entityType: 'event',
          entityId: ev.id,
          action: 'override_pack',
          principal,
          summary: `Overrode ${reasons.join(' & ')} to assign/pack unit ${unit.assetTag} on ${ev.name}`,
        });
      }
      if (ev.status === 'packing') {
        persistMaterializedSnapshot(db, ev.id, now);
      }
      return created;
    });

    return c.json({ assignment }, 201);
  });

  app.patch('/api/events/:id/assignments/:assignmentId', async (c) => {
    const principal = requireAuth(c, 'events:pack_checkoff');
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const existing = db.orm
      .select()
      .from(eventUnitAssignments)
      .where(
        and(
          eq(eventUnitAssignments.id, c.req.param('assignmentId')),
          eq(eventUnitAssignments.eventId, ev.id),
        ),
      )
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Assignment not found.');

    const body = await readValidatedJsonBody(c, PatchAssignmentSchema);

    const now = new Date().toISOString();
    let nextPackedAt = existing.packedAt;
    let nextReturnedAt = existing.returnedAt;

    if (body.packed !== undefined) {
      if (!canWritePackedCheckoffs(ev.status)) {
        throw new HttpError(
          409,
          'checkoff_window_closed',
          'Packed check-offs are only writable in packing state.',
        );
      }
      if (body.packed) {
        assertUnitAssignableOrPackable(db, ev, existing.unitId, {
          overrideBlockingIssue: body.overrideBlockingIssue ?? existing.overrideBlockingIssue,
          overrideConflict: body.overrideConflict,
        });
      }
      nextPackedAt = body.packed ? now : null;
      if (!body.packed) nextReturnedAt = null;
    }
    if (body.returned !== undefined) {
      if (!canWriteReturnCheckoffs(ev.status)) {
        throw new HttpError(
          409,
          'checkoff_window_closed',
          'Return check-offs are only writable in packed or on_site state.',
        );
      }
      if (body.returned && !existing.packedAt) {
        throw new HttpError(
          409,
          'unit_not_packed',
          'Cannot mark a unit returned when it was never packed.',
        );
      }
      nextReturnedAt = body.returned ? now : null;
    }

    const updated = db.orm
      .update(eventUnitAssignments)
      .set({
        packedAt: nextPackedAt,
        returnedAt: nextReturnedAt,
        overrideBlockingIssue:
          body.overrideBlockingIssue !== undefined
            ? body.overrideBlockingIssue
            : existing.overrideBlockingIssue,
      })
      .where(eq(eventUnitAssignments.id, existing.id))
      .returning()
      .get()!;

    if (body.packed && (body.overrideBlockingIssue || body.overrideConflict)) {
      const unitRow = db.orm
        .select({ assetTag: assetUnits.assetTag })
        .from(assetUnits)
        .where(eq(assetUnits.id, existing.unitId))
        .get();
      const reasons: string[] = [];
      if (body.overrideBlockingIssue) reasons.push('blocking issue / repair status');
      if (body.overrideConflict) reasons.push('scheduling conflict');
      recordActivity(db, {
        entityType: 'event',
        entityId: ev.id,
        action: 'override_pack',
        principal,
        summary: `Overrode ${reasons.join(' & ')} to pack unit ${unitRow?.assetTag ?? existing.unitId} on ${ev.name}`,
      });
    }
    return c.json({ assignment: updated }, 200);
  });

  app.delete('/api/events/:id/assignments/:assignmentId', (c) => {
    requireAuth(c, 'events:pack_checkoff');
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const existing = db.orm
      .select()
      .from(eventUnitAssignments)
      .where(
        and(
          eq(eventUnitAssignments.id, c.req.param('assignmentId')),
          eq(eventUnitAssignments.eventId, ev.id),
        ),
      )
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Assignment not found.');
    if (ev.status === 'planned') {
      requireAuth(c, 'events:plan_write');
    } else if (ev.status !== 'packing') {
      throw new HttpError(
        409,
        'checkoff_window_closed',
        'Assignments cannot be removed after packing is complete.',
      );
    }
    if (existing.packedAt !== null) {
      throw new HttpError(
        409,
        'unit_already_packed',
        'Unpack this unit before removing its assignment.',
      );
    }
    if (existing.bindingMode === 'container_child') {
      throw new HttpError(
        409,
        'container_child_assignment',
        'Container children must be excluded via Container Exclusions rather than unassigned.',
      );
    }
    if (existing.bindingMode === 'pinned' && ev.status === 'packing') {
      requireAuth(c, 'events:plan_write');
    }
    db.orm.transaction((tx) => {
      if (ev.status === 'packing') {
        removeMaterializedDescendantsForContainer(db, ev.id, existing.unitId, {
          includeRootAsChild: false,
          requireUnpacked: true,
        });
      }
      tx.delete(eventUnitAssignments)
        .where(
          and(eq(eventUnitAssignments.id, existing.id), eq(eventUnitAssignments.eventId, ev.id)),
        )
        .run();
    });
    return c.body(null, 204);
  });
}
