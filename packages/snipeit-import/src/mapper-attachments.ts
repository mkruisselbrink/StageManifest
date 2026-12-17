// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Extracts Snipe-IT uploaded file attachments (PDF manuals, datasheets, receipts,
 * photos, GLL/other files) referenced by `action_logs` (`action_type = 'uploaded'`)
 * from `private_uploads/*` entries in the backup ZIP.
 */

import { createId, type AttachmentEntityType, type AttachmentKind } from '@stagemanifest/core';
import { detectMimeFromMagicBytes, sha256Hex } from './field-maps.js';
import {
  isSoftDeleted,
  nullableStr,
  strVal,
  type ImportedAttachmentBlob,
} from './mapper-helpers.js';
import type { SqlCellValue } from './mysql-dump-parser.js';

/** Indexes uploaded binary blobs by both subdir-scoped key and basename. */
export interface ZipFileLookup {
  readonly byBasename: ReadonlyMap<string, Uint8Array>;
  readonly bySubdirAndBasename: ReadonlyMap<string, Uint8Array>;
}

/** Builds a lookup map of `uploads/*` and `private_uploads/*` entries from a Snipe-IT backup ZIP. */
export function buildZipFileLookup(
  entries: readonly { readonly name: string; readonly data: Uint8Array }[],
): ZipFileLookup {
  const byBasename = new Map<string, Uint8Array>();
  const bySubdirAndBasename = new Map<string, Uint8Array>();

  for (const e of entries) {
    const normalized = e.name.replace(/\\/g, '/');
    const isUpload =
      normalized.includes('uploads/models/') ||
      normalized.includes('uploads/assets/') ||
      normalized.includes('uploads/accessories/') ||
      normalized.includes('private_uploads/');
    if (!isUpload) continue;
    const parts = normalized.split('/').filter(Boolean);
    const base = parts[parts.length - 1];
    if (!base) continue;
    byBasename.set(base, e.data);
    const subdir = parts[parts.length - 2]?.toLowerCase();
    if (subdir) {
      bySubdirAndBasename.set(`${subdir}/${base}`, e.data);
    }
  }

  return { byBasename, bySubdirAndBasename };
}

/** Infers a StageManifest `AttachmentKind` from filename, MIME type, and Snipe-IT upload note. */
function inferUploadedAttachmentKind(
  filename: string,
  mimeType: string,
  note: string,
  bytes?: Uint8Array,
): AttachmentKind {
  const lower = filename.toLowerCase();
  const combined = `${filename} ${note}`.toLowerCase();
  if (mimeType.startsWith('image/')) {
    if (/\b(polar|directivity|pickup[_\s-]*pattern|directional[_\s-]*pattern)\b/.test(combined)) {
      return 'polar_pattern_chart';
    }
    if (
      /\b(freq(?:uency)?[_\s-]*resp(?:onse)?|fr[_\s-]*(?:chart|plot|curve|graph)|response[_\s-]*curve)\b/.test(
        combined,
      )
    ) {
      return 'frequency_response_chart';
    }
    return 'photo';
  }
  const hasGllMagic =
    bytes !== undefined &&
    bytes.length >= 4 &&
    bytes[0] === 0x45 &&
    bytes[1] === 0x47 &&
    bytes[2] === 0x4c &&
    bytes[3] === 0x4c;
  if (lower.endsWith('.gll') || hasGllMagic) return 'gll_data';
  if (lower.endsWith('.wss-speaker.json')) return 'wss_speaker';
  if (lower.endsWith('.wss-project.json')) return 'wss_project';
  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) {
    if (/\b(receipt|invoice|order|purchase)\b/.test(combined)) return 'receipt';
    if (/\b(datasheet|data\s*sheet|spec\s*sheet|specs)\b/.test(combined)) return 'datasheet_pdf';
    return 'manual_pdf';
  }
  return 'other';
}

