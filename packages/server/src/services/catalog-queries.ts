// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared helpers for catalog model listing/auditing, spec write validation,
 * and empty bulk-stock pool reference classification.
 */

import {
  auditModelSpecsHygiene,
  validateModelSpecsForWrite,
  type ItemModel,
  type ModelSpecs,
  type SpecHygieneWarning,
} from '@stagemanifest/core';
import { eq } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  attachments,
  bulkStock,
  categories,
  eventContainerOverrides,
  eventItems,
  standTypes,
} from '../db/schema.js';
import { HttpError } from '../http/errors.js';

/** Normalizes incoming partial specs payload to `{ schemaVersion: 1, custom: {} }`. */
export function normalizeSpecsInput(raw: Record<string, unknown> | undefined): ModelSpecs {
  if (!raw) return { schemaVersion: 1, custom: {} };
  const custom =
    raw.custom && typeof raw.custom === 'object' && !Array.isArray(raw.custom)
      ? (raw.custom as Record<string, unknown>)
      : {};
  return { ...raw, schemaVersion: 1, custom } as ModelSpecs;
}

/** Loads the current set of registered Stand Type IDs from SQLite. */
export function loadStandTypeIdSet(db: DatabaseAdapter): Set<string> {
  return new Set(
    db.orm
      .select({ id: standTypes.id })
      .from(standTypes)
      .all()
      .map((s) => s.id),
  );
}

/** Validates model specs against the category schema and live stand types, throwing `HttpError(400)` on errors. */
export function assertValidModelSpecsForWrite(
  db: DatabaseAdapter,
  categoryId: string,
  specs: ModelSpecs,
  existingSpecs?: ModelSpecs | null,
): void {
  const catRow = db.orm
    .select({ specSchemaKey: categories.specSchemaKey })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .get();
  const errors = validateModelSpecsForWrite({
    specs: specs as unknown as Record<string, unknown>,
    schemaKey: catRow?.specSchemaKey ?? null,
    standTypeIds: loadStandTypeIdSet(db),
    existingSpecs: existingSpecs ?? null,
  });
  if (errors.length > 0) {
    throw new HttpError(400, 'invalid_specs', errors.join(' '), { errors });
  }
}

/** Computes non-blocking spec & port hygiene warnings for a single stored model. */
export function computeModelHygieneWarnings(
  db: DatabaseAdapter,
  model: ItemModel,
): SpecHygieneWarning[] {
  const catRow = db.orm
    .select({ specSchemaKey: categories.specSchemaKey })
    .from(categories)
    .where(eq(categories.id, model.categoryId))
    .get();
  return auditModelSpecsHygiene({
    specs: model.specs,
    schemaKey: catRow?.specSchemaKey ?? null,
    standTypeIds: loadStandTypeIdSet(db),
    ports: model.ports.items,
  });
}

/** Builds a map of `modelId -> Set<attachmentKind>` across all model attachments. */
export function loadAttachmentKindsByModel(db: DatabaseAdapter): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const att of db.orm
    .select({ entityId: attachments.entityId, kind: attachments.kind })
    .from(attachments)
    .where(eq(attachments.entityType, 'model'))
    .all()) {
    let set = map.get(att.entityId);
    if (!set) {
      set = new Set<string>();
      map.set(att.entityId, set);
    }
    set.add(att.kind);
  }
  return map;
}

/** Filters models with non-schema/stale specs or port mismatches. */
export function filterModelsWithHygieneIssues(
  db: DatabaseAdapter,
  rows: readonly ItemModel[],
): ItemModel[] {
  const catSchemaById = new Map(
    db.orm
      .select({ id: categories.id, specSchemaKey: categories.specSchemaKey })
      .from(categories)
      .all()
      .map((r) => [r.id, r.specSchemaKey]),
  );
  const standIds = loadStandTypeIdSet(db);
  return rows.filter(
    (m) =>
      auditModelSpecsHygiene({
        specs: m.specs,
        schemaKey: catSchemaById.get(m.categoryId) ?? null,
        standTypeIds: standIds,
        ports: m.ports.items,
      }).length > 0,
  );
}

/** Partitions a model's bulk stock pools into blocking (qty > 0 or event-referenced) vs. cleanable empty pools. */
export function partitionBulkPoolsForModelDelete(
  db: DatabaseAdapter,
  modelId: string,
): { blockingCount: number; cleanablePoolIds: string[] } {
  const pools = db.orm
    .select({ id: bulkStock.id, quantity: bulkStock.quantity })
    .from(bulkStock)
    .where(eq(bulkStock.modelId, modelId))
    .all();
  let blockingCount = 0;
  const cleanablePoolIds: string[] = [];
  for (const p of pools) {
    if (p.quantity > 0) {
      blockingCount++;
      continue;
    }
    const evRef = db.orm
      .select({ id: eventItems.id })
      .from(eventItems)
      .where(eq(eventItems.sourceBulkStockId, p.id))
      .get();
    const ovRef = db.orm
      .select({ id: eventContainerOverrides.id })
      .from(eventContainerOverrides)
      .where(eq(eventContainerOverrides.targetBulkStockId, p.id))
      .get();
    if (evRef || ovRef) blockingCount++;
    else cleanablePoolIds.push(p.id);
  }
  return { blockingCount, cleanablePoolIds };
}
