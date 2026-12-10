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
} from '@stagemanifest/core';
import { detectMimeFromMagicBytes } from '@stagemanifest/snipeit-import';
import type { DatabaseAdapter } from '../db/adapter.js';

const INLINE_ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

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

function sanitizeFilename(raw: string): string {
  const base = path
    .basename(raw)
    .replace(/[^\w.\- ()]+/g, '_')
    .trim();
  return base || 'upload.bin';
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
  const filename = sanitizeFilename(input.filename);
  const detectedMime = detectMimeFromMagicBytes(input.data, filename);
  const mimeType =
    detectedMime !== 'application/octet-stream'
      ? detectedMime
      : input.declaredMimeType?.split(';')[0]?.trim().toLowerCase() || 'application/octet-stream';

  let metadata: Record<string, unknown> = {};
  if (input.kind === 'wss_speaker' && filename.toLowerCase().endsWith('.json')) {
    const parsed = parseWssSpeakerJson(new TextDecoder('utf-8').decode(input.data));
    metadata = { acousticSummary: buildAcousticProfileSummary(parsed), speakerId: parsed.id };
  }

  const sha256 = createHash('sha256').update(input.data).digest('hex');
  const storagePath = `blobs/${sha256.slice(0, 2)}/${sha256}`;
  const fullPath = path.join(uploadsDir, storagePath);

  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, input.data);
  }

  const attachment: Attachment = {
    id: createId(),
    entityType: input.entityType,
    entityId: input.entityId,
    kind: input.kind,
    filename,
    mimeType,
    byteSize: input.data.byteLength,
    sha256,
    storagePath,
    sourceUrl: input.sourceUrl ?? null,
    metadata,
    createdAt: normalizeInstant(input.nowIso ?? new Date()),
  };

  db.run(
    `INSERT INTO attachments
     (id, entity_type, entity_id, kind, filename, mime_type, byte_size, sha256, storage_path, source_url, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    attachment.id,
    attachment.entityType,
    attachment.entityId,
    attachment.kind,
    attachment.filename,
    attachment.mimeType,
    attachment.byteSize,
    attachment.sha256,
    attachment.storagePath,
    attachment.sourceUrl,
    JSON.stringify(attachment.metadata),
    attachment.createdAt,
  );

  return attachment;
}

/**
 * Returns safe HTTP download/inline headers for an attachment (`SEC4`).
 * Forces `Content-Disposition: attachment` for SVGs, JSON, GLL, and all non-allowlisted types.
 */
export function buildAttachmentResponseHeaders(
  attachment: Pick<Attachment, 'filename' | 'mimeType' | 'byteSize'>,
): Record<string, string> {
  const isInline = INLINE_ALLOWED_MIMES.has(attachment.mimeType);
  const disposition = isInline ? 'inline' : 'attachment';
  const safeName = attachment.filename.replace(/["\\\r\n]/g, '_');

  // Omit `sandbox` on application/pdf so Chrome's built-in PDF viewer renders inline (SEC4).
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

  const liveShas = new Set<string>(
    db.all<{ sha256: string }>('SELECT DISTINCT sha256 FROM attachments').map((r) => r.sha256),
  );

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

  return { scanned, deleted };
}
