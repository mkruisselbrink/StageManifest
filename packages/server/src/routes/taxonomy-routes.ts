// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CRUD routes for categories, manufacturers, suppliers, and locations, plus the
 * shared `mergeBulkStockRows` helper that repoints historical event refs.
 */

import {
  createId,
  getDefaultPortsForSchema,
  slugify,
  type BulkStock,
  type ModelPort,
  type VersionedList,
} from '@stagemanifest/core';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  assetUnits,
  bulkStock,
  categories,
  eventContainerOverrides,
  eventItems,
  itemModels,
  locations,
  manufacturers,
  suppliers,
} from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError, type AppHono } from '../http/router.js';
import {
  CreateCategorySchema,
  CreateLocationSchema,
  CreateManufacturerSchema,
  CreateSupplierSchema,
  PatchCategorySchema,
  PatchLocationSchema,
  PatchManufacturerSchema,
  PatchSupplierSchema,
} from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';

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

/** Registers `/api/categories`, `/api/manufacturers`, `/api/suppliers`, and `/api/locations`. */
export function registerTaxonomyRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('catalog:read');
  const canWrite = requireAuthMiddleware('catalog:write');

  // Categories
  app.get('/api/categories', canRead, (c) => {
    const rows = c
      .get('db')
      .orm.select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name))
      .all();
    return c.json({ categories: rows }, 200);
  });

  app.post('/api/categories', canWrite, async (c) => {
    const body = await readValidatedJsonBody(c, CreateCategorySchema);
    const id = createId();
    const defaultPorts =
      body.defaultPorts !== undefined
        ? (body.defaultPorts as VersionedList<ModelPort>)
        : getDefaultPortsForSchema(body.specSchemaKey ?? null);
    const row = c
      .get('db')
      .orm.insert(categories)
      .values({
        id,
        slug: (body.slug ?? slugify(body.name)).trim(),
        name: body.name,
        specSchemaKey: body.specSchemaKey ?? null,
        defaultTrackingMode: body.defaultTrackingMode,
        defaultPorts,
        sortOrder: body.sortOrder,
      })
      .returning()
      .get();
    return c.json({ category: row }, 201);
  });

  app.patch('/api/categories/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(categories)
      .where(eq(categories.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Category not found.');
    const body = await readValidatedJsonBody(c, PatchCategorySchema);
    const updated = db.orm
      .update(categories)
      .set({
        name: body.name ?? existing.name,
        slug: body.slug ?? existing.slug,
        specSchemaKey:
          body.specSchemaKey !== undefined ? body.specSchemaKey : existing.specSchemaKey,
        defaultTrackingMode: body.defaultTrackingMode ?? existing.defaultTrackingMode,
        defaultPorts:
          body.defaultPorts !== undefined
            ? (body.defaultPorts as VersionedList<ModelPort>)
            : existing.defaultPorts,
        sortOrder: body.sortOrder ?? existing.sortOrder,
      })
      .where(eq(categories.id, existing.id))
      .returning()
      .get();
    return c.json({ category: updated }, 200);
  });

  app.delete('/api/categories/:id', canWrite, (c) => {
    const db = c.get('db');
    const id = c.req.param('id');
    const inUse =
      db.orm.select({ cnt: count() }).from(itemModels).where(eq(itemModels.categoryId, id)).get()
        ?.cnt ?? 0;
    if (inUse > 0) {
      throw new HttpError(409, 'in_use', 'Category is referenced by existing models.');
    }
    const res = db.orm.delete(categories).where(eq(categories.id, id)).run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Category not found.');
    return c.body(null, 204);
  });

  // Manufacturers
  app.get('/api/manufacturers', canRead, (c) => {
    const rows = c
      .get('db')
      .orm.select()
      .from(manufacturers)
      .orderBy(asc(manufacturers.name))
      .all();
    return c.json({ manufacturers: rows }, 200);
  });

  app.post('/api/manufacturers', canWrite, async (c) => {
    const body = await readValidatedJsonBody(c, CreateManufacturerSchema);
    const id = createId();
    const now = new Date().toISOString();
    const row = c
      .get('db')
      .orm.insert(manufacturers)
      .values({
        id,
        slug: (body.slug ?? slugify(body.name)).trim(),
        name: body.name,
        url: body.url ?? null,
        notes: body.notes,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get();
    return c.json({ manufacturer: row }, 201);
  });

  app.patch('/api/manufacturers/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(manufacturers)
      .where(eq(manufacturers.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Manufacturer not found.');
    const body = await readValidatedJsonBody(c, PatchManufacturerSchema);
    const updated = db.orm
      .update(manufacturers)
      .set({
        name: body.name ?? existing.name,
        slug: body.slug ?? existing.slug,
        url: body.url !== undefined ? body.url : existing.url,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(manufacturers.id, existing.id))
      .returning()
      .get();
    return c.json({ manufacturer: updated }, 200);
  });

  app.delete('/api/manufacturers/:id', canWrite, (c) => {
    const db = c.get('db');
    const id = c.req.param('id');
    const inUse =
      db.orm
        .select({ cnt: count() })
        .from(itemModels)
        .where(eq(itemModels.manufacturerId, id))
        .get()?.cnt ?? 0;
    if (inUse > 0) {
      throw new HttpError(409, 'in_use', 'Manufacturer is referenced by existing models.');
    }
    const res = db.orm.delete(manufacturers).where(eq(manufacturers.id, id)).run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Manufacturer not found.');
    return c.body(null, 204);
  });

  // Suppliers
  app.get('/api/suppliers', canRead, (c) => {
    const rows = c.get('db').orm.select().from(suppliers).orderBy(asc(suppliers.name)).all();
    return c.json({ suppliers: rows }, 200);
  });

  app.post('/api/suppliers', canWrite, async (c) => {
    const body = await readValidatedJsonBody(c, CreateSupplierSchema);
    const id = createId();
    const now = new Date().toISOString();
    const row = c
      .get('db')
      .orm.insert(suppliers)
      .values({
        id,
        name: body.name,
        url: body.url ?? null,
        contactInfo: body.contactInfo,
        notes: body.notes,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get();
    return c.json({ supplier: row }, 201);
  });

  app.patch('/api/suppliers/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(suppliers)
      .where(eq(suppliers.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Supplier not found.');
    const body = await readValidatedJsonBody(c, PatchSupplierSchema);
    const updated = db.orm
      .update(suppliers)
      .set({
        name: body.name ?? existing.name,
        url: body.url !== undefined ? body.url : existing.url,
        contactInfo: body.contactInfo !== undefined ? body.contactInfo : existing.contactInfo,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(suppliers.id, existing.id))
      .returning()
      .get();
    return c.json({ supplier: updated }, 200);
  });

  app.delete('/api/suppliers/:id', canWrite, (c) => {
    const db = c.get('db');
    const id = c.req.param('id');
    const inUse =
      db.orm.select({ cnt: count() }).from(assetUnits).where(eq(assetUnits.supplierId, id)).get()
        ?.cnt ?? 0;
    if (inUse > 0) {
      throw new HttpError(409, 'in_use', 'Supplier is referenced by existing units.');
    }
    const res = db.orm.delete(suppliers).where(eq(suppliers.id, id)).run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Supplier not found.');
    return c.body(null, 204);
  });

  // Locations
  app.get('/api/locations', canRead, (c) => {
    const rows = c.get('db').orm.select().from(locations).orderBy(asc(locations.name)).all();
    return c.json({ locations: rows }, 200);
  });

  app.post('/api/locations', canWrite, async (c) => {
    const body = await readValidatedJsonBody(c, CreateLocationSchema);
    const id = createId();
    const now = new Date().toISOString();
    const row = c
      .get('db')
      .orm.insert(locations)
      .values({
        id,
        name: body.name,
        parentLocationId: body.parentLocationId ?? null,
        notes: body.notes,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get();
    return c.json({ location: row }, 201);
  });

  app.patch('/api/locations/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(locations)
      .where(eq(locations.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Location not found.');
    const body = await readValidatedJsonBody(c, PatchLocationSchema);
    if (body.parentLocationId) {
      let curId: string | null = body.parentLocationId;
      const seen = new Set<string>([existing.id]);
      while (curId) {
        if (seen.has(curId)) {
          throw new HttpError(
            400,
            'cycle_detected',
            'Location cannot be moved under itself or a descendant.',
          );
        }
        seen.add(curId);
        const parentRow = db.orm
          .select({ parentLocationId: locations.parentLocationId })
          .from(locations)
          .where(eq(locations.id, curId))
          .get();
        curId = parentRow?.parentLocationId ?? null;
      }
    }
    const updated = db.orm
      .update(locations)
      .set({
        name: body.name?.trim() || existing.name,
        parentLocationId:
          body.parentLocationId !== undefined ? body.parentLocationId : existing.parentLocationId,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(locations.id, existing.id))
      .returning()
      .get();
    return c.json({ location: updated }, 200);
  });

  app.delete('/api/locations/:id', canWrite, (c) => {
    const db = c.get('db');
    const id = c.req.param('id');
    const existing = db.orm.select().from(locations).where(eq(locations.id, id)).get();
    if (!existing) throw new HttpError(404, 'not_found', 'Location not found.');

    const mergeInto = c.req.query('mergeBulkIntoLocationId') ?? null;
    db.orm.transaction(() => {
      if (mergeInto) {
        if (mergeInto === id) {
          throw new HttpError(400, 'invalid_input', 'Cannot merge a location into itself.');
        }
        const targetLoc = db.orm.select().from(locations).where(eq(locations.id, mergeInto)).get();
        if (!targetLoc) {
          throw new HttpError(404, 'not_found', 'Target merge location not found.');
        }
        const now = new Date().toISOString();
        const bulkRows = db.orm.select().from(bulkStock).where(eq(bulkStock.locationId, id)).all();
        for (const src of bulkRows) {
          const dst = db.orm
            .select()
            .from(bulkStock)
            .where(and(eq(bulkStock.modelId, src.modelId), eq(bulkStock.locationId, mergeInto)))
            .get();
          if (dst) {
            mergeBulkStockRows(db, src.id, dst.id, now);
          } else {
            db.orm
              .update(bulkStock)
              .set({ locationId: mergeInto, updatedAt: now })
              .where(eq(bulkStock.id, src.id))
              .run();
          }
        }
        db.orm
          .update(assetUnits)
          .set({ homeLocationId: mergeInto, updatedAt: now })
          .where(eq(assetUnits.homeLocationId, id))
          .run();
      }
      const bulkRemaining =
        db.orm.select({ cnt: count() }).from(bulkStock).where(eq(bulkStock.locationId, id)).get()
          ?.cnt ?? 0;
      const unitsRemaining =
        db.orm
          .select({ cnt: count() })
          .from(assetUnits)
          .where(eq(assetUnits.homeLocationId, id))
          .get()?.cnt ?? 0;
      if (bulkRemaining > 0 || unitsRemaining > 0) {
        throw new HttpError(
          409,
          'in_use',
          'Location has assigned units or bulk stock. Pass ?mergeBulkIntoLocationId=<id> to merge before deleting.',
        );
      }
      // Reparent child locations before deleting so ON DELETE RESTRICT never fails (avoiding cycles).
      const nowReparent = new Date().toISOString();
      let childParentId: string | null = existing.parentLocationId;
      if (mergeInto) {
        let cursor: string | null = mergeInto;
        let targetIsDescendant = false;
        const seen = new Set<string>();
        while (cursor && !seen.has(cursor)) {
          seen.add(cursor);
          if (cursor === id) {
            targetIsDescendant = true;
            break;
          }
          const parentRow = db.orm
            .select({ parentLocationId: locations.parentLocationId })
            .from(locations)
            .where(eq(locations.id, cursor))
            .get();
          cursor = parentRow?.parentLocationId ?? null;
        }
        childParentId = targetIsDescendant ? existing.parentLocationId : mergeInto;
      }
      db.orm
        .update(locations)
        .set({ parentLocationId: childParentId, updatedAt: nowReparent })
        .where(eq(locations.parentLocationId, id))
        .run();
      db.orm.delete(locations).where(eq(locations.id, id)).run();
    });
    return c.body(null, 204);
  });
}
