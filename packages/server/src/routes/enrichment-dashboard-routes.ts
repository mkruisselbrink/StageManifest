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
} from '@stagemanifest/core';
import { recordActivity, requireAuth } from '../http/auth-context.js';
import {
  loadCatalogGraph,
  mapEnrichmentProposalRow,
  mapEventContainerOverrideRow,
  mapEventItemRow,
  mapEventRow,
  mapEventUnitAssignmentRow,
  mapItemModelRow,
  type EnrichmentProposalRow,
  type EventContainerOverrideRow,
  type EventItemRow,
  type EventRow,
  type EventUnitAssignmentRow,
  type ItemModelRow,
} from '../http/mappers.js';
import { HttpError, readJsonBody, sendJson, type Router } from '../http/router.js';

function normalizeProposedSpecs(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { schemaVersion: 1, custom: {} };
  }
  const obj = raw as Record<string, unknown>;
  const custom =
    obj.custom && typeof obj.custom === 'object' && !Array.isArray(obj.custom)
      ? (obj.custom as Record<string, unknown>)
      : {};
  return { schemaVersion: 1, ...obj, custom };
}

function normalizeProposedList(raw: unknown): { schemaVersion: 1; items: unknown[] } {
  if (Array.isArray(raw)) {
    return { schemaVersion: 1, items: raw };
  }
  if (raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)) {
    return { schemaVersion: 1, items: (raw as { items: unknown[] }).items };
  }
  return { schemaVersion: 1, items: [] };
}

