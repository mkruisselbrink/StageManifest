// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Catalog routes for `item_models` (listing, filtering, CRUD, soft-archive vs.
 * unreferenced hard-delete) and delegation to `registerUnitRoutes`.
 */

import {
  createId,
  slugify,
  type InternalProvision,
  type ModelCapability,
  type ModelPort,
  type ModelRequirement,
  type VersionedList,
} from '@stagemanifest/core';
import { and, asc, count, desc, eq, inArray, or } from 'drizzle-orm';
import { authorize, canViewCosts } from '../auth/permissions.js';
import {
  assetUnits,
  attachments,
  bulkStock,
  categories,
  eventInputPatches,
  eventItems,
  eventOutputPatches,
  eventPatchDevices,
  itemModels,
  kitItems,
} from '../db/schema.js';
import { recordActivity, requireAuth } from '../http/auth-context.js';
import { redactAssetUnit, redactItemModel } from '../http/mappers.js';
import { HttpError, type AppHono } from '../http/router.js';
import { CreateModelSchema, PatchModelSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';
import {
  assertValidModelSpecsForWrite,
  computeModelHygieneWarnings,
  filterModelsWithHygieneIssues,
  loadAttachmentKindsByModel,
  normalizeSpecsInput,
  partitionBulkPoolsForModelDelete,
} from './catalog-helpers.js';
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
    const missingDatasheet = c.req.query('missingDatasheet') === 'true';
    const missingPorts = c.req.query('missingPorts') === 'true';
    const missingWeight = c.req.query('missingWeight') === 'true';
    const hasNonSchemaSpecs = c.req.query('hasNonSchemaSpecs') === 'true';
    const missingSpeakerRole = c.req.query('missingSpeakerRole') === 'true';

    let rows = db.orm
      .select()
      .from(itemModels)
      .orderBy(asc(itemModels.name))
      .all()
      .map((m) => redactItemModel(m, includeCosts));

    const attKindsByModel = loadAttachmentKindsByModel(db);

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
      rows = rows.filter((m) => {
        const kinds = attKindsByModel.get(m.id);
        return !kinds?.has('manual_pdf') && !kinds?.has('datasheet_pdf');
      });
    }
    if (missingDatasheet) {
      rows = rows.filter((m) => !attKindsByModel.get(m.id)?.has('datasheet_pdf'));
    }
    if (missingPorts) {
      const cableCatIds = new Set(
        db.orm
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.specSchemaKey, 'cable'))
          .all()
          .map((r) => r.id),
      );
      rows = rows.filter((m) => !cableCatIds.has(m.categoryId) && m.ports.items.length === 0);
    }
    if (missingWeight) {
      rows = rows.filter((m) => m.weightGrams === null);
    }
    if (hasNonSchemaSpecs) {
      rows = filterModelsWithHygieneIssues(db, rows);
    }
    if (missingSpeakerRole) {
      const speakerCatIds = new Set(
        db.orm
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.specSchemaKey, 'speaker'))
          .all()
          .map((r) => r.id),
      );
      rows = rows.filter(
        (m) => speakerCatIds.has(m.categoryId) && !m.specs.role && !m.specs.custom?.role,
      );
    }

    const withKinds = rows.map((m) => ({
      ...m,
      attachmentKinds: Array.from(attKindsByModel.get(m.id) ?? []).sort(),
    }));
    return c.json({ models: withKinds }, 200);
  });

  app.get('/api/models/:id', (c) => {
    const principal = requireAuth(c, 'catalog:read');
    const db = c.get('db');
    const includeCosts = canViewCosts(principal);
    const row = db.orm
      .select()
      .from(itemModels)
      .where(eq(itemModels.id, c.req.param('id')))
      .get();
    if (!row) throw new HttpError(404, 'not_found', 'Model not found.');
    const units = db.orm
      .select()
      .from(assetUnits)
      .where(eq(assetUnits.modelId, row.id))
      .orderBy(asc(assetUnits.assetTag))
      .all()
      .map((u) => redactAssetUnit(u, includeCosts));
    const canViewImportDumps = authorize('admin:manage', principal);
    const modelAttachments = db.orm
      .select()
      .from(attachments)
      .where(and(eq(attachments.entityType, 'model'), eq(attachments.entityId, row.id)))
      .orderBy(desc(attachments.createdAt))
      .all()
      .filter(
        (a) =>
          (includeCosts || a.kind !== 'receipt') &&
          (canViewImportDumps || a.kind !== 'import_dump'),
      );
    const hygieneWarnings = computeModelHygieneWarnings(db, row);
    return c.json(
      {
        model: redactItemModel(row, includeCosts),
        units,
        attachments: modelAttachments,
        hygieneWarnings,
      },
      200,
    );
  });

  app.post('/api/models', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateModelSchema);
    const id = createId();
    const now = new Date().toISOString();
    const slug = (body.slug ?? `${slugify(body.name, 'model')}-${id.slice(-6)}`).trim();
    const normalizedSpecs = normalizeSpecsInput(body.specs);
    if (body.specs !== undefined) {
      assertValidModelSpecsForWrite(db, body.categoryId, normalizedSpecs);
    }
    let initialPorts: VersionedList<ModelPort>;
    if (body.ports !== undefined) {
      initialPorts = body.ports as VersionedList<ModelPort>;
    } else {
      const catRow = db.orm
        .select({ defaultPorts: categories.defaultPorts })
        .from(categories)
        .where(eq(categories.id, body.categoryId))
        .get();
      initialPorts = {
        schemaVersion: 1,
        items: (catRow?.defaultPorts?.items ?? []).map((p) => ({
          ...p,
          ...(p.signals ? { signals: [...p.signals] } : {}),
        })),
      };
    }

    const created = db.orm
      .insert(itemModels)
      .values({
        id,
        slug,
        name: body.name,
        modelNumber: body.modelNumber ?? null,
        manufacturerId: body.manufacturerId ?? null,
        categoryId: body.categoryId,
        trackingMode: body.trackingMode,
        isContainer: body.isContainer,
        isPublic: body.isPublic,
        defaultReplacementCostCents: body.defaultReplacementCostCents ?? null,
        weightGrams: body.weightGrams ?? null,
        wssBuiltinSpeakerId: body.wssBuiltinSpeakerId ?? null,
        specs: normalizedSpecs,
        ports: initialPorts,
        requirements: (body.requirements ?? {
          schemaVersion: 1,
          items: [],
        }) as VersionedList<ModelRequirement>,
        provides: (body.provides ?? {
          schemaVersion: 1,
          items: [],
        }) as VersionedList<ModelCapability>,
        providesInternally: (body.providesInternally ?? {
          schemaVersion: 1,
          items: [],
        }) as VersionedList<InternalProvision>,
        notes: body.notes,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get();

    recordActivity(db, {
      entityType: 'model',
      entityId: id,
      action: 'created',
      principal,
      summary: `Created model ${body.name}`,
    });

    return c.json({ model: redactItemModel(created!, canViewCosts(principal)) }, 201);
  });

  app.patch('/api/models/:id', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(itemModels)
      .where(eq(itemModels.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Model not found.');

    const body = await readValidatedJsonBody(c, PatchModelSchema);
    if (body.trackingMode && body.trackingMode !== existing.trackingMode) {
      const unitCount =
        db.orm
          .select({ c: count() })
          .from(assetUnits)
          .where(eq(assetUnits.modelId, existing.id))
          .get()?.c ?? 0;
      const bulkCount =
        db.orm
          .select({ c: count() })
          .from(bulkStock)
          .where(eq(bulkStock.modelId, existing.id))
          .get()?.c ?? 0;
      const kitCount =
        db.orm.select({ c: count() }).from(kitItems).where(eq(kitItems.modelId, existing.id)).get()
          ?.c ?? 0;
      const eventCount =
        db.orm
          .select({ c: count() })
          .from(eventItems)
          .where(eq(eventItems.modelId, existing.id))
          .get()?.c ?? 0;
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
        : existing.defaultReplacementCostCents;

    const nextSpecs = body.specs !== undefined ? normalizeSpecsInput(body.specs) : existing.specs;
    if (body.specs !== undefined) {
      assertValidModelSpecsForWrite(
        db,
        body.categoryId ?? existing.categoryId,
        nextSpecs,
        existing.specs,
      );
    }

    const updated = db.orm
      .update(itemModels)
      .set({
        name: body.name ?? existing.name,
        modelNumber: body.modelNumber !== undefined ? body.modelNumber : existing.modelNumber,
        manufacturerId:
          body.manufacturerId !== undefined ? body.manufacturerId : existing.manufacturerId,
        categoryId: body.categoryId ?? existing.categoryId,
        trackingMode: body.trackingMode ?? existing.trackingMode,
        isContainer: body.isContainer !== undefined ? body.isContainer : existing.isContainer,
        isPublic: body.isPublic !== undefined ? body.isPublic : existing.isPublic,
        defaultReplacementCostCents: nextCost,
        weightGrams: body.weightGrams !== undefined ? body.weightGrams : existing.weightGrams,
        imageAttachmentId:
          body.imageAttachmentId !== undefined
            ? body.imageAttachmentId
            : existing.imageAttachmentId,
        wssBuiltinSpeakerId:
          body.wssBuiltinSpeakerId !== undefined
            ? body.wssBuiltinSpeakerId
            : existing.wssBuiltinSpeakerId,
        specs: nextSpecs,
        ports: body.ports !== undefined ? (body.ports as VersionedList<ModelPort>) : existing.ports,
        requirements:
          body.requirements !== undefined
            ? (body.requirements as VersionedList<ModelRequirement>)
            : existing.requirements,
        provides:
          body.provides !== undefined
            ? (body.provides as VersionedList<ModelCapability>)
            : existing.provides,
        providesInternally:
          body.providesInternally !== undefined
            ? (body.providesInternally as VersionedList<InternalProvision>)
            : existing.providesInternally,
        enrichmentStatus: body.enrichmentStatus ?? existing.enrichmentStatus,
        archivedAt: body.archivedAt !== undefined ? body.archivedAt : existing.archivedAt,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        updatedAt: now,
      })
      .where(eq(itemModels.id, existing.id))
      .returning()
      .get();

    const costChanged = nextCost !== existing.defaultReplacementCostCents;
    recordActivity(db, {
      entityType: 'model',
      entityId: existing.id,
      action: 'updated',
      principal,
      summary: `Updated model ${existing.name}`,
      sensitiveDetails: costChanged
        ? {
            previousCostCents: existing.defaultReplacementCostCents,
            newCostCents: nextCost,
          }
        : null,
    });

    return c.json({ model: redactItemModel(updated!, canViewCosts(principal)) }, 200);
  });

  app.delete('/api/models/:id', (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(itemModels)
      .where(eq(itemModels.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Model not found.');

    const { blockingCount, cleanablePoolIds } = partitionBulkPoolsForModelDelete(db, existing.id);

    const refs =
      (db.orm
        .select({ c: count() })
        .from(assetUnits)
        .where(eq(assetUnits.modelId, existing.id))
        .get()?.c ?? 0) +
      blockingCount +
      (db.orm
        .select({ c: count() })
        .from(eventItems)
        .where(eq(eventItems.modelId, existing.id))
        .get()?.c ?? 0) +
      (db.orm.select({ c: count() }).from(kitItems).where(eq(kitItems.modelId, existing.id)).get()
        ?.c ?? 0) +
      (db.orm
        .select({ c: count() })
        .from(eventPatchDevices)
        .where(eq(eventPatchDevices.modelId, existing.id))
        .get()?.c ?? 0) +
      (db.orm
        .select({ c: count() })
        .from(eventInputPatches)
        .where(
          or(
            eq(eventInputPatches.gearModelId, existing.id),
            eq(eventInputPatches.cableModelId, existing.id),
          ),
        )
        .get()?.c ?? 0) +
      (db.orm
        .select({ c: count() })
        .from(eventOutputPatches)
        .where(
          or(
            eq(eventOutputPatches.destinationModelId, existing.id),
            eq(eventOutputPatches.cableModelId, existing.id),
          ),
        )
        .get()?.c ?? 0);

    if (refs > 0) {
      const now = new Date().toISOString();
      const archived = db.orm
        .update(itemModels)
        .set({ archivedAt: now, updatedAt: now })
        .where(eq(itemModels.id, existing.id))
        .returning()
        .get();
      recordActivity(db, {
        entityType: 'model',
        entityId: existing.id,
        action: 'archived',
        principal,
        summary: `Archived model ${existing.name}`,
      });
      return c.json(
        { archived: true, model: redactItemModel(archived!, canViewCosts(principal)) },
        200,
      );
    }

    db.orm.transaction((tx) => {
      if (cleanablePoolIds.length > 0) {
        tx.delete(bulkStock).where(inArray(bulkStock.id, cleanablePoolIds)).run();
      }
      tx.update(itemModels)
        .set({ imageAttachmentId: null })
        .where(eq(itemModels.id, existing.id))
        .run();
      tx.delete(attachments)
        .where(and(eq(attachments.entityType, 'model'), eq(attachments.entityId, existing.id)))
        .run();
      tx.delete(itemModels).where(eq(itemModels.id, existing.id)).run();
    });
    return c.body(null, 204);
  });

  registerUnitRoutes(app);
}
