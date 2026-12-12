// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CRUD routes for categories, manufacturers, suppliers, and locations, plus the
 * shared `mergeBulkStockRows` helper that repoints historical event refs.
 */

import { createId, slugify } from '@stagemanifest/core';
import type { DatabaseAdapter } from '../db/adapter.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import {
  mapCategoryRow,
  mapLocationRow,
  mapManufacturerRow,
  mapSupplierRow,
  type BulkStockRow,
  type CategoryRow,
  type LocationRow,
  type ManufacturerRow,
  type SupplierRow,
} from '../http/mappers.js';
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
): BulkStockRow {
  if (sourceBulkId === targetBulkId) {
    throw new HttpError(400, 'invalid_input', 'Source and target bulk stock rows must differ.');
  }
  const source = db.get<BulkStockRow>('SELECT * FROM bulk_stock WHERE id = ?', sourceBulkId);
  const target = db.get<BulkStockRow>('SELECT * FROM bulk_stock WHERE id = ?', targetBulkId);
  if (!source || !target) {
    throw new HttpError(404, 'not_found', 'Bulk stock row not found.');
  }
  if (source.model_id !== target.model_id) {
    throw new HttpError(400, 'model_mismatch', 'Bulk stock rows must belong to the same model.');
  }

  db.run(
    'UPDATE event_items SET source_bulk_stock_id = ? WHERE source_bulk_stock_id = ?',
    target.id,
    source.id,
  );
  // Deduplicate event_container_overrides if target already has an override on the same event
  db.run(
    `DELETE FROM event_container_overrides
     WHERE target_bulk_stock_id = ?
       AND event_id IN (
         SELECT event_id FROM event_container_overrides WHERE target_bulk_stock_id = ?
       )`,
    source.id,
    target.id,
  );
  db.run(
    'UPDATE event_container_overrides SET target_bulk_stock_id = ? WHERE target_bulk_stock_id = ?',
    target.id,
    source.id,
  );
  db.run(
    'UPDATE bulk_stock SET quantity = quantity + ?, updated_at = ? WHERE id = ?',
    source.quantity,
    nowIso,
    target.id,
  );
  db.run('DELETE FROM bulk_stock WHERE id = ?', source.id);
  return db.get<BulkStockRow>('SELECT * FROM bulk_stock WHERE id = ?', target.id)!;
}

