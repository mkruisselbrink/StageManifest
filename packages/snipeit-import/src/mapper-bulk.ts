// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Maps Snipe-IT `accessories` (into bulk stock pools) and `components` /
 * `components_assets` (into attached child serialized units).
 */

import {
  createId,
  emptyModelSpecs,
  emptyVersionedList,
  parseDecimalToCents,
  type AssetUnit,
  type BulkStock,
  type Category,
  type ItemModel,
} from '@stagemanifest/core';
import { slugify } from './field-maps.js';
import {
  intVal,
  isSoftDeleted,
  nullableStr,
  pushExternalRef,
  strVal,
  type ExternalRefRecord,
  type TableAccountingRow,
} from './mapper-helpers.js';
import type { SqlCellValue } from './mysql-dump-parser.js';

/** Context required for mapping Snipe-IT accessories and components. */
export interface MapAccessoriesAndComponentsInput {
  readonly getRows: (name: string) => readonly Readonly<Record<string, SqlCellValue>>[];
  readonly nowIso: string;
  readonly categories: readonly Category[];
  readonly catBySlug: ReadonlyMap<string, Category>;
  readonly catIdMap: ReadonlyMap<string, string>;
  readonly mfrIdMap: ReadonlyMap<string, string>;
  readonly supIdMap: ReadonlyMap<string, string>;
  readonly locIdMap: ReadonlyMap<string, string>;
  readonly assetIdMap: ReadonlyMap<string, string>;
  readonly usedModelSlugs: Set<string>;
  readonly models: ItemModel[];
  readonly modelsById: Map<string, ItemModel>;
  readonly mutableUnits: Array<{ -readonly [K in keyof AssetUnit]: AssetUnit[K] }>;
  readonly externalRefs: ExternalRefRecord[];
  readonly tableAccounting: TableAccountingRow[];
  readonly warnings: string[];
}

