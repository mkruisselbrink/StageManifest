// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Content-addressed raw-binary attachment storage (`uploads/blobs/<ab>/<sha256>`),
 * safe MIME/CSP response headers, `.wss-speaker.json` metadata caching, and
 * periodic mark-and-sweep orphan blob GC (`C7`).
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildAcousticProfileSummary,
  createId,
  normalizeInstant,
  parseWssSpeakerJson,
  type Attachment,
  type AttachmentEntityType,
  type AttachmentKind,
  type StagedProposalAttachment,
  type StagedProposalAttachmentKind,
  type StagedUnitProposalAttachment,
  type StagedUnitProposalAttachmentKind,
} from '@stagemanifest/core';
import { eq, sql } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  attachments,
  enrichmentProposalAttachments,
  itemModels,
  modelCreationProposalAttachments,
  unitCreationProposalAttachments,
  unitEnrichmentProposalAttachments,
} from '../db/schema.js';
import { HttpError } from '../http/router.js';
import { deleteThumbnailsForSha, gcOrphanThumbnails } from './thumbnails.js';

const INLINE_ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const PHOTO_ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

/**
 * Inspects leading magic bytes ONLY (never filename extension or `Content-Type`)
 * to identify known safe raster image and PDF payloads.
 */
function detectStrictMagicMime(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'image/gif';
  }
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return 'application/pdf';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

/** Returns true when `bytes` have verified raster image magic bytes (JPEG, PNG, WebP, or GIF). */
export function isVerifiedImageBytes(bytes: Uint8Array): boolean {
  const magic = detectStrictMagicMime(bytes);
  return magic !== null && PHOTO_ALLOWED_MIMES.has(magic);
}

/** Returns true when `bytes` begin with the `%PDF-` magic header. */
export function isVerifiedPdfBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

/** Input for persisting a raw-binary attachment upload. */
export interface SaveAttachmentInput {
  readonly entityType: AttachmentEntityType;
  readonly entityId: string;
  readonly kind: AttachmentKind;
  readonly filename: string;
  readonly declaredMimeType?: string;
  readonly sourceUrl?: string | null;
  readonly data: Uint8Array;
  readonly nowIso?: string;
}

/** Input for staging a raw-binary attachment on a pending enrichment proposal. */
export interface SaveStagedProposalAttachmentInput {
  readonly proposalId: string;
  readonly modelId: string;
  readonly kind: StagedProposalAttachmentKind;
  readonly filename: string;
  readonly declaredMimeType?: string;
  readonly sourceUrl?: string | null;
  readonly data: Uint8Array;
  readonly nowIso?: string;
}

function sanitizeFilename(raw: string): string {
  const base = path
    .basename(raw)
    .replace(/[^\w.\- ()]+/g, '_')
    .trim();
  return base || 'upload.bin';
}

/** Validates magic bytes/MIME, parses acoustic JSON metadata, and writes content-addressed blob. */
export function prepareAndWriteBlob(
  uploadsDir: string,
  input: {
    readonly kind: AttachmentKind;
    readonly filename: string;
    readonly declaredMimeType?: string;
    readonly data: Uint8Array;
  },
): {
  readonly filename: string;
  readonly mimeType: string;
  readonly sha256: string;
  readonly storagePath: string;
  readonly metadata: Record<string, unknown>;
} {
  const filename = sanitizeFilename(input.filename);
  const magicMime = detectStrictMagicMime(input.data);
  const declared = input.declaredMimeType?.split(';')[0]?.trim().toLowerCase() ?? '';
  // Never grant an inline-rendered MIME via extension or Content-Type unless leading magic bytes match.
  const mimeType =
    magicMime ??
    (declared && !INLINE_ALLOWED_MIMES.has(declared) && declared !== 'text/html'
      ? declared
      : 'application/octet-stream');

  let metadata: Record<string, unknown> = {};
  if (input.kind === 'wss_speaker' && filename.toLowerCase().endsWith('.json')) {
    try {
      const parsed = parseWssSpeakerJson(new TextDecoder('utf-8').decode(input.data));
      metadata = { acousticSummary: buildAcousticProfileSummary(parsed), speakerId: parsed.id };
    } catch (err) {
      throw new HttpError(
        400,
        'invalid_wss_speaker',
        err instanceof Error ? err.message : 'Invalid WebSpeakerSim speaker JSON.',
      );
    }
  }

  const sha256 = createHash('sha256').update(input.data).digest('hex');
  const storagePath = `blobs/${sha256.slice(0, 2)}/${sha256}`;
  const fullPath = path.join(uploadsDir, storagePath);

  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, input.data);
  }

  return { filename, mimeType, sha256, storagePath, metadata };
}

