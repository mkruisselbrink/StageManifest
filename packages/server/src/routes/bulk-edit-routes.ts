// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Targeted Bulk Edit REST routes for serialized units (`POST /api/units/bulk-edit`)
 * and catalog models (`POST /api/models/bulk-edit`).
 */

import type { UnitSpecOverrides } from '@stagemanifest/core';
import { eq, inArray } from 'drizzle-orm';
import { assetUnits, categories, itemModels, manufacturers } from '../db/schema.js';
import { recordActivity, requireAuth } from '../http/auth-context.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { BulkEditModelsSchema, BulkEditUnitsSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';

type ModelRow = typeof itemModels.$inferSelect;

/** Registers `POST /api/units/bulk-edit` and `POST /api/models/bulk-edit` on `app`. */
export function registerBulkEditRoutes(app: AppHono): void {
  app.post('/api/units/bulk-edit', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, BulkEditUnitsSchema);
    const hasPatch =
      body.specOverridesPatch !== undefined && Object.keys(body.specOverridesPatch).length > 0;
    const appendNote = body.appendNote?.trim() ?? '';
    if (!body.status && !hasPatch && !appendNote) {
      throw new HttpError(
        400,
        'empty_bulk_edit',
        'Provide at least one field (status, specOverridesPatch, or appendNote) to bulk edit.',
      );
    }

    const existing = db.orm
      .select()
      .from(assetUnits)
      .where(inArray(assetUnits.id, body.unitIds))
      .all();
    if (existing.length === 0) {
      throw new HttpError(404, 'not_found', 'No matching units found.');
    }
    const now = new Date().toISOString();

    const updated = db.transaction(() => {
      const out: (typeof assetUnits.$inferSelect)[] = [];
      for (const u of existing) {
        let nextOverrides: UnitSpecOverrides = u.specOverrides;
        if (hasPatch && body.specOverridesPatch) {
          const clone = { ...(u.specOverrides as unknown as Record<string, unknown>) };
          const customClone: Record<string, unknown> = { ...(u.specOverrides.custom ?? {}) };
          for (const [k, v] of Object.entries(body.specOverridesPatch)) {
            if (k === 'schemaVersion') continue;
            if (k === 'custom' && v && typeof v === 'object' && !Array.isArray(v)) {
              for (const [ck, cv] of Object.entries(v as Record<string, unknown>)) {
                if (cv === null || cv === '') delete customClone[ck];
                else customClone[ck] = cv;
              }
            } else if (v === null || v === '') {
              delete clone[k];
            } else {
              clone[k] = v;
            }
          }
          clone.schemaVersion = 1;
          clone.custom = customClone;
          nextOverrides = clone as unknown as UnitSpecOverrides;
        }
        const nextNotes = appendNote
          ? u.notes.trim()
            ? `${u.notes.trim()}\n${appendNote}`
            : appendNote
          : u.notes;
        const row = db.orm
          .update(assetUnits)
          .set({
            status: body.status ?? u.status,
            specOverrides: nextOverrides,
            notes: nextNotes,
            updatedAt: now,
          })
          .where(eq(assetUnits.id, u.id))
          .returning()
          .get();
        if (row) out.push(row);
      }

      recordActivity(db, {
        entityType: 'unit',
        entityId: existing[0]!.id,
        action: 'units_bulk_edited',
        principal,
        summary: `Bulk edited ${out.length} unit${out.length === 1 ? '' : 's'}`,
        details: {
          unitIds: out.map((u) => u.id),
          status: body.status ?? null,
          specOverridesKeys: body.specOverridesPatch ? Object.keys(body.specOverridesPatch) : [],
          appendedNote: Boolean(appendNote),
        },
        nowIso: now,
      });
      return out;
    });

    return c.json({ updatedCount: updated.length, units: updated }, 200);
  });

  app.post('/api/models/bulk-edit', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, BulkEditModelsSchema);
    if (
      body.categoryId === undefined &&
      body.manufacturerId === undefined &&
      !body.applyCategoryDefaultPorts
    ) {
      throw new HttpError(
        400,
        'empty_bulk_edit',
        'Provide categoryId, manufacturerId, or applyCategoryDefaultPorts.',
      );
    }

    if (body.categoryId) {
      const cat = db.orm.select().from(categories).where(eq(categories.id, body.categoryId)).get();
      if (!cat) throw new HttpError(404, 'not_found', 'Target category not found.');
    }
    if (body.manufacturerId) {
      const mfr = db.orm
        .select()
        .from(manufacturers)
        .where(eq(manufacturers.id, body.manufacturerId))
        .get();
      if (!mfr) throw new HttpError(404, 'not_found', 'Target manufacturer not found.');
    }

    const existing = db.orm
      .select()
      .from(itemModels)
      .where(inArray(itemModels.id, body.modelIds))
      .all();
    if (existing.length === 0) {
      throw new HttpError(404, 'not_found', 'No matching models found.');
    }
    const catsById = new Map(
      db.orm
        .select()
        .from(categories)
        .all()
        .map((cat) => [cat.id, cat]),
    );
    const now = new Date().toISOString();

    const result = db.transaction(() => {
      const out: ModelRow[] = [];
      let portsAppliedCount = 0;
      for (const m of existing) {
        const nextCatId = body.categoryId ?? m.categoryId;
        const nextMfrId =
          body.manufacturerId !== undefined ? body.manufacturerId : m.manufacturerId;
        let nextPorts = m.ports;
        if (body.applyCategoryDefaultPorts && m.ports.items.length === 0) {
          const cat = catsById.get(nextCatId);
          if (cat && cat.defaultPorts.items.length > 0) {
            nextPorts = { schemaVersion: 1, items: [...cat.defaultPorts.items] };
            portsAppliedCount += 1;
          }
        }
        const row = db.orm
          .update(itemModels)
          .set({
            categoryId: nextCatId,
            manufacturerId: nextMfrId,
            ports: nextPorts,
            updatedAt: now,
          })
          .where(eq(itemModels.id, m.id))
          .returning()
          .get();
        if (row) out.push(row);
      }

      recordActivity(db, {
        entityType: 'model',
        entityId: existing[0]!.id,
        action: 'models_bulk_edited',
        principal,
        summary: `Bulk edited ${out.length} catalog model${out.length === 1 ? '' : 's'}`,
        details: {
          modelIds: out.map((m) => m.id),
          categoryId: body.categoryId ?? null,
          manufacturerId: body.manufacturerId === undefined ? '(unchanged)' : body.manufacturerId,
          applyCategoryDefaultPorts: Boolean(body.applyCategoryDefaultPorts),
          portsAppliedCount,
        },
        nowIso: now,
      });
      return { models: out, portsAppliedCount };
    });

    return c.json(
      {
        updatedCount: result.models.length,
        portsAppliedCount: result.portsAppliedCount,
        models: result.models,
      },
      200,
    );
  });
}