/** Maps Snipe-IT `accessories`, `accessories_users`, `components`, and `components_assets`. */
export async function mapAccessoriesAndComponents(
  input: MapAccessoriesAndComponentsInput,
): Promise<{
  readonly accessoryModelIdMap: Map<string, string>;
  readonly bulkStock: BulkStock[];
}> {
  const {
    getRows,
    nowIso,
    categories,
    catBySlug,
    catIdMap,
    mfrIdMap,
    supIdMap,
    locIdMap,
    assetIdMap,
    usedModelSlugs,
    models,
    modelsById,
    mutableUnits,
    externalRefs,
    tableAccounting,
    warnings,
  } = input;

  const accessoryModelIdMap = new Map<string, string>();
  const bulkStock: BulkStock[] = [];
  {
    const rows = getRows('accessories');
    let softDeleted = 0;
    let imported = 0;
    const cablesCatId = catBySlug.get('cables')?.id ?? categories[0]?.id ?? createId();

    for (const r of rows) {
      if (isSoftDeleted(r)) {
        softDeleted++;
        continue;
      }
      const id = createId();
      const snipeId = strVal(r.id);
      const name = strVal(r.name).trim() || `Accessory ${snipeId}`;
      const qty = Math.max(0, intVal(r.qty) ?? 0);
      let slug = slugify(name, `acc-${snipeId}`);
      if (usedModelSlugs.has(slug)) slug = `${slug}-acc-${snipeId}`;
      usedModelSlugs.add(slug);

      const isXlr = /\bxlr\b/i.test(name);
      const lenMatch = /(\d+)\s*ft/i.exec(name);
      const costCents =
        r.purchase_cost != null && String(r.purchase_cost).trim() !== ''
          ? parseDecimalToCents(String(r.purchase_cost))
          : null;

      const model: ItemModel = {
        id,
        slug,
        name,
        modelNumber: nullableStr(r.model_number),
        manufacturerId: mfrIdMap.get(strVal(r.manufacturer_id)) ?? null,
        categoryId: catIdMap.get(strVal(r.category_id)) ?? cablesCatId,
        trackingMode: 'bulk',
        isContainer: false,
        isPublic: false,
        defaultReplacementCostCents: costCents,
        weightGrams: null,
        imageAttachmentId: null,
        wssBuiltinSpeakerId: null,
        specs: {
          ...emptyModelSpecs(),
          ...(isXlr || lenMatch
            ? {
                interconnect: {
                  signalTypes: isXlr ? ['audio-analog-mic-line'] : [],
                  lengthFt: lenMatch ? Number(lenMatch[1]) : null,
                  lengthM: lenMatch ? Math.round(Number(lenMatch[1]) * 0.3048 * 100) / 100 : null,
                  endA: {
                    form: 'flying',
                    connectors: isXlr ? [{ connectorType: 'xlr-3f', count: 1 }] : [],
                  },
                  endB: {
                    form: 'flying',
                    connectors: isXlr ? [{ connectorType: 'xlr-3m', count: 1 }] : [],
                  },
                },
              }
            : {}),
        },
        ports: emptyVersionedList(),
        requirements: emptyVersionedList(),
        provides: isXlr
          ? { schemaVersion: 1, items: [{ kind: 'xlr-cable', capacity: 1 }] }
          : emptyVersionedList(),
        providesInternally: emptyVersionedList(),
        enrichmentStatus: 'unreviewed',
        archivedAt: null,
        notes: strVal(r.notes),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      accessoryModelIdMap.set(snipeId, id);
      models.push(model);
      modelsById.set(id, model);
      bulkStock.push({
        id: createId(),
        modelId: id,
        locationId: locIdMap.get(strVal(r.location_id)) ?? null,
        containerUnitId: null,
        quantity: qty,
        notes: '',
        updatedAt: nowIso,
      });
      imported++;
      await pushExternalRef(externalRefs, 'accessory', snipeId, 'model', id, r);
    }
    tableAccounting.push({
      table: 'accessories',
      totalRows: rows.length,
      imported,
      softDeleted,
      intentionallySkipped: 0,
    });

    const accUsers = getRows('accessories_users');
    if (accUsers.length > 0) {
      warnings.push(
        `Found ${accUsers.length} checked-out row(s) in accessories_users (accounted as skipped).`,
      );
    }
    tableAccounting.push({
      table: 'accessories_users',
      totalRows: accUsers.length,
      imported: 0,
      softDeleted: 0,
      intentionallySkipped: accUsers.length,
      note: 'Checked-out accessory assignments are not migrated as events.',
    });
  }

  {
    const compRows = getRows('components');
    const compAssetLinks = getRows('components_assets');
    let softDeleted = 0;
    let imported = 0;
    const casesCatId = catBySlug.get('cases-bags')?.id ?? categories[0]?.id ?? createId();

    for (const r of compRows) {
      if (isSoftDeleted(r)) {
        softDeleted++;
        continue;
      }
      const snipeId = strVal(r.id);
      const name = strVal(r.name).trim() || `Component ${snipeId}`;
      const modelId = createId();
      let slug = slugify(name, `comp-${snipeId}`);
      if (usedModelSlugs.has(slug)) slug = `${slug}-comp-${snipeId}`;
      usedModelSlugs.add(slug);

      const costCents =
        r.purchase_cost != null && String(r.purchase_cost).trim() !== ''
          ? parseDecimalToCents(String(r.purchase_cost))
          : null;

      const model: ItemModel = {
        id: modelId,
        slug,
        name,
        modelNumber: null,
        manufacturerId: mfrIdMap.get(strVal(r.manufacturer_id)) ?? null,
        categoryId: catIdMap.get(strVal(r.category_id)) ?? casesCatId,
        trackingMode: 'serialized',
        isContainer: false,
        isPublic: false,
        defaultReplacementCostCents: costCents,
        weightGrams: null,
        imageAttachmentId: null,
        wssBuiltinSpeakerId: null,
        specs: emptyModelSpecs(),
        ports: emptyVersionedList(),
        requirements: emptyVersionedList(),
        provides: emptyVersionedList(),
        providesInternally: emptyVersionedList(),
        enrichmentStatus: 'unreviewed',
        archivedAt: null,
        notes: strVal(r.notes),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      models.push(model);
      modelsById.set(modelId, model);

      const link = compAssetLinks.find((l) => strVal(l.component_id) === snipeId);
      const parentUnitId = link ? (assetIdMap.get(strVal(link.asset_id)) ?? null) : null;
      const unitId = createId();
      mutableUnits.push({
        id: unitId,
        modelId,
        assetTag: `COMP-${snipeId}`,
        name: null,
        serial: nullableStr(r.serial),
        orderNumber: nullableStr(r.order_number),
        parentUnitId,
        mountKind: parentUnitId ? 'attached' : null,
        homeLocationId: locIdMap.get(strVal(r.location_id)) ?? null,
        purchaseCostCents: costCents,
        purchaseDate: nullableStr(r.purchase_date)?.slice(0, 10) ?? null,
        supplierId: supIdMap.get(strVal(r.supplier_id)) ?? null,
        warrantyMonths: null,
        weightGramsOverride: null,
        specOverrides: emptyModelSpecs(),
        status: 'available',
        notes: strVal(r.notes),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      imported++;
      await pushExternalRef(externalRefs, 'component', snipeId, 'unit', unitId, r);
    }
    tableAccounting.push({
      table: 'components',
      totalRows: compRows.length,
      imported,
      softDeleted,
      intentionallySkipped: 0,
    });
  }

  return { accessoryModelIdMap, bulkStock };
}
