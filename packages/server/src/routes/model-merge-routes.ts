// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Transactional Model Merge (`GET /api/models/:id/merge-preview`,
 * `POST /api/models/:id/merge`) and Targeted Bulk Edit routes
 * (`POST /api/units/bulk-edit`, `POST /api/models/bulk-edit`).
 */

import type { ModelSpecs } from '@stagemanifest/core';
import { and, eq, or } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  assetUnits,
  attachments,
  bulkStock,
  enrichmentProposalAttachments,
  enrichmentProposals,
  eventContainerOverrides,
  eventInputPatches,
  eventItems,
  eventOutputPatches,
  eventPatchDevices,
  eventStagePlots,
  itemModels,
  kitItems,
} from '../db/schema.js';
import { recordActivity, requireAuth } from '../http/auth-context.js';
import { HttpError, type AppHono } from '../http/router.js';
import { MergeModelSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { registerBulkEditRoutes } from './bulk-edit-routes.js';

type ModelRow = typeof itemModels.$inferSelect;

interface BlankFieldPreview {
  readonly field: string;
  readonly label: string;
  readonly valuePreview: string;
}

function isBlankValue(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') return v.trim().length === 0;
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function previewVal(v: unknown): string {
  if (typeof v === 'string') return v.length > 60 ? `${v.slice(0, 57)}…` : v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.join(', ');
  return JSON.stringify(v);
}

function computeBlankFieldsToFill(source: ModelRow, target: ModelRow): BlankFieldPreview[] {
  const result: BlankFieldPreview[] = [];
  if (target.weightGrams === null && source.weightGrams !== null) {
    result.push({
      field: 'weightGrams',
      label: 'Weight (g)',
      valuePreview: `${source.weightGrams} g`,
    });
  }
  if (target.defaultReplacementCostCents === null && source.defaultReplacementCostCents !== null) {
    result.push({
      field: 'defaultReplacementCostCents',
      label: 'Replacement Cost',
      valuePreview: `$${(source.defaultReplacementCostCents / 100).toFixed(2)}`,
    });
  }
  if (isBlankValue(target.notes) && !isBlankValue(source.notes)) {
    result.push({ field: 'notes', label: 'Notes', valuePreview: previewVal(source.notes) });
  }
  const srcSpecs = (source.specs ?? { schemaVersion: 1, custom: {} }) as unknown as Record<
    string,
    unknown
  >;
  const tgtSpecs = (target.specs ?? { schemaVersion: 1, custom: {} }) as unknown as Record<
    string,
    unknown
  >;
  for (const [k, v] of Object.entries(srcSpecs)) {
    if (k === 'schemaVersion' || k === 'custom') continue;
    if (isBlankValue(tgtSpecs[k]) && !isBlankValue(v)) {
      result.push({ field: `specs.${k}`, label: `Spec: ${k}`, valuePreview: previewVal(v) });
    }
  }
  const srcCustom = (srcSpecs.custom ?? {}) as Record<string, unknown>;
  const tgtCustom = (tgtSpecs.custom ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(srcCustom)) {
    if (isBlankValue(tgtCustom[k]) && !isBlankValue(v)) {
      result.push({
        field: `specs.custom.${k}`,
        label: `Custom Spec (${k})`,
        valuePreview: previewVal(v),
      });
    }
  }
  return result;
}

function mergeBlankFieldsOntoTarget(
  source: ModelRow,
  target: ModelRow,
): {
  weightGrams: number | null;
  defaultReplacementCostCents: number | null;
  notes: string;
  specs: ModelSpecs;
} {
  const srcSpecs = (source.specs ?? { schemaVersion: 1, custom: {} }) as unknown as Record<
    string,
    unknown
  >;
  const tgtSpecs = {
    ...((target.specs ?? { schemaVersion: 1, custom: {} }) as unknown as Record<string, unknown>),
  };
  const tgtCustom = { ...((tgtSpecs.custom ?? {}) as Record<string, unknown>) };
  const srcCustom = (srcSpecs.custom ?? {}) as Record<string, unknown>;

  for (const [k, v] of Object.entries(srcSpecs)) {
    if (k === 'schemaVersion' || k === 'custom') continue;
    if (isBlankValue(tgtSpecs[k]) && !isBlankValue(v)) tgtSpecs[k] = v;
  }
  for (const [k, v] of Object.entries(srcCustom)) {
    if (isBlankValue(tgtCustom[k]) && !isBlankValue(v)) tgtCustom[k] = v;
  }
  tgtSpecs.schemaVersion = 1;
  tgtSpecs.custom = tgtCustom;

  return {
    weightGrams: target.weightGrams ?? source.weightGrams,
    defaultReplacementCostCents:
      target.defaultReplacementCostCents ?? source.defaultReplacementCostCents,
    notes: isBlankValue(target.notes) ? source.notes : target.notes,
    specs: tgtSpecs as unknown as ModelSpecs,
  };
}

function loadMergePair(
  db: DatabaseAdapter,
  sourceId: string,
  targetId: string,
): { source: ModelRow; target: ModelRow } {
  if (sourceId === targetId) {
    throw new HttpError(400, 'invalid_merge', 'Cannot merge a model into itself.');
  }
  const source = db.orm.select().from(itemModels).where(eq(itemModels.id, sourceId)).get();
  if (!source) throw new HttpError(404, 'not_found', 'Source model not found.');
  const target = db.orm.select().from(itemModels).where(eq(itemModels.id, targetId)).get();
  if (!target) throw new HttpError(404, 'not_found', 'Target model not found.');

  const srcSerialized = source.trackingMode === 'serialized';
  const tgtSerialized = target.trackingMode === 'serialized';
  if (srcSerialized !== tgtSerialized) {
    throw new HttpError(
      400,
      'incompatible_tracking_mode',
      `Cannot merge a ${source.trackingMode} model into a ${target.trackingMode} model. Both models must be serialized or both bulk/consumable.`,
    );
  }
  return { source, target };
}

function computeMergeImpact(db: DatabaseAdapter, source: ModelRow, target: ModelRow) {
  const sourceId = source.id;
  const targetId = target.id;
  const unitRows = db.orm
    .select({ id: assetUnits.id })
    .from(assetUnits)
    .where(eq(assetUnits.modelId, sourceId))
    .all();
  const srcPools = db.orm.select().from(bulkStock).where(eq(bulkStock.modelId, sourceId)).all();
  const tgtPools = db.orm.select().from(bulkStock).where(eq(bulkStock.modelId, targetId)).all();
  const tgtPoolSlots = new Set(
    tgtPools.map((p) => `${p.locationId ?? ''}::${p.containerUnitId ?? ''}`),
  );
  const coLocatedBulkPools = srcPools.filter((p) =>
    tgtPoolSlots.has(`${p.locationId ?? ''}::${p.containerUnitId ?? ''}`),
  ).length;

  const kitItemCount = db.orm
    .select({ id: kitItems.id })
    .from(kitItems)
    .where(eq(kitItems.modelId, sourceId))
    .all().length;
  const eventItemCount = db.orm
    .select({ id: eventItems.id })
    .from(eventItems)
    .where(eq(eventItems.modelId, sourceId))
    .all().length;
  const patchDeviceCount = db.orm
    .select({ id: eventPatchDevices.id })
    .from(eventPatchDevices)
    .where(eq(eventPatchDevices.modelId, sourceId))
    .all().length;
  const inputPatchCount = db.orm
    .select({ id: eventInputPatches.id })
    .from(eventInputPatches)
    .where(
      or(eq(eventInputPatches.gearModelId, sourceId), eq(eventInputPatches.cableModelId, sourceId)),
    )
    .all().length;
  const outputPatchCount = db.orm
    .select({ id: eventOutputPatches.id })
    .from(eventOutputPatches)
    .where(
      or(
        eq(eventOutputPatches.destinationModelId, sourceId),
        eq(eventOutputPatches.cableModelId, sourceId),
      ),
    )
    .all().length;
  const attachmentCount = db.orm
    .select({ id: attachments.id })
    .from(attachments)
    .where(and(eq(attachments.entityType, 'model'), eq(attachments.entityId, sourceId)))
    .all().length;
  const proposalCount = db.orm
    .select({ id: enrichmentProposals.id })
    .from(enrichmentProposals)
    .where(eq(enrichmentProposals.modelId, sourceId))
    .all().length;

  let stagePlotRefs = 0;
  for (const plot of db.orm.select().from(eventStagePlots).all()) {
    for (const node of plot.nodes.items) {
      if (node.modelId === sourceId) stagePlotRefs += 1;
    }
    for (const run of plot.cableRuns.items) {
      if (run.cableModelId === sourceId) stagePlotRefs += 1;
    }
  }

  return {
    sourceModel: { id: source.id, name: source.name, trackingMode: source.trackingMode },
    targetModel: { id: target.id, name: target.name, trackingMode: target.trackingMode },
    counts: {
      assetUnits: unitRows.length,
      bulkStockPools: srcPools.length,
      coLocatedBulkPools,
      kitItems: kitItemCount,
      eventItems: eventItemCount,
      patchDevices: patchDeviceCount,
      inputPatches: inputPatchCount,
      outputPatches: outputPatchCount,
      attachments: attachmentCount,
      enrichmentProposals: proposalCount,
      stagePlotRefs,
    },
    blankFieldsToFill: computeBlankFieldsToFill(source, target),
  };
}

/** Registers Model Merge and Bulk Edit REST routes on `app`. */
export function registerModelMergeRoutes(app: AppHono): void {
  app.get('/api/models/:id/merge-preview', (c) => {
    requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const sourceId = c.req.param('id');
    const targetId = c.req.query('targetId') ?? '';
    if (!targetId) throw new HttpError(400, 'missing_target', 'Query parameter targetId required.');
    const { source, target } = loadMergePair(db, sourceId, targetId);
    return c.json({ preview: computeMergeImpact(db, source, target) }, 200);
  });

  app.post('/api/models/:id/merge', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const sourceId = c.req.param('id');
    const body = await readValidatedJsonBody(c, MergeModelSchema);
    const { source, target } = loadMergePair(db, sourceId, body.targetModelId);
    const targetId = target.id;
    const now = new Date().toISOString();

    const preview = computeMergeImpact(db, source, target);

    const updatedTarget = db.transaction(() => {
      if (body.fillBlankSpecs) {
        const merged = mergeBlankFieldsOntoTarget(source, target);
        db.orm
          .update(itemModels)
          .set({
            weightGrams: merged.weightGrams,
            defaultReplacementCostCents: merged.defaultReplacementCostCents,
            notes: merged.notes,
            specs: merged.specs,
            updatedAt: now,
          })
          .where(eq(itemModels.id, targetId))
          .run();
      }

      db.orm
        .update(assetUnits)
        .set({ modelId: targetId, updatedAt: now })
        .where(eq(assetUnits.modelId, sourceId))
        .run();

      const srcPools = db.orm.select().from(bulkStock).where(eq(bulkStock.modelId, sourceId)).all();
      const tgtPools = db.orm.select().from(bulkStock).where(eq(bulkStock.modelId, targetId)).all();
      const tgtBySlot = new Map(
        tgtPools.map((p) => [`${p.locationId ?? ''}::${p.containerUnitId ?? ''}`, p]),
      );
      for (const sp of srcPools) {
        const slot = `${sp.locationId ?? ''}::${sp.containerUnitId ?? ''}`;
        const existing = tgtBySlot.get(slot);
        if (existing) {
          db.orm
            .update(bulkStock)
            .set({ quantity: existing.quantity + sp.quantity, updatedAt: now })
            .where(eq(bulkStock.id, existing.id))
            .run();
          db.orm
            .update(eventItems)
            .set({ sourceBulkStockId: existing.id })
            .where(eq(eventItems.sourceBulkStockId, sp.id))
            .run();
          db.orm
            .update(eventContainerOverrides)
            .set({ targetBulkStockId: existing.id })
            .where(eq(eventContainerOverrides.targetBulkStockId, sp.id))
            .run();
          db.orm.delete(bulkStock).where(eq(bulkStock.id, sp.id)).run();
        } else {
          db.orm
            .update(bulkStock)
            .set({ modelId: targetId, updatedAt: now })
            .where(eq(bulkStock.id, sp.id))
            .run();
        }
      }

      db.orm
        .update(kitItems)
        .set({ modelId: targetId })
        .where(eq(kitItems.modelId, sourceId))
        .run();
      db.orm
        .update(eventItems)
        .set({ modelId: targetId })
        .where(eq(eventItems.modelId, sourceId))
        .run();
      db.orm
        .update(eventPatchDevices)
        .set({ modelId: targetId })
        .where(eq(eventPatchDevices.modelId, sourceId))
        .run();
      db.orm
        .update(eventInputPatches)
        .set({ gearModelId: targetId })
        .where(eq(eventInputPatches.gearModelId, sourceId))
        .run();
      db.orm
        .update(eventInputPatches)
        .set({ cableModelId: targetId })
        .where(eq(eventInputPatches.cableModelId, sourceId))
        .run();
      db.orm
        .update(eventOutputPatches)
        .set({ destinationModelId: targetId })
        .where(eq(eventOutputPatches.destinationModelId, sourceId))
        .run();
      db.orm
        .update(eventOutputPatches)
        .set({ cableModelId: targetId })
        .where(eq(eventOutputPatches.cableModelId, sourceId))
        .run();
      db.orm
        .update(attachments)
        .set({ entityId: targetId })
        .where(and(eq(attachments.entityType, 'model'), eq(attachments.entityId, sourceId)))
        .run();

      const targetHasPending = db.orm
        .select({ id: enrichmentProposals.id })
        .from(enrichmentProposals)
        .where(
          and(eq(enrichmentProposals.modelId, targetId), eq(enrichmentProposals.status, 'pending')),
        )
        .get();
      if (targetHasPending) {
        db.orm
          .update(enrichmentProposals)
          .set({ status: 'superseded', reviewedAt: now })
          .where(
            and(
              eq(enrichmentProposals.modelId, sourceId),
              eq(enrichmentProposals.status, 'pending'),
            ),
          )
          .run();
      }
      db.orm
        .update(enrichmentProposals)
        .set({ modelId: targetId })
        .where(eq(enrichmentProposals.modelId, sourceId))
        .run();
      db.orm
        .update(enrichmentProposalAttachments)
        .set({ modelId: targetId })
        .where(eq(enrichmentProposalAttachments.modelId, sourceId))
        .run();

      for (const plot of db.orm.select().from(eventStagePlots).all()) {
        let changed = false;
        const nextNodes = plot.nodes.items.map((node) => {
          if (node.modelId !== sourceId) return node;
          changed = true;
          return { ...node, modelId: targetId };
        });
        const nextRuns = plot.cableRuns.items.map((run) => {
          if (run.cableModelId !== sourceId) return run;
          changed = true;
          return { ...run, cableModelId: targetId };
        });
        if (changed) {
          db.orm
            .update(eventStagePlots)
            .set({
              nodes: { ...plot.nodes, items: nextNodes },
              cableRuns: { ...plot.cableRuns, items: nextRuns },
              updatedAt: now,
            })
            .where(eq(eventStagePlots.id, plot.id))
            .run();
        }
      }

      recordActivity(db, {
        entityType: 'model',
        entityId: targetId,
        action: 'model_merged',
        principal,
        summary: `Merged model "${source.name}" into "${target.name}"`,
        details: {
          sourceModelId: source.id,
          sourceModelName: source.name,
          fillBlankSpecs: Boolean(body.fillBlankSpecs),
          counts: preview.counts,
        },
        nowIso: now,
      });

      db.orm.delete(itemModels).where(eq(itemModels.id, sourceId)).run();
      return db.orm.select().from(itemModels).where(eq(itemModels.id, targetId)).get()!;
    });

    return c.json({ targetModel: updatedTarget, summary: preview.counts }, 200);
  });

  registerBulkEditRoutes(app);
}