/**
 * Validates and persists a raw-binary attachment under `uploadsDir/blobs/<ab>/<sha256>`
 * and inserts its metadata row into `attachments`.
 */
export function saveAttachment(
  db: DatabaseAdapter,
  uploadsDir: string,
  input: SaveAttachmentInput,
): Attachment {
  const prepared = prepareAndWriteBlob(uploadsDir, input);

  const attachment: Attachment = {
    id: createId(),
    entityType: input.entityType,
    entityId: input.entityId,
    kind: input.kind,
    filename: prepared.filename,
    mimeType: prepared.mimeType,
    byteSize: input.data.byteLength,
    sha256: prepared.sha256,
    storagePath: prepared.storagePath,
    sourceUrl: input.sourceUrl ?? null,
    metadata: prepared.metadata,
    createdAt: normalizeInstant(input.nowIso ?? new Date()),
  };

  db.orm
    .insert(attachments)
    .values({
      id: attachment.id,
      entityType: attachment.entityType,
      entityId: attachment.entityId,
      kind: attachment.kind,
      filename: attachment.filename,
      mimeType: attachment.mimeType,
      byteSize: attachment.byteSize,
      sha256: attachment.sha256,
      storagePath: attachment.storagePath,
      sourceUrl: attachment.sourceUrl,
      metadata: { ...attachment.metadata },
      createdAt: attachment.createdAt,
    })
    .run();

  return attachment;
}

/**
 * Validates and persists a content-addressed blob staged on an enrichment proposal
 * without exposing it on the live model until approved in `/enrichment`.
 */
export function saveStagedProposalAttachment(
  db: DatabaseAdapter,
  uploadsDir: string,
  input: SaveStagedProposalAttachmentInput,
): StagedProposalAttachment {
  const prepared = prepareAndWriteBlob(uploadsDir, input);
  const staged: StagedProposalAttachment = {
    id: createId(),
    proposalId: input.proposalId,
    modelId: input.modelId,
    kind: input.kind,
    filename: prepared.filename,
    mimeType: prepared.mimeType,
    byteSize: input.data.byteLength,
    sha256: prepared.sha256,
    storagePath: prepared.storagePath,
    sourceUrl: input.sourceUrl ?? null,
    metadata: prepared.metadata,
    createdAt: normalizeInstant(input.nowIso ?? new Date()),
  };

  db.orm
    .insert(enrichmentProposalAttachments)
    .values({
      id: staged.id,
      proposalId: staged.proposalId,
      modelId: staged.modelId,
      kind: staged.kind,
      filename: staged.filename,
      mimeType: staged.mimeType,
      byteSize: staged.byteSize,
      sha256: staged.sha256,
      storagePath: staged.storagePath,
      sourceUrl: staged.sourceUrl,
      metadata: { ...staged.metadata },
      createdAt: staged.createdAt,
    })
    .run();

  return staged;
}

/**
 * Promotes a staged proposal attachment into a live model `attachments` row
 * (and sets `itemModels.imageAttachmentId` if promoting a photo for a model without one).
 */
