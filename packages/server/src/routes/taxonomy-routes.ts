// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CRUD routes for categories, manufacturers, suppliers, and locations, plus the
 * shared `mergeBulkStockRows` helper (`P1`) that repoints historical event refs.
 */

import { createId } from '@stagemanifest/core';
import type { DatabaseAdapter } from '../db/adapter.js';
import { requireAuth } from '../http/auth-context.js';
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
import { HttpError, readJsonBody, sendJson, sendNoContent, type Router } from '../http/router.js';

function slugify(input: string): string {
  return (
    input
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

/**
 * Merges `sourceBulkId` into `targetBulkId` inside the caller's transaction (`P1`):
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
export function registerTaxonomyRoutes(router: Router): void {
  // Categories
  router.get('/api/categories', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const rows = ctx.db.all<CategoryRow>(
      'SELECT * FROM categories ORDER BY sort_order ASC, name ASC',
    );
    sendJson(ctx.res, 200, { categories: rows.map(mapCategoryRow) });
  });

  router.post('/api/categories', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{
      name?: string;
      slug?: string;
      specSchemaKey?: string | null;
      defaultTrackingMode?: 'serialized' | 'bulk' | 'consumable';
      sortOrder?: number;
    }>(ctx.req);
    const name = (body.name ?? '').trim();
    if (!name) throw new HttpError(400, 'invalid_input', 'Category name is required.');
    const id = createId();
    const slug = (body.slug ?? slugify(name)).trim();
    ctx.db.run(
      `INSERT INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      slug,
      name,
      body.specSchemaKey ?? null,
      body.defaultTrackingMode ?? 'serialized',
      body.sortOrder ?? 0,
    );
    const row = ctx.db.get<CategoryRow>('SELECT * FROM categories WHERE id = ?', id)!;
    sendJson(ctx.res, 201, { category: mapCategoryRow(row) });
  });

  router.patch('/api/categories/:id', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const existing = ctx.db.get<CategoryRow>(
      'SELECT * FROM categories WHERE id = ?',
      ctx.params.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Category not found.');
    const body = await readJsonBody<{
      name?: string;
      slug?: string;
      specSchemaKey?: string | null;
      defaultTrackingMode?: 'serialized' | 'bulk' | 'consumable';
      sortOrder?: number;
    }>(ctx.req);
    ctx.db.run(
      `UPDATE categories SET name = ?, slug = ?, spec_schema_key = ?, default_tracking_mode = ?, sort_order = ?
       WHERE id = ?`,
      body.name?.trim() || existing.name,
      body.slug?.trim() || existing.slug,
      body.specSchemaKey !== undefined ? body.specSchemaKey : existing.spec_schema_key,
      body.defaultTrackingMode ?? existing.default_tracking_mode,
      body.sortOrder ?? existing.sort_order,
      existing.id,
    );
    const updated = ctx.db.get<CategoryRow>('SELECT * FROM categories WHERE id = ?', existing.id)!;
    sendJson(ctx.res, 200, { category: mapCategoryRow(updated) });
  });

  router.delete('/api/categories/:id', (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const inUse = ctx.db.get<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM item_models WHERE category_id = ?',
      ctx.params.id,
    );
    if ((inUse?.cnt ?? 0) > 0) {
      throw new HttpError(409, 'in_use', 'Category is referenced by existing models.');
    }
    const res = ctx.db.run('DELETE FROM categories WHERE id = ?', ctx.params.id);
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Category not found.');
    sendNoContent(ctx.res);
  });

  // Manufacturers
  router.get('/api/manufacturers', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const rows = ctx.db.all<ManufacturerRow>('SELECT * FROM manufacturers ORDER BY name ASC');
    sendJson(ctx.res, 200, { manufacturers: rows.map(mapManufacturerRow) });
  });

  router.post('/api/manufacturers', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{
      name?: string;
      slug?: string;
      url?: string | null;
      notes?: string;
    }>(ctx.req);
    const name = (body.name ?? '').trim();
    if (!name) throw new HttpError(400, 'invalid_input', 'Manufacturer name is required.');
    const id = createId();
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO manufacturers (id, slug, name, url, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      (body.slug ?? slugify(name)).trim(),
      name,
      body.url ?? null,
      body.notes ?? '',
      now,
      now,
    );
    const row = ctx.db.get<ManufacturerRow>('SELECT * FROM manufacturers WHERE id = ?', id)!;
    sendJson(ctx.res, 201, { manufacturer: mapManufacturerRow(row) });
  });

  router.patch('/api/manufacturers/:id', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const existing = ctx.db.get<ManufacturerRow>(
      'SELECT * FROM manufacturers WHERE id = ?',
      ctx.params.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Manufacturer not found.');
    const body = await readJsonBody<{
      name?: string;
      slug?: string;
      url?: string | null;
      notes?: string;
    }>(ctx.req);
    ctx.db.run(
      'UPDATE manufacturers SET name = ?, slug = ?, url = ?, notes = ?, updated_at = ? WHERE id = ?',
      body.name?.trim() || existing.name,
      body.slug?.trim() || existing.slug,
      body.url !== undefined ? body.url : existing.url,
      body.notes !== undefined ? body.notes : existing.notes,
      new Date().toISOString(),
      existing.id,
    );
    const updated = ctx.db.get<ManufacturerRow>(
      'SELECT * FROM manufacturers WHERE id = ?',
      existing.id,
    )!;
    sendJson(ctx.res, 200, { manufacturer: mapManufacturerRow(updated) });
  });

  router.delete('/api/manufacturers/:id', (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const inUse = ctx.db.get<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM item_models WHERE manufacturer_id = ?',
      ctx.params.id,
    );
    if ((inUse?.cnt ?? 0) > 0) {
      throw new HttpError(409, 'in_use', 'Manufacturer is referenced by existing models.');
    }
    const res = ctx.db.run('DELETE FROM manufacturers WHERE id = ?', ctx.params.id);
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Manufacturer not found.');
    sendNoContent(ctx.res);
  });

  // Suppliers
  router.get('/api/suppliers', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const rows = ctx.db.all<SupplierRow>('SELECT * FROM suppliers ORDER BY name ASC');
    sendJson(ctx.res, 200, { suppliers: rows.map(mapSupplierRow) });
  });

  router.post('/api/suppliers', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{
      name?: string;
      url?: string | null;
      contactInfo?: string;
      notes?: string;
    }>(ctx.req);
    const name = (body.name ?? '').trim();
    if (!name) throw new HttpError(400, 'invalid_input', 'Supplier name is required.');
    const id = createId();
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO suppliers (id, name, url, contact_info, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      name,
      body.url ?? null,
      body.contactInfo ?? '',
      body.notes ?? '',
      now,
      now,
    );
    const row = ctx.db.get<SupplierRow>('SELECT * FROM suppliers WHERE id = ?', id)!;
    sendJson(ctx.res, 201, { supplier: mapSupplierRow(row) });
  });

  router.patch('/api/suppliers/:id', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const existing = ctx.db.get<SupplierRow>('SELECT * FROM suppliers WHERE id = ?', ctx.params.id);
    if (!existing) throw new HttpError(404, 'not_found', 'Supplier not found.');
    const body = await readJsonBody<{
      name?: string;
      url?: string | null;
      contactInfo?: string;
      notes?: string;
    }>(ctx.req);
    ctx.db.run(
      'UPDATE suppliers SET name = ?, url = ?, contact_info = ?, notes = ?, updated_at = ? WHERE id = ?',
      body.name?.trim() || existing.name,
      body.url !== undefined ? body.url : existing.url,
      body.contactInfo !== undefined ? body.contactInfo : existing.contact_info,
      body.notes !== undefined ? body.notes : existing.notes,
      new Date().toISOString(),
      existing.id,
    );
    const updated = ctx.db.get<SupplierRow>('SELECT * FROM suppliers WHERE id = ?', existing.id)!;
    sendJson(ctx.res, 200, { supplier: mapSupplierRow(updated) });
  });

  router.delete('/api/suppliers/:id', (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const inUse = ctx.db.get<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM asset_units WHERE supplier_id = ?',
      ctx.params.id,
    );
    if ((inUse?.cnt ?? 0) > 0) {
      throw new HttpError(409, 'in_use', 'Supplier is referenced by existing units.');
    }
    const res = ctx.db.run('DELETE FROM suppliers WHERE id = ?', ctx.params.id);
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Supplier not found.');
    sendNoContent(ctx.res);
  });

  // Locations
  router.get('/api/locations', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const rows = ctx.db.all<LocationRow>('SELECT * FROM locations ORDER BY name ASC');
    sendJson(ctx.res, 200, { locations: rows.map(mapLocationRow) });
  });

  router.post('/api/locations', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{
      name?: string;
      parentLocationId?: string | null;
      notes?: string;
    }>(ctx.req);
    const name = (body.name ?? '').trim();
    if (!name) throw new HttpError(400, 'invalid_input', 'Location name is required.');
    const id = createId();
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO locations (id, name, parent_location_id, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      name,
      body.parentLocationId ?? null,
      body.notes ?? '',
      now,
      now,
    );
    const row = ctx.db.get<LocationRow>('SELECT * FROM locations WHERE id = ?', id)!;
    sendJson(ctx.res, 201, { location: mapLocationRow(row) });
  });

  router.patch('/api/locations/:id', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const existing = ctx.db.get<LocationRow>('SELECT * FROM locations WHERE id = ?', ctx.params.id);
    if (!existing) throw new HttpError(404, 'not_found', 'Location not found.');
    const body = await readJsonBody<{
      name?: string;
      parentLocationId?: string | null;
      notes?: string;
    }>(ctx.req);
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
        const parentRow: { parent_location_id: string | null } | undefined = ctx.db.get(
          'SELECT parent_location_id FROM locations WHERE id = ?',
          curId,
        );
        curId = parentRow?.parent_location_id ?? null;
      }
    }
    ctx.db.run(
      'UPDATE locations SET name = ?, parent_location_id = ?, notes = ?, updated_at = ? WHERE id = ?',
      body.name?.trim() || existing.name,
      body.parentLocationId !== undefined ? body.parentLocationId : existing.parent_location_id,
      body.notes !== undefined ? body.notes : existing.notes,
      new Date().toISOString(),
      existing.id,
    );
    const updated = ctx.db.get<LocationRow>('SELECT * FROM locations WHERE id = ?', existing.id)!;
    sendJson(ctx.res, 200, { location: mapLocationRow(updated) });
  });

  router.delete('/api/locations/:id', (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const id = ctx.params.id;
    const existing = ctx.db.get<LocationRow>('SELECT * FROM locations WHERE id = ?', id);
    if (!existing) throw new HttpError(404, 'not_found', 'Location not found.');

    const mergeInto = ctx.url.searchParams.get('mergeBulkIntoLocationId');
    ctx.db.transaction(() => {
      if (mergeInto) {
        if (mergeInto === id) {
          throw new HttpError(400, 'invalid_input', 'Cannot merge a location into itself.');
        }
        const targetLoc = ctx.db.get<LocationRow>(
          'SELECT * FROM locations WHERE id = ?',
          mergeInto,
        );
        if (!targetLoc) {
          throw new HttpError(404, 'not_found', 'Target merge location not found.');
        }
        const now = new Date().toISOString();
        const bulkRows = ctx.db.all<BulkStockRow>(
          'SELECT * FROM bulk_stock WHERE location_id = ?',
          id,
        );
        for (const src of bulkRows) {
          const dst = ctx.db.get<BulkStockRow>(
            'SELECT * FROM bulk_stock WHERE model_id = ? AND location_id = ?',
            src.model_id,
            mergeInto,
          );
          if (dst) {
            mergeBulkStockRows(ctx.db, src.id, dst.id, now);
          } else {
            ctx.db.run(
              'UPDATE bulk_stock SET location_id = ?, updated_at = ? WHERE id = ?',
              mergeInto,
              now,
              src.id,
            );
          }
        }
        ctx.db.run(
          'UPDATE asset_units SET home_location_id = ?, updated_at = ? WHERE home_location_id = ?',
          mergeInto,
          now,
          id,
        );
      }
      const bulkRemaining = ctx.db.get<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM bulk_stock WHERE location_id = ?',
        id,
      );
      const unitsRemaining = ctx.db.get<{ cnt: number }>(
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
          const parentRow: { parent_location_id: string | null } | undefined = ctx.db.get<{
            parent_location_id: string | null;
          }>('SELECT parent_location_id FROM locations WHERE id = ?', cursor);
          cursor = parentRow?.parent_location_id ?? null;
        }
        childParentId = targetIsDescendant ? existing.parent_location_id : mergeInto;
      }
      ctx.db.run(
        'UPDATE locations SET parent_location_id = ?, updated_at = ? WHERE parent_location_id = ?',
        childParentId,
        nowReparent,
        id,
      );
      ctx.db.run('DELETE FROM locations WHERE id = ?', id);
    });
    sendNoContent(ctx.res);
  });
}
