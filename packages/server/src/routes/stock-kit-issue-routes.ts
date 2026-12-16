// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Routes for bulk/consumable stock (upsert, transfer, atomic merge), reusable kits,
 * and delegation to `registerIssueAndAttachmentRoutes`.
 */

import { createId, slugify, type BulkStock } from '@stagemanifest/core';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { bulkStock, eventContainerOverrides, eventItems, kitItems, kits } from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError, type AppHono } from '../http/router.js';
import {
  CreateKitSchema,
  MergeBulkStockSchema,
  PatchKitSchema,
  TransferBulkStockSchema,
  UpsertBulkStockSchema,
} from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { registerIssueAndAttachmentRoutes } from './issue-attachment-routes.js';

/**
 * Merges `sourceBulkId` into `targetBulkId` inside the caller's transaction:
 * adds quantities, repoints `event_items.source_bulk_stock_id` and
 * `event_container_overrides.target_bulk_stock_id`, and deletes the source row.
 */
export function mergeBulkStockRows(
  db: DatabaseAdapter,
  sourceBulkId: string,
  targetBulkId: string,
  nowIso: string = new Date().toISOString(),
): BulkStock {
  if (sourceBulkId === targetBulkId) {
    throw new HttpError(400, 'invalid_input', 'Source and target bulk stock rows must differ.');
  }
  const source = db.orm.select().from(bulkStock).where(eq(bulkStock.id, sourceBulkId)).get();
  const target = db.orm.select().from(bulkStock).where(eq(bulkStock.id, targetBulkId)).get();
  if (!source || !target) {
    throw new HttpError(404, 'not_found', 'Bulk stock row not found.');
  }
  if (source.modelId !== target.modelId) {
    throw new HttpError(400, 'model_mismatch', 'Bulk stock rows must belong to the same model.');
  }

  db.orm
    .update(eventItems)
    .set({ sourceBulkStockId: target.id })
    .where(eq(eventItems.sourceBulkStockId, source.id))
    .run();

  // Deduplicate event_container_overrides if target already has an override on the same event
  const targetEventIds = db.orm
    .select({ eventId: eventContainerOverrides.eventId })
    .from(eventContainerOverrides)
    .where(eq(eventContainerOverrides.targetBulkStockId, target.id))
    .all()
    .map((r) => r.eventId);
  if (targetEventIds.length > 0) {
    db.orm
      .delete(eventContainerOverrides)
      .where(
        and(
          eq(eventContainerOverrides.targetBulkStockId, source.id),
          inArray(eventContainerOverrides.eventId, targetEventIds),
        ),
      )
      .run();
  }
  db.orm
    .update(eventContainerOverrides)
    .set({ targetBulkStockId: target.id })
    .where(eq(eventContainerOverrides.targetBulkStockId, source.id))
    .run();
  const updated = db.orm
    .update(bulkStock)
    .set({ quantity: sql`${bulkStock.quantity} + ${source.quantity}`, updatedAt: nowIso })
    .where(eq(bulkStock.id, target.id))
    .returning()
    .get();
  db.orm.delete(bulkStock).where(eq(bulkStock.id, source.id)).run();
  return updated!;
}

