// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Batch AI Enrichment submission (`POST /api/enrichment-proposals/batch`) and
 * batch admin review (`POST /api/enrichment-proposals/batch-review`) routes
 * spanning both model-level and unit-level proposals.
 */

import {
  applyApprovedEnrichment,
  applyApprovedUnitEnrichment,
  computeEnrichmentDiff,
  computeUnitEnrichmentDiff,
  createId,
  type InternalProvision,
  type ModelCapability,
  type ModelPort,
  type ModelRequirement,
  type ModelSpecs,
  type VersionedList,
} from '@stagemanifest/core';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  assetUnits,
  enrichmentProposalAttachments,
  enrichmentProposals,
  itemModels,
  unitEnrichmentProposalAttachments,
  unitEnrichmentProposals,
} from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { normalizeEnrichmentProposal } from '../http/mappers.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import {
  assertAssetTagAvailable,
  assertValidProposedParent,
} from '../services/settings-queries.js';
import {
  BatchEnrichmentProposalsSchema,
  BatchReviewEnrichmentSchema,
} from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';
import {
  applyApprovedReclassificationsInTx,
  validateProposedReclassifications,
} from '../storage/attachment-reclassify.js';
import {
  cleanupUnreferencedBlobs,
  promoteStagedProposalAttachment,
  promoteStagedUnitProposalAttachment,
} from '../storage/attachments.js';
import {
  normalizeProposedSpecOverrides,
  resolveOrCreateSupplierOnApprove,
  resolveProposedSupplierOnSubmit,
} from '../services/unit-enrichment-queries.js';

function normSpecs(raw: unknown): ModelSpecs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { schemaVersion: 1, custom: {} };
  }
  const obj = raw as Record<string, unknown>;
  const custom =
    obj.custom && typeof obj.custom === 'object' && !Array.isArray(obj.custom)
      ? (obj.custom as Record<string, unknown>)
      : {};
  return { ...obj, schemaVersion: 1, custom } as ModelSpecs;
}

function normList<T>(raw: unknown): VersionedList<T> {
  if (Array.isArray(raw)) return { schemaVersion: 1, items: raw as T[] };
  if (raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)) {
    return { schemaVersion: 1, items: (raw as { items: T[] }).items };
  }
  return { schemaVersion: 1, items: [] };
}

