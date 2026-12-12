// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Idempotent event pack-snapshot materialization and container child override routes.
 */

import {
  createId,
  materializeEventPackSnapshot,
  type ContainerOverrideAction,
} from '@stagemanifest/core';
import type { DatabaseAdapter } from '../db/adapter.js';
import { requireAuth } from '../http/auth-context.js';
import {
  loadCatalogGraph,
  mapEventContainerOverrideRow,
  mapEventItemRow,
  mapEventUnitAssignmentRow,
  type EventContainerOverrideRow,
  type EventItemRow,
  type EventRow,
  type EventUnitAssignmentRow,
} from '../http/mappers.js';
import { HttpError, readJsonBody, sendJson, sendNoContent, type Router } from '../http/router.js';
import { assertEventPlanMutable } from './event-assignment-guards.js';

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
  for (const upd of snap.updatedEventItemQuantities) {
    db.run('UPDATE event_items SET quantity = ? WHERE id = ?', upd.quantity, upd.id);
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
    const snapKids = db.all<{ id: string }>(
      `SELECT unit_id AS id FROM event_unit_assignments
       WHERE event_id = ? AND pack_container_unit_id = ? AND binding_mode = 'container_child'`,
      eventId,
      parentId,
    );
    const legacyUnlinkedKids = db.all<{ id: string }>(
      `SELECT u.id FROM asset_units u
       JOIN event_unit_assignments a ON a.unit_id = u.id
       WHERE u.parent_unit_id = ?
         AND a.event_id = ?
         AND a.binding_mode = 'container_child'
         AND a.pack_container_unit_id IS NULL`,
      parentId,
      eventId,
    );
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
  const belongsToSubtree = (ca: EventUnitAssignmentRow): boolean =>
    (options.includeRootAsChild && ca.unit_id === containerUnitId) ||
    ca.pack_container_unit_id === null ||
    subtreeSet.has(ca.pack_container_unit_id);

  if (options.requireUnpacked) {
    for (const uid of childUnitIds) {
      const childAssigns = db.all<EventUnitAssignmentRow>(
        "SELECT * FROM event_unit_assignments WHERE event_id = ? AND unit_id = ? AND binding_mode = 'container_child'",
        eventId,
        uid,
      );
      if (childAssigns.some((ca) => belongsToSubtree(ca) && ca.packed_at !== null)) {
        throw new HttpError(
          409,
          'descendant_already_packed',
          'Unpack child units inside this container before unassigning it.',
        );
      }
    }
    for (const cid of subtree) {
      const packedBulk = db.get<{ id: string }>(
        "SELECT id FROM event_items WHERE event_id = ? AND pack_container_unit_id = ? AND source = 'container_child' AND source_bulk_stock_id IS NOT NULL AND packed_quantity > 0",
        eventId,
        cid,
      );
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
    const childAssigns = db
      .all<EventUnitAssignmentRow>(
        "SELECT * FROM event_unit_assignments WHERE event_id = ? AND unit_id = ? AND binding_mode = 'container_child'",
        eventId,
        unitId,
      )
      .filter(belongsToSubtree);
    for (const ca of childAssigns) {
      db.run('DELETE FROM event_unit_assignments WHERE id = ?', ca.id);
      const childItem = db.get<EventItemRow>(
        "SELECT * FROM event_items WHERE id = ? AND source = 'container_child'",
        ca.event_item_id,
      );
      if (childItem) {
        if (childItem.quantity <= 1) {
          db.run('DELETE FROM event_items WHERE id = ?', childItem.id);
        } else {
          db.run(
            'UPDATE event_items SET quantity = ? WHERE id = ?',
            childItem.quantity - 1,
            childItem.id,
          );
        }
      }
    }
  }

  for (const cid of subtree) {
    db.run(
      "DELETE FROM event_items WHERE event_id = ? AND pack_container_unit_id = ? AND source = 'container_child' AND source_bulk_stock_id IS NOT NULL",
      eventId,
      cid,
    );
  }
}

/** Registers event container child override routes. */
export function registerEventOverrideRoutes(router: Router): void {
  router.put('/api/events/:id/container-overrides', async (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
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
          removeMaterializedDescendantsForContainer(ctx.db, ev.id, body.targetUnitId, {
            includeRootAsChild: true,
            requireUnpacked: false,
          });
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
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const now = new Date().toISOString();
    ctx.db.transaction(() => {
      const res = ctx.db.run(
        'DELETE FROM event_container_overrides WHERE id = ? AND event_id = ?',
        ctx.params.overrideId,
        ev.id,
      );
      if (res.changes === 0) throw new HttpError(404, 'not_found', 'Container override not found.');
      if (ev.status === 'packing') {
        persistMaterializedSnapshot(ctx.db, ev.id, now);
      }
    });
    sendNoContent(ctx.res);
  });
}
