// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Attachment payload magic-byte validators (`validateAttachmentPayloadForKind`)
 * and transactional attachment reclassification (`reclassifyAttachmentInTx`) with
 * `itemModels.imageAttachmentId` hero-thumbnail synchronization.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  buildAcousticProfileSummary,
  isRasterImageAttachmentKind,
  parseWssSpeakerJson,
  type Attachment,
  type AttachmentKind,
  type AttachmentReclassificationProposal,
  type StagedProposalAttachmentKind,
} from '@stagemanifest/core';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { attachments, itemModels } from '../db/schema.js';
import { HttpError } from '../http/errors.js';
import { isVerifiedImageBytes, isVerifiedPdfBytes } from './attachments.js';

/** Returns true when `bytes` begin with the 4-byte binary `EGLL` container magic header. */
export function isVerifiedGllBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x45 &&
    bytes[1] === 0x47 &&
    bytes[2] === 0x4c &&
    bytes[3] === 0x4c
  );
}

/**
 * Validates raw attachment bytes against strict magic-byte / format rules for `kind`,
 * throwing a 400 `HttpError` on mismatch.
 */
export function validateAttachmentPayloadForKind(kind: AttachmentKind, data: Uint8Array): void {
  if (
    (isRasterImageAttachmentKind(kind) || kind === 'stage_underlay') &&
    !isVerifiedImageBytes(data)
  ) {
    throw new HttpError(
      400,
      'invalid_image_file',
      `${kind} uploads must be a valid JPEG, PNG, WebP, or GIF image.`,
    );
  }
  if ((kind === 'manual_pdf' || kind === 'datasheet_pdf') && !isVerifiedPdfBytes(data)) {
    throw new HttpError(400, 'invalid_pdf_file', 'PDF uploads must begin with valid %PDF- bytes.');
  }
  if (kind === 'gll_data' && !isVerifiedGllBytes(data)) {
    throw new HttpError(
      400,
      'invalid_gll_file',
      'GLL data uploads must begin with a valid EGLL binary header.',
    );
  }
  if (kind === 'wss_speaker') {
    try {
      parseWssSpeakerJson(new TextDecoder('utf-8').decode(data));
    } catch (err) {
      throw new HttpError(
        400,
        'invalid_wss_speaker',
        err instanceof Error ? err.message : 'Invalid WebSpeakerSim speaker JSON.',
      );
    }
  }
}

/** Result returned by `reclassifyAttachmentInTx`. */
export interface ReclassifyAttachmentResult {
  readonly attachment: Attachment;
  readonly previousKind: AttachmentKind;
  readonly changed: boolean;
}

/**
 * Reclassifies an existing `attachments` row to `newKind` inside `orm`, validating
 * the stored blob's magic bytes and updating `itemModels.imageAttachmentId` when
 * a model hero photo is reclassified to or from `photo`.
 */
export function reclassifyAttachmentInTx(
  orm: Pick<DatabaseAdapter['orm'], 'select' | 'update'>,
  uploadsDir: string,
  attachmentId: string,
  newKind: AttachmentKind,
): ReclassifyAttachmentResult {
  const existing = orm.select().from(attachments).where(eq(attachments.id, attachmentId)).get();
  if (!existing) {
    throw new HttpError(404, 'not_found', 'Attachment not found.');
  }
  if (existing.kind === newKind) {
    return { attachment: existing, previousKind: existing.kind, changed: false };
  }
  if (newKind === 'stage_underlay' && existing.entityType !== 'event') {
    throw new HttpError(
      400,
      'invalid_reclassification',
      'stage_underlay attachments are only valid on events.',
    );
  }

  const fullPath = path.join(uploadsDir, existing.storagePath);
  if (!fs.existsSync(fullPath)) {
    throw new HttpError(404, 'blob_missing', 'Attachment file is missing on disk.');
  }
  const data = new Uint8Array(fs.readFileSync(fullPath));
  validateAttachmentPayloadForKind(newKind, data);

  let nextMetadata: Record<string, unknown> = { ...existing.metadata };
  if (newKind === 'wss_speaker') {
    const parsed = parseWssSpeakerJson(new TextDecoder('utf-8').decode(data));
    nextMetadata = {
      ...nextMetadata,
      acousticSummary: buildAcousticProfileSummary(parsed),
      speakerId: parsed.id,
    };
  }

  const updated = orm
    .update(attachments)
    .set({ kind: newKind, metadata: nextMetadata })
    .where(eq(attachments.id, attachmentId))
    .returning()
    .get()!;

  if (existing.entityType === 'model') {
    const model = orm
      .select({ id: itemModels.id, imageAttachmentId: itemModels.imageAttachmentId })
      .from(itemModels)
      .where(eq(itemModels.id, existing.entityId))
      .get();

    if (model) {
      if (
        existing.kind === 'photo' &&
        newKind !== 'photo' &&
        model.imageAttachmentId === existing.id
      ) {
        const fallbackPhoto = orm
          .select({ id: attachments.id })
          .from(attachments)
          .where(
            and(
              eq(attachments.entityType, 'model'),
              eq(attachments.entityId, existing.entityId),
              eq(attachments.kind, 'photo'),
              ne(attachments.id, existing.id),
            ),
          )
          .orderBy(asc(attachments.createdAt))
          .get();
        orm
          .update(itemModels)
          .set({ imageAttachmentId: fallbackPhoto?.id ?? null })
          .where(eq(itemModels.id, model.id))
          .run();
      } else if (newKind === 'photo' && model.imageAttachmentId === null) {
        orm
          .update(itemModels)
          .set({ imageAttachmentId: existing.id })
          .where(eq(itemModels.id, model.id))
          .run();
      }
    }
  }

  return { attachment: updated, previousKind: existing.kind, changed: true };
}