/** Registers batch submit and batch review AI enrichment endpoints on `app`. */
export function registerBatchEnrichmentRoutes(app: AppHono): void {
  const canReview = requireAuthMiddleware('catalog:enrich_review');

  app.post('/api/enrichment-proposals/batch', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, BatchEnrichmentProposalsSchema);
    const total = body.modelProposals.length + body.unitProposals.length;
    if (total === 0) {
      throw new HttpError(400, 'empty_batch', 'Provide at least one model or unit proposal.');
    }
    if (total > 50) {
      throw new HttpError(400, 'batch_too_large', 'Batch limit is 50 proposals per request.');
    }

    const now = new Date().toISOString();
    const modelResults: Array<{
      readonly modelId: string;
      readonly proposalId: string | null;
      readonly error?: string;
    }> = [];
    const unitResults: Array<{
      readonly unitId: string;
      readonly proposalId: string | null;
      readonly error?: string;
    }> = [];

    db.transaction(() => {
      for (const mp of body.modelProposals) {
        const model = db.orm.select().from(itemModels).where(eq(itemModels.id, mp.modelId)).get();
        if (!model) {
          modelResults.push({ modelId: mp.modelId, proposalId: null, error: 'Model not found.' });
          continue;
        }
        db.orm
          .update(enrichmentProposals)
          .set({ status: 'superseded', reviewedAt: now })
          .where(
            and(
              eq(enrichmentProposals.modelId, model.id),
              eq(enrichmentProposals.status, 'pending'),
            ),
          )
          .run();
        const validatedReclassifications =
          mp.proposedAttachmentReclassifications &&
          mp.proposedAttachmentReclassifications.length > 0
            ? validateProposedReclassifications(
                db.orm,
                c.get('config').uploadsDir,
                model.id,
                mp.proposedAttachmentReclassifications,
              )
            : null;
        const id = createId();
        db.orm
          .insert(enrichmentProposals)
          .values({
            id,
            modelId: model.id,
            baseUpdatedAt: model.updatedAt,
            proposedName: mp.proposedName ?? null,
            proposedModelNumber: mp.proposedModelNumber ?? null,
            proposedManufacturerId: mp.proposedManufacturerId ?? null,
            proposedCategoryId: mp.proposedCategoryId ?? null,
            proposedSpecs: mp.proposedSpecs !== undefined ? normSpecs(mp.proposedSpecs) : null,
            proposedPorts:
              mp.proposedPorts !== undefined ? normList<ModelPort>(mp.proposedPorts) : null,
            proposedRequirements:
              mp.proposedRequirements !== undefined
                ? normList<ModelRequirement>(mp.proposedRequirements)
                : null,
            proposedProvides:
              mp.proposedProvides !== undefined
                ? normList<ModelCapability>(mp.proposedProvides)
                : null,
            proposedProvidesInternally:
              mp.proposedProvidesInternally !== undefined
                ? normList<InternalProvision>(mp.proposedProvidesInternally)
                : null,
            proposedWeightGrams: mp.proposedWeightGrams ?? null,
            proposedNotes: mp.proposedNotes ?? null,
            proposedAttachmentReclassifications:
              validatedReclassifications && validatedReclassifications.length > 0
                ? validatedReclassifications
                : null,
            sourceSummary: mp.sourceSummary,
            createdByTokenId: principal.tokenId,
            status: 'pending',
            createdAt: now,
            reviewedAt: null,
          })
          .run();
        modelResults.push({ modelId: model.id, proposalId: id });
      }

      const claimedBatchTags = new Set<string>();
      for (const up of body.unitProposals) {
        const unit = db.orm.select().from(assetUnits).where(eq(assetUnits.id, up.unitId)).get();
        if (!unit) {
          unitResults.push({ unitId: up.unitId, proposalId: null, error: 'Unit not found.' });
          continue;
        }
        const proposedAssetTag = up.proposedAssetTag?.trim() || null;
        if (proposedAssetTag) {
          if (claimedBatchTags.has(proposedAssetTag)) {
            throw new HttpError(
              409,
              'duplicate_asset_tag',
              `Duplicate proposedAssetTag "${proposedAssetTag}" within batch.`,
            );
          }
          assertAssetTagAvailable(db.orm, proposedAssetTag, unit.id);
          claimedBatchTags.add(proposedAssetTag);
        }
        const proposedParentUnitId =
          up.proposedParentUnitId === undefined ? null : up.proposedParentUnitId;
        if (proposedParentUnitId) {
          assertValidProposedParent(db.orm, unit.id, proposedParentUnitId);
        }
        db.orm
          .update(unitEnrichmentProposals)
          .set({ status: 'superseded', reviewedAt: now })
          .where(
            and(
              eq(unitEnrichmentProposals.unitId, unit.id),
              eq(unitEnrichmentProposals.status, 'pending'),
            ),
          )
          .run();
        const resolvedSup = resolveProposedSupplierOnSubmit(
          db.orm,
          up.proposedSupplierId,
          up.proposedSupplierName,
        );
        const id = createId();
        db.orm
          .insert(unitEnrichmentProposals)
          .values({
            id,
            unitId: unit.id,
            baseUpdatedAt: unit.updatedAt,
            proposedSpecOverrides:
              up.proposedSpecOverrides !== undefined
                ? normalizeProposedSpecOverrides(up.proposedSpecOverrides)
                : null,
            proposedAssetTag,
            proposedSerialNumber: up.proposedSerialNumber ?? null,
            proposedWeightGramsOverride: up.proposedWeightGramsOverride ?? null,
            proposedNotes: up.proposedNotes ?? null,
            proposedPurchaseDate: up.proposedPurchaseDate ?? null,
            proposedPurchaseCostCents: up.proposedPurchaseCostCents ?? null,
            proposedSupplierId: resolvedSup.supplierId,
            proposedSupplierName: resolvedSup.supplierName,
            proposedOrderNumber: up.proposedOrderNumber ?? null,
            proposedWarrantyMonths: up.proposedWarrantyMonths ?? null,
            proposedParentUnitId,
            proposedMountKind: up.proposedMountKind ?? null,
            sourceSummary: up.sourceSummary,
            createdByTokenId: principal.tokenId,
            status: 'pending',
            createdAt: now,
            reviewedAt: null,
          })
          .run();
        unitResults.push({ unitId: unit.id, proposalId: id });
      }
    });

    return c.json({ modelResults, unitResults }, 201);
  });

  app.post('/api/enrichment-proposals/batch-review', canReview, async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const config = c.get('config');
    const body = await readValidatedJsonBody(c, BatchReviewEnrichmentSchema);
    if (body.modelProposalIds.length === 0 && body.unitProposalIds.length === 0) {
      throw new HttpError(400, 'empty_batch', 'Select at least one proposal to review.');
    }

    const now = new Date().toISOString();
    let approvedCount = 0;
    let rejectedCount = 0;
    const skippedStaleIds: string[] = [];
    const cleanupShas: string[] = [];

    db.transaction(() => {
      if (body.modelProposalIds.length > 0) {
        const mRows = db.orm
          .select()
          .from(enrichmentProposals)
          .where(
            and(
              inArray(enrichmentProposals.id, body.modelProposalIds),
              eq(enrichmentProposals.status, 'pending'),
            ),
          )
          .all();
        for (const raw of mRows) {
          if (body.action === 'reject') {
            const staged = db.orm
              .select({ sha256: enrichmentProposalAttachments.sha256 })
              .from(enrichmentProposalAttachments)
              .where(eq(enrichmentProposalAttachments.proposalId, raw.id))
              .all();
            cleanupShas.push(...staged.map((s) => s.sha256));
            db.orm
              .delete(enrichmentProposalAttachments)
              .where(eq(enrichmentProposalAttachments.proposalId, raw.id))
              .run();
            db.orm
              .update(enrichmentProposals)
              .set({ status: 'rejected', reviewedAt: now })
              .where(eq(enrichmentProposals.id, raw.id))
              .run();
            rejectedCount += 1;
            continue;
          }

          const proposal = normalizeEnrichmentProposal(raw);
          const model = db.orm
            .select()
            .from(itemModels)
            .where(eq(itemModels.id, proposal.modelId))
            .get();
          if (!model) continue;
          const diff = computeEnrichmentDiff(model, proposal);
          if (diff.isStale) {
            skippedStaleIds.push(proposal.id);
            continue;
          }
          const selectedFields =
            body.selectedFieldsByProposalId?.[proposal.id] ??
            diff.changes.map((ch) => ch.fieldPath);
          const staged = db.orm
            .select()
            .from(enrichmentProposalAttachments)
            .where(eq(enrichmentProposalAttachments.proposalId, proposal.id))
            .orderBy(asc(enrichmentProposalAttachments.createdAt))
            .all();
          const approvedAttIds = new Set(
            body.selectedAttachmentIdsByProposalId?.[proposal.id] ?? staged.map((s) => s.id),
          );
          const reclassList = proposal.proposedAttachmentReclassifications ?? [];
          const approvedReclassIds = new Set(
            body.selectedReclassificationIdsByProposalId?.[proposal.id] ??
              reclassList.map((r) => r.attachmentId),
          );
          if (
            selectedFields.length === 0 &&
            approvedAttIds.size === 0 &&
            approvedReclassIds.size === 0
          ) {
            continue;
          }
          const updated = applyApprovedEnrichment(model, proposal, selectedFields, now);
          db.orm
            .update(itemModels)
            .set({
              name: updated.name,
              modelNumber: updated.modelNumber,
              manufacturerId: updated.manufacturerId,
              categoryId: updated.categoryId,
              specs: updated.specs,
              ports: updated.ports,
              requirements: updated.requirements,
              provides: updated.provides,
              providesInternally: updated.providesInternally,
              weightGrams: updated.weightGrams,
              notes: updated.notes,
              enrichmentStatus: 'verified',
              updatedAt: now,
            })
            .where(eq(itemModels.id, model.id))
            .run();
          for (const s of staged) {
            if (approvedAttIds.has(s.id)) promoteStagedProposalAttachment(db.orm, s, now);
            else {
              cleanupShas.push(s.sha256);
              db.orm
                .delete(enrichmentProposalAttachments)
                .where(eq(enrichmentProposalAttachments.id, s.id))
                .run();
            }
          }
          applyApprovedReclassificationsInTx(
            db.orm,
            config.uploadsDir,
            reclassList,
            approvedReclassIds,
          );
          db.orm
            .update(enrichmentProposals)
            .set({ status: 'approved', reviewedAt: now })
            .where(eq(enrichmentProposals.id, proposal.id))
            .run();
          recordActivity(db, {
            entityType: 'model',
            entityId: model.id,
            action: 'enrichment_approved',
            principal,
            summary: `Batch-approved model enrichment proposal`,
            details: { proposalId: proposal.id },
            nowIso: now,
          });
          approvedCount += 1;
        }
      }

      if (body.unitProposalIds.length > 0) {
        const uRows = db.orm
          .select()
          .from(unitEnrichmentProposals)
          .where(
            and(
              inArray(unitEnrichmentProposals.id, body.unitProposalIds),
              eq(unitEnrichmentProposals.status, 'pending'),
            ),
          )
          .all();
        for (const raw of uRows) {
          if (body.action === 'reject') {
            const staged = db.orm
              .select({ sha256: unitEnrichmentProposalAttachments.sha256 })
              .from(unitEnrichmentProposalAttachments)
              .where(eq(unitEnrichmentProposalAttachments.proposalId, raw.id))
              .all();
            cleanupShas.push(...staged.map((s) => s.sha256));
            db.orm
              .delete(unitEnrichmentProposalAttachments)
              .where(eq(unitEnrichmentProposalAttachments.proposalId, raw.id))
              .run();
            db.orm
              .update(unitEnrichmentProposals)
              .set({ status: 'rejected', reviewedAt: now })
              .where(eq(unitEnrichmentProposals.id, raw.id))
              .run();
            rejectedCount += 1;
            continue;
          }

          const unit = db.orm.select().from(assetUnits).where(eq(assetUnits.id, raw.unitId)).get();
          if (!unit) continue;
          const proposal = {
            ...raw,
            proposedSpecOverrides: raw.proposedSpecOverrides
              ? normalizeProposedSpecOverrides(raw.proposedSpecOverrides)
              : null,
          };
          const diff = computeUnitEnrichmentDiff(unit, proposal);
          if (diff.isStale) {
            skippedStaleIds.push(proposal.id);
            continue;
          }
          const selectedUnitFields = new Set(
            body.selectedFieldsByProposalId?.[proposal.id] ??
              diff.changes.map((ch) => ch.fieldPath),
          );
          const staged = db.orm
            .select()
            .from(unitEnrichmentProposalAttachments)
            .where(eq(unitEnrichmentProposalAttachments.proposalId, proposal.id))
            .orderBy(asc(unitEnrichmentProposalAttachments.createdAt))
            .all();
          const approvedUnitAttIds = new Set(
            body.selectedAttachmentIdsByProposalId?.[proposal.id] ?? staged.map((s) => s.id),
          );
          if (selectedUnitFields.size === 0 && approvedUnitAttIds.size === 0) continue;
          const resolvedSupId = resolveOrCreateSupplierOnApprove(
            db.orm,
            proposal,
            selectedUnitFields,
            now,
          );
          const updated = applyApprovedUnitEnrichment(
            unit,
            proposal,
            selectedUnitFields,
            now,
            resolvedSupId,
          );
          if (updated.assetTag !== unit.assetTag) {
            assertAssetTagAvailable(db.orm, updated.assetTag, unit.id);
          }
          if (updated.parentUnitId && updated.parentUnitId !== unit.parentUnitId) {
            assertValidProposedParent(db.orm, unit.id, updated.parentUnitId);
          }
          db.orm
            .update(assetUnits)
            .set({
              assetTag: updated.assetTag,
              serial: updated.serial,
              weightGramsOverride: updated.weightGramsOverride,
              notes: updated.notes,
              purchaseDate: updated.purchaseDate,
              purchaseCostCents: updated.purchaseCostCents,
              supplierId: updated.supplierId,
              orderNumber: updated.orderNumber,
              warrantyMonths: updated.warrantyMonths,
              parentUnitId: updated.parentUnitId,
              mountKind: updated.mountKind,
              homeLocationId: updated.homeLocationId,
              specOverrides: updated.specOverrides,
              updatedAt: now,
            })
            .where(eq(assetUnits.id, unit.id))
            .run();
          for (const s of staged) {
            if (approvedUnitAttIds.has(s.id)) promoteStagedUnitProposalAttachment(db.orm, s, now);
            else {
              cleanupShas.push(s.sha256);
              db.orm
                .delete(unitEnrichmentProposalAttachments)
                .where(eq(unitEnrichmentProposalAttachments.id, s.id))
                .run();
            }
          }
          db.orm
            .update(unitEnrichmentProposals)
            .set({ status: 'approved', reviewedAt: now })
            .where(eq(unitEnrichmentProposals.id, proposal.id))
            .run();
          recordActivity(db, {
            entityType: 'unit',
            entityId: unit.id,
            action: 'unit_enrichment_approved',
            principal,
            summary: `Batch-approved unit enrichment proposal`,
            details: { proposalId: proposal.id },
            nowIso: now,
          });
          approvedCount += 1;
        }
      }
    });

    if (cleanupShas.length > 0) cleanupUnreferencedBlobs(db, config.uploadsDir, cleanupShas);
    return c.json({ approvedCount, rejectedCount, skippedStaleIds }, 200);
  });
}
