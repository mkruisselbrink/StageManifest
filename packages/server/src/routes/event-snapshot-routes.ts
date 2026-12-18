// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Idempotent event pack-snapshot materialization and container child override routes.
 */

import {
  createId,
  materializeEventPackSnapshot,
  type EventUnitAssignment,
} from '@stagemanifest/core';
import { and, eq, gt, isNotNull, isNull } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  assetUnits,
  eventContainerOverrides,
  eventItems,
  events,
  eventUnitAssignments,
} from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { loadCatalogGraph } from '../http/mappers.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { UpsertContainerOverrideSchema } from '../http/schemas-events.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { assertEventPlanMutable } from '../services/event-assignment-guards.js';

/** Idempotently materializes container child rows into `event_items` and `event_unit_assignments`. */
export function persistMaterializedSnapshot(
  db: DatabaseAdapter,
  eventId: string,
  nowIso: string,
): void {
  const graph = loadCatalogGraph(db, false);
  const items = db.orm.select().from(eventItems).where(eq(eventItems.eventId, eventId)).all();
  const assignments = db.orm
    .select()
    .from(eventUnitAssignments)
    .where(eq(eventUnitAssignments.eventId, eventId))
    .all();
  const overrides = db.orm
    .select()
    .from(eventContainerOverrides)
    .where(eq(eventContainerOverrides.eventId, eventId))
    .all();

  const snap = materializeEventPackSnapshot(
    {
      eventId,
      eventItems: items,
      assignments,
      overrides,
      units: graph.units,
      bulkStock: graph.bulkStock,
    },
    nowIso,
  );

  for (const item of snap.newEventItems) {
    db.orm
      .insert(eventItems)
      .values({
        id: item.id,
        eventId: item.eventId,
        modelId: item.modelId,
        quantity: item.quantity,
        packedQuantity: item.packedQuantity,
        returnedQuantity: item.returnedQuantity,
        packContainerUnitId: item.packContainerUnitId,
        source: item.source,
        parentEventItemId: item.parentEventItemId,
        sourceBulkStockId: item.sourceBulkStockId,
        notes: item.notes,
        createdAt: item.createdAt,
      })
      .run();
  }
  for (const upd of snap.updatedEventItemQuantities) {
    db.orm
      .update(eventItems)
      .set({ quantity: upd.quantity })
      .where(eq(eventItems.id, upd.id))
      .run();
  }
  for (const a of snap.newAssignments) {
    db.orm
      .insert(eventUnitAssignments)
      .values({
        id: a.id,
        eventId: a.eventId,
        eventItemId: a.eventItemId,
        unitId: a.unitId,
        bindingMode: a.bindingMode,
        packContainerUnitId: a.packContainerUnitId,
        overrideBlockingIssue: a.overrideBlockingIssue,
        packedAt: a.packedAt,
        returnedAt: a.returnedAt,
      })
      .onConflictDoNothing()
      .run();
  }
}

/**
 * Collects a container unit ID plus all recursive child unit IDs materialized
 * under it on `eventId` via `event_unit_assignments.pack_container_unit_id`
 * (falling back to live `asset_units.parent_unit_id` only for legacy unlinked
 * `container_child` rows with `pack_container_unit_id IS NULL`).
 */
function collectSubtreeUnitIds(db: DatabaseAdapter, rootUnitId: string, eventId: string): string[] {
  const ids: string[] = [rootUnitId];
  const seen = new Set<string>(ids);
  for (let i = 0; i < ids.length; i++) {
    const parentId = ids[i]!;
    const snapKids = db.orm
      .select({ id: eventUnitAssignments.unitId })
      .from(eventUnitAssignments)
      .where(
        and(
          eq(eventUnitAssignments.eventId, eventId),
          eq(eventUnitAssignments.packContainerUnitId, parentId),
          eq(eventUnitAssignments.bindingMode, 'container_child'),
        ),
      )
      .all();
    const legacyUnlinkedKids = db.orm
      .select({ id: assetUnits.id })
      .from(assetUnits)
      .innerJoin(eventUnitAssignments, eq(eventUnitAssignments.unitId, assetUnits.id))
      .where(
        and(
          eq(assetUnits.parentUnitId, parentId),
          eq(eventUnitAssignments.eventId, eventId),
          eq(eventUnitAssignments.bindingMode, 'container_child'),
          isNull(eventUnitAssignments.packContainerUnitId),
        ),
      )
      .all();
    for (const kid of [...snapKids, ...legacyUnlinkedKids]) {
      if (!seen.has(kid.id)) {
        seen.add(kid.id);
        ids.push(kid.id);
      }
    }
  }
  return ids;
}

/**
 * Removes materialized `container_child` assignments and `container_child` event items
 * belonging to `containerUnitId` (and nested sub-containers) on `eventId`.
 * When `includeRootAsChild` is `false` (container itself is being unassigned), only strict
 * descendants' assignments and container bulk pools owned by `containerUnitId` or descendants
 * are removed; if `requireUnpacked` is `true`, throws `409` if any descendant is packed.
 */
