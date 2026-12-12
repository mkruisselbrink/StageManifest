// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Catalog routes for `item_models` (listing, filtering, CRUD, soft-archive vs.
 * unreferenced hard-delete) and delegation to `registerUnitRoutes`.
 */

import { createId, slugify } from '@stagemanifest/core';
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
import { HttpError, type AppHono } from '../http/router.js';
import { CreateModelSchema, PatchModelSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { registerUnitRoutes } from './unit-routes.js';

/** Registers `/api/models*` and `/api/units*` routes on `app`. */
export function registerCatalogRoutes(app: AppHono): void {
  app.get('/api/models', (c) => {
    const principal = requireAuth(c, 'catalog:read');
    const db = c.get('db');
    const includeCosts = canViewCosts(principal);
    const includeArchived = c.req.query('includeArchived') === 'true';
    const categoryId = c.req.query('categoryId') ?? null;
    const manufacturerId = c.req.query('manufacturerId') ?? null;
    const trackingMode = c.req.query('trackingMode') ?? null;
    const q = (c.req.query('q') ?? '').trim().toLowerCase();
    const missingManual = c.req.query('missingManual') === 'true';
    const missingSpeakerRole = c.req.query('missingSpeakerRole') === 'true';

    let rows = db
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
        db
          .all<{ entity_id: string }>(
            "SELECT DISTINCT entity_id FROM attachments WHERE entity_type = 'model' AND kind IN ('manual_pdf', 'datasheet_pdf')",
          )
          .map((r) => r.entity_id),
      );
      rows = rows.filter((m) => !hasManual.has(m.id));
    }
    if (missingSpeakerRole) {
      const speakerCatIds = new Set(
        db
          .all<{ id: string }>("SELECT id FROM categories WHERE spec_schema_key = 'speaker'")
          .map((r) => r.id),
      );
      rows = rows.filter(
        (m) => speakerCatIds.has(m.categoryId) && !m.specs.role && !m.specs.custom?.role,
      );
    }

    return c.json({ models: rows }, 200);
  });

  app.get('/api/models/:id', (c) => {
    const principal = requireAuth(c, 'catalog:read');
    const db = c.get('db');
    const includeCosts = canViewCosts(principal);
    const row = db.get<ItemModelRow>('SELECT * FROM item_models WHERE id = ?', c.req.param('id'));
    if (!row) throw new HttpError(404, 'not_found', 'Model not found.');
    const units = db
      .all<AssetUnitRow>(
        'SELECT * FROM asset_units WHERE model_id = ? ORDER BY asset_tag ASC',
        row.id,
      )
      .map((u) => mapAssetUnitRow(u, includeCosts));
    const canViewImportDumps = authorize('admin:manage', principal);
    const attachments = db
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
    return c.json({ model: mapItemModelRow(row, includeCosts), units, attachments }, 200);
  });

  app.post('/api/models', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateModelSchema);
    const name = body.name;
    const id = createId();
    const now = new Date().toISOString();
    const slug = (body.slug ?? `${slugify(name, 'model')}-${id.slice(-6)}`).trim();

    db.run(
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
      body.trackingMode,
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
      body.notes,
      now,
      now,
    );

    recordActivity(db, {
      entityType: 'model',
      entityId: id,
      action: 'created',
      principal,
      summary: `Created model ${name}`,
    });

    const created = db.get<ItemModelRow>('SELECT * FROM item_models WHERE id = ?', id)!;
    return c.json({ model: mapItemModelRow(created, canViewCosts(principal)) }, 201);
  });

  app.patch('/api/models/:id', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const existing = db.get<ItemModelRow>(
      'SELECT * FROM item_models WHERE id = ?',
      c.req.param('id'),
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Model not found.');

    const body = await readValidatedJsonBody(c, PatchModelSchema);
    if (body.trackingMode && body.trackingMode !== existing.tracking_mode) {
      const unitCount =
        db.get<{ c: number }>(
          'SELECT COUNT(*) AS c FROM asset_units WHERE model_id = ?',
          existing.id,
        )?.c ?? 0;
      const bulkCount =
        db.get<{ c: number }>(
          'SELECT COUNT(*) AS c FROM bulk_stock WHERE model_id = ?',
          existing.id,
        )?.c ?? 0;
      const kitCount =
        db.get<{ c: number }>('SELECT COUNT(*) AS c FROM kit_items WHERE model_id = ?', existing.id)
          ?.c ?? 0;
      const eventCount =
        db.get<{ c: number }>(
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
        ? body.defaultReplacementCostCents
        : existing.default_replacement_cost_cents;

    db.run(
      `UPDATE item_models SET
         name = ?, model_number = ?, manufacturer_id = ?, category_id = ?,
         tracking_mode = ?, is_container = ?, is_public = ?,
         default_replacement_cost_cents = ?, weight_grams = ?, image_attachment_id = ?,
         wss_builtin_speaker_id = ?, specs_json = ?, ports_json = ?, requirements_json = ?,
         provides_json = ?, provides_internally_json = ?, enrichment_status = ?,
         archived_at = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      body.name ?? existing.name,
      body.modelNumber !== undefined ? body.modelNumber : existing.model_number,
      body.manufacturerId !== undefined ? body.manufacturerId : existing.manufacturer_id,
      body.categoryId ?? existing.category_id,
      body.trackingMode ?? existing.tracking_mode,
      body.isContainer !== undefined ? (body.isContainer ? 1 : 0) : existing.is_container,
      body.isPublic !== undefined ? (body.isPublic ? 1 : 0) : existing.is_public,
      nextCost,
      body.weightGrams !== undefined ? body.weightGrams : existing.weight_grams,
      body.imageAttachmentId !== undefined ? body.imageAttachmentId : existing.image_attachment_id,
      body.wssBuiltinSpeakerId !== undefined
        ? body.wssBuiltinSpeakerId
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
      body.enrichmentStatus ?? existing.enrichment_status,
      body.archivedAt !== undefined ? body.archivedAt : existing.archived_at,
      body.notes !== undefined ? body.notes : existing.notes,
      now,
      existing.id,
    );

    const costChanged = nextCost !== existing.default_replacement_cost_cents;
    recordActivity(db, {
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

    const updated = db.get<ItemModelRow>('SELECT * FROM item_models WHERE id = ?', existing.id)!;
    return c.json({ model: mapItemModelRow(updated, canViewCosts(principal)) }, 200);
  });

  app.delete('/api/models/:id', (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const existing = db.get<ItemModelRow>(
      'SELECT * FROM item_models WHERE id = ?',
      c.req.param('id'),
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Model not found.');

    const refs =
      (db.get<{ c: number }>(
        'SELECT COUNT(*) AS c FROM asset_units WHERE model_id = ?',
        existing.id,
      )?.c ?? 0) +
      (db.get<{ c: number }>('SELECT COUNT(*) AS c FROM bulk_stock WHERE model_id = ?', existing.id)
        ?.c ?? 0) +
      (db.get<{ c: number }>(
        'SELECT COUNT(*) AS c FROM event_items WHERE model_id = ?',
        existing.id,
      )?.c ?? 0) +
      (db.get<{ c: number }>('SELECT COUNT(*) AS c FROM kit_items WHERE model_id = ?', existing.id)
        ?.c ?? 0);

    if (refs > 0) {
      const now = new Date().toISOString();
      db.run(
        'UPDATE item_models SET archived_at = ?, updated_at = ? WHERE id = ?',
        now,
        now,
        existing.id,
      );
      recordActivity(db, {
        entityType: 'model',
        entityId: existing.id,
        action: 'archived',
        principal,
        summary: `Archived model ${existing.name}`,
      });
      const archived = db.get<ItemModelRow>('SELECT * FROM item_models WHERE id = ?', existing.id)!;
      return c.json(
        { archived: true, model: mapItemModelRow(archived, canViewCosts(principal)) },
        200,
      );
    }

    db.transaction(() => {
      db.run('UPDATE item_models SET image_attachment_id = NULL WHERE id = ?', existing.id);
      db.run("DELETE FROM attachments WHERE entity_type = 'model' AND entity_id = ?", existing.id);
      db.run('DELETE FROM item_models WHERE id = ?', existing.id);
    });
    return c.body(null, 204);
  });

  registerUnitRoutes(app);
}
