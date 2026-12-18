// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared types and sub-domain entity mappers (reference tables, kits, maintenances,
 * and action logs) for `@stagemanifest/snipeit-import`.
 */

import {
  createId,
  getDefaultPortsForSchema,
  slugify,
  type ActivityEntityType,
  type ActivityLog,
  type AssetUnit,
  type Attachment,
  type BulkStock,
  type Category,
  type ItemModel,
  type Kit,
  type KitItem,
  type Location,
  type Manufacturer,
  type MountKind,
  type Supplier,
  type UnitIssue,
  type UnitStatus,
} from '@stagemanifest/core';
import { sha256Hex, type CategoryMergeRule } from './field-maps.js';
import type { SqlCellValue } from './mysql-dump-parser.js';

/** Per-table accounting record guaranteeing `imported + softDeleted + intentionallySkipped === totalRows`. */
export interface TableAccountingRow {
  readonly table: string;
  readonly totalRows: number;
  readonly imported: number;
  readonly softDeleted: number;
  readonly intentionallySkipped: number;
  readonly note?: string;
}

/** Extracted binary attachment payload ready for content-addressed storage. */
export interface ImportedAttachmentBlob {
  readonly attachment: Attachment;
  readonly data: Uint8Array;
}

/** External ID reference row linking Snipe-IT IDs to StageManifest UUIDv7 IDs. */
export interface ExternalRefRecord {
  readonly source: 'snipeit';
  readonly externalEntity: string;
  readonly externalId: string;
  readonly internalEntity: string;
  readonly internalId: string;
  readonly sourceRowHash: string;
  readonly rawRow: Readonly<Record<string, SqlCellValue>>;
}

/** Complete StageManifest import plan parsed from a Snipe-IT backup `.zip`. */
export interface SnipeItImportPlan {
  readonly sqlDumpFilename: string;
  readonly sqlDumpBytes: Uint8Array;
  readonly manufacturers: readonly Manufacturer[];
  readonly suppliers: readonly Supplier[];
  readonly locations: readonly Location[];
  readonly categories: readonly Category[];
  readonly models: readonly ItemModel[];
  readonly units: readonly AssetUnit[];
  readonly bulkStock: readonly BulkStock[];
  readonly kits: readonly Kit[];
  readonly kitItems: readonly KitItem[];
  readonly issues: readonly UnitIssue[];
  readonly activityLogs: readonly ActivityLog[];
  readonly attachments: readonly ImportedAttachmentBlob[];
  readonly externalRefs: readonly ExternalRefRecord[];
  readonly tableAccounting: readonly TableAccountingRow[];
  readonly warnings: readonly string[];
}

/** Options controlling Snipe-IT import mapping. */
export interface SnipeItImportOptions {
  readonly nowIso?: string;
  readonly categoryMergeRules?: readonly CategoryMergeRule[];
  readonly statusOverrides?: Readonly<Record<string, UnitStatus>>;
  readonly maxZipBytes?: number;
}

/** Row helper: converts nullable SQL cell to string. */
export function strVal(v: SqlCellValue | undefined): string {
  return v == null ? '' : String(v);
}

/** Row helper: converts nullable SQL cell to trimmed string or null. */
export function nullableStr(v: SqlCellValue | undefined): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

/** Row helper: converts SQL cell to rounded integer or null. */
export function intVal(v: SqlCellValue | undefined): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** Returns `true` when a Snipe-IT row has a non-empty `deleted_at` timestamp. */
export function isSoftDeleted(row: Readonly<Record<string, SqlCellValue>>): boolean {
  const d = row.deleted_at;
  return d !== null && d !== undefined && String(d).trim() !== '';
}

/** Infers `mountKind` and whether the parent model should be flagged `isContainer`. */
export function inferMountKind(
  parentModelName: string,
  childModelName: string,
): { readonly mountKind: MountKind; readonly parentIsContainer: boolean } {
  const p = parentModelName.toLowerCase();
  const c = childModelName.toLowerCase();
  if (c.includes('capsule') || c.includes('bag') || c.includes('cover')) {
    return { mountKind: 'attached', parentIsContainer: false };
  }
  if (p.includes('rack')) return { mountKind: 'mounted', parentIsContainer: true };
  if (
    p.includes('case') ||
    p.includes('kit') ||
    p.includes('set') ||
    p.includes('trunk') ||
    p.includes('bag')
  ) {
    return { mountKind: 'stored', parentIsContainer: true };
  }
  return { mountKind: 'attached', parentIsContainer: false };
}

