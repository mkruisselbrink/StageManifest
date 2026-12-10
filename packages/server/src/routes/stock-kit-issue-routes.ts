// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Routes for bulk/consumable stock (upsert, transfer, P1 merge), reusable kits,
 * and delegation to `registerIssueAndAttachmentRoutes`.
 */

import { createId } from '@stagemanifest/core';
import { recordActivity, requireAuth } from '../http/auth-context.js';
import {
  mapBulkStockRow,
  mapKitItemRow,
  mapKitRow,
  type BulkStockRow,
  type KitItemRow,
  type KitRow,
} from '../http/mappers.js';
import { HttpError, readJsonBody, sendJson, sendNoContent, type Router } from '../http/router.js';
import { registerIssueAndAttachmentRoutes } from './issue-attachment-routes.js';
import { mergeBulkStockRows } from './taxonomy-routes.js';

function slugify(input: string): string {
  return (
    input
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'kit'
  );
}

/** Registers bulk-stock, kits, issues, activity, attachments, and legacy Snipe-IT redirect routes. */
export function registerStockKitIssueRoutes(router: Router): void {
  router.get('/api/bulk-stock', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const modelId = ctx.url.searchParams.get('modelId');
    const rows = modelId
      ? ctx.db.all<BulkStockRow>('SELECT * FROM bulk_stock WHERE model_id = ?', modelId)
      : ctx.db.all<BulkStockRow>('SELECT * FROM bulk_stock');
    sendJson(ctx.res, 200, { bulkStock: rows.map(mapBulkStockRow) });
  });

  router.put('/api/bulk-stock', async (ctx) => {
    const principal = requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{
      modelId?: string;
      locationId?: string | null;
      containerUnitId?: string | null;
      quantity?: number;
      notes?: string;
    }>(ctx.req);
    if (!body.modelId || typeof body.quantity !== 'number' || body.quantity < 0) {
      throw new HttpError(400, 'invalid_input', 'modelId and non-negative quantity are required.');
    }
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
      ? ctx.db.get<BulkStockRow>(
          'SELECT * FROM bulk_stock WHERE model_id = ? AND location_id = ?',
          body.modelId,
          locationId,
        )
      : containerUnitId
        ? ctx.db.get<BulkStockRow>(
            'SELECT * FROM bulk_stock WHERE model_id = ? AND container_unit_id = ?',
            body.modelId,
            containerUnitId,
          )
        : ctx.db.get<BulkStockRow>(
            'SELECT * FROM bulk_stock WHERE model_id = ? AND location_id IS NULL AND container_unit_id IS NULL',
            body.modelId,
          );

    const id = existing?.id ?? createId();
    if (existing) {
      ctx.db.run(
        'UPDATE bulk_stock SET quantity = ?, notes = ?, updated_at = ? WHERE id = ?',
        Math.trunc(body.quantity),
        body.notes ?? existing.notes,
        now,
        existing.id,
      );
    } else {
      ctx.db.run(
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

    recordActivity(ctx.db, {
      entityType: 'bulk_stock',
      entityId: id,
      action: 'updated',
      principal,
      summary: `Set bulk stock quantity to ${Math.trunc(body.quantity)}`,
      details: { modelId: body.modelId, quantity: Math.trunc(body.quantity) },
    });

    const row = ctx.db.get<BulkStockRow>('SELECT * FROM bulk_stock WHERE id = ?', id)!;
    sendJson(ctx.res, 200, { bulkStock: mapBulkStockRow(row) });
  });

  router.post('/api/bulk-stock/transfer', async (ctx) => {
    const principal = requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{
      sourceBulkStockId?: string;
      targetLocationId?: string | null;
      targetContainerUnitId?: string | null;
      quantity?: number;
    }>(ctx.req);
    if (!body.sourceBulkStockId || !body.quantity || body.quantity < 1) {
      throw new HttpError(
        400,
        'invalid_input',
        'sourceBulkStockId and positive quantity required.',
      );
    }
    const targetLoc = body.targetLocationId ?? null;
    const targetContainer = body.targetContainerUnitId ?? null;
    if (targetLoc && targetContainer) {
      throw new HttpError(
        400,
        'invalid_input',
        'Specify either targetLocationId or targetContainerUnitId.',
      );
    }

    const result = ctx.db.transaction(() => {
      const src = ctx.db.get<BulkStockRow>(
        'SELECT * FROM bulk_stock WHERE id = ?',
        body.sourceBulkStockId!,
      );
      if (!src) throw new HttpError(404, 'not_found', 'Source bulk stock not found.');
      const qty = Math.trunc(body.quantity!);
      if (src.quantity < qty) {
        throw new HttpError(
          409,
          'insufficient_stock',
          'Source bulk stock has insufficient quantity.',
        );
      }
      const now = new Date().toISOString();
      ctx.db.run(
        'UPDATE bulk_stock SET quantity = quantity - ?, updated_at = ? WHERE id = ?',
        qty,
        now,
        src.id,
      );
      const dst = targetLoc
        ? ctx.db.get<BulkStockRow>(
            'SELECT * FROM bulk_stock WHERE model_id = ? AND location_id = ?',
            src.model_id,
            targetLoc,
          )
        : targetContainer
          ? ctx.db.get<BulkStockRow>(
              'SELECT * FROM bulk_stock WHERE model_id = ? AND container_unit_id = ?',
              src.model_id,
              targetContainer,
            )
          : ctx.db.get<BulkStockRow>(
              'SELECT * FROM bulk_stock WHERE model_id = ? AND location_id IS NULL AND container_unit_id IS NULL',
              src.model_id,
            );
      const dstId = dst?.id ?? createId();
      if (dst) {
        ctx.db.run(
          'UPDATE bulk_stock SET quantity = quantity + ?, updated_at = ? WHERE id = ?',
          qty,
          now,
          dst.id,
        );
      } else {
        ctx.db.run(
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
      recordActivity(ctx.db, {
        entityType: 'bulk_stock',
        entityId: dstId,
        action: 'transferred',
        principal,
        summary: `Transferred ${qty} bulk items`,
        details: { from: src.id, to: dstId, quantity: qty },
      });
      return {
        source: mapBulkStockRow(
          ctx.db.get<BulkStockRow>('SELECT * FROM bulk_stock WHERE id = ?', src.id)!,
        ),
        target: mapBulkStockRow(
          ctx.db.get<BulkStockRow>('SELECT * FROM bulk_stock WHERE id = ?', dstId)!,
        ),
      };
    });

    sendJson(ctx.res, 200, result);
  });

  router.post('/api/bulk-stock/merge', async (ctx) => {
    const principal = requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{ sourceBulkStockId?: string; targetBulkStockId?: string }>(
      ctx.req,
    );
    if (!body.sourceBulkStockId || !body.targetBulkStockId) {
      throw new HttpError(
        400,
        'invalid_input',
        'sourceBulkStockId and targetBulkStockId required.',
      );
    }
    const merged = ctx.db.transaction(() => {
      const row = mergeBulkStockRows(ctx.db, body.sourceBulkStockId!, body.targetBulkStockId!);
      recordActivity(ctx.db, {
        entityType: 'bulk_stock',
        entityId: row.id,
        action: 'merged',
        principal,
        summary: `Merged bulk stock ${body.sourceBulkStockId} into ${row.id}`,
      });
      return mapBulkStockRow(row);
    });
    sendJson(ctx.res, 200, { bulkStock: merged });
  });

  router.get('/api/kits', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const kits = ctx.db.all<KitRow>('SELECT * FROM kits ORDER BY name ASC').map(mapKitRow);
    const items = ctx.db.all<KitItemRow>('SELECT * FROM kit_items').map(mapKitItemRow);
    sendJson(ctx.res, 200, { kits, kitItems: items });
  });

  router.get('/api/kits/:id', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const kit = ctx.db.get<KitRow>('SELECT * FROM kits WHERE id = ?', ctx.params.id);
    if (!kit) throw new HttpError(404, 'not_found', 'Kit not found.');
    const items = ctx.db
      .all<KitItemRow>('SELECT * FROM kit_items WHERE kit_id = ?', kit.id)
      .map(mapKitItemRow);
    sendJson(ctx.res, 200, { kit: mapKitRow(kit), items });
  });

  router.post('/api/kits', async (ctx) => {
    const principal = requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{
      name?: string;
      slug?: string;
      description?: string;
      items?: Array<{
        modelId: string;
        pinnedUnitId?: string | null;
        quantity?: number;
        notes?: string;
      }>;
    }>(ctx.req);
    const name = (body.name ?? '').trim();
    if (!name) throw new HttpError(400, 'invalid_input', 'Kit name is required.');
    const id = createId();
    const now = new Date().toISOString();
    const slug = (body.slug ?? `${slugify(name)}-${id.slice(-6)}`).trim();

    ctx.db.transaction(() => {
      ctx.db.run(
        `INSERT INTO kits (id, slug, name, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        id,
        slug,
        name,
        body.description ?? '',
        now,
        now,
      );
      for (const item of body.items ?? []) {
        const pinned = item.pinnedUnitId ?? null;
        const qty = pinned ? 1 : Math.max(1, Math.trunc(item.quantity ?? 1));
        ctx.db.run(
          `INSERT INTO kit_items (id, kit_id, model_id, pinned_unit_id, quantity, notes)
           VALUES (?, ?, ?, ?, ?, ?)`,
          createId(),
          id,
          item.modelId,
          pinned,
          qty,
          item.notes ?? '',
        );
      }
      recordActivity(ctx.db, {
        entityType: 'kit',
        entityId: id,
        action: 'created',
        principal,
        summary: `Created kit ${name}`,
      });
    });

    const kit = mapKitRow(ctx.db.get<KitRow>('SELECT * FROM kits WHERE id = ?', id)!);
    const items = ctx.db
      .all<KitItemRow>('SELECT * FROM kit_items WHERE kit_id = ?', id)
      .map(mapKitItemRow);
    sendJson(ctx.res, 201, { kit, items });
  });

  router.patch('/api/kits/:id', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const existing = ctx.db.get<KitRow>('SELECT * FROM kits WHERE id = ?', ctx.params.id);
    if (!existing) throw new HttpError(404, 'not_found', 'Kit not found.');
    const body = await readJsonBody<{
      name?: string;
      description?: string;
      items?: Array<{
        modelId: string;
        pinnedUnitId?: string | null;
        quantity?: number;
        notes?: string;
      }>;
    }>(ctx.req);

    ctx.db.transaction(() => {
      ctx.db.run(
        'UPDATE kits SET name = ?, description = ?, updated_at = ? WHERE id = ?',
        body.name?.trim() || existing.name,
        body.description !== undefined ? body.description : existing.description,
        new Date().toISOString(),
        existing.id,
      );
      if (body.items !== undefined) {
        ctx.db.run('DELETE FROM kit_items WHERE kit_id = ?', existing.id);
        for (const item of body.items) {
          const pinned = item.pinnedUnitId ?? null;
          const qty = pinned ? 1 : Math.max(1, Math.trunc(item.quantity ?? 1));
          ctx.db.run(
            `INSERT INTO kit_items (id, kit_id, model_id, pinned_unit_id, quantity, notes)
             VALUES (?, ?, ?, ?, ?, ?)`,
            createId(),
            existing.id,
            item.modelId,
            pinned,
            qty,
            item.notes ?? '',
          );
        }
      }
    });

    const kit = mapKitRow(ctx.db.get<KitRow>('SELECT * FROM kits WHERE id = ?', existing.id)!);
    const items = ctx.db
      .all<KitItemRow>('SELECT * FROM kit_items WHERE kit_id = ?', existing.id)
      .map(mapKitItemRow);
    sendJson(ctx.res, 200, { kit, items });
  });

  router.delete('/api/kits/:id', (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const res = ctx.db.run('DELETE FROM kits WHERE id = ?', ctx.params.id);
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Kit not found.');
    sendNoContent(ctx.res);
  });

  registerIssueAndAttachmentRoutes(router);
}