export function promoteStagedProposalAttachment(
  orm: Pick<DatabaseAdapter['orm'], 'insert' | 'update' | 'delete'>,
  staged: StagedProposalAttachment,
  nowIso: string,
): Attachment {
  const promoted: Attachment = {
    id: createId(),
    entityType: 'model',
    entityId: staged.modelId,
    kind: staged.kind,
    filename: staged.filename,
    mimeType: staged.mimeType,
    byteSize: staged.byteSize,
    sha256: staged.sha256,
    storagePath: staged.storagePath,
    sourceUrl: staged.sourceUrl,
    metadata: staged.metadata,
    createdAt: normalizeInstant(nowIso),
  };

  orm
    .insert(attachments)
    .values({
      id: promoted.id,
      entityType: promoted.entityType,
      entityId: promoted.entityId,
      kind: promoted.kind,
      filename: promoted.filename,
      mimeType: promoted.mimeType,
      byteSize: promoted.byteSize,
      sha256: promoted.sha256,
      storagePath: promoted.storagePath,
      sourceUrl: promoted.sourceUrl,
      metadata: { ...promoted.metadata },
      createdAt: promoted.createdAt,
    })
    .run();

  if (staged.kind === 'photo') {
    orm
      .update(itemModels)
      .set({
        imageAttachmentId: sql`COALESCE(${itemModels.imageAttachmentId}, ${promoted.id})`,
      })
      .where(eq(itemModels.id, staged.modelId))
      .run();
  }

  orm
    .delete(enrichmentProposalAttachments)
    .where(eq(enrichmentProposalAttachments.id, staged.id))
    .run();

  return promoted;
}

/** Stages a binary attachment on a pending `unit_enrichment_proposals` row. */
export function saveStagedUnitProposalAttachment(
  db: DatabaseAdapter,
  uploadsDir: string,
  input: {
    readonly proposalId: string;
    readonly unitId: string;
    readonly kind: StagedUnitProposalAttachmentKind;
    readonly filename: string;
    readonly data: Buffer;
    readonly sourceUrl?: string | null;
    readonly nowIso?: string;
  },
): StagedUnitProposalAttachment {
  const prepared = prepareAndWriteBlob(uploadsDir, input);
  const staged: StagedUnitProposalAttachment = {
    id: createId(),
    proposalId: input.proposalId,
    unitId: input.unitId,
    kind: input.kind,
    filename: prepared.filename,
    mimeType: prepared.mimeType,
    byteSize: input.data.byteLength,
    sha256: prepared.sha256,
    storagePath: prepared.storagePath,
    sourceUrl: input.sourceUrl ?? null,
    metadata: prepared.metadata,
    createdAt: normalizeInstant(input.nowIso ?? new Date()),
  };
  db.orm
    .insert(unitEnrichmentProposalAttachments)
    .values({ ...staged, metadata: { ...staged.metadata } })
    .run();
  return staged;
}

/** Promotes an approved staged unit proposal attachment into `attachments` (`entityType = 'unit'`). */
export function promoteStagedUnitProposalAttachment(
  orm: Pick<DatabaseAdapter['orm'], 'insert' | 'delete'>,
  staged: StagedUnitProposalAttachment,
  nowIso: string,
): Attachment {
  const promoted: Attachment = {
    id: createId(),
    entityType: 'unit',
    entityId: staged.unitId,
    kind: staged.kind,
    filename: staged.filename,
    mimeType: staged.mimeType,
    byteSize: staged.byteSize,
    sha256: staged.sha256,
    storagePath: staged.storagePath,
    sourceUrl: staged.sourceUrl,
    metadata: staged.metadata,
    createdAt: normalizeInstant(nowIso),
  };
  orm
    .insert(attachments)
    .values({ ...promoted, metadata: { ...promoted.metadata } })
    .run();
  orm
    .delete(unitEnrichmentProposalAttachments)
    .where(eq(unitEnrichmentProposalAttachments.id, staged.id))
    .run();
  return promoted;
}

/**
 * Immediately unlinks blob files for `sha256List` when no row in either `attachments`
 * or `enrichment_proposal_attachments` still references them.
 */