/** Hydrated attachment reclassification item returned by `GET /api/enrichment/proposals`. */
export interface HydratedAttachmentReclassification {
  readonly attachmentId: string;
  readonly filename: string;
  readonly currentKind: AttachmentKind;
  readonly proposedKind: StagedProposalAttachmentKind;
  readonly mimeType: string;
  readonly byteSize: number;
}

/**
 * Validates that every proposed reclassification targets an existing attachment
 * belonging to `modelId` whose stored blob passes format checks for `proposedKind`.
 * Returns a deduplicated list (skipping no-op entries where `proposedKind === currentKind`).
 */
export function validateProposedReclassifications(
  orm: Pick<DatabaseAdapter['orm'], 'select'>,
  uploadsDir: string,
  modelId: string,
  items: readonly AttachmentReclassificationProposal[],
): AttachmentReclassificationProposal[] {
  const deduped = new Map<string, StagedProposalAttachmentKind>();
  for (const item of items) {
    deduped.set(item.attachmentId, item.proposedKind);
  }
  const result: AttachmentReclassificationProposal[] = [];
  for (const [attachmentId, proposedKind] of deduped) {
    const att = orm.select().from(attachments).where(eq(attachments.id, attachmentId)).get();
    if (!att || att.entityType !== 'model' || att.entityId !== modelId) {
      throw new HttpError(
        400,
        'invalid_reclassification',
        `Attachment "${attachmentId}" does not belong to model "${modelId}".`,
      );
    }
    if (att.kind === proposedKind) continue;
    const fullPath = path.join(uploadsDir, att.storagePath);
    if (!fs.existsSync(fullPath)) {
      throw new HttpError(
        404,
        'blob_missing',
        `Attachment "${att.filename}" file is missing on disk.`,
      );
    }
    const data = new Uint8Array(fs.readFileSync(fullPath));
    validateAttachmentPayloadForKind(proposedKind, data);
    result.push({ attachmentId, proposedKind });
  }
  return result;
}

/** Hydrates proposed reclassifications with current live attachment metadata. */
export function hydrateProposedReclassifications(
  orm: Pick<DatabaseAdapter['orm'], 'select'>,
  items: readonly AttachmentReclassificationProposal[] | null | undefined,
): HydratedAttachmentReclassification[] {
  if (!items || items.length === 0) return [];
  const ids = [...new Set(items.map((i) => i.attachmentId))];
  const rows = orm.select().from(attachments).where(inArray(attachments.id, ids)).all();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const hydrated: HydratedAttachmentReclassification[] = [];
  for (const item of items) {
    const att = byId.get(item.attachmentId);
    if (!att || att.kind === item.proposedKind) continue;
    hydrated.push({
      attachmentId: att.id,
      filename: att.filename,
      currentKind: att.kind,
      proposedKind: item.proposedKind,
      mimeType: att.mimeType,
      byteSize: att.byteSize,
    });
  }
  return hydrated;
}

/** Applies approved attachment reclassifications inside `orm` and returns changed items. */
export function applyApprovedReclassificationsInTx(
  orm: Pick<DatabaseAdapter['orm'], 'select' | 'update'>,
  uploadsDir: string,
  items: readonly AttachmentReclassificationProposal[],
  approvedIds: ReadonlySet<string>,
): Array<{
  readonly id: string;
  readonly previousKind: AttachmentKind;
  readonly kind: AttachmentKind;
  readonly filename: string;
}> {
  const reclassified: Array<{
    readonly id: string;
    readonly previousKind: AttachmentKind;
    readonly kind: AttachmentKind;
    readonly filename: string;
  }> = [];
  for (const rec of items) {
    if (!approvedIds.has(rec.attachmentId)) continue;
    const res = reclassifyAttachmentInTx(orm, uploadsDir, rec.attachmentId, rec.proposedKind);
    if (res.changed) {
      reclassified.push({
        id: res.attachment.id,
        previousKind: res.previousKind,
        kind: res.attachment.kind,
        filename: res.attachment.filename,
      });
    }
  }
  return reclassified;
}
