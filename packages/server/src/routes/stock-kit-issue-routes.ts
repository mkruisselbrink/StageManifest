// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Routes for bulk/consumable stock (upsert, transfer, atomic merge), reusable kits,
 * and delegation to `registerIssueAndAttachmentRoutes`.
 */

import { createId, slugify } from '@stagemanifest/core';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import {
  mapBulkStockRow,
  mapKitItemRow,
  mapKitRow,
  type BulkStockRow,
  type KitItemRow,
  type KitRow,
} from '../http/mappers.js';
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
import { mergeBulkStockRows } from './taxonomy-routes.js';

/** Registers bulk-stock, kits, issues, activity, attachments, and legacy Snipe-IT redirect routes. */
export function registerStockKitIssueRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('catalog:read');
  const canWrite = requireAuthMiddleware('catalog:write');

  app.get('/api/bulk-stock', canRead, (c) => {
    const db = c.get('db');
    const modelId = c.req.query('modelId') ?? null;
    const rows = modelId
      ? db.all<BulkStockRow>('SELECT * FROM bulk_stock WHERE model_id = ?', modelId)
      : db.all<BulkStockRow>('SELECT * FROM bulk_stock');
    return c.json({ bulkStock: rows.map(mapBulkStockRow) }, 200);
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
      ? db.get<BulkStockRow>(
          'SELECT * FROM bulk_stock WHERE model_id = ? AND location_id = ?',
          body.modelId,
          locationId,
        )
      : containerUnitId
        ? db.get<BulkStockRow>(
            'SELECT * FROM bulk_stock WHERE model_id = ? AND container_unit_id = ?',
            body.modelId,
            containerUnitId,
          )
        : db.get<BulkStockRow>(
            'SELECT * FROM bulk_stock WHERE model_id = ? AND location_id IS NULL AND container_unit_id IS NULL',
            body.modelId,
          );

    const id = existing?.id ?? createId();
    if (existing) {
      db.run(
        'UPDATE bulk_stock SET quantity = ?, notes = ?, updated_at = ? WHERE id = ?',
        Math.trunc(body.quantity),
        body.notes ?? existing.notes,
        now,
        existing.id,
      );
    } else {
      db.run(
        `INSERT INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id,
        body.modelId,
        locationId,
        containerUnitId,
        Math.trunc(body.quantity),
        body.notes ?? '',
        now,
      );
    }

    recordActivity(db, {
      entityType: 'bulk_stock',
      entityId: id,
      action: 'updated',
      principal,
      summary: `Set bulk stock quantity to ${Math.trunc(body.quantity)}`,
      details: { modelId: body.modelId, quantity: Math.trunc(body.quantity) },
    });

    const row = db.get<BulkStockRow>('SELECT * FROM bulk_stock WHERE id = ?', id)!;
    return c.json({ bulkStock: mapBulkStockRow(row) }, 200);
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

    const result = db.transaction(() => {
      const src = db.get<BulkStockRow>(
        'SELECT * FROM bulk_stock WHERE id = ?',
        body.sourceBulkStockId,
      );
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
      db.run(
        'UPDATE bulk_stock SET quantity = quantity - ?, updated_at = ? WHERE id = ?',
        qty,
        now,
        src.id,
      );
      const dst = targetLoc
        ? db.get<BulkStockRow>(
            'SELECT * FROM bulk_stock WHERE model_id = ? AND location_id = ?',
            src.model_id,
            targetLoc,
          )
        : targetContainer
          ? db.get<BulkStockRow>(
              'SELECT * FROM bulk_stock WHERE model_id = ? AND container_unit_id = ?',
              src.model_id,
              targetContainer,
            )
          : db.get<BulkStockRow>(
              'SELECT * FROM bulk_stock WHERE model_id = ? AND location_id IS NULL AND container_unit_id IS NULL',
              src.model_id,
            );
      const dstId = dst?.id ?? createId();
      if (dst) {
        db.run(
          'UPDATE bulk_stock SET quantity = quantity + ?, updated_at = ? WHERE id = ?',
          qty,
          now,
          dst.id,
        );
      } else {
        db.run(
          `INSERT INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, notes, updated_at)
           VALUES (?, ?, ?, ?, ?, '', ?)`,
          dstId,
          src.model_id,
          targetLoc,
          targetContainer,
          qty,
          now,
        );
      }
      recordActivity(db, {
        entityType: 'bulk_stock',
        entityId: dstId,
        action: 'transferred',
        principal,
        summary: `Transferred ${qty} bulk items`,
        details: { from: src.id, to: dstId, quantity: qty },
      });
      return {
        source: mapBulkStockRow(
          db.get<BulkStockRow>('SELECT * FROM bulk_stock WHERE id = ?', src.id)!,
        ),
        target: mapBulkStockRow(
          db.get<BulkStockRow>('SELECT * FROM bulk_stock WHERE id = ?', dstId)!,
        ),
      };
    });

    return c.json(result, 200);
  });

  app.post('/api/bulk-stock/merge', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, MergeBulkStockSchema);
    const merged = db.transaction(() => {
      const row = mergeBulkStockRows(db, body.sourceBulkStockId, body.targetBulkStockId);
      recordActivity(db, {
        entityType: 'bulk_stock',
        entityId: row.id,
        action: 'merged',
        principal,
        summary: `Merged bulk stock ${body.sourceBulkStockId} into ${row.id}`,
      });
      return mapBulkStockRow(row);
    });
    return c.json({ bulkStock: merged }, 200);
  });

  app.get('/api/kits', canRead, (c) => {
    const db = c.get('db');
    const kits = db.all<KitRow>('SELECT * FROM kits ORDER BY name ASC').map(mapKitRow);
    const items = db.all<KitItemRow>('SELECT * FROM kit_items').map(mapKitItemRow);
    return c.json({ kits, kitItems: items }, 200);
  });

  app.get('/api/kits/:id', canRead, (c) => {
    const db = c.get('db');
    const kit = db.get<KitRow>('SELECT * FROM kits WHERE id = ?', c.req.param('id'));
    if (!kit) throw new HttpError(404, 'not_found', 'Kit not found.');
    const items = db
      .all<KitItemRow>('SELECT * FROM kit_items WHERE kit_id = ?', kit.id)
      .map(mapKitItemRow);
    return c.json({ kit: mapKitRow(kit), items }, 200);
  });

  app.post('/api/kits', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateKitSchema);
    const name = body.name;
    const id = createId();
    const now = new Date().toISOString();
    const slug = (body.slug ?? `${slugify(name, 'kit')}-${id.slice(-6)}`).trim();

    db.transaction(() => {
      db.run(
        `INSERT INTO kits (id, slug, name, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        id,
        slug,
        name,
        body.description,
        now,
        now,
      );
      for (const item of body.items) {
        const pinned = item.pinnedUnitId ?? null;
        const qty = pinned ? 1 : (item.quantity ?? 1);
        db.run(
          `INSERT INTO kit_items (id, kit_id, model_id, pinned_unit_id, quantity, notes)
           VALUES (?, ?, ?, ?, ?, ?)`,
          createId(),
          id,
          item.modelId,
          pinned,
          qty,
          item.notes,
        );
      }
      recordActivity(db, {
        entityType: 'kit',
        entityId: id,
        action: 'created',
        principal,
        summary: `Created kit ${name}`,
      });
    });

    const kit = mapKitRow(db.get<KitRow>('SELECT * FROM kits WHERE id = ?', id)!);
    const items = db
      .all<KitItemRow>('SELECT * FROM kit_items WHERE kit_id = ?', id)
      .map(mapKitItemRow);
    return c.json({ kit, items }, 201);
  });

  app.patch('/api/kits/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.get<KitRow>('SELECT * FROM kits WHERE id = ?', c.req.param('id'));
    if (!existing) throw new HttpError(404, 'not_found', 'Kit not found.');
    const body = await readValidatedJsonBody(c, PatchKitSchema);

    db.transaction(() => {
      db.run(
        'UPDATE kits SET name = ?, description = ?, updated_at = ? WHERE id = ?',
        body.name ?? existing.name,
        body.description !== undefined ? body.description : existing.description,
        new Date().toISOString(),
        existing.id,
      );
      if (body.items !== undefined) {
        db.run('DELETE FROM kit_items WHERE kit_id = ?', existing.id);
        for (const item of body.items) {
          const pinned = item.pinnedUnitId ?? null;
          const qty = pinned ? 1 : (item.quantity ?? 1);
          db.run(
            `INSERT INTO kit_items (id, kit_id, model_id, pinned_unit_id, quantity, notes)
             VALUES (?, ?, ?, ?, ?, ?)`,
            createId(),
            existing.id,
            item.modelId,
            pinned,
            qty,
            item.notes,
          );
        }
      }
    });

    const kit = mapKitRow(db.get<KitRow>('SELECT * FROM kits WHERE id = ?', existing.id)!);
    const items = db
      .all<KitItemRow>('SELECT * FROM kit_items WHERE kit_id = ?', existing.id)
      .map(mapKitItemRow);
    return c.json({ kit, items }, 200);
  });

  app.delete('/api/kits/:id', canWrite, (c) => {
    const res = c.get('db').run('DELETE FROM kits WHERE id = ?', c.req.param('id'));
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Kit not found.');
    return c.body(null, 204);
  });

  registerIssueAndAttachmentRoutes(app);
}
