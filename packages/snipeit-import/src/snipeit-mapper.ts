// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * End-to-end Snipe-IT backup `.zip` mapper producing a complete, verified
 * `SnipeItImportPlan` with per-table row accounting.
 */

import {
  createId,
  emptyModelSpecs,
  emptyVersionedList,
  parseDecimalToCents,
  slugify,
  validateParentAssignment,
  type AssetUnit,
  type ItemModel,
} from '@stagemanifest/core';
import {
  DEFAULT_CATEGORY_MERGE_RULES,
  detectMimeFromMagicBytes,
  mapSnipeItStatusLabel,
  sha256Hex,
} from './field-maps.js';
import { buildZipFileLookup, mapUploadedFilesFromActionLogs } from './mapper-attachments.js';
import { mapAccessoriesAndComponents } from './mapper-bulk.js';
import {
  inferMountKind,
  intVal,
  isSoftDeleted,
  mapKitsIssuesAndLogs,
  mapReferenceTables,
  nullableStr,
  pushExternalRef,
  strVal,
  type ExternalRefRecord,
  type ImportedAttachmentBlob,
  type SnipeItImportOptions,
  type SnipeItImportPlan,
  type TableAccountingRow,
} from './mapper-helpers.js';
import { parseMysqlDump, type SqlCellValue } from './mysql-dump-parser.js';
import { buildModelAndUnitSpecs, type SnipeItCustomFieldDef } from './spec-mapper.js';
import { readZipEntries } from './zip-reader.js';

export type {
  ExternalRefRecord,
  ImportedAttachmentBlob,
  SnipeItImportOptions,
  SnipeItImportPlan,
  TableAccountingRow,
};

/**
 * Parses a Snipe-IT backup `.zip` buffer into a validated, lossless `SnipeItImportPlan`.
 */
