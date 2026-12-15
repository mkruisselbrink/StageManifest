// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit-level AI enrichment proposal REST routes (`/api/unit-enrichment-proposals*`)
 * with staged unit attachments, 3-way stale check, selective per-key approval,
 * and blob cleanup on reject.
 */

import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  applyApprovedUnitEnrichment,
  computeUnitEnrichmentDiff,
  createId,
  type Attachment,
  type ProposalStatus,
  type StagedProposalAttachmentKind,
  type StagedUnitProposalAttachment,
  type UnitEnrichmentProposal,
  type UnitSpecOverrides,
} from '@stagemanifest/core';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import {
  assetUnits,
  itemModels,
  unitEnrichmentProposalAttachments,
  unitEnrichmentProposals,
} from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError, readRawBody, type AppHono } from '../http/router.js';
import { ApproveProposalSchema, CreateUnitProposalSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';
import {
  buildAttachmentResponseHeaders,
  cleanupUnreferencedBlobs,
  isVerifiedImageBytes,
  isVerifiedPdfBytes,
  promoteStagedUnitProposalAttachment,
  saveStagedUnitProposalAttachment,
} from '../storage/attachments.js';

const ALLOWED_KINDS = new Set<StagedProposalAttachmentKind>([
  'manual_pdf',
  'datasheet_pdf',
  'photo',
  'wss_speaker',
  'other',
]);

/** Normalizes raw `proposedSpecOverrides` JSON into a valid versioned `UnitSpecOverrides`. */
export function normalizeProposedSpecOverrides(raw: unknown): UnitSpecOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { schemaVersion: 1, custom: {} };
  }
  const obj = raw as Record<string, unknown>;
  const custom =
    obj.custom && typeof obj.custom === 'object' && !Array.isArray(obj.custom)
      ? (obj.custom as Record<string, unknown>)
      : {};
  return { ...obj, schemaVersion: 1, custom } as UnitSpecOverrides;
}

function normalizeUnitProposal(
  row: typeof unitEnrichmentProposals.$inferSelect,
): UnitEnrichmentProposal {
  return {
    ...row,
    proposedSpecOverrides: row.proposedSpecOverrides
      ? normalizeProposedSpecOverrides(row.proposedSpecOverrides)
      : null,
  };
}