/** Helper recording an external reference with canonical SHA-256 `sourceRowHash`. */
export async function pushExternalRef(
  externalRefs: ExternalRefRecord[],
  externalEntity: string,
  externalId: string,
  internalEntity: string,
  internalId: string,
  rawRow: Readonly<Record<string, SqlCellValue>>,
): Promise<void> {
  externalRefs.push({
    source: 'snipeit',
    externalEntity,
    externalId,
    internalEntity,
    internalId,
    sourceRowHash: await sha256Hex(JSON.stringify(rawRow)),
    rawRow,
  });
}

/** Maps Snipe-IT `manufacturers`, `suppliers`, `locations`, and consolidated `categories`. */
export async function mapReferenceTables(
  getRows: (name: string) => readonly Readonly<Record<string, SqlCellValue>>[],
  mergeRules: readonly CategoryMergeRule[],
  nowIso: string,
  externalRefs: ExternalRefRecord[],
  tableAccounting: TableAccountingRow[],
): Promise<{
  readonly manufacturers: Manufacturer[];
  readonly suppliers: Supplier[];
  readonly locations: Location[];
  readonly categories: Category[];
  readonly mfrIdMap: Map<string, string>;
  readonly supIdMap: Map<string, string>;
  readonly locIdMap: Map<string, string>;
  readonly catIdMap: Map<string, string>;
  readonly catBySlug: Map<string, Category>;
}> {
  const mfrIdMap = new Map<string, string>();
  const manufacturers: Manufacturer[] = [];
  {
    const rows = getRows('manufacturers');
    let softDeleted = 0;
    const usedSlugs = new Set<string>();
    for (const r of rows) {
      if (isSoftDeleted(r)) {
        softDeleted++;
        continue;
      }
      const id = createId();
      const name = strVal(r.name).trim() || `Manufacturer ${strVal(r.id)}`;
      let slug = slugify(name, 'mfr');
      if (usedSlugs.has(slug)) slug = `${slug}-${strVal(r.id)}`;
      usedSlugs.add(slug);
      mfrIdMap.set(strVal(r.id), id);
      manufacturers.push({
        id,
        slug,
        name,
        url: nullableStr(r.url),
        notes: strVal(r.notes),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      await pushExternalRef(externalRefs, 'manufacturer', strVal(r.id), 'manufacturer', id, r);
    }
    tableAccounting.push({
      table: 'manufacturers',
      totalRows: rows.length,
      imported: manufacturers.length,
      softDeleted,
      intentionallySkipped: 0,
    });
  }

  const supIdMap = new Map<string, string>();
  const suppliers: Supplier[] = [];
  {
    const rows = getRows('suppliers');
    let softDeleted = 0;
    for (const r of rows) {
      if (isSoftDeleted(r)) {
        softDeleted++;
        continue;
      }
      const id = createId();
      supIdMap.set(strVal(r.id), id);
      suppliers.push({
        id,
        name: strVal(r.name).trim() || `Supplier ${strVal(r.id)}`,
        url: nullableStr(r.url),
        contactInfo: [nullableStr(r.contact), nullableStr(r.email), nullableStr(r.phone)]
          .filter(Boolean)
          .join(' | '),
        notes: strVal(r.notes),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      await pushExternalRef(externalRefs, 'supplier', strVal(r.id), 'supplier', id, r);
    }
    tableAccounting.push({
      table: 'suppliers',
      totalRows: rows.length,
      imported: suppliers.length,
      softDeleted,
      intentionallySkipped: 0,
    });
  }

  const locIdMap = new Map<string, string>();
  const locations: Location[] = [];
  {
    const rows = getRows('locations');
    let softDeleted = 0;
    for (const r of rows) {
      if (isSoftDeleted(r)) {
        softDeleted++;
        continue;
      }
      const id = createId();
      locIdMap.set(strVal(r.id), id);
      locations.push({
        id,
        name: strVal(r.name).trim() || `Location ${strVal(r.id)}`,
        parentLocationId: null,
        notes: strVal(r.notes),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      await pushExternalRef(externalRefs, 'location', strVal(r.id), 'location', id, r);
    }
    tableAccounting.push({
      table: 'locations',
      totalRows: rows.length,
      imported: locations.length,
      softDeleted,
      intentionallySkipped: 0,
    });
  }

  const catIdMap = new Map<string, string>();
  const catBySlug = new Map<string, Category>();
  const categories: Category[] = [];
  {
    const rows = getRows('categories');
    let softDeleted = 0;
    let importedCount = 0;
    let sortOrder = 1;
    for (const r of rows) {
      if (isSoftDeleted(r)) {
        softDeleted++;
        continue;
      }
      const rawName = strVal(r.name).trim() || `Category ${strVal(r.id)}`;
      const rule = mergeRules.find((mr) => mr.matchNames.includes(rawName.toLowerCase()));
      const targetSlug = rule ? rule.targetSlug : slugify(rawName, `cat-${strVal(r.id)}`);
      const targetName = rule ? rule.targetName : rawName;
      let existing = catBySlug.get(targetSlug);
      if (!existing) {
        existing = {
          id: createId(),
          slug: targetSlug,
          name: targetName,
          specSchemaKey: rule?.specSchemaKey ?? null,
          defaultTrackingMode:
            strVal(r.category_type).toLowerCase() === 'accessory' ? 'bulk' : 'serialized',
          defaultPorts: getDefaultPortsForSchema(rule?.specSchemaKey ?? null),
          sortOrder: sortOrder++,
        };
        catBySlug.set(targetSlug, existing);
        categories.push(existing);
      }
      catIdMap.set(strVal(r.id), existing.id);
      importedCount++;
      await pushExternalRef(externalRefs, 'category', strVal(r.id), 'category', existing.id, r);
    }
    tableAccounting.push({
      table: 'categories',
      totalRows: rows.length,
      imported: importedCount,
      softDeleted,
      intentionallySkipped: 0,
    });
  }

  return {
    manufacturers,
    suppliers,
    locations,
    categories,
    mfrIdMap,
    supIdMap,
    locIdMap,
    catIdMap,
    catBySlug,
  };
}

function mapActionLogEntityType(itemType: string | null): ActivityEntityType {
  const t = (itemType ?? '').toLowerCase();
  if (t.includes('asset')) return 'unit';
  if (t.includes('model')) return 'model';
  if (t.includes('accessory')) return 'bulk_stock';
  if (t.includes('kit')) return 'kit';
  return 'import';
}

/** Maps Snipe-IT `kits`, `asset_maintenances`, `action_logs`, and intentionally skipped tables. */
export async function mapKitsIssuesAndLogs(
  getRows: (name: string) => readonly Readonly<Record<string, SqlCellValue>>[],
  modelIdMap: ReadonlyMap<string, string>,
  accessoryModelIdMap: ReadonlyMap<string, string>,
  assetIdMap: ReadonlyMap<string, string>,
  nowIso: string,
  externalRefs: ExternalRefRecord[],
  tableAccounting: TableAccountingRow[],
  warnings: string[],
): Promise<{
  readonly kits: Kit[];
  readonly kitItems: KitItem[];
  readonly issues: UnitIssue[];
  readonly activityLogs: ActivityLog[];
}> {
  const kits: Kit[] = [];
  const kitItems: KitItem[] = [];
  {
    const kitRows = getRows('kits');
    const kitModelRows = getRows('kits_models');
    const kitAccRows = getRows('kits_accessories');
    const usedKitSlugs = new Set<string>();

    for (const r of kitRows) {
      const id = createId();
      const snipeId = strVal(r.id);
      const name = strVal(r.name).trim() || `Kit ${snipeId}`;
      let slug = slugify(name, `kit-${snipeId}`);
      if (usedKitSlugs.has(slug)) slug = `${slug}-${snipeId}`;
      usedKitSlugs.add(slug);

      kits.push({ id, slug, name, description: '', createdAt: nowIso, updatedAt: nowIso });
      await pushExternalRef(externalRefs, 'kit', snipeId, 'kit', id, r);

      for (const km of kitModelRows) {
        if (strVal(km.kit_id) !== snipeId) continue;
        const mId = modelIdMap.get(strVal(km.model_id));
        if (!mId) continue;
        kitItems.push({
          id: createId(),
          kitId: id,
          modelId: mId,
          pinnedUnitId: null,
          quantity: Math.max(1, intVal(km.quantity) ?? 1),
          notes: '',
        });
      }
      for (const ka of kitAccRows) {
        if (strVal(ka.kit_id) !== snipeId) continue;
        const mId = accessoryModelIdMap.get(strVal(ka.accessory_id));
        if (!mId) continue;
        kitItems.push({
          id: createId(),
          kitId: id,
          modelId: mId,
          pinnedUnitId: null,
          quantity: Math.max(1, intVal(ka.quantity) ?? 1),
          notes: '',
        });
      }
    }
    tableAccounting.push({
      table: 'kits',
      totalRows: kitRows.length,
      imported: kits.length,
      softDeleted: 0,
      intentionallySkipped: 0,
    });
  }

  const issues: UnitIssue[] = [];
  {
    const rows = getRows('asset_maintenances');
    let softDeleted = 0;
    let skipped = 0;
    for (const r of rows) {
      if (isSoftDeleted(r)) {
        softDeleted++;
        continue;
      }
      const unitId = assetIdMap.get(strVal(r.asset_id));
      if (!unitId) {
        skipped++;
        continue;
      }
      const completionDate = nullableStr(r.completion_date);
      const maintType = strVal(r.asset_maintenance_type).toLowerCase();
      const isRepair = maintType.includes('repair') || maintType.includes('fail');
      issues.push({
        id: createId(),
        unitId,
        title: strVal(r.title).trim() || 'Snipe-IT Maintenance',
        description: strVal(r.notes),
        severity: isRepair ? 'warning' : 'info',
        status: completionDate ? 'resolved' : 'open',
        reportedEventId: null,
        createdAt: nullableStr(r.start_date)
          ? `${strVal(r.start_date).slice(0, 10)}T00:00:00.000Z`
          : nowIso,
        resolvedAt: completionDate ? `${completionDate.slice(0, 10)}T00:00:00.000Z` : null,
        resolutionNotes: '',
      });
    }
    tableAccounting.push({
      table: 'asset_maintenances',
      totalRows: rows.length,
      imported: issues.length,
      softDeleted,
      intentionallySkipped: skipped,
    });
  }

  const usersById = new Map<string, string>();
  for (const u of getRows('users')) {
    const full = [nullableStr(u.first_name), nullableStr(u.last_name)].filter(Boolean).join(' ');
    usersById.set(strVal(u.id), full || strVal(u.username) || `User #${strVal(u.id)}`);
  }

  const activityLogs: ActivityLog[] = [];
  {
    const rows = getRows('action_logs');
    let softDeleted = 0;
    for (const r of rows) {
      if (isSoftDeleted(r)) {
        softDeleted++;
        continue;
      }
      const entityType = mapActionLogEntityType(nullableStr(r.item_type));
      const rawItemId = strVal(r.item_id);
      const entityId =
        entityType === 'unit'
          ? (assetIdMap.get(rawItemId) ?? rawItemId)
          : entityType === 'model'
            ? (modelIdMap.get(rawItemId) ?? rawItemId)
            : rawItemId;

      const legacyActorName = usersById.get(strVal(r.user_id)) ?? null;
      const logMeta = nullableStr(r.log_meta);
      const hasSensitive = Boolean(logMeta && /purchase_cost|cost|price/i.test(logMeta));

      activityLogs.push({
        id: createId(),
        entityType,
        entityId,
        action: strVal(r.action_type) || 'snipeit_event',
        actorUserId: null,
        actorTokenId: null,
        summary: nullableStr(r.note) ?? `Snipe-IT ${strVal(r.action_type)}`,
        details: {
          source: 'snipeit',
          legacyActorName,
          ...(hasSensitive ? {} : logMeta ? { logMeta } : {}),
        },
        sensitiveDetails: hasSensitive ? { legacyLogMeta: logMeta } : null,
        createdAt: nullableStr(r.created_at)
          ? new Date(strVal(r.created_at).replace(' ', 'T') + 'Z').toISOString()
          : nowIso,
      });
    }
    tableAccounting.push({
      table: 'action_logs',
      totalRows: rows.length,
      imported: activityLogs.length,
      softDeleted,
      intentionallySkipped: 0,
    });
  }

  for (const skippedTable of ['users', 'consumables', 'licenses']) {
    const rows = getRows(skippedTable);
    if ((skippedTable === 'consumables' || skippedTable === 'licenses') && rows.length > 0) {
      warnings.push(
        `Snipe-IT table "${skippedTable}" has ${rows.length} row(s) that were skipped.`,
      );
    }
    tableAccounting.push({
      table: skippedTable,
      totalRows: rows.length,
      imported: 0,
      softDeleted: 0,
      intentionallySkipped: rows.length,
      note:
        skippedTable === 'users'
          ? 'Accounts are provisioned via server CLI (stagemanifest user create).'
          : 'Not migrated in v1.',
    });
  }

  return { kits, kitItems, issues, activityLogs };
}
