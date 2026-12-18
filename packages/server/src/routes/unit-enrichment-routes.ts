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
  type StagedUnitProposalAttachment,
  type StagedUnitProposalAttachmentKind,
  type UnitEnrichmentProposal,
} from '@stagemanifest/core';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import {
  assetUnits,
  itemModels,
  unitEnrichmentProposalAttachments,
  unitEnrichmentProposals,
} from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError } from '../http/errors.js';
import { readRawBody } from '../http/body.js';
import type { AppHono } from '../http/app-env.js';
import { ApproveProposalSchema, CreateUnitProposalSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { validateAttachmentPayloadForKind } from '../storage/attachment-reclassify.js';
import {
  assertAssetTagAvailable,
  assertValidProposedParent,
} from '../services/settings-queries.js';
import {
  buildAttachmentResponseHeaders,
  cleanupUnreferencedBlobs,
  promoteStagedUnitProposalAttachment,
  saveStagedUnitProposalAttachment,
} from '../storage/attachments.js';
import {
  normalizeProposedSpecOverrides,
  resolveOrCreateSupplierOnApprove,
  resolveProposedSupplierOnSubmit,
} from '../services/unit-enrichment-queries.js';

const ALLOWED_KINDS = new Set<StagedUnitProposalAttachmentKind>([
  'manual_pdf',
  'datasheet_pdf',
  'photo',
  'frequency_response_chart',
  'polar_pattern_chart',
  'gll_data',
  'wss_speaker',
  'receipt',
  'other',
]);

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
    const proposedAssetTag = body.proposedAssetTag?.trim() || null;
    if (proposedAssetTag) {
      assertAssetTagAvailable(db.orm, proposedAssetTag, unit.id);
    }
    const proposedParentUnitId =
      body.proposedParentUnitId === undefined ? null : body.proposedParentUnitId;
    if (proposedParentUnitId) {
      assertValidProposedParent(db.orm, unit.id, proposedParentUnitId);
    }

    const now = new Date().toISOString();
    const id = createId();
    const resolvedSup = resolveProposedSupplierOnSubmit(
      db.orm,
      body.proposedSupplierId,
      body.proposedSupplierName,
    );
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
          proposedAssetTag,
          proposedSerialNumber: body.proposedSerialNumber ?? null,
          proposedWeightGramsOverride: body.proposedWeightGramsOverride ?? null,
          proposedNotes: body.proposedNotes ?? null,
          proposedPurchaseDate: body.proposedPurchaseDate ?? null,
          proposedPurchaseCostCents: body.proposedPurchaseCostCents ?? null,
          proposedSupplierId: resolvedSup.supplierId,
          proposedSupplierName: resolvedSup.supplierName,
          proposedOrderNumber: body.proposedOrderNumber ?? null,
          proposedWarrantyMonths: body.proposedWarrantyMonths ?? null,
          proposedParentUnitId,
          proposedMountKind: body.proposedMountKind ?? null,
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

  app.post('/api/units/:id/proposal-attachments', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const config = c.get('config');
    const unit = db.orm
      .select()
      .from(assetUnits)
      .where(eq(assetUnits.id, c.req.param('id')))
      .get();
    if (!unit) throw new HttpError(404, 'not_found', 'Unit not found.');

    const kind = (c.req.query('kind') ?? 'other') as StagedUnitProposalAttachmentKind;
    if (!ALLOWED_KINDS.has(kind)) {
      throw new HttpError(400, 'invalid_input', `Unsupported attachment kind "${kind}".`);
    }
    const filename = c.req.query('filename') ?? 'upload.bin';
    const sourceUrl = c.req.query('sourceUrl') ?? null;
    const data = await readRawBody(c, config.maxUploadBytes);
    if (data.byteLength === 0) throw new HttpError(400, 'empty_upload', 'Upload body is empty.');
    validateAttachmentPayloadForKind(kind, data);

    let proposal = db.orm
      .select()
      .from(unitEnrichmentProposals)
      .where(
        and(
          eq(unitEnrichmentProposals.unitId, unit.id),
          eq(unitEnrichmentProposals.status, 'pending'),
        ),
      )
      .orderBy(desc(unitEnrichmentProposals.createdAt))
      .get();

    if (!proposal) {
      const now = new Date().toISOString();
      proposal = db.orm
        .insert(unitEnrichmentProposals)
        .values({
          id: createId(),
          unitId: unit.id,
          baseUpdatedAt: unit.updatedAt,
          proposedSpecOverrides: null,
          proposedAssetTag: null,
          proposedSerialNumber: null,
          proposedWeightGramsOverride: null,
          proposedNotes: null,
          proposedPurchaseDate: null,
          proposedPurchaseCostCents: null,
          proposedSupplierId: null,
          proposedSupplierName: null,
          proposedOrderNumber: null,
          proposedWarrantyMonths: null,
          proposedParentUnitId: null,
          proposedMountKind: null,
          sourceSummary: sourceUrl ?? filename,
          createdByTokenId: principal.tokenId,
          status: 'pending',
          createdAt: now,
          reviewedAt: null,
        })
        .returning()
        .get()!;
    }

    const staged = saveStagedUnitProposalAttachment(db, config.uploadsDir, {
      proposalId: proposal.id,
      unitId: unit.id,
      kind,
      filename,
      data: Buffer.from(data),
      sourceUrl,
    });
    return c.json({ stagedAttachment: staged, proposalId: proposal.id }, 201);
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

    const kind = (c.req.query('kind') ?? 'other') as StagedUnitProposalAttachmentKind;
    if (!ALLOWED_KINDS.has(kind)) {
      throw new HttpError(400, 'invalid_input', `Unsupported attachment kind "${kind}".`);
    }
    const filename = c.req.query('filename') ?? 'upload.bin';
    const sourceUrl = c.req.query('sourceUrl') ?? null;
    const data = await readRawBody(c, config.maxUploadBytes);
    if (data.byteLength === 0) throw new HttpError(400, 'empty_upload', 'Upload body is empty.');
    validateAttachmentPayloadForKind(kind, data);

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

    const { updatedUnit, promotedAttachments, rejectedShas } = db.transaction(() => {
      const resolvedSupId = resolveOrCreateSupplierOnApprove(db.orm, proposal, approvedFields, now);
      const nextUnit = applyApprovedUnitEnrichment(
        unit,
        proposal,
        approvedFields,
        now,
        resolvedSupId,
      );
      if (nextUnit.assetTag !== unit.assetTag) {
        assertAssetTagAvailable(db.orm, nextUnit.assetTag, unit.id);
      }
      if (nextUnit.parentUnitId && nextUnit.parentUnitId !== unit.parentUnitId) {
        assertValidProposedParent(db.orm, unit.id, nextUnit.parentUnitId);
      }
      db.orm
        .update(assetUnits)
        .set({
          assetTag: nextUnit.assetTag,
          serial: nextUnit.serial,
          weightGramsOverride: nextUnit.weightGramsOverride,
          notes: nextUnit.notes,
          purchaseDate: nextUnit.purchaseDate,
          purchaseCostCents: nextUnit.purchaseCostCents,
          supplierId: nextUnit.supplierId,
          orderNumber: nextUnit.orderNumber,
          warrantyMonths: nextUnit.warrantyMonths,
          parentUnitId: nextUnit.parentUnitId,
          mountKind: nextUnit.mountKind,
          homeLocationId: nextUnit.homeLocationId,
          specOverrides: nextUnit.specOverrides,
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

      return { updatedUnit: nextUnit, promotedAttachments: promoted, rejectedShas: discarded };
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