/** Registers `/api/unit-enrichment-proposals*` routes on `app`. */
export function registerUnitEnrichmentRoutes(app: AppHono): void {
  const canReview = requireAuthMiddleware('catalog:enrich_review');

  app.get('/api/unit-enrichment-proposals', canReview, (c) => {
    const db = c.get('db');
    const status = c.req.query('status') ?? 'pending';
    const rows =
      status === 'all'
        ? db.orm
            .select()
            .from(unitEnrichmentProposals)
            .orderBy(desc(unitEnrichmentProposals.createdAt))
            .all()
        : db.orm
            .select()
            .from(unitEnrichmentProposals)
            .where(eq(unitEnrichmentProposals.status, status as ProposalStatus))
            .orderBy(desc(unitEnrichmentProposals.createdAt))
            .all();
    const proposals = rows.map(normalizeUnitProposal);
    const unitsById = new Map(
      db.orm
        .select()
        .from(assetUnits)
        .all()
        .map((u) => [u.id, u]),
    );
    const modelsById = new Map(
      db.orm
        .select()
        .from(itemModels)
        .all()
        .map((m) => [m.id, m]),
    );
    const ids = proposals.map((p) => p.id);
    const stagedByProposal = new Map<string, StagedUnitProposalAttachment[]>();
    if (ids.length > 0) {
      const stagedRows = db.orm
        .select()
        .from(unitEnrichmentProposalAttachments)
        .where(inArray(unitEnrichmentProposalAttachments.proposalId, ids))
        .orderBy(asc(unitEnrichmentProposalAttachments.createdAt))
        .all();
      for (const s of stagedRows) {
        const list = stagedByProposal.get(s.proposalId) ?? [];
        list.push(s);
        stagedByProposal.set(s.proposalId, list);
      }
    }

    const enriched = proposals.map((p) => {
      const unit = unitsById.get(p.unitId);
      const model = unit ? modelsById.get(unit.modelId) : null;
      return {
        proposal: p,
        unitAssetTag: unit?.assetTag ?? null,
        unitName: unit?.name ?? null,
        modelId: unit?.modelId ?? null,
        modelName: model?.name ?? null,
        diff: unit ? computeUnitEnrichmentDiff(unit, p) : null,
        stagedAttachments: stagedByProposal.get(p.id) ?? [],
      };
    });
    return c.json({ proposals: enriched }, 200);
  });

  app.post('/api/unit-enrichment-proposals', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateUnitProposalSchema);
    const unit = db.orm.select().from(assetUnits).where(eq(assetUnits.id, body.unitId)).get();
    if (!unit) throw new HttpError(404, 'not_found', 'Unit not found.');

    const now = new Date().toISOString();
    const id = createId();
    const created = db.transaction(() => {
      db.orm
        .update(unitEnrichmentProposals)
        .set({ status: 'superseded', reviewedAt: now })
        .where(
          and(
            eq(unitEnrichmentProposals.unitId, unit.id),
            eq(unitEnrichmentProposals.status, 'pending'),
          ),
        )
        .run();

      return db.orm
        .insert(unitEnrichmentProposals)
        .values({
          id,
          unitId: unit.id,
          baseUpdatedAt: unit.updatedAt,
          proposedSpecOverrides:
            body.proposedSpecOverrides !== undefined
              ? normalizeProposedSpecOverrides(body.proposedSpecOverrides)
              : null,
          proposedSerialNumber: body.proposedSerialNumber ?? null,
          proposedWeightGramsOverride: body.proposedWeightGramsOverride ?? null,
          proposedNotes: body.proposedNotes ?? null,
          sourceSummary: body.sourceSummary,
          createdByTokenId: principal.tokenId,
          status: 'pending',
          createdAt: now,
          reviewedAt: null,
        })
        .returning()
        .get();
    });

    return c.json({ proposal: created }, 201);
  });

  app.post('/api/unit-enrichment-proposals/:id/attachments', async (c) => {
    requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const config = c.get('config');
    const proposal = db.orm
      .select()
      .from(unitEnrichmentProposals)
      .where(eq(unitEnrichmentProposals.id, c.req.param('id')))
      .get();
    if (!proposal) throw new HttpError(404, 'not_found', 'Unit enrichment proposal not found.');
    if (proposal.status !== 'pending') {
      throw new HttpError(409, 'not_pending', `Proposal is already "${proposal.status}".`);
    }

    const kind = (c.req.query('kind') ?? 'other') as StagedProposalAttachmentKind;
    if (!ALLOWED_KINDS.has(kind)) {
      throw new HttpError(400, 'invalid_input', `Unsupported attachment kind "${kind}".`);
    }
    const filename = c.req.query('filename') ?? 'upload.bin';
    const sourceUrl = c.req.query('sourceUrl') ?? null;
    const data = await readRawBody(c, config.maxUploadBytes);
    if (data.byteLength === 0) throw new HttpError(400, 'empty_upload', 'Upload body is empty.');
    if (kind === 'photo' && !isVerifiedImageBytes(data)) {
      throw new HttpError(400, 'invalid_image_file', 'Photo uploads must be a valid image.');
    }
    if ((kind === 'manual_pdf' || kind === 'datasheet_pdf') && !isVerifiedPdfBytes(data)) {
      throw new HttpError(400, 'invalid_pdf_file', 'PDF uploads must begin with %PDF- bytes.');
    }

    const staged = saveStagedUnitProposalAttachment(db, config.uploadsDir, {
      proposalId: proposal.id,
      unitId: proposal.unitId,
      kind,
      filename,
      data: Buffer.from(data),
      sourceUrl,
    });
    return c.json({ stagedAttachment: staged }, 201);
  });

  app.get('/api/unit-enrichment-proposals/attachments/:attachmentId/file', canReview, (c) => {
    const db = c.get('db');
    const config = c.get('config');
    const staged = db.orm
      .select()
      .from(unitEnrichmentProposalAttachments)
      .where(eq(unitEnrichmentProposalAttachments.id, c.req.param('attachmentId')))
      .get();
    if (!staged) throw new HttpError(404, 'not_found', 'Staged attachment not found.');
    const fullPath = path.join(config.uploadsDir, staged.storagePath);
    if (!fs.existsSync(fullPath)) throw new HttpError(404, 'not_found', 'Blob missing on disk.');
    const headers = buildAttachmentResponseHeaders(staged);
    const stream = Readable.toWeb(fs.createReadStream(fullPath)) as ReadableStream;
    return new Response(stream, { status: 200, headers });
  });

  app.post('/api/unit-enrichment-proposals/:id/approve', canReview, async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const config = c.get('config');
    const body = await readValidatedJsonBody(c, ApproveProposalSchema);
    const rawProposal = db.orm
      .select()
      .from(unitEnrichmentProposals)
      .where(eq(unitEnrichmentProposals.id, c.req.param('id')))
      .get();
    if (!rawProposal) throw new HttpError(404, 'not_found', 'Unit proposal not found.');
    if (rawProposal.status !== 'pending') {
      throw new HttpError(409, 'not_pending', `Proposal is already "${rawProposal.status}".`);
    }
    const proposal = normalizeUnitProposal(rawProposal);
    const unit = db.orm.select().from(assetUnits).where(eq(assetUnits.id, proposal.unitId)).get();
    if (!unit) throw new HttpError(404, 'not_found', 'Unit not found.');

    const diff = computeUnitEnrichmentDiff(unit, proposal);
    const stagedRows = db.orm
      .select()
      .from(unitEnrichmentProposalAttachments)
      .where(eq(unitEnrichmentProposalAttachments.proposalId, proposal.id))
      .orderBy(asc(unitEnrichmentProposalAttachments.createdAt))
      .all();

    const approvedFields = new Set(body.approvedFields ?? diff.changes.map((ch) => ch.fieldPath));
    const approvedAttIds = new Set(body.approvedAttachmentIds ?? stagedRows.map((a) => a.id));
    if (diff.isStale && approvedFields.size > 0 && !body.forceStale) {
      throw new HttpError(
        409,
        'proposal_stale',
        'Unit was modified after this proposal was generated; confirm forceStale to apply.',
      );
    }
    const now = new Date().toISOString();
    const updatedUnit = applyApprovedUnitEnrichment(unit, proposal, approvedFields, now);

    const { promotedAttachments, rejectedShas } = db.transaction(() => {
      db.orm
        .update(assetUnits)
        .set({
          serial: updatedUnit.serial,
          weightGramsOverride: updatedUnit.weightGramsOverride,
          notes: updatedUnit.notes,
          specOverrides: updatedUnit.specOverrides,
          updatedAt: now,
        })
        .where(eq(assetUnits.id, unit.id))
        .run();

      const promoted: Attachment[] = [];
      const discarded: string[] = [];
      for (const staged of stagedRows) {
        if (approvedAttIds.has(staged.id)) {
          promoted.push(promoteStagedUnitProposalAttachment(db.orm, staged, now));
        } else {
          discarded.push(staged.sha256);
          db.orm
            .delete(unitEnrichmentProposalAttachments)
            .where(eq(unitEnrichmentProposalAttachments.id, staged.id))
            .run();
        }
      }

      db.orm
        .update(unitEnrichmentProposals)
        .set({ status: 'approved', reviewedAt: now })
        .where(eq(unitEnrichmentProposals.id, proposal.id))
        .run();

      recordActivity(db, {
        entityType: 'unit',
        entityId: unit.id,
        action: 'unit_enrichment_approved',
        principal,
        summary: `Approved unit enrichment proposal (${approvedFields.size} field(s), ${promoted.length} attachment(s))`,
        details: {
          proposalId: proposal.id,
          approvedFields: [...approvedFields],
          promotedAttachmentIds: promoted.map((a) => a.id),
        },
        nowIso: now,
      });

      return { promotedAttachments: promoted, rejectedShas: discarded };
    });

    if (rejectedShas.length > 0) cleanupUnreferencedBlobs(db, config.uploadsDir, rejectedShas);
    return c.json({ unit: updatedUnit, attachments: promotedAttachments }, 200);
  });

  app.post('/api/unit-enrichment-proposals/:id/reject', canReview, (c) => {
    const db = c.get('db');
    const config = c.get('config');
    const proposal = db.orm
      .select()
      .from(unitEnrichmentProposals)
      .where(eq(unitEnrichmentProposals.id, c.req.param('id')))
      .get();
    if (!proposal) throw new HttpError(404, 'not_found', 'Unit proposal not found.');
    const now = new Date().toISOString();
    const shas = db.transaction(() => {
      const staged = db.orm
        .select({ sha256: unitEnrichmentProposalAttachments.sha256 })
        .from(unitEnrichmentProposalAttachments)
        .where(eq(unitEnrichmentProposalAttachments.proposalId, proposal.id))
        .all();
      db.orm
        .delete(unitEnrichmentProposalAttachments)
        .where(eq(unitEnrichmentProposalAttachments.proposalId, proposal.id))
        .run();
      db.orm
        .update(unitEnrichmentProposals)
        .set({ status: 'rejected', reviewedAt: now })
        .where(eq(unitEnrichmentProposals.id, proposal.id))
        .run();
      return staged.map((s) => s.sha256);
    });
    if (shas.length > 0) cleanupUnreferencedBlobs(db, config.uploadsDir, shas);
    return c.body(null, 204);
  });
}
