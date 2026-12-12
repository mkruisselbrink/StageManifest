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
import { and, eq } from 'drizzle-orm';
import type { DatabaseAdapter } from './adapter.js';
import {
  activityLogs,
  assetUnits,
  attachments,
  bulkStock,
  categories,
  externalRefs,
  importRuns,
  itemModels,
  kitItems,
  kits,
  locations,
  manufacturers,
  suppliers,
  unitIssues,
} from './schema.js';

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
  for (const row of db.orm
    .select()
    .from(externalRefs)
    .where(eq(externalRefs.source, 'snipeit'))
    .all()) {
    const hash =
      typeof row.metadata?.sourceRowHash === 'string' ? row.metadata.sourceRowHash : null;
    existingRefs.set(`${row.externalEntity}:${row.externalId}`, {
      internalId: row.internalId,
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

  db.orm.transaction((tx) => {
    for (const m of plan.manufacturers) {
      if (skipInternalIds.has(m.id)) continue;
      tx.insert(manufacturers)
        .values({ ...m })
        .onConflictDoNothing()
        .run();
    }

    for (const s of plan.suppliers) {
      if (skipInternalIds.has(s.id)) continue;
      tx.insert(suppliers)
        .values({ ...s })
        .onConflictDoNothing()
        .run();
    }

    for (const l of plan.locations) {
      if (skipInternalIds.has(l.id)) continue;
      tx.insert(locations)
        .values({ ...l })
        .onConflictDoNothing()
        .run();
    }

    for (const c of plan.categories) {
      if (skipInternalIds.has(c.id)) continue;
      tx.insert(categories)
        .values({ ...c })
        .onConflictDoNothing()
        .run();
    }

    // Insert attachments first so item_models.image_attachment_id FK succeeds.
    // Remap entityId for already-imported entities so re-running import safely backfills
    // newly extracted attachments (e.g. PDF manuals) without creating duplicates.
    for (const blob of plan.attachments) {
      const a = blob.attachment;
      const targetEntityId = internalIdRemap.get(a.entityId) ?? a.entityId;
      const existingAtt = tx
        .select({ id: attachments.id })
        .from(attachments)
        .where(
          and(
            eq(attachments.entityType, a.entityType),
            eq(attachments.entityId, targetEntityId),
            eq(attachments.sha256, a.sha256),
            eq(attachments.filename, a.filename),
          ),
        )
        .get();
      if (existingAtt) continue;
      tx.insert(attachments)
        .values({
          id: a.id,
          entityType: a.entityType,
          entityId: targetEntityId,
          kind: a.kind,
          filename: a.filename,
          mimeType: a.mimeType,
          byteSize: a.byteSize,
          sha256: a.sha256,
          storagePath: a.storagePath,
          sourceUrl: a.sourceUrl,
          metadata: { ...a.metadata },
          createdAt: a.createdAt,
        })
        .onConflictDoNothing()
        .run();
    }

    for (const m of plan.models) {
      if (skipInternalIds.has(m.id)) continue;
      tx.insert(itemModels)
        .values({ ...m })
        .onConflictDoNothing()
        .run();
    }

    // Insert all units first with parent_unit_id = NULL, then wire parent_unit_id to avoid FK order issues
    for (const u of plan.units) {
      if (skipInternalIds.has(u.id)) continue;
      tx.insert(assetUnits)
        .values({ ...u, parentUnitId: null, mountKind: null })
        .onConflictDoNothing()
        .run();
    }

    for (const u of plan.units) {
      if (skipInternalIds.has(u.id) || !u.parentUnitId || !u.mountKind) continue;
      tx.update(assetUnits)
        .set({ parentUnitId: u.parentUnitId, mountKind: u.mountKind })
        .where(eq(assetUnits.id, u.id))
        .run();
    }

    for (const b of plan.bulkStock) {
      if (skipInternalIds.has(b.modelId)) continue;
      tx.insert(bulkStock)
        .values({ ...b })
        .onConflictDoNothing()
        .run();
    }

    for (const k of plan.kits) {
      if (skipInternalIds.has(k.id)) continue;
      tx.insert(kits)
        .values({ ...k })
        .onConflictDoNothing()
        .run();
    }

    for (const ki of plan.kitItems) {
      if (skipInternalIds.has(ki.kitId)) continue;
      tx.insert(kitItems)
        .values({ ...ki })
        .onConflictDoNothing()
        .run();
    }

    if (skippedExistingRefs === 0) {
      for (const iss of plan.issues) {
        tx.insert(unitIssues)
          .values({ ...iss })
          .onConflictDoNothing()
          .run();
      }

      for (const log of plan.activityLogs) {
        tx.insert(activityLogs)
          .values({
            ...log,
            details: { ...log.details },
            sensitiveDetails: log.sensitiveDetails ? { ...log.sensitiveDetails } : null,
          })
          .onConflictDoNothing()
          .run();
      }
    }

    for (const ref of plan.externalRefs) {
      const key = `${ref.externalEntity}:${ref.externalId}`;
      if (existingRefs.has(key)) continue;
      tx.insert(externalRefs)
        .values({
          source: ref.source,
          externalEntity: ref.externalEntity,
          externalId: ref.externalId,
          internalEntity: ref.internalEntity,
          internalId: ref.internalId,
          metadata: { sourceRowHash: ref.sourceRowHash, rawRow: ref.rawRow },
        })
        .run();
      insertedExternalRefs++;
    }

    // Archive raw SQL dump attachment + import_runs row
    const dumpAttId = createId();
    tx.insert(attachments)
      .values({
        id: dumpAttId,
        entityType: 'import',
        entityId: importRunId,
        kind: 'import_dump',
        filename: plan.sqlDumpFilename,
        mimeType: 'application/sql',
        byteSize: plan.sqlDumpBytes.byteLength,
        sha256: dumpSha,
        storagePath: dumpStoragePath,
        sourceUrl: null,
        metadata: {},
        createdAt: stamp,
      })
      .run();

    tx.insert(importRuns)
      .values({
        id: importRunId,
        source: 'snipeit',
        filename: sourceFilename,
        summary: {
          tableAccounting: plan.tableAccounting,
          warnings: plan.warnings,
          insertedExternalRefs,
          skippedExistingRefs,
          changedSourceHashRefs,
        },
        rawDumpAttachmentId: dumpAttId,
        createdAt: stamp,
      })
      .run();
  });

  return {
    importRunId,
    insertedExternalRefs,
    skippedExistingRefs,
    changedSourceHashRefs,
    blobsWritten,
  };
}
