// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Staged enrichment attachment upload (`POST /api/models/:id/proposal-attachments`)
 * and admin-only preview streaming (`GET /api/enrichment/attachments/:id/file`).
 */

import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createId, type StagedProposalAttachmentKind } from '@stagemanifest/core';
import { and, desc, eq } from 'drizzle-orm';
import { enrichmentProposalAttachments, enrichmentProposals, itemModels } from '../db/schema.js';
import { requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError, readRawBody, type AppHono } from '../http/router.js';
import {
  buildAttachmentResponseHeaders,
  isVerifiedImageBytes,
  isVerifiedPdfBytes,
  saveStagedProposalAttachment,
} from '../storage/attachments.js';

const ALLOWED_STAGED_ATTACHMENT_KINDS = new Set<StagedProposalAttachmentKind>([
  'manual_pdf',
  'datasheet_pdf',
  'photo',
  'wss_speaker',
  'other',
]);

/** Registers staged enrichment attachment upload and admin preview routes on `app`. */
export function registerEnrichmentAttachmentRoutes(app: AppHono): void {
  app.post('/api/models/:id/proposal-attachments', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const config = c.get('config');
    const modelRow = db.orm
      .select()
      .from(itemModels)
      .where(eq(itemModels.id, c.req.param('id')))
      .get();
    if (!modelRow) throw new HttpError(404, 'not_found', 'Model not found.');

    const kind = (c.req.query('kind') ?? 'other') as StagedProposalAttachmentKind;
    if (!ALLOWED_STAGED_ATTACHMENT_KINDS.has(kind)) {
      throw new HttpError(
        400,
        'invalid_input',
        `Unsupported enrichment attachment kind "${kind}". Allowed: manual_pdf, datasheet_pdf, photo, wss_speaker, other.`,
      );
    }

    const filename = c.req.query('filename') ?? 'upload.bin';
    const sourceUrl = c.req.query('sourceUrl') ?? null;
    const requestedProposalId = c.req.query('proposalId')?.trim() || null;
    const sourceSummary = c.req.query('sourceSummary')?.trim() || '';

    const data = await readRawBody(c, config.maxUploadBytes);
    if (data.byteLength === 0) {
      throw new HttpError(400, 'empty_upload', 'Upload body is empty.');
    }
    if (kind === 'photo' && !isVerifiedImageBytes(data)) {
      throw new HttpError(
        400,
        'invalid_image_file',
        'Photo uploads must be a valid JPEG, PNG, WebP, or GIF image.',
      );
    }
    if ((kind === 'manual_pdf' || kind === 'datasheet_pdf') && !isVerifiedPdfBytes(data)) {
      throw new HttpError(
        400,
        'invalid_pdf_file',
        'PDF uploads must begin with valid %PDF- bytes.',
      );
    }

    let targetProposalId = requestedProposalId;
    if (targetProposalId) {
      const existing = db.orm
        .select()
        .from(enrichmentProposals)
        .where(eq(enrichmentProposals.id, targetProposalId))
        .get();
      if (!existing || existing.modelId !== modelRow.id) {
        throw new HttpError(404, 'not_found', 'Target enrichment proposal not found for model.');
      }
      if (existing.status !== 'pending') {
        throw new HttpError(409, 'not_pending', `Proposal is already "${existing.status}".`);
      }
    } else {
      const existingPending = db.orm
        .select({ id: enrichmentProposals.id })
        .from(enrichmentProposals)
        .where(
          and(
            eq(enrichmentProposals.modelId, modelRow.id),
            eq(enrichmentProposals.status, 'pending'),
          ),
        )
        .orderBy(desc(enrichmentProposals.createdAt))
        .get();
      if (existingPending) {
        targetProposalId = existingPending.id;
      } else {
        targetProposalId = createId();
        db.orm
          .insert(enrichmentProposals)
          .values({
            id: targetProposalId,
            modelId: modelRow.id,
            baseUpdatedAt: modelRow.updatedAt,
            proposedSpecs: null,
            proposedPorts: null,
            proposedRequirements: null,
            proposedProvides: null,
            proposedProvidesInternally: null,
            proposedWeightGrams: null,
            proposedNotes: null,
            sourceSummary: sourceSummary || `Proposed ${kind} attachment: ${filename}`,
            createdByTokenId: principal.tokenId,
            status: 'pending',
            createdAt: new Date().toISOString(),
          })
          .run();
      }
    }

    const stagedAttachment = saveStagedProposalAttachment(db, config.uploadsDir, {
      proposalId: targetProposalId,
      modelId: modelRow.id,
      kind,
      filename,
      declaredMimeType: c.req.header('content-type'),
      sourceUrl,
      data,
    });

    return c.json({ proposalId: targetProposalId, stagedAttachment }, 201);
  });

  app.get(
    '/api/enrichment/attachments/:id/file',
    requireAuthMiddleware('catalog:enrich_review'),
    (c) => {
      const db = c.get('db');
      const att = db.orm
        .select()
        .from(enrichmentProposalAttachments)
        .where(eq(enrichmentProposalAttachments.id, c.req.param('id')))
        .get();
      if (!att) throw new HttpError(404, 'not_found', 'Staged attachment not found.');
      const fullPath = path.join(c.get('config').uploadsDir, att.storagePath);
      if (!fs.existsSync(fullPath)) {
        throw new HttpError(404, 'blob_missing', 'Staged attachment file is missing on disk.');
      }
      const headers = buildAttachmentResponseHeaders(att);
      return new Response(Readable.toWeb(fs.createReadStream(fullPath)) as ReadableStream, {
        status: 200,
        headers,
      });
    },
  );
}
