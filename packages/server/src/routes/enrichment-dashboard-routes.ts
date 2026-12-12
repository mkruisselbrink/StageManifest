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
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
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
import { HttpError, type AppHono } from '../http/router.js';
import { ApproveProposalSchema, CreateProposalSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';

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

/** Registers enrichment proposal, RF overview, and valuation routes on `app`. */
export function registerEnrichmentAndDashboardRoutes(app: AppHono): void {
  const canReview = requireAuthMiddleware('catalog:enrich_review');

  // Enrichment Proposals
  app.get('/api/enrichment/proposals', canReview, (c) => {
    const db = c.get('db');
    const status = c.req.query('status') ?? 'pending';
    const rows =
      status === 'all'
        ? db.all<EnrichmentProposalRow>(
            'SELECT * FROM enrichment_proposals ORDER BY created_at DESC',
          )
        : db.all<EnrichmentProposalRow>(
            'SELECT * FROM enrichment_proposals WHERE status = ? ORDER BY created_at DESC',
            status,
          );
    const proposals = rows.map(mapEnrichmentProposalRow);
    const modelsById = new Map(
      db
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
    return c.json({ proposals: enriched }, 200);
  });

  app.post('/api/models/:id/proposals', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const modelRow = db.get<ItemModelRow>(
      'SELECT * FROM item_models WHERE id = ?',
      c.req.param('id'),
    );
    if (!modelRow) throw new HttpError(404, 'not_found', 'Model not found.');

    const body = await readValidatedJsonBody(c, CreateProposalSchema);

    const id = createId();
    const now = new Date().toISOString();
    db.transaction(() => {
      db.run(
        "UPDATE enrichment_proposals SET status = 'superseded', reviewed_at = ? WHERE model_id = ? AND status = 'pending'",
        now,
        modelRow.id,
      );
      db.run(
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
        body.sourceSummary,
        principal.tokenId,
        now,
      );
    });

    const created = db.get<EnrichmentProposalRow>(
      'SELECT * FROM enrichment_proposals WHERE id = ?',
      id,
    )!;
    return c.json({ proposal: mapEnrichmentProposalRow(created) }, 201);
  });

  app.post('/api/enrichment/proposals/:id/approve', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const propRow = db.get<EnrichmentProposalRow>(
      'SELECT * FROM enrichment_proposals WHERE id = ?',
      c.req.param('id'),
    );
    if (!propRow) throw new HttpError(404, 'not_found', 'Enrichment proposal not found.');
    if (propRow.status !== 'pending') {
      throw new HttpError(409, 'not_pending', `Proposal is already "${propRow.status}".`);
    }
    const modelRow = db.get<ItemModelRow>(
      'SELECT * FROM item_models WHERE id = ?',
      propRow.model_id,
    );
    if (!modelRow) throw new HttpError(404, 'not_found', 'Target model not found.');

    const body = await readValidatedJsonBody(c, ApproveProposalSchema);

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

    const approvedPaths = body.approvedFields ?? diff.changes.map((ch) => ch.fieldPath);
    const now = new Date().toISOString();
    const merged = applyApprovedEnrichment(model, proposal, approvedPaths, now);

    db.transaction(() => {
      db.run(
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
      db.run(
        "UPDATE enrichment_proposals SET status = 'approved', reviewed_at = ? WHERE id = ?",
        now,
        proposal.id,
      );
      recordActivity(db, {
        entityType: 'model',
        entityId: model.id,
        action: 'enrichment_approved',
        principal,
        summary: `Approved enrichment proposal for ${model.name}`,
        details: { proposalId: proposal.id, approvedFields: approvedPaths },
      });
    });

    const updatedModel = mapItemModelRow(
      db.get<ItemModelRow>('SELECT * FROM item_models WHERE id = ?', model.id)!,
      true,
    );
    return c.json({ model: updatedModel }, 200);
  });

  app.post('/api/enrichment/proposals/:id/reject', canReview, (c) => {
    const res = c
      .get('db')
      .run(
        "UPDATE enrichment_proposals SET status = 'rejected', reviewed_at = ? WHERE id = ? AND status = 'pending'",
        new Date().toISOString(),
        c.req.param('id'),
      );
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
    const events = db.all<EventRow>('SELECT * FROM events').map(mapEventRow);
    const eventItems = db.all<EventItemRow>('SELECT * FROM event_items').map(mapEventItemRow);
    const assignments = db
      .all<EventUnitAssignmentRow>('SELECT * FROM event_unit_assignments')
      .map(mapEventUnitAssignmentRow);
    const containerOverrides = db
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
      const items = db
        .all<EventItemRow>('SELECT * FROM event_items WHERE event_id = ?', eventId)
        .map(mapEventItemRow);
      const assignments = db
        .all<EventUnitAssignmentRow>(
          'SELECT * FROM event_unit_assignments WHERE event_id = ?',
          eventId,
        )
        .map(mapEventUnitAssignmentRow);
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
