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
  createId,
  type InternalProvision,
  type ModelCapability,
  type ModelPort,
  type ModelRequirement,
  type ModelSpecs,
  type ProposalStatus,
  type VersionedList,
} from '@stagemanifest/core';
import { and, desc, eq } from 'drizzle-orm';
import {
  enrichmentProposals,
  eventContainerOverrides,
  eventItems,
  events,
  eventUnitAssignments,
  itemModels,
} from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { loadCatalogGraph, normalizeEnrichmentProposal } from '../http/mappers.js';
import { HttpError, type AppHono } from '../http/router.js';
import { ApproveProposalSchema, CreateProposalSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';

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

    const enriched = proposals.map((p) => {
      const model = modelsById.get(p.modelId);
      return {
        proposal: p,
        modelName: model?.name ?? null,
        diff: model ? computeEnrichmentDiff(model, p) : null,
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

    const id = createId();
    const now = new Date().toISOString();
    const created = db.orm.transaction((tx) => {
      tx.update(enrichmentProposals)
        .set({ status: 'superseded', reviewedAt: now })
        .where(
          and(
            eq(enrichmentProposals.modelId, modelRow.id),
            eq(enrichmentProposals.status, 'pending'),
          ),
        )
        .run();
      return tx
        .insert(enrichmentProposals)
        .values({
          id,
          modelId: modelRow.id,
          baseUpdatedAt: modelRow.updatedAt,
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
          sourceSummary: body.sourceSummary,
          createdByTokenId: principal.tokenId,
          status: 'pending',
          createdAt: now,
        })
        .returning()
        .get()!;
    });

    return c.json({ proposal: normalizeEnrichmentProposal(created) }, 201);
  });

  app.post('/api/enrichment/proposals/:id/approve', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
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

    if (diff.isStale && !body.forceStale) {
      throw new HttpError(
        409,
        'proposal_stale',
        'Model was modified after this proposal was created. Review the diff and pass forceStale: true to apply.',
        { diff },
      );
    }

    const approvedPaths = body.approvedFields ?? diff.changes.map((ch) => ch.fieldPath);
    const now = new Date().toISOString();
    const merged = applyApprovedEnrichment(model, proposal, approvedPaths, now);

    const updatedModel = db.orm.transaction((tx) => {
      const next = tx
        .update(itemModels)
        .set({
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
        .returning()
        .get()!;
      tx.update(enrichmentProposals)
        .set({ status: 'approved', reviewedAt: now })
        .where(eq(enrichmentProposals.id, proposal.id))
        .run();
      recordActivity(db, {
        entityType: 'model',
        entityId: model.id,
        action: 'enrichment_approved',
        principal,
        summary: `Approved enrichment proposal for ${model.name}`,
        details: { proposalId: proposal.id, approvedFields: approvedPaths },
      });
      return next;
    });

    return c.json({ model: updatedModel }, 200);
  });

  app.post('/api/enrichment/proposals/:id/reject', canReview, (c) => {
    const res = c
      .get('db')
      .orm.update(enrichmentProposals)
      .set({ status: 'rejected', reviewedAt: new Date().toISOString() })
      .where(
        and(
          eq(enrichmentProposals.id, c.req.param('id')),
          eq(enrichmentProposals.status, 'pending'),
        ),
      )
      .run();
    if (res.changes === 0) {
      throw new HttpError(404, 'not_found', 'Pending enrichment proposal not found.');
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

    const groups = buildRfOverview({
      models: graph.models,
      units: graph.units,
      wirelessCategoryIds,
      events: allEvents,
      eventItems: allEventItems,
      assignments: allAssignments,
      containerOverrides: allOverrides,
    });
    return c.json({ groups }, 200);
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
}