export function cleanupUnreferencedBlobs(
  db: DatabaseAdapter,
  uploadsDir: string,
  sha256List: readonly string[],
): number {
  let deleted = 0;
  for (const sha of new Set(sha256List)) {
    const liveRef = db.orm
      .select({ id: attachments.id })
      .from(attachments)
      .where(eq(attachments.sha256, sha))
      .get();
    if (liveRef) continue;
    const stagedRef = db.orm
      .select({ id: enrichmentProposalAttachments.id })
      .from(enrichmentProposalAttachments)
      .where(eq(enrichmentProposalAttachments.sha256, sha))
      .get();
    if (stagedRef) continue;
    const unitStagedRef = db.orm
      .select({ id: unitEnrichmentProposalAttachments.id })
      .from(unitEnrichmentProposalAttachments)
      .where(eq(unitEnrichmentProposalAttachments.sha256, sha))
      .get();
    if (unitStagedRef) continue;
    const fullPath = path.join(uploadsDir, 'blobs', sha.slice(0, 2), sha);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      deleted++;
    }
    deleteThumbnailsForSha(uploadsDir, sha);
  }
  return deleted;
}

/**
 * Returns safe HTTP download/inline headers for an attachment.
 * Forces `Content-Disposition: attachment` for SVGs, JSON, GLL, and all non-allowlisted types.
 */
export function buildAttachmentResponseHeaders(
  attachment: Pick<Attachment, 'filename' | 'mimeType' | 'byteSize'>,
): Record<string, string> {
  const isInline = INLINE_ALLOWED_MIMES.has(attachment.mimeType);
  const disposition = isInline ? 'inline' : 'attachment';
  const safeName = attachment.filename.replace(/["\\\r\n]/g, '_');

  // Omit `sandbox` on application/pdf so Chrome's built-in PDF viewer renders inline.
  const csp =
    attachment.mimeType === 'application/pdf'
      ? "default-src 'none'; frame-ancestors 'self'"
      : "default-src 'none'; sandbox";

  return {
    'Content-Type': attachment.mimeType,
    'Content-Length': String(attachment.byteSize),
    'Content-Disposition': `${disposition}; filename="${safeName}"`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': csp,
    'Cache-Control': 'private, no-store',
  };
}

/**
 * Mark-and-sweep garbage collector removing blob files under `uploadsDir/blobs/`
 * that have zero `attachments` rows and are older than `minAgeMs` (default 15 minutes, `C7`).
 */
export function gcOrphanBlobs(
  db: DatabaseAdapter,
  uploadsDir: string,
  minAgeMs: number = 15 * 60 * 1000,
  nowMs: number = Date.now(),
): { readonly scanned: number; readonly deleted: number } {
  const blobsRoot = path.join(uploadsDir, 'blobs');
  if (!fs.existsSync(blobsRoot)) return { scanned: 0, deleted: 0 };

  const liveShas = new Set<string>([
    ...db.orm
      .selectDistinct({ sha256: attachments.sha256 })
      .from(attachments)
      .all()
      .map((r) => r.sha256),
    ...db.orm
      .selectDistinct({ sha256: enrichmentProposalAttachments.sha256 })
      .from(enrichmentProposalAttachments)
      .all()
      .map((r) => r.sha256),
    ...db.orm
      .selectDistinct({ sha256: unitEnrichmentProposalAttachments.sha256 })
      .from(unitEnrichmentProposalAttachments)
      .all()
      .map((r) => r.sha256),
    ...db.orm
      .selectDistinct({ sha256: modelCreationProposalAttachments.sha256 })
      .from(modelCreationProposalAttachments)
      .all()
      .map((r) => r.sha256),
    ...db.orm
      .selectDistinct({ sha256: unitCreationProposalAttachments.sha256 })
      .from(unitCreationProposalAttachments)
      .all()
      .map((r) => r.sha256),
  ]);

  let scanned = 0;
  let deleted = 0;

  for (const bucket of fs.readdirSync(blobsRoot, { withFileTypes: true })) {
    if (!bucket.isDirectory()) continue;
    const bucketDir = path.join(blobsRoot, bucket.name);
    for (const file of fs.readdirSync(bucketDir, { withFileTypes: true })) {
      if (!file.isFile()) continue;
      scanned++;
      if (liveShas.has(file.name)) continue;
      const full = path.join(bucketDir, file.name);
      const stat = fs.statSync(full);
      if (nowMs - stat.mtimeMs >= minAgeMs) {
        fs.unlinkSync(full);
        deleted++;
      }
    }
  }

  deleted += gcOrphanThumbnails(uploadsDir, liveShas, minAgeMs, nowMs);

  return { scanned, deleted };
}
