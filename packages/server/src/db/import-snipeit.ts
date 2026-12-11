// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Persists a parsed `SnipeItImportPlan` into SQLite with idempotent skip-existing
 * semantics (`external_refs`), content-addressed blob storage, and raw SQL dump archival.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createId, normalizeInstant } from '@stagemanifest/core';
import { sha256Hex, type SnipeItImportPlan } from '@stagemanifest/snipeit-import';
import type { DatabaseAdapter } from './adapter.js';

/** Result summary of applying a `SnipeItImportPlan` to SQLite. */
export interface ApplySnipeItImportResult {
  readonly importRunId: string;
  readonly insertedExternalRefs: number;
  readonly skippedExistingRefs: number;
  readonly changedSourceHashRefs: number;
  readonly blobsWritten: number;
}

function writeBlobIfMissing(uploadsDir: string, storagePath: string, data: Uint8Array): boolean {
  const fullPath = path.join(uploadsDir, storagePath);
  if (fs.existsSync(fullPath)) return false;
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, data);
  return true;
}

/**
 * Applies `plan` into `db` and `uploadsDir` inside a single SQLite transaction.
 * Existing `external_refs` rows are skipped (never overwriting StageManifest edits);
 * rows whose `sourceRowHash` changed since initial import are counted for diagnostics.
 */
