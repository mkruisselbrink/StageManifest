// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Staged attachment storage, promotion, and blob cleanup helpers for
 * `model_creation_proposal_attachments` and `unit_creation_proposal_attachments`.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  createId,
  type Attachment,
  type StagedModelCreationAttachment,
  type StagedProposalAttachmentKind,
  type StagedUnitCreationAttachment,
  type StagedUnitProposalAttachmentKind,
} from '@stagemanifest/core';
import { eq } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  attachments,
  enrichmentProposalAttachments,
  modelCreationProposalAttachments,
  unitCreationProposalAttachments,
  unitEnrichmentProposalAttachments,
} from '../db/schema.js';
import { prepareAndWriteBlob } from './attachments.js';

/** Stages a binary attachment on a pending `model_creation_proposals` row. */
export function saveStagedModelCreationAttachment(
  db: DatabaseAdapter,
  uploadsDir: string,
  input: {
    readonly proposalId: string;
    readonly kind: StagedProposalAttachmentKind;
    readonly filename: string;
    readonly declaredMimeType?: string;
    readonly data: Uint8Array;
    readonly sourceUrl?: string | null;
  },
): StagedModelCreationAttachment {
  const prep = prepareAndWriteBlob(uploadsDir, {
    kind: input.kind,
    filename: input.filename,
    declaredMimeType: input.declaredMimeType,
    data: input.data,
  });
  const id = createId();
  const createdAt = new Date().toISOString();
  db.orm
    .insert(modelCreationProposalAttachments)
    .values({
      id,
      proposalId: input.proposalId,
      kind: input.kind,
      filename: prep.filename,
      mimeType: prep.mimeType,
      byteSize: input.data.byteLength,
      sha256: prep.sha256,
      storagePath: prep.storagePath,
      sourceUrl: input.sourceUrl?.trim() || null,
      metadata: prep.metadata,
      createdAt,
    })
    .run();
  return db.orm
    .select()
    .from(modelCreationProposalAttachments)
    .where(eq(modelCreationProposalAttachments.id, id))
    .get()!;
}

/** Stages a binary attachment (including `'receipt'`) on a pending `unit_creation_proposals` row. */
export function saveStagedUnitCreationAttachment(
  db: DatabaseAdapter,
  uploadsDir: string,
  input: {
    readonly proposalId: string;
    readonly kind: StagedUnitProposalAttachmentKind;
    readonly filename: string;
    readonly declaredMimeType?: string;
    readonly data: Uint8Array;
    readonly sourceUrl?: string | null;
  },
): StagedUnitCreationAttachment {
  const prep = prepareAndWriteBlob(uploadsDir, {
    kind: input.kind,
    filename: input.filename,
    declaredMimeType: input.declaredMimeType,
    data: input.data,
  });
  const id = createId();
  const createdAt = new Date().toISOString();
  db.orm
    .insert(unitCreationProposalAttachments)
    .values({
      id,
      proposalId: input.proposalId,
      kind: input.kind,
      filename: prep.filename,
      mimeType: prep.mimeType,
      byteSize: input.data.byteLength,
      sha256: prep.sha256,
      storagePath: prep.storagePath,
      sourceUrl: input.sourceUrl?.trim() || null,
      metadata: prep.metadata,
      createdAt,
    })
    .run();
  return db.orm
    .select()
    .from(unitCreationProposalAttachments)
    .where(eq(unitCreationProposalAttachments.id, id))
    .get()!;
}

/** Promotes staged creation attachments onto one or more newly created models/units (sharing one SHA-256 blob). */
export function promoteStagedCreationAttachments(
  tx: Pick<DatabaseAdapter['orm'], 'insert'>,
  entityType: 'model' | 'unit',
  entityIds: readonly string[],
  stagedList: readonly (StagedModelCreationAttachment | StagedUnitCreationAttachment)[],
  nowIso: string,
): Attachment[] {
  const created: Attachment[] = [];
  for (const entityId of entityIds) {
    for (const s of stagedList) {
      const att: Attachment = {
        id: createId(),
        entityType,
        entityId,
        kind: s.kind,
        filename: s.filename,
        mimeType: s.mimeType,
        byteSize: s.byteSize,
        sha256: s.sha256,
        storagePath: s.storagePath,
        sourceUrl: s.sourceUrl,
        metadata: s.metadata,
        createdAt: nowIso,
      };
      tx.insert(attachments)
        .values({
          id: att.id,
          entityType: att.entityType,
          entityId: att.entityId,
          kind: att.kind,
          filename: att.filename,
          mimeType: att.mimeType,
          byteSize: att.byteSize,
          sha256: att.sha256,
          storagePath: att.storagePath,
          sourceUrl: att.sourceUrl,
          metadata: { ...att.metadata },
          createdAt: att.createdAt,
        })
        .run();
      created.push(att);
    }
  }
  return created;
}

/** Removes staged blobs from disk if no live attachment or staged proposal still references their SHA-256. */
export function cleanupCreationStagedBlobs(
  db: DatabaseAdapter,
  uploadsDir: string,
  candidateShas: readonly string[],
): void {
  const uniqueShas = [...new Set(candidateShas)];
  for (const sha of uniqueShas) {
    const stillLive =
      db.orm
        .select({ id: attachments.id })
        .from(attachments)
        .where(eq(attachments.sha256, sha))
        .get() ||
      db.orm
        .select({ id: enrichmentProposalAttachments.id })
        .from(enrichmentProposalAttachments)
        .where(eq(enrichmentProposalAttachments.sha256, sha))
        .get() ||
      db.orm
        .select({ id: unitEnrichmentProposalAttachments.id })
        .from(unitEnrichmentProposalAttachments)
        .where(eq(unitEnrichmentProposalAttachments.sha256, sha))
        .get() ||
      db.orm
        .select({ id: modelCreationProposalAttachments.id })
        .from(modelCreationProposalAttachments)
        .where(eq(modelCreationProposalAttachments.sha256, sha))
        .get() ||
      db.orm
        .select({ id: unitCreationProposalAttachments.id })
        .from(unitCreationProposalAttachments)
        .where(eq(unitCreationProposalAttachments.sha256, sha))
        .get();
    if (!stillLive) {
      const full = path.join(uploadsDir, 'blobs', sha.slice(0, 2), sha);
      if (fs.existsSync(full)) {
        fs.unlinkSync(full);
      }
    }
  }
}