export function removeMaterializedDescendantsForContainer(
  db: DatabaseAdapter,
  eventId: string,
  containerUnitId: string,
  options: { readonly includeRootAsChild: boolean; readonly requireUnpacked: boolean },
): void {
  const subtree = collectSubtreeUnitIds(db, containerUnitId, eventId);
  const subtreeSet = new Set(subtree);
  const childUnitIds = options.includeRootAsChild ? subtree : subtree.slice(1);
  const belongsToSubtree = (ca: EventUnitAssignment): boolean =>
    (options.includeRootAsChild && ca.unitId === containerUnitId) ||
    ca.packContainerUnitId === null ||
    subtreeSet.has(ca.packContainerUnitId);

  if (options.requireUnpacked) {
    for (const uid of childUnitIds) {
      const childAssigns = db.orm
        .select()
        .from(eventUnitAssignments)
        .where(
          and(
            eq(eventUnitAssignments.eventId, eventId),
            eq(eventUnitAssignments.unitId, uid),
            eq(eventUnitAssignments.bindingMode, 'container_child'),
          ),
        )
        .all();
      if (childAssigns.some((ca) => belongsToSubtree(ca) && ca.packedAt !== null)) {
        throw new HttpError(
          409,
          'descendant_already_packed',
          'Unpack child units inside this container before unassigning it.',
        );
      }
    }
    for (const cid of subtree) {
      const packedBulk = db.orm
        .select({ id: eventItems.id })
        .from(eventItems)
        .where(
          and(
            eq(eventItems.eventId, eventId),
            eq(eventItems.packContainerUnitId, cid),
            eq(eventItems.source, 'container_child'),
            isNotNull(eventItems.sourceBulkStockId),
            gt(eventItems.packedQuantity, 0),
          ),
        )
        .get();
      if (packedBulk) {
        throw new HttpError(
          409,
          'descendant_already_packed',
          'Clear packed bulk quantities inside this container before unassigning it.',
        );
      }
    }
  }

  for (const unitId of childUnitIds) {
    const childAssigns = db.orm
      .select()
      .from(eventUnitAssignments)
      .where(
        and(
          eq(eventUnitAssignments.eventId, eventId),
          eq(eventUnitAssignments.unitId, unitId),
          eq(eventUnitAssignments.bindingMode, 'container_child'),
        ),
      )
      .all()
      .filter(belongsToSubtree);
    for (const ca of childAssigns) {
      db.orm.delete(eventUnitAssignments).where(eq(eventUnitAssignments.id, ca.id)).run();
      const childItem = db.orm
        .select()
        .from(eventItems)
        .where(and(eq(eventItems.id, ca.eventItemId), eq(eventItems.source, 'container_child')))
        .get();
      if (childItem) {
        if (childItem.quantity <= 1) {
          db.orm.delete(eventItems).where(eq(eventItems.id, childItem.id)).run();
        } else {
          db.orm
            .update(eventItems)
            .set({ quantity: childItem.quantity - 1 })
            .where(eq(eventItems.id, childItem.id))
            .run();
        }
      }
    }
  }

  for (const cid of subtree) {
    db.orm
      .delete(eventItems)
      .where(
        and(
          eq(eventItems.eventId, eventId),
          eq(eventItems.packContainerUnitId, cid),
          eq(eventItems.source, 'container_child'),
          isNotNull(eventItems.sourceBulkStockId),
        ),
      )
      .run();
  }
}

/** Registers event container child override routes. */
export function registerEventOverrideRoutes(app: AppHono): void {
  const canPlanWrite = requireAuthMiddleware('events:plan_write');

  app.put('/api/events/:id/container-overrides', canPlanWrite, async (c) => {
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readValidatedJsonBody(c, UpsertContainerOverrideSchema);
    const id = createId();
    const now = new Date().toISOString();
    const override = db.orm.transaction((tx) => {
      if (body.targetUnitId) {
        tx.delete(eventContainerOverrides)
          .where(
            and(
              eq(eventContainerOverrides.eventId, ev.id),
              eq(eventContainerOverrides.targetUnitId, body.targetUnitId),
            ),
          )
          .run();
      } else if (body.targetBulkStockId) {
        tx.delete(eventContainerOverrides)
          .where(
            and(
              eq(eventContainerOverrides.eventId, ev.id),
              eq(eventContainerOverrides.targetBulkStockId, body.targetBulkStockId),
            ),
          )
          .run();
      }
      const created = tx
        .insert(eventContainerOverrides)
        .values({
          id,
          eventId: ev.id,
          targetUnitId: body.targetUnitId ?? null,
          targetBulkStockId: body.targetBulkStockId ?? null,
          action: body.action,
          replacementUnitId: body.replacementUnitId ?? null,
          reason: body.reason,
          createdAt: now,
        })
        .returning()
        .get()!;
      if (ev.status === 'packing' && body.action === 'exclude') {
        if (body.targetUnitId) {
          removeMaterializedDescendantsForContainer(db, ev.id, body.targetUnitId, {
            includeRootAsChild: true,
            requireUnpacked: false,
          });
        }
        if (body.targetBulkStockId) {
          tx.delete(eventItems)
            .where(
              and(
                eq(eventItems.eventId, ev.id),
                eq(eventItems.sourceBulkStockId, body.targetBulkStockId),
                eq(eventItems.source, 'container_child'),
              ),
            )
            .run();
        }
      }
      return created;
    });

    return c.json({ override }, 200);
  });

  app.delete('/api/events/:id/container-overrides/:overrideId', canPlanWrite, (c) => {
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const now = new Date().toISOString();
    db.orm.transaction((tx) => {
      const res = tx
        .delete(eventContainerOverrides)
        .where(
          and(
            eq(eventContainerOverrides.id, c.req.param('overrideId')),
            eq(eventContainerOverrides.eventId, ev.id),
          ),
        )
        .run();
      if (res.changes === 0) throw new HttpError(404, 'not_found', 'Container override not found.');
      if (ev.status === 'packing') {
        persistMaterializedSnapshot(db, ev.id, now);
      }
    });
    return c.body(null, 204);
  });
}
