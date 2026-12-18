// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * REST routes for AI/MCP Creation Proposals (`model_creation_proposals`,
 * `unit_creation_proposals`, `bulk_stock_proposals`), staged attachments,
 * duplicate retargeting, batch intake, and transactional approval.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  createId,
  findPossibleDuplicateModels,
  type ItemModel,
  type ModelSpecs,
  type StagedProposalAttachmentKind,
} from '@stagemanifest/core';
import { and, desc, eq } from 'drizzle-orm';
import {
  assetUnits,
  bulkStockProposals,
  categories,
  itemModels,
  modelCreationProposalAttachments,
  modelCreationProposals,
  unitCreationProposalAttachments,
  unitCreationProposals,
} from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError, readRawBody, type AppHono } from '../http/router.js';
import {
  ApproveModelCreationSchema,
  CreateModelCreationProposalSchema,
  RejectModelCreationSchema,
  RetargetModelCreationSchema,
} from '../http/schemas-creation-proposals.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { buildAttachmentResponseHeaders } from '../storage/attachments.js';
import {
  cleanupCreationStagedBlobs,
  saveStagedModelCreationAttachment,
} from '../storage/creation-attachments.js';
import {
  approveModelCreationInTx,
  resolveProposedManufacturerOnSubmit,
} from './creation-proposals-helpers.js';
import { registerUnitAndBulkCreationRoutes } from './creation-proposals-unit-bulk-routes.js';
import { loadEnrichedKitProposals, registerKitProposalRoutes } from './kit-proposals-routes.js';

const MODEL_ATT_KINDS = new Set<StagedProposalAttachmentKind>([
  'manual_pdf',
  'datasheet_pdf',
  'photo',
  'frequency_response_chart',
  'polar_pattern_chart',
  'gll_data',
  'wss_speaker',
  'other',
]);
const EMPTY_LIST = { schemaVersion: 1 as const, items: [] };