/** Registers `/api/categories`, `/api/manufacturers`, `/api/suppliers`, and `/api/locations`. */
export function registerTaxonomyRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('catalog:read');
  const canWrite = requireAuthMiddleware('catalog:write');

  // Categories
  app.get('/api/categories', canRead, (c) => {
    const rows = c
      .get('db')
      .all<CategoryRow>('SELECT * FROM categories ORDER BY sort_order ASC, name ASC');
    return c.json({ categories: rows.map(mapCategoryRow) }, 200);
  });

  app.post('/api/categories', canWrite, async (c) => {
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateCategorySchema);
    const name = body.name;
    const id = createId();
    const slug = (body.slug ?? slugify(name)).trim();
    db.run(
      `INSERT INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      slug,
      name,
      body.specSchemaKey ?? null,
      body.defaultTrackingMode,
      body.sortOrder,
    );
    const row = db.get<CategoryRow>('SELECT * FROM categories WHERE id = ?', id)!;
    return c.json({ category: mapCategoryRow(row) }, 201);
  });

  app.patch('/api/categories/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.get<CategoryRow>(
      'SELECT * FROM categories WHERE id = ?',
      c.req.param('id'),
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Category not found.');
    const body = await readValidatedJsonBody(c, PatchCategorySchema);
    db.run(
      `UPDATE categories SET name = ?, slug = ?, spec_schema_key = ?, default_tracking_mode = ?, sort_order = ?
       WHERE id = ?`,
      body.name ?? existing.name,
      body.slug ?? existing.slug,
      body.specSchemaKey !== undefined ? body.specSchemaKey : existing.spec_schema_key,
      body.defaultTrackingMode ?? existing.default_tracking_mode,
      body.sortOrder ?? existing.sort_order,
      existing.id,
    );
    const updated = db.get<CategoryRow>('SELECT * FROM categories WHERE id = ?', existing.id)!;
    return c.json({ category: mapCategoryRow(updated) }, 200);
  });

  app.delete('/api/categories/:id', canWrite, (c) => {
    const db = c.get('db');
    const id = c.req.param('id');
    const inUse = db.get<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM item_models WHERE category_id = ?',
      id,
    );
    if ((inUse?.cnt ?? 0) > 0) {
      throw new HttpError(409, 'in_use', 'Category is referenced by existing models.');
    }
    const res = db.run('DELETE FROM categories WHERE id = ?', id);
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Category not found.');
    return c.body(null, 204);
  });

  // Manufacturers
  app.get('/api/manufacturers', canRead, (c) => {
    const rows = c.get('db').all<ManufacturerRow>('SELECT * FROM manufacturers ORDER BY name ASC');
    return c.json({ manufacturers: rows.map(mapManufacturerRow) }, 200);
  });

  app.post('/api/manufacturers', canWrite, async (c) => {
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateManufacturerSchema);
    const name = body.name;
    const id = createId();
    const now = new Date().toISOString();
    db.run(
      `INSERT INTO manufacturers (id, slug, name, url, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      (body.slug ?? slugify(name)).trim(),
      name,
      body.url ?? null,
      body.notes,
      now,
      now,
    );
    const row = db.get<ManufacturerRow>('SELECT * FROM manufacturers WHERE id = ?', id)!;
    return c.json({ manufacturer: mapManufacturerRow(row) }, 201);
  });

  app.patch('/api/manufacturers/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.get<ManufacturerRow>(
      'SELECT * FROM manufacturers WHERE id = ?',
      c.req.param('id'),
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Manufacturer not found.');
    const body = await readValidatedJsonBody(c, PatchManufacturerSchema);
    db.run(
      'UPDATE manufacturers SET name = ?, slug = ?, url = ?, notes = ?, updated_at = ? WHERE id = ?',
      body.name ?? existing.name,
      body.slug ?? existing.slug,
      body.url !== undefined ? body.url : existing.url,
      body.notes !== undefined ? body.notes : existing.notes,
      new Date().toISOString(),
      existing.id,
    );
    const updated = db.get<ManufacturerRow>(
      'SELECT * FROM manufacturers WHERE id = ?',
      existing.id,
    )!;
    return c.json({ manufacturer: mapManufacturerRow(updated) }, 200);
  });

  app.delete('/api/manufacturers/:id', canWrite, (c) => {
    const db = c.get('db');
    const id = c.req.param('id');
    const inUse = db.get<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM item_models WHERE manufacturer_id = ?',
      id,
    );
    if ((inUse?.cnt ?? 0) > 0) {
      throw new HttpError(409, 'in_use', 'Manufacturer is referenced by existing models.');
    }
    const res = db.run('DELETE FROM manufacturers WHERE id = ?', id);
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Manufacturer not found.');
    return c.body(null, 204);
  });

  // Suppliers
  app.get('/api/suppliers', canRead, (c) => {
    const rows = c.get('db').all<SupplierRow>('SELECT * FROM suppliers ORDER BY name ASC');
    return c.json({ suppliers: rows.map(mapSupplierRow) }, 200);
  });

  app.post('/api/suppliers', canWrite, async (c) => {
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateSupplierSchema);
    const name = body.name;
    const id = createId();
    const now = new Date().toISOString();
    db.run(
      `INSERT INTO suppliers (id, name, url, contact_info, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      name,
      body.url ?? null,
      body.contactInfo,
      body.notes,
      now,
      now,
    );
    const row = db.get<SupplierRow>('SELECT * FROM suppliers WHERE id = ?', id)!;
    return c.json({ supplier: mapSupplierRow(row) }, 201);
  });

  app.patch('/api/suppliers/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.get<SupplierRow>('SELECT * FROM suppliers WHERE id = ?', c.req.param('id'));
    if (!existing) throw new HttpError(404, 'not_found', 'Supplier not found.');
    const body = await readValidatedJsonBody(c, PatchSupplierSchema);
    db.run(
      'UPDATE suppliers SET name = ?, url = ?, contact_info = ?, notes = ?, updated_at = ? WHERE id = ?',
      body.name ?? existing.name,
      body.url !== undefined ? body.url : existing.url,
      body.contactInfo !== undefined ? body.contactInfo : existing.contact_info,
      body.notes !== undefined ? body.notes : existing.notes,
      new Date().toISOString(),
      existing.id,
    );
    const updated = db.get<SupplierRow>('SELECT * FROM suppliers WHERE id = ?', existing.id)!;
    return c.json({ supplier: mapSupplierRow(updated) }, 200);
  });

  app.delete('/api/suppliers/:id', canWrite, (c) => {
    const db = c.get('db');
    const id = c.req.param('id');
    const inUse = db.get<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM asset_units WHERE supplier_id = ?',
      id,
    );
    if ((inUse?.cnt ?? 0) > 0) {
      throw new HttpError(409, 'in_use', 'Supplier is referenced by existing units.');
    }
    const res = db.run('DELETE FROM suppliers WHERE id = ?', id);
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Supplier not found.');
    return c.body(null, 204);
  });

  // Locations
  app.get('/api/locations', canRead, (c) => {
    const rows = c.get('db').all<LocationRow>('SELECT * FROM locations ORDER BY name ASC');
    return c.json({ locations: rows.map(mapLocationRow) }, 200);
  });

  app.post('/api/locations', canWrite, async (c) => {
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateLocationSchema);
    const name = body.name;
    const id = createId();
    const now = new Date().toISOString();
    db.run(
      `INSERT INTO locations (id, name, parent_location_id, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      name,
      body.parentLocationId ?? null,
      body.notes,
      now,
      now,
    );
    const row = db.get<LocationRow>('SELECT * FROM locations WHERE id = ?', id)!;
    return c.json({ location: mapLocationRow(row) }, 201);
  });

  app.patch('/api/locations/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.get<LocationRow>('SELECT * FROM locations WHERE id = ?', c.req.param('id'));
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
        const parentRow: { parent_location_id: string | null } | undefined = db.get(
          'SELECT parent_location_id FROM locations WHERE id = ?',
          curId,
        );
        curId = parentRow?.parent_location_id ?? null;
      }
    }
    db.run(
      'UPDATE locations SET name = ?, parent_location_id = ?, notes = ?, updated_at = ? WHERE id = ?',
      body.name?.trim() || existing.name,
      body.parentLocationId !== undefined ? body.parentLocationId : existing.parent_location_id,
      body.notes !== undefined ? body.notes : existing.notes,
      new Date().toISOString(),
      existing.id,
    );
    const updated = db.get<LocationRow>('SELECT * FROM locations WHERE id = ?', existing.id)!;
    return c.json({ location: mapLocationRow(updated) }, 200);
  });

  app.delete('/api/locations/:id', canWrite, (c) => {
    const db = c.get('db');
    const id = c.req.param('id');
    const existing = db.get<LocationRow>('SELECT * FROM locations WHERE id = ?', id);
    if (!existing) throw new HttpError(404, 'not_found', 'Location not found.');

    const mergeInto = c.req.query('mergeBulkIntoLocationId') ?? null;
    db.transaction(() => {
      if (mergeInto) {
        if (mergeInto === id) {
          throw new HttpError(400, 'invalid_input', 'Cannot merge a location into itself.');
        }
        const targetLoc = db.get<LocationRow>('SELECT * FROM locations WHERE id = ?', mergeInto);
        if (!targetLoc) {
          throw new HttpError(404, 'not_found', 'Target merge location not found.');
        }
        const now = new Date().toISOString();
        const bulkRows = db.all<BulkStockRow>('SELECT * FROM bulk_stock WHERE location_id = ?', id);
        for (const src of bulkRows) {
          const dst = db.get<BulkStockRow>(
            'SELECT * FROM bulk_stock WHERE model_id = ? AND location_id = ?',
            src.model_id,
            mergeInto,
          );
          if (dst) {
            mergeBulkStockRows(db, src.id, dst.id, now);
          } else {
            db.run(
              'UPDATE bulk_stock SET location_id = ?, updated_at = ? WHERE id = ?',
              mergeInto,
              now,
              src.id,
            );
          }
        }
        db.run(
          'UPDATE asset_units SET home_location_id = ?, updated_at = ? WHERE home_location_id = ?',
          mergeInto,
          now,
          id,
        );
      }
      const bulkRemaining = db.get<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM bulk_stock WHERE location_id = ?',
        id,
      );
      const unitsRemaining = db.get<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM asset_units WHERE home_location_id = ?',
        id,
      );
      if ((bulkRemaining?.cnt ?? 0) > 0 || (unitsRemaining?.cnt ?? 0) > 0) {
        throw new HttpError(
          409,
          'in_use',
          'Location has assigned units or bulk stock. Pass ?mergeBulkIntoLocationId=<id> to merge before deleting.',
        );
      }
      // Reparent child locations before deleting so ON DELETE RESTRICT never fails (avoiding cycles).
      const nowReparent = new Date().toISOString();
      let childParentId: string | null = existing.parent_location_id;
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
          const parentRow: { parent_location_id: string | null } | undefined = db.get<{
            parent_location_id: string | null;
          }>('SELECT parent_location_id FROM locations WHERE id = ?', cursor);
          cursor = parentRow?.parent_location_id ?? null;
        }
        childParentId = targetIsDescendant ? existing.parent_location_id : mergeInto;
      }
      db.run(
        'UPDATE locations SET parent_location_id = ?, updated_at = ? WHERE parent_location_id = ?',
        childParentId,
        nowReparent,
        id,
      );
      db.run('DELETE FROM locations WHERE id = ?', id);
    });
    return c.body(null, 204);
  });
}