export async function parseSnipeItBackupZip(
  zipBytes: Uint8Array,
  options: SnipeItImportOptions = {},
): Promise<SnipeItImportPlan> {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const mergeRules = options.categoryMergeRules ?? DEFAULT_CATEGORY_MERGE_RULES;
  const entries = await readZipEntries(zipBytes, { maxTotalBytes: options.maxZipBytes });

  const sqlEntry = entries.find((e) => e.name.toLowerCase().endsWith('.sql'));
  if (!sqlEntry) {
    throw new Error('Snipe-IT backup ZIP does not contain a .sql dump file.');
  }

  const fileLookup = buildZipFileLookup(entries);
  const filesByBasename = fileLookup.byBasename;

  const sqlText = new TextDecoder('utf-8').decode(sqlEntry.data);
  const tables = parseMysqlDump(sqlText);
  const warnings: string[] = [];
  const tableAccounting: TableAccountingRow[] = [];
  const externalRefs: ExternalRefRecord[] = [];
  const attachments: ImportedAttachmentBlob[] = [];
  const getRows = (name: string) => tables.get(name)?.rows ?? [];

  const refs = await mapReferenceTables(getRows, mergeRules, nowIso, externalRefs, tableAccounting);
  const {
    manufacturers,
    suppliers,
    locations,
    categories,
    mfrIdMap,
    supIdMap,
    locIdMap,
    catIdMap,
    catBySlug,
  } = refs;

  const customFields: SnipeItCustomFieldDef[] = getRows('custom_fields').map((cf) => ({
    id: Number(cf.id),
    name: strVal(cf.name),
    dbColumn: strVal(cf.db_column),
  }));

  const modelDefaultFieldsByModel = new Map<string, Map<number, string>>();
  for (const mcf of getRows('models_custom_fields')) {
    const mId = strVal(mcf.asset_model_id);
    let m = modelDefaultFieldsByModel.get(mId);
    if (!m) {
      m = new Map<number, string>();
      modelDefaultFieldsByModel.set(mId, m);
    }
    m.set(Number(mcf.custom_field_id), strVal(mcf.default_value));
  }

  const statusLabelsById = new Map<string, { name: string; type: string }>();
  for (const sl of getRows('status_labels')) {
    const type =
      Number(sl.deployable) === 1
        ? 'deployable'
        : Number(sl.pending) === 1
          ? 'pending'
          : Number(sl.archived) === 1
            ? 'archived'
            : 'undeployable';
    statusLabelsById.set(strVal(sl.id), { name: strVal(sl.name), type });
  }

  const rawAssets = getRows('assets');
  const activeAssetRows = rawAssets.filter((r) => !isSoftDeleted(r));
  const assetsBySnipeModelId = new Map<string, Readonly<Record<string, SqlCellValue>>[]>();
  for (const r of activeAssetRows) {
    const mId = strVal(r.model_id);
    const list = assetsBySnipeModelId.get(mId) ?? [];
    list.push(r);
    assetsBySnipeModelId.set(mId, list);
  }

  // Models & photos
  const modelIdMap = new Map<string, string>();
  const models: ItemModel[] = [];
  const modelsById = new Map<string, ItemModel>();
  const unitOverridesByAssetId = new Map<string, ReturnType<typeof emptyModelSpecs>>();
  const usedModelSlugs = new Set<string>();
  const catById = new Map(categories.map((c) => [c.id, c]));

  {
    const rows = getRows('models');
    let softDeleted = 0;
    for (const r of rows) {
      if (isSoftDeleted(r)) {
        softDeleted++;
        continue;
      }
      const id = createId();
      const snipeId = strVal(r.id);
      const name = strVal(r.name).trim() || `Model ${snipeId}`;
      const categoryId = catIdMap.get(strVal(r.category_id)) ?? categories[0]?.id ?? createId();
      const category = catById.get(categoryId);
      const catSlug = category?.slug ?? '';
      let slug = slugify(name, `model-${snipeId}`);
      if (usedModelSlugs.has(slug)) slug = `${slug}-${snipeId}`;
      usedModelSlugs.add(slug);

      let imageAttachmentId: string | null = null;
      const imageName = nullableStr(r.image);
      if (imageName) {
        const blob = filesByBasename.get(imageName);
        if (blob) {
          const sha256 = await sha256Hex(blob);
          const attId = createId();
          imageAttachmentId = attId;
          attachments.push({
            attachment: {
              id: attId,
              entityType: 'model',
              entityId: id,
              kind: 'photo',
              filename: imageName,
              mimeType: detectMimeFromMagicBytes(blob, imageName),
              byteSize: blob.byteLength,
              sha256,
              storagePath: `blobs/${sha256.slice(0, 2)}/${sha256}`,
              sourceUrl: null,
              metadata: {},
              createdAt: nowIso,
            },
            data: blob,
          });
        } else {
          warnings.push(`Model "${name}" references missing photo "${imageName}".`);
        }
      }

      const { modelSpecs, unitOverridesByAssetId: overrides } = buildModelAndUnitSpecs(
        name,
        catSlug,
        customFields,
        modelDefaultFieldsByModel.get(snipeId) ?? new Map(),
        assetsBySnipeModelId.get(snipeId) ?? [],
      );
      for (const [aId, ov] of overrides.entries()) {
        unitOverridesByAssetId.set(aId, ov);
      }

      const model: ItemModel = {
        id,
        slug,
        name,
        modelNumber: nullableStr(r.model_number),
        manufacturerId: mfrIdMap.get(strVal(r.manufacturer_id)) ?? null,
        categoryId,
        trackingMode: 'serialized',
        isContainer: /\b(rack|case|trunk|drum mic (set|kit))\b/i.test(name),
        isPublic: false,
        defaultReplacementCostCents: null,
        weightGrams: null,
        imageAttachmentId,
        wssBuiltinSpeakerId: null,
        specs: modelSpecs,
        ports:
          category && category.defaultPorts.items.length > 0
            ? {
                schemaVersion: category.defaultPorts.schemaVersion,
                items: category.defaultPorts.items.map((p) => ({
                  ...p,
                  ...(p.signals ? { signals: [...p.signals] } : {}),
                })),
              }
            : emptyVersionedList(),
        requirements: emptyVersionedList(),
        provides: emptyVersionedList(),
        providesInternally: emptyVersionedList(),
        enrichmentStatus: 'unreviewed',
        archivedAt: null,
        notes: strVal(r.notes),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      modelIdMap.set(snipeId, id);
      models.push(model);
      modelsById.set(id, model);
      await pushExternalRef(externalRefs, 'model', snipeId, 'model', id, r);
    }
    tableAccounting.push({
      table: 'models',
      totalRows: rows.length,
      imported: models.length,
      softDeleted,
      intentionallySkipped: 0,
    });
  }

  // Serialized Assets + Asset-to-Asset Containment
  const assetIdMap = new Map<string, string>();
  const mutableUnits: Array<{ -readonly [K in keyof AssetUnit]: AssetUnit[K] }> = [];
  {
    const softDeleted = rawAssets.length - activeAssetRows.length;
    for (const r of activeAssetRows) {
      const id = createId();
      const snipeId = strVal(r.id);
      assetIdMap.set(snipeId, id);
      const sl = statusLabelsById.get(strVal(r.status_id));
      const mappedStatus = mapSnipeItStatusLabel(sl?.type, sl?.name, options.statusOverrides);
      if (mappedStatus.note) warnings.push(`Asset ${strVal(r.asset_tag)}: ${mappedStatus.note}`);

      const purchaseCostCents =
        r.purchase_cost != null && String(r.purchase_cost).trim() !== ''
          ? parseDecimalToCents(String(r.purchase_cost))
          : null;

      const assetImage = nullableStr(r.image);
      if (assetImage) {
        const blob = filesByBasename.get(assetImage);
        if (blob) {
          const sha256 = await sha256Hex(blob);
          attachments.push({
            attachment: {
              id: createId(),
              entityType: 'unit',
              entityId: id,
              kind: 'photo',
              filename: assetImage,
              mimeType: detectMimeFromMagicBytes(blob, assetImage),
              byteSize: blob.byteLength,
              sha256,
              storagePath: `blobs/${sha256.slice(0, 2)}/${sha256}`,
              sourceUrl: null,
              metadata: {},
              createdAt: nowIso,
            },
            data: blob,
          });
        }
      }

      mutableUnits.push({
        id,
        modelId: modelIdMap.get(strVal(r.model_id)) ?? models[0]?.id ?? createId(),
        assetTag: strVal(r.asset_tag).trim() || `SNIPE-${snipeId}`,
        name: nullableStr(r.name),
        serial: nullableStr(r.serial),
        orderNumber: nullableStr(r.order_number),
        parentUnitId: null,
        mountKind: null,
        homeLocationId:
          locIdMap.get(strVal(r.rtd_location_id)) ?? locIdMap.get(strVal(r.location_id)) ?? null,
        purchaseCostCents,
        purchaseDate: nullableStr(r.purchase_date)?.slice(0, 10) ?? null,
        supplierId: supIdMap.get(strVal(r.supplier_id)) ?? null,
        warrantyMonths: intVal(r.warranty_months),
        weightGramsOverride: null,
        specOverrides: unitOverridesByAssetId.get(snipeId) ?? emptyModelSpecs(),
        status: mappedStatus.status,
        notes: strVal(r.notes),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      await pushExternalRef(externalRefs, 'asset', snipeId, 'unit', id, r);
    }

    const unitsByIdMap = new Map(mutableUnits.map((u) => [u.id, u]));
    for (let i = 0; i < activeAssetRows.length; i++) {
      const r = activeAssetRows[i];
      const assignedType = strVal(r.assigned_type);
      const assignedTo = strVal(r.assigned_to);
      if (assignedType.endsWith('Asset') && assignedTo && assetIdMap.has(assignedTo)) {
        const childUnit = mutableUnits[i];
        const parentUnitId = assetIdMap.get(assignedTo)!;
        const check = validateParentAssignment(childUnit.id, parentUnitId, unitsByIdMap);
        if (!check.ok) {
          warnings.push(
            `Skipped invalid parent link for asset ${childUnit.assetTag}: ${check.message}`,
          );
          continue;
        }
        const parentUnit = unitsByIdMap.get(parentUnitId)!;
        const parentModel = modelsById.get(parentUnit.modelId);
        const childModel = modelsById.get(childUnit.modelId);
        const { mountKind, parentIsContainer } = inferMountKind(
          parentModel?.name ?? '',
          childModel?.name ?? '',
        );
        childUnit.parentUnitId = parentUnitId;
        childUnit.mountKind = mountKind;
        childUnit.homeLocationId = null;
        if (parentIsContainer && parentModel && !parentModel.isContainer) {
          (parentModel as { isContainer: boolean }).isContainer = true;
        }
      }
    }

    tableAccounting.push({
      table: 'assets',
      totalRows: rawAssets.length,
      imported: mutableUnits.length,
      softDeleted,
      intentionallySkipped: 0,
    });
  }

  const { accessoryModelIdMap, bulkStock } = await mapAccessoriesAndComponents({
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
  });

  const { kits, kitItems, issues, activityLogs } = await mapKitsIssuesAndLogs(
    getRows,
    modelIdMap,
    accessoryModelIdMap,
    assetIdMap,
    nowIso,
    externalRefs,
    tableAccounting,
    warnings,
  );

  await mapUploadedFilesFromActionLogs(
    getRows('action_logs'),
    fileLookup,
    modelIdMap,
    accessoryModelIdMap,
    assetIdMap,
    nowIso,
    attachments,
    warnings,
  );

  return {
    sqlDumpFilename: sqlEntry.name,
    sqlDumpBytes: sqlEntry.data,
    manufacturers,
    suppliers,
    locations,
    categories,
    models,
    units: mutableUnits,
    bulkStock,
    kits,
    kitItems,
    issues,
    activityLogs,
    attachments,
    externalRefs,
    tableAccounting,
    warnings,
  };
}
