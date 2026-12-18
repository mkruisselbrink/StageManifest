// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Role-aware redaction, proposal normalization, and catalog graph loading helpers
 * operating directly on typed Drizzle ORM rows.
 */

import type {
  ActivityLog,
  AssetUnit,
  BulkStock,
  Category,
  EnrichmentProposal,
  InternalProvision,
  ItemModel,
  ModelCapability,
  ModelPort,
  ModelRequirement,
  ModelSpecs,
  UnitIssue,
  VersionedList,
} from '@stagemanifest/core';
import { asc, eq } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  assetUnits,
  bulkStock,
  categories,
  type enrichmentProposals,
  itemModels,
  unitIssues,
} from '../db/schema.js';

/** Redacts cost fields from an `ItemModel` when `includeCosts` is `false`. */
export function redactItemModel(model: ItemModel, includeCosts: boolean): ItemModel {
  if (includeCosts) return model;
  return { ...model, defaultReplacementCostCents: null };
}

/** Redacts cost & purchase metadata from an `AssetUnit` when `includeCosts` is `false`. */
export function redactAssetUnit(unit: AssetUnit, includeCosts: boolean): AssetUnit {
  if (includeCosts) return unit;
  return { ...unit, orderNumber: null, purchaseCostCents: null, purchaseDate: null };
}

/** Redacts `sensitiveDetails` from an `ActivityLog` when `includeCosts` is `false`. */
export function redactActivityLog(log: ActivityLog, includeCosts: boolean): ActivityLog {
  if (includeCosts) return log;
  return { ...log, sensitiveDetails: null };
}

function normalizeVersionedList<T>(raw: unknown): VersionedList<T> | null {
  if (raw === null || raw === undefined) return null;
  if (Array.isArray(raw)) return { schemaVersion: 1, items: raw as T[] };
  if (typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)) {
    return { schemaVersion: 1, items: (raw as { items: T[] }).items };
  }
  return { schemaVersion: 1, items: [] };
}

/** Normalizes Drizzle `enrichment_proposals` rows (defending against legacy bare arrays). */
export function normalizeEnrichmentProposal(
  row: typeof enrichmentProposals.$inferSelect,
): EnrichmentProposal {
  const rawSpecs = row.proposedSpecs;
  const proposedSpecs: ModelSpecs | null = rawSpecs
    ? {
        ...rawSpecs,
        schemaVersion: 1,
        custom:
          rawSpecs.custom && typeof rawSpecs.custom === 'object' && !Array.isArray(rawSpecs.custom)
            ? rawSpecs.custom
            : {},
      }
    : null;
  return {
    id: row.id,
    modelId: row.modelId,
    baseUpdatedAt: row.baseUpdatedAt,
    proposedName: row.proposedName ?? null,
    proposedModelNumber: row.proposedModelNumber ?? null,
    proposedManufacturerId: row.proposedManufacturerId ?? null,
    proposedCategoryId: row.proposedCategoryId ?? null,
    proposedSpecs,
    proposedPorts: normalizeVersionedList<ModelPort>(row.proposedPorts),
    proposedRequirements: normalizeVersionedList<ModelRequirement>(row.proposedRequirements),
    proposedProvides: normalizeVersionedList<ModelCapability>(row.proposedProvides),
    proposedProvidesInternally: normalizeVersionedList<InternalProvision>(
      row.proposedProvidesInternally,
    ),
    proposedWeightGrams: row.proposedWeightGrams,
    proposedNotes: row.proposedNotes,
    proposedAttachmentReclassifications: row.proposedAttachmentReclassifications ?? null,
    sourceSummary: row.sourceSummary,
    createdByTokenId: row.createdByTokenId,
    status: row.status,
    createdAt: row.createdAt,
    reviewedAt: row.reviewedAt,
  };
}

/** Loads the core catalog graph for domain solvers (readiness, conflicts, RF, valuation). */
export function loadCatalogGraph(
  db: DatabaseAdapter,
  includeCosts: boolean,
): {
  readonly categories: Category[];
  readonly models: ItemModel[];
  readonly units: AssetUnit[];
  readonly bulkStock: BulkStock[];
  readonly openIssues: UnitIssue[];
} {
  const allCategories = db.orm
    .select()
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name))
    .all();
  const models = db.orm
    .select()
    .from(itemModels)
    .orderBy(asc(itemModels.name))
    .all()
    .map((m) => redactItemModel(m, includeCosts));
  const units = db.orm
    .select()
    .from(assetUnits)
    .orderBy(asc(assetUnits.assetTag))
    .all()
    .map((u) => redactAssetUnit(u, includeCosts));
  const allBulk = db.orm.select().from(bulkStock).all();
  const openIssues = db.orm.select().from(unitIssues).where(eq(unitIssues.status, 'open')).all();
  return { categories: allCategories, models, units, bulkStock: allBulk, openIssues };
}
