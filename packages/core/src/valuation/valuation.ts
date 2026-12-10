// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Insurance & inventory valuation rollups (category totals, per-event valuation,
 * and missing-cost audit) using exact integer cents.
 */

import type { AssetUnit, BulkStock, Category, ItemModel } from '../types/catalog.js';
import type { EventItem, EventUnitAssignment } from '../types/events.js';

/** Aggregated valuation row for one catalog category. */
export interface CategoryValuationRow {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly serializedUnitCount: number;
  readonly bulkQuantity: number;
  readonly purchaseCostCents: number;
  readonly replacementValueCents: number;
  readonly missingCostItemCount: number;
}

/** Item missing both unit purchase cost and model replacement cost. */
export interface MissingCostAuditItem {
  readonly kind: 'unit' | 'model';
  readonly id: string;
  readonly label: string;
  readonly categoryId: string;
}

/** Complete inventory valuation summary for the Insurance & Valuation dashboard. */
export interface InventoryValuationReport {
  readonly totalPurchaseCostCents: number;
  readonly totalReplacementValueCents: number;
  readonly byCategory: readonly CategoryValuationRow[];
  readonly missingCostItems: readonly MissingCostAuditItem[];
}

/**
 * Computes exact integer-cent inventory valuation across all non-retired serialized units
 * and bulk/consumable pools, plus a missing-cost audit list.
 */
export function computeInventoryValuation(
  categories: readonly Category[],
  models: readonly ItemModel[],
  units: readonly AssetUnit[],
  bulkStock: readonly BulkStock[],
): InventoryValuationReport {
  const modelsById = new Map<string, ItemModel>(models.map((m) => [m.id, m]));
  const catRows = new Map<
    string,
    {
      categoryId: string;
      categoryName: string;
      serializedUnitCount: number;
      bulkQuantity: number;
      purchaseCostCents: number;
      replacementValueCents: number;
      missingCostItemCount: number;
    }
  >();

  for (const cat of categories) {
    catRows.set(cat.id, {
      categoryId: cat.id,
      categoryName: cat.name,
      serializedUnitCount: 0,
      bulkQuantity: 0,
      purchaseCostCents: 0,
      replacementValueCents: 0,
      missingCostItemCount: 0,
    });
  }

  const getRow = (categoryId: string) => {
    let row = catRows.get(categoryId);
    if (!row) {
      row = {
        categoryId,
        categoryName: categoryId,
        serializedUnitCount: 0,
        bulkQuantity: 0,
        purchaseCostCents: 0,
        replacementValueCents: 0,
        missingCostItemCount: 0,
      };
      catRows.set(categoryId, row);
    }
    return row;
  };

  const missingCostItems: MissingCostAuditItem[] = [];

  for (const unit of units) {
    if (unit.status === 'retired') continue;
    const model = modelsById.get(unit.modelId);
    if (!model) continue;
    const row = getRow(model.categoryId);
    row.serializedUnitCount++;

    const purchase = unit.purchaseCostCents ?? 0;
    const replacement = model.defaultReplacementCostCents ?? unit.purchaseCostCents ?? 0;
    row.purchaseCostCents += purchase;
    row.replacementValueCents += replacement;

    if (unit.purchaseCostCents === null && model.defaultReplacementCostCents === null) {
      row.missingCostItemCount++;
      missingCostItems.push({
        kind: 'unit',
        id: unit.id,
        label: `${model.name} (${unit.assetTag})`,
        categoryId: model.categoryId,
      });
    }
  }

  const bulkQtyByModel = new Map<string, number>();
  for (const pool of bulkStock) {
    if (pool.quantity <= 0) continue;
    bulkQtyByModel.set(pool.modelId, (bulkQtyByModel.get(pool.modelId) ?? 0) + pool.quantity);
  }

  for (const [modelId, qty] of bulkQtyByModel.entries()) {
    const model = modelsById.get(modelId);
    if (!model || model.archivedAt !== null) continue;
    const row = getRow(model.categoryId);
    row.bulkQuantity += qty;

    if (model.defaultReplacementCostCents !== null) {
      const value = model.defaultReplacementCostCents * qty;
      row.purchaseCostCents += value;
      row.replacementValueCents += value;
    } else {
      row.missingCostItemCount += qty;
      missingCostItems.push({
        kind: 'model',
        id: model.id,
        label: `${model.name} (bulk ×${qty})`,
        categoryId: model.categoryId,
      });
    }
  }

  const byCategory = Array.from(catRows.values())
    .filter((r) => r.serializedUnitCount > 0 || r.bulkQuantity > 0)
    .sort((a, b) => b.replacementValueCents - a.replacementValueCents);

  return {
    totalPurchaseCostCents: byCategory.reduce((s, r) => s + r.purchaseCostCents, 0),
    totalReplacementValueCents: byCategory.reduce((s, r) => s + r.replacementValueCents, 0),
    byCategory,
    missingCostItems,
  };
}

/**
 * Computes total replacement and purchase valuation for a single event's pack list
 * (used for venue/travel insurance certificates).
 */
export function computeEventValuation(
  eventItems: readonly EventItem[],
  assignments: readonly EventUnitAssignment[],
  modelsById: ReadonlyMap<string, ItemModel>,
  unitsById: ReadonlyMap<string, AssetUnit>,
): {
  readonly totalPurchaseCostCents: number;
  readonly totalReplacementValueCents: number;
  readonly missingCostCount: number;
} {
  let totalPurchaseCostCents = 0;
  let totalReplacementValueCents = 0;
  let missingCostCount = 0;

  const assignmentsByItem = new Map<string, EventUnitAssignment[]>();
  for (const a of assignments) {
    const list = assignmentsByItem.get(a.eventItemId) ?? [];
    list.push(a);
    assignmentsByItem.set(a.eventItemId, list);
  }

  for (const item of eventItems) {
    const model = modelsById.get(item.modelId);
    if (!model) continue;

    if (model.trackingMode === 'serialized') {
      const bound = assignmentsByItem.get(item.id) ?? [];
      for (const a of bound) {
        const u = unitsById.get(a.unitId);
        const purchase = u?.purchaseCostCents ?? model.defaultReplacementCostCents;
        const replacement = model.defaultReplacementCostCents ?? u?.purchaseCostCents ?? null;
        if (purchase === null && replacement === null) {
          missingCostCount++;
        } else {
          totalPurchaseCostCents += purchase ?? 0;
          totalReplacementValueCents += replacement ?? 0;
        }
      }
      const unbound = Math.max(0, item.quantity - bound.length);
      if (unbound > 0) {
        if (model.defaultReplacementCostCents === null) {
          missingCostCount += unbound;
        } else {
          const val = model.defaultReplacementCostCents * unbound;
          totalPurchaseCostCents += val;
          totalReplacementValueCents += val;
        }
      }
    } else {
      if (model.defaultReplacementCostCents === null) {
        missingCostCount += item.quantity;
      } else {
        const val = model.defaultReplacementCostCents * item.quantity;
        totalPurchaseCostCents += val;
        totalReplacementValueCents += val;
      }
    }
  }

  return { totalPurchaseCostCents, totalReplacementValueCents, missingCostCount };
}