/** Registers enrichment proposal, RF overview, and valuation routes on `router`. */
export function registerEnrichmentAndDashboardRoutes(router: Router): void {
  // Enrichment Proposals
  router.get('/api/enrichment/proposals', (ctx) => {
    requireAuth(ctx, 'catalog:enrich_review');
    const status = ctx.url.searchParams.get('status') ?? 'pending';
    const rows =
      status === 'all'
        ? ctx.db.all<EnrichmentProposalRow>(
            'SELECT * FROM enrichment_proposals ORDER BY created_at DESC',
          )
        : ctx.db.all<EnrichmentProposalRow>(
            'SELECT * FROM enrichment_proposals WHERE status = ? ORDER BY created_at DESC',
            status,
          );
    const proposals = rows.map(mapEnrichmentProposalRow);
    const modelsById = new Map(
      ctx.db
        .all<ItemModelRow>('SELECT * FROM item_models')
        .map((r) => [r.id, mapItemModelRow(r, true)]),
    );

    const enriched = proposals.map((p) => {
      const model = modelsById.get(p.modelId);
      return {
        proposal: p,
        modelName: model?.name ?? null,
        diff: model ? computeEnrichmentDiff(model, p) : null,
      };
    });
    sendJson(ctx.res, 200, { proposals: enriched });
  });

  router.post('/api/models/:id/proposals', async (ctx) => {
    const principal = requireAuth(ctx, 'catalog:enrich_propose');
    const modelRow = ctx.db.get<ItemModelRow>(
      'SELECT * FROM item_models WHERE id = ?',
      ctx.params.id,
    );
    if (!modelRow) throw new HttpError(404, 'not_found', 'Model not found.');

    const body = await readJsonBody<{
      proposedSpecs?: unknown;
      proposedPorts?: unknown;
      proposedRequirements?: unknown;
      proposedProvides?: unknown;
      proposedProvidesInternally?: unknown;
      proposedWeightGrams?: number | null;
      proposedNotes?: string | null;
      sourceSummary?: string;
    }>(ctx.req);

    const id = createId();
    const now = new Date().toISOString();
    ctx.db.transaction(() => {
      ctx.db.run(
        "UPDATE enrichment_proposals SET status = 'superseded', reviewed_at = ? WHERE model_id = ? AND status = 'pending'",
        now,
        modelRow.id,
      );
      ctx.db.run(
        `INSERT INTO enrichment_proposals (
           id, model_id, base_updated_at, proposed_specs_json, proposed_ports_json,
           proposed_requirements_json, proposed_provides_json, proposed_provides_internally_json,
           proposed_weight_grams, proposed_notes, source_summary, created_by_token_id,
           status, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        id,
        modelRow.id,
        modelRow.updated_at,
        body.proposedSpecs !== undefined && body.proposedSpecs !== null
          ? JSON.stringify(normalizeProposedSpecs(body.proposedSpecs))
          : null,
        body.proposedPorts !== undefined && body.proposedPorts !== null
          ? JSON.stringify(normalizeProposedList(body.proposedPorts))
          : null,
        body.proposedRequirements !== undefined && body.proposedRequirements !== null
          ? JSON.stringify(normalizeProposedList(body.proposedRequirements))
          : null,
        body.proposedProvides !== undefined && body.proposedProvides !== null
          ? JSON.stringify(normalizeProposedList(body.proposedProvides))
          : null,
        body.proposedProvidesInternally !== undefined && body.proposedProvidesInternally !== null
          ? JSON.stringify(normalizeProposedList(body.proposedProvidesInternally))
          : null,
        body.proposedWeightGrams ?? null,
        body.proposedNotes ?? null,
        body.sourceSummary ?? '',
        principal.tokenId,
        now,
      );
    });

    const created = ctx.db.get<EnrichmentProposalRow>(
      'SELECT * FROM enrichment_proposals WHERE id = ?',
      id,
    )!;
    sendJson(ctx.res, 201, { proposal: mapEnrichmentProposalRow(created) });
  });

  router.post('/api/enrichment/proposals/:id/approve', async (ctx) => {
    const principal = requireAuth(ctx, 'catalog:enrich_review');
    const propRow = ctx.db.get<EnrichmentProposalRow>(
      'SELECT * FROM enrichment_proposals WHERE id = ?',
      ctx.params.id,
    );
    if (!propRow) throw new HttpError(404, 'not_found', 'Enrichment proposal not found.');
    if (propRow.status !== 'pending') {
      throw new HttpError(409, 'not_pending', `Proposal is already "${propRow.status}".`);
    }
    const modelRow = ctx.db.get<ItemModelRow>(
      'SELECT * FROM item_models WHERE id = ?',
      propRow.model_id,
    );
    if (!modelRow) throw new HttpError(404, 'not_found', 'Target model not found.');

    const body = await readJsonBody<{
      approvedFields?: string[];
      forceStale?: boolean;
    }>(ctx.req);

    const model = mapItemModelRow(modelRow, true);
    const proposal = mapEnrichmentProposalRow(propRow);
    const diff = computeEnrichmentDiff(model, proposal);

    if (diff.isStale && !body.forceStale) {
      throw new HttpError(
        409,
        'proposal_stale',
        'Model was modified after this proposal was created. Review the diff and pass forceStale: true to apply.',
        { diff },
      );
    }

    const approvedPaths = body.approvedFields ?? diff.changes.map((c) => c.fieldPath);
    const now = new Date().toISOString();
    const merged = applyApprovedEnrichment(model, proposal, approvedPaths, now);

    ctx.db.transaction(() => {
      ctx.db.run(
        `UPDATE item_models SET
           weight_grams = ?, notes = ?, specs_json = ?, ports_json = ?,
           requirements_json = ?, provides_json = ?, provides_internally_json = ?,
           enrichment_status = 'verified', updated_at = ?
         WHERE id = ?`,
        merged.weightGrams,
        merged.notes,
        JSON.stringify(merged.specs),
        JSON.stringify(merged.ports),
        JSON.stringify(merged.requirements),
        JSON.stringify(merged.provides),
        JSON.stringify(merged.providesInternally),
        now,
        model.id,
      );
      ctx.db.run(
        "UPDATE enrichment_proposals SET status = 'approved', reviewed_at = ? WHERE id = ?",
        now,
        proposal.id,
      );
      recordActivity(ctx.db, {
        entityType: 'model',
        entityId: model.id,
        action: 'enrichment_approved',
        principal,
        summary: `Approved enrichment proposal for ${model.name}`,
        details: { proposalId: proposal.id, approvedFields: approvedPaths },
      });
    });

    const updatedModel = mapItemModelRow(
      ctx.db.get<ItemModelRow>('SELECT * FROM item_models WHERE id = ?', model.id)!,
      true,
    );
    sendJson(ctx.res, 200, { model: updatedModel });
  });

  router.post('/api/enrichment/proposals/:id/reject', (ctx) => {
    requireAuth(ctx, 'catalog:enrich_review');
    const res = ctx.db.run(
      "UPDATE enrichment_proposals SET status = 'rejected', reviewed_at = ? WHERE id = ? AND status = 'pending'",
      new Date().toISOString(),
      ctx.params.id,
    );
    if (res.changes === 0) {
      throw new HttpError(404, 'not_found', 'Pending enrichment proposal not found.');
    }
    sendJson(ctx.res, 200, { status: 'rejected' });
  });

  // RF / Wireless Overview
  router.get('/api/rf/overview', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const graph = loadCatalogGraph(ctx.db, false);
    const wirelessCategoryIds = new Set(
      graph.categories.filter((c) => c.specSchemaKey === 'wireless').map((c) => c.id),
    );
    const events = ctx.db.all<EventRow>('SELECT * FROM events').map(mapEventRow);
    const eventItems = ctx.db.all<EventItemRow>('SELECT * FROM event_items').map(mapEventItemRow);
    const assignments = ctx.db
      .all<EventUnitAssignmentRow>('SELECT * FROM event_unit_assignments')
      .map(mapEventUnitAssignmentRow);
    const containerOverrides = ctx.db
      .all<EventContainerOverrideRow>('SELECT * FROM event_container_overrides')
      .map(mapEventContainerOverrideRow);

    const groups = buildRfOverview({
      models: graph.models,
      units: graph.units,
      wirelessCategoryIds,
      events,
      eventItems,
      assignments,
      containerOverrides,
    });
    sendJson(ctx.res, 200, { groups });
  });

  // Insurance & Valuation Dashboard (admin only)
  router.get('/api/valuation', (ctx) => {
    requireAuth(ctx, 'valuation:read');
    const graph = loadCatalogGraph(ctx.db, true);
    const report = computeInventoryValuation(
      graph.categories,
      graph.models,
      graph.units,
      graph.bulkStock,
    );

    const eventId = ctx.url.searchParams.get('eventId');
    let eventValuation: {
      readonly totalPurchaseCostCents: number;
      readonly totalReplacementValueCents: number;
      readonly missingCostCount: number;
    } | null = null;
    if (eventId) {
      const items = ctx.db
        .all<EventItemRow>('SELECT * FROM event_items WHERE event_id = ?', eventId)
        .map(mapEventItemRow);
      const assignments = ctx.db
        .all<EventUnitAssignmentRow>(
          'SELECT * FROM event_unit_assignments WHERE event_id = ?',
          eventId,
        )
        .map(mapEventUnitAssignmentRow);
      const modelsById = new Map(graph.models.map((m) => [m.id, m]));
      const unitsById = new Map(graph.units.map((u) => [u.id, u]));
      eventValuation = computeEventValuation(items, assignments, modelsById, unitsById);
    }

    sendJson(ctx.res, 200, {
      currency: ctx.config.instanceCurrency,
      valuation: report,
      eventValuation,
    });
  });
}