function resolveUploadTarget(
  itemTypeRaw: string,
  itemId: string,
  modelIdMap: ReadonlyMap<string, string>,
  accessoryModelIdMap: ReadonlyMap<string, string>,
  assetIdMap: ReadonlyMap<string, string>,
): { entityType: AttachmentEntityType; entityId: string; preferredSubdir: string } | null {
  const lower = itemTypeRaw.toLowerCase();
  if (lower.includes('assetmodel') || lower.endsWith('\\model') || lower === 'model') {
    const entityId = modelIdMap.get(itemId);
    return entityId ? { entityType: 'model', entityId, preferredSubdir: 'assetmodels' } : null;
  }
  if (lower.includes('accessory')) {
    const entityId = accessoryModelIdMap.get(itemId);
    return entityId ? { entityType: 'model', entityId, preferredSubdir: 'accessories' } : null;
  }
  if (lower.includes('asset')) {
    const entityId = assetIdMap.get(itemId);
    return entityId ? { entityType: 'unit', entityId, preferredSubdir: 'assets' } : null;
  }
  return null;
}

/**
 * Extracts all non-deleted `action_logs` rows with `action_type = 'uploaded'` and a `filename`,
 * resolving their binary blobs from `private_uploads/*` into `ImportedAttachmentBlob`s.
 */
export async function mapUploadedFilesFromActionLogs(
  actionLogRows: readonly Readonly<Record<string, SqlCellValue>>[],
  fileLookup: ZipFileLookup,
  modelIdMap: ReadonlyMap<string, string>,
  accessoryModelIdMap: ReadonlyMap<string, string>,
  assetIdMap: ReadonlyMap<string, string>,
  nowIso: string,
  attachments: ImportedAttachmentBlob[],
  warnings: string[],
): Promise<void> {
  const seen = new Set<string>(
    attachments.map(
      (a) => `${a.attachment.entityType}:${a.attachment.entityId}:${a.attachment.filename}`,
    ),
  );

  for (const r of actionLogRows) {
    if (isSoftDeleted(r)) continue;
    const actionType = strVal(r.action_type).trim().toLowerCase();
    const rawFilename = nullableStr(r.filename);
    if (actionType !== 'uploaded' || !rawFilename) continue;

    const itemType = strVal(r.item_type);
    const itemId = strVal(r.item_id);
    const target = resolveUploadTarget(
      itemType,
      itemId,
      modelIdMap,
      accessoryModelIdMap,
      assetIdMap,
    );
    if (!target) continue;

    const base = rawFilename.replace(/\\/g, '/').split('/').pop() ?? rawFilename;
    const dedupeKey = `${target.entityType}:${target.entityId}:${base}`;
    if (seen.has(dedupeKey)) continue;

    const blob =
      fileLookup.bySubdirAndBasename.get(`${target.preferredSubdir}/${base}`) ??
      fileLookup.byBasename.get(base);
    if (!blob) {
      warnings.push(
        `Uploaded file "${rawFilename}" for ${itemType} #${itemId} was not found in backup ZIP.`,
      );
      continue;
    }

    seen.add(dedupeKey);
    const sha256 = await sha256Hex(blob);
    const mimeType = detectMimeFromMagicBytes(blob, base);
    const note = nullableStr(r.note) ?? '';
    const kind = inferUploadedAttachmentKind(base, mimeType, note, blob);
    const createdAt = nullableStr(r.created_at)
      ? new Date(strVal(r.created_at).replace(' ', 'T') + 'Z').toISOString()
      : nowIso;

    attachments.push({
      attachment: {
        id: createId(),
        entityType: target.entityType,
        entityId: target.entityId,
        kind,
        filename: base,
        mimeType,
        byteSize: blob.byteLength,
        sha256,
        storagePath: `blobs/${sha256.slice(0, 2)}/${sha256}`,
        sourceUrl: null,
        metadata: note ? { snipeitNote: note } : {},
        createdAt,
      },
      data: blob,
    });
  }
}