/** Registers `/api/creation-proposals*`, `/api/model-creation-proposals*`, `/api/unit-creation-proposals*`, and `/api/bulk-stock-proposals*`. */
export function registerCreationProposalRoutes(app: AppHono): void {
  const canAdmin = requireAuthMiddleware('catalog:enrich_review');

  // List all creation proposals with duplicate suggestions, link counts, and staged attachments
  app.get('/api/creation-proposals', canAdmin, (c) => {
    const db = c.get('db');
    const statusFilter = c.req.query('status') ?? 'pending';
    const allModels = db.orm.select().from(itemModels).all();
    const allUnits = db.orm
      .select({ id: assetUnits.id, assetTag: assetUnits.assetTag, serial: assetUnits.serial })
      .from(assetUnits)
      .all();
    const existingTags = new Set(allUnits.map((u) => u.assetTag.toLowerCase()));
    const existingSerials = new Set(
      allUnits.filter((u) => u.serial).map((u) => u.serial!.trim().toLowerCase()),
    );

    const rawModels =
      statusFilter === 'all'
        ? db.orm
            .select()
            .from(modelCreationProposals)
            .orderBy(desc(modelCreationProposals.createdAt))
            .all()
        : db.orm
            .select()
            .from(modelCreationProposals)
            .where(eq(modelCreationProposals.status, statusFilter as 'pending'))
            .orderBy(desc(modelCreationProposals.createdAt))
            .all();

    const rawUnits =
      statusFilter === 'all'
        ? db.orm
            .select()
            .from(unitCreationProposals)
            .orderBy(desc(unitCreationProposals.createdAt))
            .all()
        : db.orm
            .select()
            .from(unitCreationProposals)
            .where(eq(unitCreationProposals.proposalStatus, statusFilter as 'pending'))
            .orderBy(desc(unitCreationProposals.createdAt))
            .all();

    const rawBulks =
      statusFilter === 'all'
        ? db.orm.select().from(bulkStockProposals).orderBy(desc(bulkStockProposals.createdAt)).all()
        : db.orm
            .select()
            .from(bulkStockProposals)
            .where(eq(bulkStockProposals.status, statusFilter as 'pending'))
            .orderBy(desc(bulkStockProposals.createdAt))
            .all();

    const modelById = new Map(allModels.map((m) => [m.id, m]));
    const pendingModelPropById = new Map(rawModels.map((p) => [p.id, p]));

    const modelProposals = rawModels.map((proposal) => {
      const stagedAttachments = db.orm
        .select()
        .from(modelCreationProposalAttachments)
        .where(eq(modelCreationProposalAttachments.proposalId, proposal.id))
        .all();
      const linkedUnitCount = rawUnits.filter(
        (u) => u.modelCreationProposalId === proposal.id && u.proposalStatus === 'pending',
      ).length;
      const linkedBulkCount = rawBulks.filter(
        (b) => b.modelCreationProposalId === proposal.id && b.status === 'pending',
      ).length;
      const possibleExistingModels = findPossibleDuplicateModels(
        proposal.name,
        proposal.modelNumber,
        allModels,
      );
      return {
        proposal,
        stagedAttachments,
        possibleExistingModels,
        linkedUnitCount,
        linkedBulkCount,
      };
    });

    const unitProposals = rawUnits.map((proposal) => {
      const stagedAttachments = db.orm
        .select()
        .from(unitCreationProposalAttachments)
        .where(eq(unitCreationProposalAttachments.proposalId, proposal.id))
        .all();
      const model = proposal.modelId ? (modelById.get(proposal.modelId) ?? null) : null;
      const linkedModelProposal = proposal.modelCreationProposalId
        ? (pendingModelPropById.get(proposal.modelCreationProposalId) ?? null)
        : null;
      const duplicateAssetTag = Boolean(
        proposal.assetTag && existingTags.has(proposal.assetTag.trim().toLowerCase()),
      );
      const duplicateSerial = Boolean(
        proposal.serial && existingSerials.has(proposal.serial.trim().toLowerCase()),
      );
      return {
        proposal,
        model: model ? { id: model.id, name: model.name, categoryId: model.categoryId } : null,
        linkedModelProposal: linkedModelProposal
          ? { id: linkedModelProposal.id, name: linkedModelProposal.name }
          : null,
        stagedAttachments,
        duplicateAssetTag,
        duplicateSerial,
      };
    });

    const bulkProposals = rawBulks.map((proposal) => {
      const model = proposal.modelId ? (modelById.get(proposal.modelId) ?? null) : null;
      const linkedModelProposal = proposal.modelCreationProposalId
        ? (pendingModelPropById.get(proposal.modelCreationProposalId) ?? null)
        : null;
      return {
        proposal,
        model: model ? { id: model.id, name: model.name, categoryId: model.categoryId } : null,
        linkedModelProposal: linkedModelProposal
          ? { id: linkedModelProposal.id, name: linkedModelProposal.name }
          : null,
      };
    });

    const kitProposals = loadEnrichedKitProposals(db, statusFilter);
    return c.json({ modelProposals, unitProposals, bulkProposals, kitProposals }, 200);
  });

  // Submit a single New Model creation proposal
  app.post('/api/model-creation-proposals', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateModelCreationProposalSchema);
    const cat = db.orm
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, body.categoryId))
      .get();
    if (!cat) throw new HttpError(400, 'invalid_input', `Unknown categoryId "${body.categoryId}".`);
    const mfr = resolveProposedManufacturerOnSubmit(
      db.orm,
      body.manufacturerId,
      body.manufacturerName,
    );
    const id = createId();
    const now = new Date().toISOString();
    const row = db.orm
      .insert(modelCreationProposals)
      .values({
        id,
        name: body.name,
        modelNumber: body.modelNumber?.trim() || null,
        categoryId: body.categoryId,
        manufacturerId: mfr.manufacturerId,
        manufacturerName: mfr.manufacturerName,
        trackingMode: body.trackingMode,
        isContainer: body.isContainer,
        weightGrams: body.weightGrams ?? null,
        defaultReplacementCostCents: body.defaultReplacementCostCents ?? null,
        specs: (body.specs as ModelSpecs | undefined) ?? { schemaVersion: 1, custom: {} },
        ports: (body.ports as ItemModel['ports'] | undefined) ?? EMPTY_LIST,
        requirements: (body.requirements as ItemModel['requirements'] | undefined) ?? EMPTY_LIST,
        provides: (body.provides as ItemModel['provides'] | undefined) ?? EMPTY_LIST,
        providesInternally:
          (body.providesInternally as ItemModel['providesInternally'] | undefined) ?? EMPTY_LIST,
        notes: body.notes,
        sourceSummary: body.sourceSummary,
        createdByTokenId: principal.tokenId,
        status: 'pending',
        createdModelId: null,
        createdAt: now,
        reviewedAt: null,
      })
      .returning()
      .get();
    return c.json({ proposal: row }, 201);
  });

  // Stage an attachment on a pending ModelCreationProposal
  app.post('/api/model-creation-proposals/:id/attachments', async (c) => {
    requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const proposal = db.orm
      .select()
      .from(modelCreationProposals)
      .where(eq(modelCreationProposals.id, c.req.param('id')))
      .get();
    if (!proposal || proposal.status !== 'pending') {
      throw new HttpError(404, 'not_found', 'Pending model creation proposal not found.');
    }
    const kind = (c.req.query('kind') ?? '') as StagedProposalAttachmentKind;
    if (!MODEL_ATT_KINDS.has(kind))
      throw new HttpError(400, 'invalid_input', `Invalid attachment kind "${kind}".`);
    const filename = c.req.query('filename') ?? 'attachment';
    const data = await readRawBody(c, c.get('config').maxUploadBytes);
    const stagedAttachment = saveStagedModelCreationAttachment(db, c.get('config').uploadsDir, {
      proposalId: proposal.id,
      kind,
      filename,
      declaredMimeType: c.req.header('content-type') ?? undefined,
      data,
      sourceUrl: c.req.query('sourceUrl') ?? null,
    });
    return c.json({ stagedAttachment }, 201);
  });

  // Stream a staged ModelCreationProposal attachment preview (admin)
  app.get('/api/model-creation-proposals/attachments/:attachmentId/file', canAdmin, (c) => {
    const db = c.get('db');
    const att = db.orm
      .select()
      .from(modelCreationProposalAttachments)
      .where(eq(modelCreationProposalAttachments.id, c.req.param('attachmentId')))
      .get();
    if (!att) throw new HttpError(404, 'not_found', 'Staged attachment not found.');
    const abs = path.join(c.get('config').uploadsDir, att.storagePath);
    if (!fs.existsSync(abs)) throw new HttpError(404, 'not_found', 'Attachment blob missing.');
    const headers = buildAttachmentResponseHeaders(att);
    return c.body(fs.readFileSync(abs), 200, headers);
  });

  // Approve a pending ModelCreationProposal (optionally approving linked units/bulk too)
  app.post('/api/model-creation-proposals/:id/approve', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const proposal = db.orm
      .select()
      .from(modelCreationProposals)
      .where(eq(modelCreationProposals.id, c.req.param('id')))
      .get();
    if (!proposal || proposal.status !== 'pending') {
      throw new HttpError(404, 'not_found', 'Pending model creation proposal not found.');
    }
    const body = await readValidatedJsonBody(c, ApproveModelCreationSchema);
    const now = new Date().toISOString();
    const res = db.orm.transaction((tx) => approveModelCreationInTx(tx, proposal, body, now));
    if (res.discardedShas.length > 0) {
      cleanupCreationStagedBlobs(db, c.get('config').uploadsDir, res.discardedShas);
    }
    recordActivity(db, {
      principal,
      entityType: 'model',
      entityId: res.model.id,
      action: 'model_creation_approved',
      summary: `Approved proposed new model "${res.model.name}"`,
      details: {
        proposalId: proposal.id,
        createdUnits: res.createdUnits.length,
        updatedBulkStock: res.updatedBulkStock.length,
      },
    });
    return c.json(
      {
        model: res.model,
        attachments: res.attachments,
        createdUnits: res.createdUnits,
        updatedBulkStock: res.updatedBulkStock,
      },
      200,
    );
  });

  // Retarget a duplicate ModelCreationProposal to an existing model (re-pointing linked children)
  app.post('/api/model-creation-proposals/:id/retarget', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const proposal = db.orm
      .select()
      .from(modelCreationProposals)
      .where(eq(modelCreationProposals.id, c.req.param('id')))
      .get();
    if (!proposal || proposal.status !== 'pending') {
      throw new HttpError(404, 'not_found', 'Pending model creation proposal not found.');
    }
    const body = await readValidatedJsonBody(c, RetargetModelCreationSchema);
    const target = db.orm
      .select()
      .from(itemModels)
      .where(eq(itemModels.id, body.targetModelId))
      .get();
    if (!target) throw new HttpError(404, 'not_found', 'Target catalog model not found.');
    const now = new Date().toISOString();
    const { shas, retargetedUnits, retargetedBulks } = db.orm.transaction((tx) => {
      const staged = tx
        .select()
        .from(modelCreationProposalAttachments)
        .where(eq(modelCreationProposalAttachments.proposalId, proposal.id))
        .all();
      const uRes = tx
        .update(unitCreationProposals)
        .set({ modelId: target.id, modelCreationProposalId: null })
        .where(
          and(
            eq(unitCreationProposals.modelCreationProposalId, proposal.id),
            eq(unitCreationProposals.proposalStatus, 'pending'),
          ),
        )
        .run();
      const bRes = tx
        .update(bulkStockProposals)
        .set({ modelId: target.id, modelCreationProposalId: null })
        .where(
          and(
            eq(bulkStockProposals.modelCreationProposalId, proposal.id),
            eq(bulkStockProposals.status, 'pending'),
          ),
        )
        .run();
      tx.delete(modelCreationProposalAttachments)
        .where(eq(modelCreationProposalAttachments.proposalId, proposal.id))
        .run();
      tx.update(modelCreationProposals)
        .set({ status: 'rejected', reviewedAt: now })
        .where(eq(modelCreationProposals.id, proposal.id))
        .run();
      return {
        shas: staged.map((s) => s.sha256),
        retargetedUnits: uRes.changes,
        retargetedBulks: bRes.changes,
      };
    });
    if (shas.length > 0) cleanupCreationStagedBlobs(db, c.get('config').uploadsDir, shas);
    recordActivity(db, {
      principal,
      entityType: 'model',
      entityId: target.id,
      action: 'model_creation_retargeted',
      summary: `Retargeted duplicate model proposal "${proposal.name}" to "${target.name}"`,
      details: { proposalId: proposal.id, retargetedUnits, retargetedBulks },
    });
    return c.json(
      { status: 'retargeted', targetModelId: target.id, retargetedUnits, retargetedBulks },
      200,
    );
  });

  // Reject a pending ModelCreationProposal (guards against orphaning linked children unless cascadeReject)
  app.post('/api/model-creation-proposals/:id/reject', async (c) => {
    requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const proposal = db.orm
      .select()
      .from(modelCreationProposals)
      .where(eq(modelCreationProposals.id, c.req.param('id')))
      .get();
    if (!proposal || proposal.status !== 'pending') {
      throw new HttpError(404, 'not_found', 'Pending model creation proposal not found.');
    }
    const rawBody = await c.req.text();
    const body = rawBody.trim()
      ? RejectModelCreationSchema.parse(JSON.parse(rawBody))
      : { cascadeReject: false };
    const linkedUnits = db.orm
      .select()
      .from(unitCreationProposals)
      .where(
        and(
          eq(unitCreationProposals.modelCreationProposalId, proposal.id),
          eq(unitCreationProposals.proposalStatus, 'pending'),
        ),
      )
      .all();
    const linkedBulks = db.orm
      .select()
      .from(bulkStockProposals)
      .where(
        and(
          eq(bulkStockProposals.modelCreationProposalId, proposal.id),
          eq(bulkStockProposals.status, 'pending'),
        ),
      )
      .all();
    if ((linkedUnits.length > 0 || linkedBulks.length > 0) && !body.cascadeReject) {
      throw new HttpError(
        409,
        'has_linked_proposals',
        `Model proposal has ${linkedUnits.length} linked unit and ${linkedBulks.length} linked bulk proposal(s). Retarget them to an existing model or pass cascadeReject: true.`,
      );
    }
    const now = new Date().toISOString();
    const shas = db.orm.transaction((tx) => {
      const collected: string[] = [];
      for (const s of tx
        .select()
        .from(modelCreationProposalAttachments)
        .where(eq(modelCreationProposalAttachments.proposalId, proposal.id))
        .all()) {
        collected.push(s.sha256);
      }
      tx.delete(modelCreationProposalAttachments)
        .where(eq(modelCreationProposalAttachments.proposalId, proposal.id))
        .run();
      for (const lu of linkedUnits) {
        for (const s of tx
          .select()
          .from(unitCreationProposalAttachments)
          .where(eq(unitCreationProposalAttachments.proposalId, lu.id))
          .all()) {
          collected.push(s.sha256);
        }
        tx.delete(unitCreationProposalAttachments)
          .where(eq(unitCreationProposalAttachments.proposalId, lu.id))
          .run();
        tx.update(unitCreationProposals)
          .set({ proposalStatus: 'rejected', reviewedAt: now })
          .where(eq(unitCreationProposals.id, lu.id))
          .run();
      }
      for (const lb of linkedBulks) {
        tx.update(bulkStockProposals)
          .set({ status: 'rejected', reviewedAt: now })
          .where(eq(bulkStockProposals.id, lb.id))
          .run();
      }
      tx.update(modelCreationProposals)
        .set({ status: 'rejected', reviewedAt: now })
        .where(eq(modelCreationProposals.id, proposal.id))
        .run();
      return collected;
    });
    if (shas.length > 0) cleanupCreationStagedBlobs(db, c.get('config').uploadsDir, shas);
    return c.body(null, 204);
  });

  registerUnitAndBulkCreationRoutes(app);
  registerKitProposalRoutes(app);
}