export async function applySnipeItImportPlan(
  db: DatabaseAdapter,
  uploadsDir: string,
  plan: SnipeItImportPlan,
  sourceFilename: string,
  nowIso: string = new Date().toISOString(),
): Promise<ApplySnipeItImportResult> {
  const stamp = normalizeInstant(nowIso);
  let insertedExternalRefs = 0;
  let skippedExistingRefs = 0;
  let changedSourceHashRefs = 0;
  let blobsWritten = 0;

  // Check existing external_refs before inserting
  const existingRefs = new Map<string, { internalId: string; sourceRowHash: string | null }>();
  for (const row of db.all<{
    external_entity: string;
    external_id: string;
    internal_id: string;
    metadata_json: string;
  }>(
    `SELECT external_entity, external_id, internal_id, metadata_json
     FROM external_refs WHERE source = 'snipeit'`,
  )) {
    let hash: string | null = null;
    try {
      const meta = JSON.parse(row.metadata_json) as { sourceRowHash?: string };
      hash = meta.sourceRowHash ?? null;
    } catch {
      // Malformed metadata_json; leave hash null
    }
    existingRefs.set(`${row.external_entity}:${row.external_id}`, {
      internalId: row.internal_id,
      sourceRowHash: hash,
    });
  }

  // Write attachment blobs to disk first (content-addressed, idempotent)
  for (const blob of plan.attachments) {
    if (writeBlobIfMissing(uploadsDir, blob.attachment.storagePath, blob.data)) {
      blobsWritten++;
    }
  }

  // Archive raw SQL dump blob
  const dumpSha = await sha256Hex(plan.sqlDumpBytes);
  const dumpStoragePath = `blobs/${dumpSha.slice(0, 2)}/${dumpSha}`;
  if (writeBlobIfMissing(uploadsDir, dumpStoragePath, plan.sqlDumpBytes)) {
    blobsWritten++;
  }

  const importRunId = createId();

  // Map internal IDs from plan -> existing internal IDs if already imported
  const skipInternalIds = new Set<string>();
  const internalIdRemap = new Map<string, string>();
  for (const ref of plan.externalRefs) {
    const key = `${ref.externalEntity}:${ref.externalId}`;
    const prev = existingRefs.get(key);
    if (prev) {
      skippedExistingRefs++;
      skipInternalIds.add(ref.internalId);
      internalIdRemap.set(ref.internalId, prev.internalId);
      if (prev.sourceRowHash && prev.sourceRowHash !== ref.sourceRowHash) {
        changedSourceHashRefs++;
      }
    }
  }

  db.transaction(() => {
    for (const m of plan.manufacturers) {
      if (skipInternalIds.has(m.id)) continue;
      db.run(
        `INSERT OR IGNORE INTO manufacturers (id, slug, name, url, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        m.id,
        m.slug,
        m.name,
        m.url,
        m.notes,
        m.createdAt,
        m.updatedAt,
      );
    }

    for (const s of plan.suppliers) {
      if (skipInternalIds.has(s.id)) continue;
      db.run(
        `INSERT OR IGNORE INTO suppliers (id, name, url, contact_info, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        s.id,
        s.name,
        s.url,
        s.contactInfo,
        s.notes,
        s.createdAt,
        s.updatedAt,
      );
    }

    for (const l of plan.locations) {
      if (skipInternalIds.has(l.id)) continue;
      db.run(
        `INSERT OR IGNORE INTO locations (id, name, parent_location_id, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        l.id,
        l.name,
        l.parentLocationId,
        l.notes,
        l.createdAt,
        l.updatedAt,
      );
    }

    for (const c of plan.categories) {
      if (skipInternalIds.has(c.id)) continue;
      db.run(
        `INSERT OR IGNORE INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
        c.id,
        c.slug,
        c.name,
        c.specSchemaKey,
        c.defaultTrackingMode,
        c.sortOrder,
      );
    }

    // Insert attachments first so item_models.image_attachment_id FK succeeds.
    // Remap entityId for already-imported entities so re-running import safely backfills
    // newly extracted attachments (e.g. PDF manuals) without creating duplicates.
    for (const blob of plan.attachments) {
      const a = blob.attachment;
      const targetEntityId = internalIdRemap.get(a.entityId) ?? a.entityId;
      const existingAtt = db.get<{ id: string }>(
        `SELECT id FROM attachments
         WHERE entity_type = ? AND entity_id = ? AND sha256 = ? AND filename = ?`,
        a.entityType,
        targetEntityId,
        a.sha256,
        a.filename,
      );
      if (existingAtt) continue;
      db.run(
        `INSERT OR IGNORE INTO attachments
         (id, entity_type, entity_id, kind, filename, mime_type, byte_size, sha256, storage_path, source_url, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        a.id,
        a.entityType,
        targetEntityId,
        a.kind,
        a.filename,
        a.mimeType,
        a.byteSize,
        a.sha256,
        a.storagePath,
        a.sourceUrl,
        JSON.stringify(a.metadata),
        a.createdAt,
      );
    }

    for (const m of plan.models) {
      if (skipInternalIds.has(m.id)) continue;
      db.run(
        `INSERT OR IGNORE INTO item_models
         (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, is_public,
          default_replacement_cost_cents, weight_grams, image_attachment_id, wss_builtin_speaker_id,
          specs_json, ports_json, requirements_json, provides_json, provides_internally_json,
          enrichment_status, archived_at, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        m.id,
        m.slug,
        m.name,
        m.modelNumber,
        m.manufacturerId,
        m.categoryId,
        m.trackingMode,
        m.isContainer ? 1 : 0,
        m.isPublic ? 1 : 0,
        m.defaultReplacementCostCents,
        m.weightGrams,
        m.imageAttachmentId,
        m.wssBuiltinSpeakerId,
        JSON.stringify(m.specs),
        JSON.stringify(m.ports),
        JSON.stringify(m.requirements),
        JSON.stringify(m.provides),
        JSON.stringify(m.providesInternally),
        m.enrichmentStatus,
        m.archivedAt,
        m.notes,
        m.createdAt,
        m.updatedAt,
      );
    }

    // Insert all units first with parent_unit_id = NULL, then wire parent_unit_id to avoid FK order issues
    for (const u of plan.units) {
      if (skipInternalIds.has(u.id)) continue;
      db.run(
        `INSERT OR IGNORE INTO asset_units
         (id, model_id, asset_tag, name, serial, order_number, parent_unit_id, mount_kind, home_location_id,
          purchase_cost_cents, purchase_date, supplier_id, warranty_months, weight_grams_override,
          spec_overrides_json, status, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        u.id,
        u.modelId,
        u.assetTag,
        u.name,
        u.serial,
        u.orderNumber,
        u.homeLocationId,
        u.purchaseCostCents,
        u.purchaseDate,
        u.supplierId,
        u.warrantyMonths,
        u.weightGramsOverride,
        JSON.stringify(u.specOverrides),
        u.status,
        u.notes,
        u.createdAt,
        u.updatedAt,
      );
    }

    for (const u of plan.units) {
      if (skipInternalIds.has(u.id) || !u.parentUnitId || !u.mountKind) continue;
      db.run(
        `UPDATE asset_units SET parent_unit_id = ?, mount_kind = ? WHERE id = ?`,
        u.parentUnitId,
        u.mountKind,
        u.id,
      );
    }

    for (const b of plan.bulkStock) {
      if (skipInternalIds.has(b.modelId)) continue;
      db.run(
        `INSERT OR IGNORE INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        b.id,
        b.modelId,
        b.locationId,
        b.containerUnitId,
        b.quantity,
        b.notes,
        b.updatedAt,
      );
    }

    for (const k of plan.kits) {
      if (skipInternalIds.has(k.id)) continue;
      db.run(
        `INSERT OR IGNORE INTO kits (id, slug, name, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        k.id,
        k.slug,
        k.name,
        k.description,
        k.createdAt,
        k.updatedAt,
      );
    }

    for (const ki of plan.kitItems) {
      if (skipInternalIds.has(ki.kitId)) continue;
      db.run(
        `INSERT OR IGNORE INTO kit_items (id, kit_id, model_id, pinned_unit_id, quantity, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        ki.id,
        ki.kitId,
        ki.modelId,
        ki.pinnedUnitId,
        ki.quantity,
        ki.notes,
      );
    }

    if (skippedExistingRefs === 0) {
      for (const iss of plan.issues) {
        db.run(
          `INSERT OR IGNORE INTO unit_issues
           (id, unit_id, title, description, severity, status, reported_event_id, created_at, resolved_at, resolution_notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          iss.id,
          iss.unitId,
          iss.title,
          iss.description,
          iss.severity,
          iss.status,
          iss.reportedEventId,
          iss.createdAt,
          iss.resolvedAt,
          iss.resolutionNotes,
        );
      }

      for (const log of plan.activityLogs) {
        db.run(
          `INSERT OR IGNORE INTO activity_logs
           (id, entity_type, entity_id, action, actor_user_id, actor_token_id, summary, details_json, sensitive_details_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          log.id,
          log.entityType,
          log.entityId,
          log.action,
          log.actorUserId,
          log.actorTokenId,
          log.summary,
          JSON.stringify(log.details),
          log.sensitiveDetails ? JSON.stringify(log.sensitiveDetails) : null,
          log.createdAt,
        );
      }
    }

    for (const ref of plan.externalRefs) {
      const key = `${ref.externalEntity}:${ref.externalId}`;
      if (existingRefs.has(key)) continue;
      db.run(
        `INSERT INTO external_refs (source, external_entity, external_id, internal_entity, internal_id, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
        ref.source,
        ref.externalEntity,
        ref.externalId,
        ref.internalEntity,
        ref.internalId,
        JSON.stringify({ sourceRowHash: ref.sourceRowHash, rawRow: ref.rawRow }),
      );
      insertedExternalRefs++;
    }

    // Archive raw SQL dump attachment + import_runs row
    const dumpAttId = createId();
    db.run(
      `INSERT INTO attachments
       (id, entity_type, entity_id, kind, filename, mime_type, byte_size, sha256, storage_path, source_url, metadata_json, created_at)
       VALUES (?, 'import', ?, 'import_dump', ?, 'application/sql', ?, ?, ?, NULL, '{}', ?)`,
      dumpAttId,
      importRunId,
      plan.sqlDumpFilename,
      plan.sqlDumpBytes.byteLength,
      dumpSha,
      dumpStoragePath,
      stamp,
    );

    db.run(
      `INSERT INTO import_runs (id, source, filename, summary_json, raw_dump_attachment_id, created_at)
       VALUES (?, 'snipeit', ?, ?, ?, ?)`,
      importRunId,
      sourceFilename,
      JSON.stringify({
        tableAccounting: plan.tableAccounting,
        warnings: plan.warnings,
        insertedExternalRefs,
        skippedExistingRefs,
        changedSourceHashRefs,
      }),
      dumpAttId,
      stamp,
    );
  });

  return {
    importRunId,
    insertedExternalRefs,
    skippedExistingRefs,
    changedSourceHashRefs,
    blobsWritten,
  };
}
