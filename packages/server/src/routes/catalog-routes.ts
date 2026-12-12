// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Catalog routes for `item_models` (listing, filtering, CRUD, soft-archive vs.
 * unreferenced hard-delete) and delegation to `registerUnitRoutes`.
 */

import { createId, type TrackingMode } from '@stagemanifest/core';
import { authorize, canViewCosts } from '../auth/permissions.js';
import { recordActivity, requireAuth } from '../http/auth-context.js';
import {
  mapAssetUnitRow,
  mapAttachmentRow,
  mapItemModelRow,
  type AssetUnitRow,
  type AttachmentRow,
  type ItemModelRow,
} from '../http/mappers.js';
import { HttpError, readJsonBody, sendJson, sendNoContent, type Router } from '../http/router.js';
import { registerUnitRoutes } from './unit-routes.js';

function slugify(input: string): string {
  return (
    input
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'model'
  );
}

/** Registers `/api/models*` and `/api/units*` routes on `router`. */
export function registerCatalogRoutes(router: Router): void {
  router.get('/api/models', (ctx) => {
    const principal = requireAuth(ctx, 'catalog:read');
    const includeCosts = canViewCosts(principal);
    const params = ctx.url.searchParams;
    const includeArchived = params.get('includeArchived') === 'true';
    const categoryId = params.get('categoryId');
    const manufacturerId = params.get('manufacturerId');
    const trackingMode = params.get('trackingMode');
    const q = (params.get('q') ?? '').trim().toLowerCase();
    const missingManual = params.get('missingManual') === 'true';
    const missingSpeakerRole = params.get('missingSpeakerRole') === 'true';

    let rows = ctx.db
      .all<ItemModelRow>('SELECT * FROM item_models ORDER BY name ASC')
      .map((r) => mapItemModelRow(r, includeCosts));

    if (!includeArchived) rows = rows.filter((m) => m.archivedAt === null);
    if (categoryId) rows = rows.filter((m) => m.categoryId === categoryId);
    if (manufacturerId) rows = rows.filter((m) => m.manufacturerId === manufacturerId);
    if (trackingMode) rows = rows.filter((m) => m.trackingMode === trackingMode);
    if (q) {
      rows = rows.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          (m.modelNumber?.toLowerCase().includes(q) ?? false) ||
          m.notes.toLowerCase().includes(q),
      );
    }
    if (missingManual) {
      const hasManual = new Set(
        ctx.db
          .all<{ entity_id: string }>(
            "SELECT DISTINCT entity_id FROM attachments WHERE entity_type = 'model' AND kind IN ('manual_pdf', 'datasheet_pdf')",
          )
          .map((r) => r.entity_id),
      );
      rows = rows.filter((m) => !hasManual.has(m.id));
    }
    if (missingSpeakerRole) {
      const speakerCatIds = new Set(
        ctx.db
          .all<{ id: string }>("SELECT id FROM categories WHERE spec_schema_key = 'speaker'")
          .map((r) => r.id),
      );
      rows = rows.filter(
        (m) => speakerCatIds.has(m.categoryId) && !m.specs.role && !m.specs.custom?.role,
      );
    }

    sendJson(ctx.res, 200, { models: rows });
  });

  router.get('/api/models/:id', (ctx) => {
    const principal = requireAuth(ctx, 'catalog:read');
    const includeCosts = canViewCosts(principal);
    const row = ctx.db.get<ItemModelRow>('SELECT * FROM item_models WHERE id = ?', ctx.params.id);
    if (!row) throw new HttpError(404, 'not_found', 'Model not found.');
    const units = ctx.db
      .all<AssetUnitRow>(
        'SELECT * FROM asset_units WHERE model_id = ? ORDER BY asset_tag ASC',
        row.id,
      )
      .map((u) => mapAssetUnitRow(u, includeCosts));
    const canViewImportDumps = authorize('admin:manage', principal);
    const attachments = ctx.db
      .all<AttachmentRow>(
        "SELECT * FROM attachments WHERE entity_type = 'model' AND entity_id = ? ORDER BY created_at DESC",
        row.id,
      )
      .filter(
        (a) =>
          (includeCosts || a.kind !== 'receipt') &&
          (canViewImportDumps || a.kind !== 'import_dump'),
      )
      .map(mapAttachmentRow);
    sendJson(ctx.res, 200, {
      model: mapItemModelRow(row, includeCosts),
      units,
      attachments,
    });
  });

  router.post('/api/models', async (ctx) => {
    const principal = requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{
      name?: string;
      slug?: string;
      modelNumber?: string | null;
      manufacturerId?: string | null;
      categoryId?: string;
      trackingMode?: TrackingMode;
      isContainer?: boolean;
      isPublic?: boolean;
      defaultReplacementCostCents?: number | null;
      weightGrams?: number | null;
      wssBuiltinSpeakerId?: string | null;
      specs?: unknown;
      ports?: unknown;
      requirements?: unknown;
      provides?: unknown;
      providesInternally?: unknown;
      notes?: string;
    }>(ctx.req);

    const name = (body.name ?? '').trim();
    if (!name || !body.categoryId) {
      throw new HttpError(400, 'invalid_input', 'Model name and categoryId are required.');
    }
    const id = createId();
    const now = new Date().toISOString();
    const slug = (body.slug ?? `${slugify(name)}-${id.slice(-6)}`).trim();

    ctx.db.run(
      `INSERT INTO item_models (
         id, slug, name, model_number, manufacturer_id, category_id, tracking_mode,
         is_container, is_public, default_replacement_cost_cents, weight_grams,
         wss_builtin_speaker_id, specs_json, ports_json, requirements_json,
         provides_json, provides_internally_json, notes, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      slug,
      name,
      body.modelNumber ?? null,
      body.manufacturerId ?? null,
      body.categoryId,
      body.trackingMode ?? 'serialized',
      body.isContainer ? 1 : 0,
      body.isPublic ? 1 : 0,
      body.defaultReplacementCostCents ?? null,
      body.weightGrams ?? null,
      body.wssBuiltinSpeakerId ?? null,
      JSON.stringify(body.specs ?? { schemaVersion: 1, custom: {} }),
      JSON.stringify(body.ports ?? { schemaVersion: 1, items: [] }),
      JSON.stringify(body.requirements ?? { schemaVersion: 1, items: [] }),
      JSON.stringify(body.provides ?? { schemaVersion: 1, items: [] }),
      JSON.stringify(body.providesInternally ?? { schemaVersion: 1, items: [] }),
      body.notes ?? '',
      now,
      now,
    );

    recordActivity(ctx.db, {
      entityType: 'model',
      entityId: id,
      action: 'created',
      principal,
      summary: `Created model ${name}`,
    });

    const created = ctx.db.get<ItemModelRow>('SELECT * FROM item_models WHERE id = ?', id)!;
    sendJson(ctx.res, 201, { model: mapItemModelRow(created, canViewCosts(principal)) });
  });

  router.patch('/api/models/:id', async (ctx) => {
    const principal = requireAuth(ctx, 'catalog:write');
    const existing = ctx.db.get<ItemModelRow>(
      'SELECT * FROM item_models WHERE id = ?',
      ctx.params.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Model not found.');

    const body = await readJsonBody<Record<string, unknown>>(ctx.req);
    if (typeof body.trackingMode === 'string' && body.trackingMode !== existing.tracking_mode) {
      const unitCount =
        ctx.db.get<{ c: number }>(
          'SELECT COUNT(*) AS c FROM asset_units WHERE model_id = ?',
          existing.id,
        )?.c ?? 0;
      const bulkCount =
        ctx.db.get<{ c: number }>(
          'SELECT COUNT(*) AS c FROM bulk_stock WHERE model_id = ?',
          existing.id,
        )?.c ?? 0;
      const kitCount =
        ctx.db.get<{ c: number }>(
          'SELECT COUNT(*) AS c FROM kit_items WHERE model_id = ?',
          existing.id,
        )?.c ?? 0;
      const eventCount =
        ctx.db.get<{ c: number }>(
          'SELECT COUNT(*) AS c FROM event_items WHERE model_id = ?',
          existing.id,
        )?.c ?? 0;
      if (unitCount + bulkCount + kitCount + eventCount > 0) {
        throw new HttpError(
          409,
          'tracking_mode_locked',
          'Tracking mode cannot be changed while serialized units, bulk stock, kits, or event items reference this model.',
        );
      }
    }
    const now = new Date().toISOString();
    const nextCost =
      body.defaultReplacementCostCents !== undefined
        ? (body.defaultReplacementCostCents as number | null)
        : existing.default_replacement_cost_cents;

    ctx.db.run(
      `UPDATE item_models SET
         name = ?, model_number = ?, manufacturer_id = ?, category_id = ?,
         tracking_mode = ?, is_container = ?, is_public = ?,
         default_replacement_cost_cents = ?, weight_grams = ?, image_attachment_id = ?,
         wss_builtin_speaker_id = ?, specs_json = ?, ports_json = ?, requirements_json = ?,
         provides_json = ?, provides_internally_json = ?, enrichment_status = ?,
         archived_at = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
      body.modelNumber !== undefined ? (body.modelNumber as string | null) : existing.model_number,
      body.manufacturerId !== undefined
        ? (body.manufacturerId as string | null)
        : existing.manufacturer_id,
      typeof body.categoryId === 'string' ? body.categoryId : existing.category_id,
      typeof body.trackingMode === 'string' ? body.trackingMode : existing.tracking_mode,
      body.isContainer !== undefined ? (body.isContainer ? 1 : 0) : existing.is_container,
      body.isPublic !== undefined ? (body.isPublic ? 1 : 0) : existing.is_public,
      nextCost,
      body.weightGrams !== undefined ? (body.weightGrams as number | null) : existing.weight_grams,
      body.imageAttachmentId !== undefined
        ? (body.imageAttachmentId as string | null)
        : existing.image_attachment_id,
      body.wssBuiltinSpeakerId !== undefined
        ? (body.wssBuiltinSpeakerId as string | null)
        : existing.wss_builtin_speaker_id,
      body.specs !== undefined ? JSON.stringify(body.specs) : existing.specs_json,
      body.ports !== undefined ? JSON.stringify(body.ports) : existing.ports_json,
      body.requirements !== undefined
        ? JSON.stringify(body.requirements)
        : existing.requirements_json,
      body.provides !== undefined ? JSON.stringify(body.provides) : existing.provides_json,
      body.providesInternally !== undefined
        ? JSON.stringify(body.providesInternally)
        : existing.provides_internally_json,
      typeof body.enrichmentStatus === 'string'
        ? body.enrichmentStatus
        : existing.enrichment_status,
      body.archivedAt !== undefined ? (body.archivedAt as string | null) : existing.archived_at,
      typeof body.notes === 'string' ? body.notes : existing.notes,
      now,
      existing.id,
    );

    const costChanged = nextCost !== existing.default_replacement_cost_cents;
    recordActivity(ctx.db, {
      entityType: 'model',
      entityId: existing.id,
      action: 'updated',
      principal,
      summary: `Updated model ${existing.name}`,
      sensitiveDetails: costChanged
        ? {
            previousCostCents: existing.default_replacement_cost_cents,
            newCostCents: nextCost,
          }
        : null,
    });

    const updated = ctx.db.get<ItemModelRow>(
      'SELECT * FROM item_models WHERE id = ?',
      existing.id,
    )!;
    sendJson(ctx.res, 200, { model: mapItemModelRow(updated, canViewCosts(principal)) });
  });

  router.delete('/api/models/:id', (ctx) => {
    const principal = requireAuth(ctx, 'catalog:write');
    const existing = ctx.db.get<ItemModelRow>(
      'SELECT * FROM item_models WHERE id = ?',
      ctx.params.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Model not found.');

    const refs =
      (ctx.db.get<{ c: number }>(
        'SELECT COUNT(*) AS c FROM asset_units WHERE model_id = ?',
        existing.id,
      )?.c ?? 0) +
      (ctx.db.get<{ c: number }>(
        'SELECT COUNT(*) AS c FROM bulk_stock WHERE model_id = ?',
        existing.id,
      )?.c ?? 0) +
      (ctx.db.get<{ c: number }>(
        'SELECT COUNT(*) AS c FROM event_items WHERE model_id = ?',
        existing.id,
      )?.c ?? 0) +
      (ctx.db.get<{ c: number }>(
        'SELECT COUNT(*) AS c FROM kit_items WHERE model_id = ?',
        existing.id,
      )?.c ?? 0);

    if (refs > 0) {
      const now = new Date().toISOString();
      ctx.db.run(
        'UPDATE item_models SET archived_at = ?, updated_at = ? WHERE id = ?',
        now,
        now,
        existing.id,
      );
      recordActivity(ctx.db, {
        entityType: 'model',
        entityId: existing.id,
        action: 'archived',
        principal,
        summary: `Archived model ${existing.name}`,
      });
      const archived = ctx.db.get<ItemModelRow>(
        'SELECT * FROM item_models WHERE id = ?',
        existing.id,
      )!;
      sendJson(ctx.res, 200, {
        archived: true,
        model: mapItemModelRow(archived, canViewCosts(principal)),
      });
      return;
    }

    ctx.db.transaction(() => {
      ctx.db.run('UPDATE item_models SET image_attachment_id = NULL WHERE id = ?', existing.id);
      ctx.db.run(
        "DELETE FROM attachments WHERE entity_type = 'model' AND entity_id = ?",
        existing.id,
      );
      ctx.db.run('DELETE FROM item_models WHERE id = ?', existing.id);
    });
    sendNoContent(ctx.res);
  });

  registerUnitRoutes(router);
}