/** Registers bulk-stock, kits, issues, activity, attachments, and legacy Snipe-IT redirect routes. */
export function registerStockKitIssueRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('catalog:read');
  const canWrite = requireAuthMiddleware('catalog:write');

  app.get('/api/bulk-stock', canRead, (c) => {
    const db = c.get('db');
    const modelId = c.req.query('modelId') ?? null;
    const rows = modelId
      ? db.orm.select().from(bulkStock).where(eq(bulkStock.modelId, modelId)).all()
      : db.orm.select().from(bulkStock).all();
    return c.json({ bulkStock: rows }, 200);
  });

  app.put('/api/bulk-stock', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, UpsertBulkStockSchema);
    const locationId = body.locationId ?? null;
    const containerUnitId = body.containerUnitId ?? null;
    if (locationId && containerUnitId) {
      throw new HttpError(
        400,
        'invalid_input',
        'Set either locationId or containerUnitId, not both.',
      );
    }
    const now = new Date().toISOString();
    const existing = locationId
      ? db.orm
          .select()
          .from(bulkStock)
          .where(and(eq(bulkStock.modelId, body.modelId), eq(bulkStock.locationId, locationId)))
          .get()
      : containerUnitId
        ? db.orm
            .select()
            .from(bulkStock)
            .where(
              and(
                eq(bulkStock.modelId, body.modelId),
                eq(bulkStock.containerUnitId, containerUnitId),
              ),
            )
            .get()
        : db.orm
            .select()
            .from(bulkStock)
            .where(
              and(
                eq(bulkStock.modelId, body.modelId),
                isNull(bulkStock.locationId),
                isNull(bulkStock.containerUnitId),
              ),
            )
            .get();

    const qty = Math.trunc(body.quantity);
    const row = existing
      ? db.orm
          .update(bulkStock)
          .set({ quantity: qty, notes: body.notes ?? existing.notes, updatedAt: now })
          .where(eq(bulkStock.id, existing.id))
          .returning()
          .get()!
      : db.orm
          .insert(bulkStock)
          .values({
            id: createId(),
            modelId: body.modelId,
            locationId,
            containerUnitId,
            quantity: qty,
            notes: body.notes ?? '',
            updatedAt: now,
          })
          .returning()
          .get()!;

    recordActivity(db, {
      entityType: 'bulk_stock',
      entityId: row.id,
      action: 'updated',
      principal,
      summary: `Set bulk stock quantity to ${qty}`,
      details: { modelId: body.modelId, quantity: qty },
    });

    return c.json({ bulkStock: row }, 200);
  });

  app.delete('/api/bulk-stock/:id', (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(bulkStock)
      .where(eq(bulkStock.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Bulk stock pool not found.');

    const eventRef = db.orm
      .select({ id: eventItems.id })
      .from(eventItems)
      .where(eq(eventItems.sourceBulkStockId, existing.id))
      .get();
    const overrideRef = db.orm
      .select({ id: eventContainerOverrides.id })
      .from(eventContainerOverrides)
      .where(eq(eventContainerOverrides.targetBulkStockId, existing.id))
      .get();
    if (eventRef || overrideRef) {
      throw new HttpError(
        409,
        'bulk_stock_referenced',
        'Cannot delete this bulk stock pool while events reference it.',
      );
    }

    db.orm.delete(bulkStock).where(eq(bulkStock.id, existing.id)).run();
    recordActivity(db, {
      entityType: 'bulk_stock',
      entityId: existing.id,
      action: 'deleted',
      principal,
      summary: `Deleted bulk stock pool (qty ${existing.quantity})`,
      details: { modelId: existing.modelId, quantity: existing.quantity },
    });
    return c.body(null, 204);
  });

  app.post('/api/bulk-stock/transfer', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, TransferBulkStockSchema);
    const targetLoc = body.targetLocationId ?? null;
    const targetContainer = body.targetContainerUnitId ?? null;
    if (targetLoc && targetContainer) {
      throw new HttpError(
        400,
        'invalid_input',
        'Specify either targetLocationId or targetContainerUnitId.',
      );
    }

    const result = db.orm.transaction((tx) => {
      const src = tx.select().from(bulkStock).where(eq(bulkStock.id, body.sourceBulkStockId)).get();
      if (!src) throw new HttpError(404, 'not_found', 'Source bulk stock not found.');
      const qty = Math.trunc(body.quantity);
      if (src.quantity < qty) {
        throw new HttpError(
          409,
          'insufficient_stock',
          'Source bulk stock has insufficient quantity.',
        );
      }
      const now = new Date().toISOString();
      const updatedSrc = tx
        .update(bulkStock)
        .set({ quantity: sql`${bulkStock.quantity} - ${qty}`, updatedAt: now })
        .where(eq(bulkStock.id, src.id))
        .returning()
        .get()!;

      const dst = targetLoc
        ? tx
            .select()
            .from(bulkStock)
            .where(and(eq(bulkStock.modelId, src.modelId), eq(bulkStock.locationId, targetLoc)))
            .get()
        : targetContainer
          ? tx
              .select()
              .from(bulkStock)
              .where(
                and(
                  eq(bulkStock.modelId, src.modelId),
                  eq(bulkStock.containerUnitId, targetContainer),
                ),
              )
              .get()
          : tx
              .select()
              .from(bulkStock)
              .where(
                and(
                  eq(bulkStock.modelId, src.modelId),
                  isNull(bulkStock.locationId),
                  isNull(bulkStock.containerUnitId),
                ),
              )
              .get();

      const updatedDst = dst
        ? tx
            .update(bulkStock)
            .set({ quantity: sql`${bulkStock.quantity} + ${qty}`, updatedAt: now })
            .where(eq(bulkStock.id, dst.id))
            .returning()
            .get()!
        : tx
            .insert(bulkStock)
            .values({
              id: createId(),
              modelId: src.modelId,
              locationId: targetLoc,
              containerUnitId: targetContainer,
              quantity: qty,
              notes: '',
              updatedAt: now,
            })
            .returning()
            .get()!;

      recordActivity(db, {
        entityType: 'bulk_stock',
        entityId: updatedDst.id,
        action: 'transferred',
        principal,
        summary: `Transferred ${qty} bulk items`,
        details: { from: src.id, to: updatedDst.id, quantity: qty },
      });
      return { source: updatedSrc, target: updatedDst };
    });

    return c.json(result, 200);
  });

  app.post('/api/bulk-stock/merge', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, MergeBulkStockSchema);
    const merged = db.orm.transaction(() => {
      const row = mergeBulkStockRows(db, body.sourceBulkStockId, body.targetBulkStockId);
      recordActivity(db, {
        entityType: 'bulk_stock',
        entityId: row.id,
        action: 'merged',
        principal,
        summary: `Merged bulk stock ${body.sourceBulkStockId} into ${row.id}`,
      });
      return row;
    });
    return c.json({ bulkStock: merged }, 200);
  });

  app.get('/api/kits', canRead, (c) => {
    const db = c.get('db');
    const allKits = db.orm.select().from(kits).orderBy(asc(kits.name)).all();
    const allItems = db.orm.select().from(kitItems).all();
    return c.json({ kits: allKits, kitItems: allItems }, 200);
  });

  app.get('/api/kits/:id', canRead, (c) => {
    const db = c.get('db');
    const kit = db.orm
      .select()
      .from(kits)
      .where(eq(kits.id, c.req.param('id')))
      .get();
    if (!kit) throw new HttpError(404, 'not_found', 'Kit not found.');
    const items = db.orm.select().from(kitItems).where(eq(kitItems.kitId, kit.id)).all();
    return c.json({ kit, items }, 200);
  });

  app.post('/api/kits', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateKitSchema);
    const id = createId();
    const now = new Date().toISOString();
    const slug = (body.slug ?? `${slugify(body.name, 'kit')}-${id.slice(-6)}`).trim();

    const result = db.orm.transaction((tx) => {
      const kit = tx
        .insert(kits)
        .values({
          id,
          slug,
          name: body.name,
          description: body.description,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
        .get()!;
      for (const item of body.items) {
        const pinned = item.pinnedUnitId ?? null;
        const qty = pinned ? 1 : (item.quantity ?? 1);
        tx.insert(kitItems)
          .values({
            id: createId(),
            kitId: id,
            modelId: item.modelId,
            pinnedUnitId: pinned,
            quantity: qty,
            notes: item.notes,
          })
          .run();
      }
      recordActivity(db, {
        entityType: 'kit',
        entityId: id,
        action: 'created',
        principal,
        summary: `Created kit ${body.name}`,
      });
      const items = tx.select().from(kitItems).where(eq(kitItems.kitId, id)).all();
      return { kit, items };
    });

    return c.json(result, 201);
  });

  app.patch('/api/kits/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(kits)
      .where(eq(kits.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Kit not found.');
    const body = await readValidatedJsonBody(c, PatchKitSchema);

    const result = db.orm.transaction((tx) => {
      const kit = tx
        .update(kits)
        .set({
          name: body.name ?? existing.name,
          description: body.description !== undefined ? body.description : existing.description,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(kits.id, existing.id))
        .returning()
        .get()!;
      if (body.items !== undefined) {
        tx.delete(kitItems).where(eq(kitItems.kitId, existing.id)).run();
        for (const item of body.items) {
          const pinned = item.pinnedUnitId ?? null;
          const qty = pinned ? 1 : (item.quantity ?? 1);
          tx.insert(kitItems)
            .values({
              id: createId(),
              kitId: existing.id,
              modelId: item.modelId,
              pinnedUnitId: pinned,
              quantity: qty,
              notes: item.notes,
            })
            .run();
        }
      }
      const items = tx.select().from(kitItems).where(eq(kitItems.kitId, existing.id)).all();
      return { kit, items };
    });

    return c.json(result, 200);
  });

  app.delete('/api/kits/:id', canWrite, (c) => {
    const res = c
      .get('db')
      .orm.delete(kits)
      .where(eq(kits.id, c.req.param('id')))
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Kit not found.');
    return c.body(null, 204);
  });

  registerIssueAndAttachmentRoutes(app);
}
