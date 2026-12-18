// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * AI enrichment proposal queue (with 3-way stale check and per-key `specs_json`
 * merge), RF/Wireless overview, and Insurance & Valuation dashboard routes.
 */

import {
  applyApprovedEnrichment,
  buildRfOverview,
  computeEnrichmentDiff,
  computeEventValuation,
  computeInventoryValuation,
  computeRfOverlaps,
  createId,
  validateModelSpecsForWrite,
  type Attachment,
  type InternalProvision,
  type ModelCapability,
  type ModelPort,
  type ModelRequirement,
  type ModelSpecs,
  type ProposalStatus,
  type StagedProposalAttachment,
  type VersionedList,
} from '@stagemanifest/core';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import {
  categories,
  enrichmentProposalAttachments,
  enrichmentProposals,
  eventContainerOverrides,
  eventItems,
  events,
  eventUnitAssignments,
  itemModels,
  standTypes,
  wirelessFamilies,
} from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { loadCatalogGraph, normalizeEnrichmentProposal } from '../http/mappers.js';
import { HttpError, type AppHono } from '../http/router.js';
import { ApproveProposalSchema, CreateProposalSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';
import {
  applyApprovedReclassificationsInTx,
  hydrateProposedReclassifications,
  validateProposedReclassifications,
} from '../storage/attachment-reclassify.js';
import {
  cleanupUnreferencedBlobs,
  promoteStagedProposalAttachment,
} from '../storage/attachments.js';
import { registerBatchEnrichmentRoutes } from './batch-enrichment-routes.js';
import { registerEnrichmentAttachmentRoutes } from './enrichment-attachment-routes.js';
import { registerEnrichmentCountRoutes } from './enrichment-count-routes.js';
import { registerUnitEnrichmentRoutes } from './unit-enrichment-routes.js';

function normalizeProposedSpecs(raw: unknown): ModelSpecs {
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

function normalizeProposedList<T>(raw: unknown): VersionedList<T> {
  if (Array.isArray(raw)) {
    return { schemaVersion: 1, items: raw as T[] };
  }
  if (raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)) {
    return { schemaVersion: 1, items: (raw as { items: T[] }).items };
  }
  return { schemaVersion: 1, items: [] };
}

/** Registers enrichment proposal, RF overview, and valuation routes on `app`. */
export function registerEnrichmentAndDashboardRoutes(app: AppHono): void {
  const canReview = requireAuthMiddleware('catalog:enrich_review');

  // Enrichment Proposals
  app.get('/api/enrichment/proposals', canReview, (c) => {
    const db = c.get('db');
    const status = c.req.query('status') ?? 'pending';
    const rows =
      status === 'all'
        ? db.orm
            .select()
            .from(enrichmentProposals)
            .orderBy(desc(enrichmentProposals.createdAt))
            .all()
        : db.orm
            .select()
            .from(enrichmentProposals)
            .where(eq(enrichmentProposals.status, status as ProposalStatus))
            .orderBy(desc(enrichmentProposals.createdAt))
            .all();
    const proposals = rows.map(normalizeEnrichmentProposal);
    const modelsById = new Map(
      db.orm
        .select()
        .from(itemModels)
        .all()
        .map((m) => [m.id, m]),
    );
    const proposalIds = proposals.map((p) => p.id);
    const stagedByProposal = new Map<string, StagedProposalAttachment[]>();
    if (proposalIds.length > 0) {
      const stagedRows = db.orm
        .select()
        .from(enrichmentProposalAttachments)
        .where(inArray(enrichmentProposalAttachments.proposalId, proposalIds))
        .orderBy(asc(enrichmentProposalAttachments.createdAt))
        .all();
      for (const s of stagedRows) {
        const list = stagedByProposal.get(s.proposalId) ?? [];
        list.push(s);
        stagedByProposal.set(s.proposalId, list);
      }
    }

    const enriched = proposals.map((p) => {
      const model = modelsById.get(p.modelId);
      return {
        proposal: p,
        modelName: model?.name ?? null,
        diff: model ? computeEnrichmentDiff(model, p) : null,
        stagedAttachments: stagedByProposal.get(p.id) ?? [],
        reclassifications: hydrateProposedReclassifications(
          db.orm,
          p.proposedAttachmentReclassifications,
        ),
      };
    });
    return c.json({ proposals: enriched }, 200);
  });

  app.post('/api/models/:id/proposals', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const modelRow = db.orm
      .select()
      .from(itemModels)
      .where(eq(itemModels.id, c.req.param('id')))
      .get();
    if (!modelRow) throw new HttpError(404, 'not_found', 'Model not found.');

    const body = await readValidatedJsonBody(c, CreateProposalSchema);

    if (body.proposedSpecs !== undefined && body.proposedSpecs !== null) {
      const targetCategoryId = body.proposedCategoryId ?? modelRow.categoryId;
      const catRow = db.orm
        .select({ specSchemaKey: categories.specSchemaKey })
        .from(categories)
        .where(eq(categories.id, targetCategoryId))
        .get();
      const standTypeIds = new Set(
        db.orm
          .select({ id: standTypes.id })
          .from(standTypes)
          .all()
          .map((s) => s.id),
      );
      const specErrors = validateModelSpecsForWrite({
        specs: normalizeProposedSpecs(body.proposedSpecs) as unknown as Record<string, unknown>,
        schemaKey: catRow?.specSchemaKey ?? null,
        standTypeIds,
        allowNullDeletions: true,
      });
      if (specErrors.length > 0) {
        throw new HttpError(400, 'invalid_specs', specErrors.join(' '), { errors: specErrors });
      }
    }

    const validatedReclassifications =
      body.proposedAttachmentReclassifications &&
      body.proposedAttachmentReclassifications.length > 0
        ? validateProposedReclassifications(
            db.orm,
            c.get('config').uploadsDir,
            modelRow.id,
            body.proposedAttachmentReclassifications,
          )
        : null;

    const id = createId();
    const now = new Date().toISOString();
    const created = db.orm.transaction((tx) => {
      const supersededIds = tx
        .select({ id: enrichmentProposals.id })
        .from(enrichmentProposals)
        .where(
          and(
            eq(enrichmentProposals.modelId, modelRow.id),
            eq(enrichmentProposals.status, 'pending'),
          ),
        )
        .all()
        .map((r) => r.id);
      if (supersededIds.length > 0) {
        tx.update(enrichmentProposals)
          .set({ status: 'superseded', reviewedAt: now })
          .where(inArray(enrichmentProposals.id, supersededIds))
          .run();
      }
      const inserted = tx
        .insert(enrichmentProposals)
        .values({
          id,
          modelId: modelRow.id,
          baseUpdatedAt: modelRow.updatedAt,
          proposedName: body.proposedName ?? null,
          proposedModelNumber: body.proposedModelNumber ?? null,
          proposedManufacturerId: body.proposedManufacturerId ?? null,
          proposedCategoryId: body.proposedCategoryId ?? null,
          proposedSpecs:
            body.proposedSpecs !== undefined && body.proposedSpecs !== null
              ? normalizeProposedSpecs(body.proposedSpecs)
              : null,
          proposedPorts:
            body.proposedPorts !== undefined && body.proposedPorts !== null
              ? normalizeProposedList<ModelPort>(body.proposedPorts)
              : null,
          proposedRequirements:
            body.proposedRequirements !== undefined && body.proposedRequirements !== null
              ? normalizeProposedList<ModelRequirement>(body.proposedRequirements)
              : null,
          proposedProvides:
            body.proposedProvides !== undefined && body.proposedProvides !== null
              ? normalizeProposedList<ModelCapability>(body.proposedProvides)
              : null,
          proposedProvidesInternally:
            body.proposedProvidesInternally !== undefined &&
            body.proposedProvidesInternally !== null
              ? normalizeProposedList<InternalProvision>(body.proposedProvidesInternally)
              : null,
          proposedWeightGrams: body.proposedWeightGrams ?? null,
          proposedNotes: body.proposedNotes ?? null,
          proposedAttachmentReclassifications:
            validatedReclassifications && validatedReclassifications.length > 0
              ? validatedReclassifications
              : null,
          sourceSummary: body.sourceSummary,
          createdByTokenId: principal.tokenId,
          status: 'pending',
          createdAt: now,
        })
        .returning()
        .get()!;
      // Carry forward staged attachments from superseded pending proposals so
      // proposing specs and proposing attachments works seamlessly in either order.
      if (supersededIds.length > 0) {
        tx.update(enrichmentProposalAttachments)
          .set({ proposalId: id })
          .where(inArray(enrichmentProposalAttachments.proposalId, supersededIds))
          .run();
      }
      return inserted;
    });

    return c.json({ proposal: normalizeEnrichmentProposal(created) }, 201);
  });

  registerEnrichmentAttachmentRoutes(app);

  app.post('/api/enrichment/proposals/:id/approve', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const config = c.get('config');
    const propRow = db.orm
      .select()
      .from(enrichmentProposals)
      .where(eq(enrichmentProposals.id, c.req.param('id')))
      .get();
    if (!propRow) throw new HttpError(404, 'not_found', 'Enrichment proposal not found.');
    if (propRow.status !== 'pending') {
      throw new HttpError(409, 'not_pending', `Proposal is already "${propRow.status}".`);
    }
    const model = db.orm.select().from(itemModels).where(eq(itemModels.id, propRow.modelId)).get();
    if (!model) throw new HttpError(404, 'not_found', 'Target model not found.');

    const body = await readValidatedJsonBody(c, ApproveProposalSchema);

    const proposal = normalizeEnrichmentProposal(propRow);
    const diff = computeEnrichmentDiff(model, proposal);
    const stagedList = db.orm
      .select()
      .from(enrichmentProposalAttachments)
      .where(eq(enrichmentProposalAttachments.proposalId, proposal.id))
      .orderBy(asc(enrichmentProposalAttachments.createdAt))
      .all();

    const approvedPaths = body.approvedFields ?? diff.changes.map((ch) => ch.fieldPath);
    const approvedAttIds = new Set(body.approvedAttachmentIds ?? stagedList.map((a) => a.id));
    const reclassList = proposal.proposedAttachmentReclassifications ?? [];
    const approvedReclassIds = new Set(
      body.approvedReclassificationIds ?? reclassList.map((r) => r.attachmentId),
    );

    if (diff.isStale && approvedPaths.length > 0 && !body.forceStale) {
      throw new HttpError(
        409,
        'proposal_stale',
        'Model was modified after this proposal was created. Review the diff and pass forceStale: true to apply.',
        { diff },
      );
    }

    const now = new Date().toISOString();
    const discardedShas: string[] = [];
    const { updatedModel, promotedAttachments } = db.orm.transaction((tx) => {
      if (approvedPaths.length > 0) {
        const merged = applyApprovedEnrichment(model, proposal, approvedPaths, now);
        tx.update(itemModels)
          .set({
            name: merged.name,
            modelNumber: merged.modelNumber,
            manufacturerId: merged.manufacturerId,
            categoryId: merged.categoryId,
            weightGrams: merged.weightGrams,
            notes: merged.notes,
            specs: merged.specs,
            ports: merged.ports,
            requirements: merged.requirements,
            provides: merged.provides,
            providesInternally: merged.providesInternally,
            enrichmentStatus: 'verified',
            updatedAt: now,
          })
          .where(eq(itemModels.id, model.id))
          .run();
      }

      const promoted: Attachment[] = [];
      for (const staged of stagedList) {
        if (approvedAttIds.has(staged.id)) {
          promoted.push(promoteStagedProposalAttachment(tx, staged, now));
        } else {
          tx.delete(enrichmentProposalAttachments)
            .where(eq(enrichmentProposalAttachments.id, staged.id))
            .run();
          discardedShas.push(staged.sha256);
        }
      }

      const reclassified = applyApprovedReclassificationsInTx(
        tx,
        config.uploadsDir,
        reclassList,
        approvedReclassIds,
      );

      tx.update(enrichmentProposals)
        .set({ status: 'approved', reviewedAt: now })
        .where(eq(enrichmentProposals.id, proposal.id))
        .run();

      const nextModel = tx.select().from(itemModels).where(eq(itemModels.id, model.id)).get()!;
      recordActivity(db, {
        entityType: 'model',
        entityId: model.id,
        action: 'enrichment_approved',
        principal,
        summary: `Approved enrichment proposal for ${model.name}`,
        details: {
          proposalId: proposal.id,
          approvedFields: approvedPaths,
          approvedAttachments: promoted.map((a) => ({
            id: a.id,
            kind: a.kind,
            filename: a.filename,
          })),
          reclassifiedAttachments: reclassified,
        },
      });
      return { updatedModel: nextModel, promotedAttachments: promoted };
    });

    if (discardedShas.length > 0) {
      cleanupUnreferencedBlobs(db, config.uploadsDir, discardedShas);
    }

    return c.json({ model: updatedModel, attachments: promotedAttachments }, 200);
  });

  app.post('/api/enrichment/proposals/:id/reject', canReview, (c) => {
    const db = c.get('db');
    const config = c.get('config');
    const proposalId = c.req.param('id');
    const stagedList = db.orm
      .select()
      .from(enrichmentProposalAttachments)
      .where(eq(enrichmentProposalAttachments.proposalId, proposalId))
      .all();

    const changes = db.orm.transaction((tx) => {
      const res = tx
        .update(enrichmentProposals)
        .set({ status: 'rejected', reviewedAt: new Date().toISOString() })
        .where(
          and(eq(enrichmentProposals.id, proposalId), eq(enrichmentProposals.status, 'pending')),
        )
        .run();
      if (res.changes > 0) {
        tx.delete(enrichmentProposalAttachments)
          .where(eq(enrichmentProposalAttachments.proposalId, proposalId))
          .run();
      }
      return res.changes;
    });
    if (changes === 0) {
      throw new HttpError(404, 'not_found', 'Pending enrichment proposal not found.');
    }
    if (stagedList.length > 0) {
      cleanupUnreferencedBlobs(
        db,
        config.uploadsDir,
        stagedList.map((a) => a.sha256),
      );
    }
    return c.json({ status: 'rejected' }, 200);
  });

  // RF / Wireless Overview
  app.get('/api/rf/overview', requireAuthMiddleware('catalog:read'), (c) => {
    const db = c.get('db');
    const graph = loadCatalogGraph(db, false);
    const wirelessCategoryIds = new Set(
      graph.categories.filter((cat) => cat.specSchemaKey === 'wireless').map((cat) => cat.id),
    );
    const allEvents = db.orm.select().from(events).all();
    const allEventItems = db.orm.select().from(eventItems).all();
    const allAssignments = db.orm.select().from(eventUnitAssignments).all();
    const allOverrides = db.orm.select().from(eventContainerOverrides).all();
    const allFamilies = db.orm.select().from(wirelessFamilies).all();

    const groups = buildRfOverview({
      models: graph.models,
      units: graph.units,
      wirelessCategoryIds,
      events: allEvents,
      eventItems: allEventItems,
      assignments: allAssignments,
      containerOverrides: allOverrides,
      wirelessFamilies: allFamilies,
    });
    const overlaps = computeRfOverlaps(groups);
    return c.json({ groups, overlaps }, 200);
  });

  // Insurance & Valuation Dashboard (admin only)
  app.get('/api/valuation', requireAuthMiddleware('valuation:read'), (c) => {
    const db = c.get('db');
    const graph = loadCatalogGraph(db, true);
    const report = computeInventoryValuation(
      graph.categories,
      graph.models,
      graph.units,
      graph.bulkStock,
    );

    const eventId = c.req.query('eventId') ?? null;
    let eventValuation: {
      readonly totalPurchaseCostCents: number;
      readonly totalReplacementValueCents: number;
      readonly missingCostCount: number;
    } | null = null;
    if (eventId) {
      const items = db.orm.select().from(eventItems).where(eq(eventItems.eventId, eventId)).all();
      const assignments = db.orm
        .select()
        .from(eventUnitAssignments)
        .where(eq(eventUnitAssignments.eventId, eventId))
        .all();
      const modelsById = new Map(graph.models.map((m) => [m.id, m]));
      const unitsById = new Map(graph.units.map((u) => [u.id, u]));
      eventValuation = computeEventValuation(items, assignments, modelsById, unitsById);
    }

    return c.json(
      {
        currency: c.get('config').instanceCurrency,
        valuation: report,
        eventValuation,
      },
      200,
    );
  });

  registerEnrichmentCountRoutes(app);
  registerUnitEnrichmentRoutes(app);
  registerBatchEnrichmentRoutes(app);
}
