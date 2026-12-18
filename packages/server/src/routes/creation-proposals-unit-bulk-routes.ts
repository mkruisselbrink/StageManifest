// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * REST routes for unit creation proposals (`/api/unit-creation-proposals*`) and
 * bulk stock proposals (`/api/bulk-stock-proposals*`), plus batch creation intake.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  createId,
  type ItemModel,
  type ModelSpecs,
  type StagedUnitProposalAttachmentKind,
} from '@stagemanifest/core';
import { eq } from 'drizzle-orm';
import {
  bulkStockProposals,
  categories,
  itemModels,
  modelCreationProposals,
  unitCreationProposalAttachments,
  unitCreationProposals,
} from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError } from '../http/errors.js';
import { readRawBody } from '../http/body.js';
import type { AppHono } from '../http/app-env.js';
import {
  ApproveBulkStockProposalSchema,
  ApproveUnitCreationSchema,
  BatchCreationProposalsSchema,
  CreateBulkStockProposalSchema,
  CreateUnitCreationProposalSchema,
} from '../http/schemas-creation-proposals.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { buildAttachmentResponseHeaders } from '../storage/attachments.js';
import {
  cleanupCreationStagedBlobs,
  saveStagedUnitCreationAttachment,
} from '../storage/creation-attachments.js';
import { approveBulkStockProposalInTx } from '../services/creation-proposals-bulk.js';
import {
  approveUnitCreationInTx,
  resolveProposedManufacturerOnSubmit,
} from '../services/creation-proposals-queries.js';
import {
  normalizeProposedSpecOverrides,
  resolveProposedSupplierOnSubmit,
} from '../services/unit-enrichment-queries.js';

const UNIT_ATT_KINDS = new Set<StagedUnitProposalAttachmentKind>([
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
const EMPTY_LIST = { schemaVersion: 1 as const, items: [] };

/** Registers `/api/unit-creation-proposals*`, `/api/bulk-stock-proposals*`, and `/api/creation-proposals/batch`. */
export function registerUnitAndBulkCreationRoutes(app: AppHono): void {
  const canAdmin = requireAuthMiddleware('catalog:enrich_review');

  app.post('/api/unit-creation-proposals', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateUnitCreationProposalSchema);
    if (body.modelCreationRef) {
      throw new HttpError(400, 'invalid_input', 'modelCreationRef is only supported in /batch.');
    }
    if (body.modelId) {
      const m = db.orm
        .select({ id: itemModels.id })
        .from(itemModels)
        .where(eq(itemModels.id, body.modelId))
        .get();
      if (!m) throw new HttpError(404, 'not_found', `Unknown modelId "${body.modelId}".`);
    } else if (body.modelCreationProposalId) {
      const mp = db.orm
        .select({ id: modelCreationProposals.id })
        .from(modelCreationProposals)
        .where(eq(modelCreationProposals.id, body.modelCreationProposalId))
        .get();
      if (!mp) {
        throw new HttpError(
          404,
          'not_found',
          `Unknown modelCreationProposalId "${body.modelCreationProposalId}".`,
        );
      }
    }
    const sup = resolveProposedSupplierOnSubmit(db.orm, body.supplierId, body.supplierName);
    const now = new Date().toISOString();
    const row = db.orm
      .insert(unitCreationProposals)
      .values({
        id: createId(),
        modelId: body.modelId ?? null,
        modelCreationProposalId: body.modelCreationProposalId ?? null,
        quantity: body.quantity,
        assetTag: body.assetTag?.trim() || null,
        name: body.name?.trim() || null,
        serial: body.serial?.trim() || null,
        status: body.status,
        homeLocationId: body.homeLocationId ?? null,
        parentUnitId: body.parentUnitId ?? null,
        mountKind: body.mountKind ?? null,
        weightGramsOverride: body.weightGramsOverride ?? null,
        specOverrides: normalizeProposedSpecOverrides(body.specOverrides),
        purchaseDate: body.purchaseDate ?? null,
        purchaseCostCents: body.purchaseCostCents ?? null,
        supplierId: sup.supplierId,
        supplierName: sup.supplierName,
        orderNumber: body.orderNumber?.trim() || null,
        warrantyMonths: body.warrantyMonths ?? null,
        notes: body.notes,
        sourceSummary: body.sourceSummary,
        createdByTokenId: principal.tokenId,
        proposalStatus: 'pending',
        createdUnitIds: [],
        createdAt: now,
        reviewedAt: null,
      })
      .returning()
      .get();
    return c.json({ proposal: row }, 201);
  });

  app.post('/api/unit-creation-proposals/:id/attachments', async (c) => {
    requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const proposal = db.orm
      .select()
      .from(unitCreationProposals)
      .where(eq(unitCreationProposals.id, c.req.param('id')))
      .get();
    if (!proposal || proposal.proposalStatus !== 'pending') {
      throw new HttpError(404, 'not_found', 'Pending unit creation proposal not found.');
    }
    const kind = (c.req.query('kind') ?? '') as StagedUnitProposalAttachmentKind;
    if (!UNIT_ATT_KINDS.has(kind))
      throw new HttpError(400, 'invalid_input', `Invalid attachment kind "${kind}".`);
    const filename = c.req.query('filename') ?? 'attachment';
    const data = await readRawBody(c, c.get('config').maxUploadBytes);
    const stagedAttachment = saveStagedUnitCreationAttachment(db, c.get('config').uploadsDir, {
      proposalId: proposal.id,
      kind,
      filename,
      declaredMimeType: c.req.header('content-type') ?? undefined,
      data,
      sourceUrl: c.req.query('sourceUrl') ?? null,
    });
    return c.json({ stagedAttachment }, 201);
  });

  app.get('/api/unit-creation-proposals/attachments/:attachmentId/file', canAdmin, (c) => {
    const db = c.get('db');
    const att = db.orm
      .select()
      .from(unitCreationProposalAttachments)
      .where(eq(unitCreationProposalAttachments.id, c.req.param('attachmentId')))
      .get();
    if (!att) throw new HttpError(404, 'not_found', 'Staged attachment not found.');
    const abs = path.join(c.get('config').uploadsDir, att.storagePath);
    if (!fs.existsSync(abs)) throw new HttpError(404, 'not_found', 'Attachment blob missing.');
    const headers = buildAttachmentResponseHeaders(att);
    return c.body(fs.readFileSync(abs), 200, headers);
  });

  app.post('/api/unit-creation-proposals/:id/approve', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const proposal = db.orm
      .select()
      .from(unitCreationProposals)
      .where(eq(unitCreationProposals.id, c.req.param('id')))
      .get();
    if (!proposal || proposal.proposalStatus !== 'pending') {
      throw new HttpError(404, 'not_found', 'Pending unit creation proposal not found.');
    }
    const body = await readValidatedJsonBody(c, ApproveUnitCreationSchema);
    const now = new Date().toISOString();
    const res = db.orm.transaction((tx) => approveUnitCreationInTx(tx, proposal, body, now));
    if (res.discardedShas.length > 0) {
      cleanupCreationStagedBlobs(db, c.get('config').uploadsDir, res.discardedShas);
    }
    for (const u of res.units) {
      recordActivity(db, {
        principal,
        entityType: 'unit',
        entityId: u.id,
        action: 'unit_creation_approved',
        summary: `Approved proposed new unit ${u.assetTag}`,
        details: { proposalId: proposal.id, assetTag: u.assetTag },
      });
    }
    return c.json({ units: res.units, attachments: res.attachments }, 200);
  });

  app.post('/api/unit-creation-proposals/:id/reject', (c) => {
    requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const proposal = db.orm
      .select()
      .from(unitCreationProposals)
      .where(eq(unitCreationProposals.id, c.req.param('id')))
      .get();
    if (!proposal || proposal.proposalStatus !== 'pending') {
      throw new HttpError(404, 'not_found', 'Pending unit creation proposal not found.');
    }
    const now = new Date().toISOString();
    const shas = db.orm.transaction((tx) => {
      const staged = tx
        .select()
        .from(unitCreationProposalAttachments)
        .where(eq(unitCreationProposalAttachments.proposalId, proposal.id))
        .all();
      tx.delete(unitCreationProposalAttachments)
        .where(eq(unitCreationProposalAttachments.proposalId, proposal.id))
        .run();
      tx.update(unitCreationProposals)
        .set({ proposalStatus: 'rejected', reviewedAt: now })
        .where(eq(unitCreationProposals.id, proposal.id))
        .run();
      return staged.map((s) => s.sha256);
    });
    if (shas.length > 0) cleanupCreationStagedBlobs(db, c.get('config').uploadsDir, shas);
    return c.body(null, 204);
  });

  app.post('/api/bulk-stock-proposals', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateBulkStockProposalSchema);
    if (body.modelCreationRef) {
      throw new HttpError(400, 'invalid_input', 'modelCreationRef is only supported in /batch.');
    }
    const now = new Date().toISOString();
    const row = db.orm
      .insert(bulkStockProposals)
      .values({
        id: createId(),
        modelId: body.modelId ?? null,
        modelCreationProposalId: body.modelCreationProposalId ?? null,
        mode: body.mode,
        quantity: body.quantity,
        locationId: body.locationId ?? null,
        containerUnitId: body.containerUnitId ?? null,
        notes: body.notes,
        sourceSummary: body.sourceSummary,
        createdByTokenId: principal.tokenId,
        status: 'pending',
        createdBulkStockId: null,
        createdAt: now,
        reviewedAt: null,
      })
      .returning()
      .get();
    return c.json({ proposal: row }, 201);
  });

  app.post('/api/bulk-stock-proposals/:id/approve', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const proposal = db.orm
      .select()
      .from(bulkStockProposals)
      .where(eq(bulkStockProposals.id, c.req.param('id')))
      .get();
    if (!proposal || proposal.status !== 'pending') {
      throw new HttpError(404, 'not_found', 'Pending bulk stock proposal not found.');
    }
    const body = await readValidatedJsonBody(c, ApproveBulkStockProposalSchema);
    const now = new Date().toISOString();
    const res = db.orm.transaction((tx) => approveBulkStockProposalInTx(tx, proposal, body, now));
    recordActivity(db, {
      principal,
      entityType: 'model',
      entityId: res.bulkStock.modelId,
      action: 'bulk_stock_proposal_approved',
      summary: `Approved proposed bulk stock update (qty ${res.bulkStock.quantity})`,
      details: {
        proposalId: proposal.id,
        bulkStockId: res.bulkStock.id,
        quantity: res.bulkStock.quantity,
      },
    });
    return c.json({ bulkStock: res.bulkStock }, 200);
  });

  app.post('/api/bulk-stock-proposals/:id/reject', (c) => {
    requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const proposal = db.orm
      .select()
      .from(bulkStockProposals)
      .where(eq(bulkStockProposals.id, c.req.param('id')))
      .get();
    if (!proposal || proposal.status !== 'pending') {
      throw new HttpError(404, 'not_found', 'Pending bulk stock proposal not found.');
    }
    db.orm
      .update(bulkStockProposals)
      .set({ status: 'rejected', reviewedAt: new Date().toISOString() })
      .where(eq(bulkStockProposals.id, proposal.id))
      .run();
    return c.body(null, 204);
  });

  app.post('/api/creation-proposals/batch', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, BatchCreationProposalsSchema);
    const now = new Date().toISOString();
    const result = db.orm.transaction((tx) => {
      const refToModelProposalId = new Map<string, string>();
      const createdModels = [];
      for (const mp of body.modelProposals) {
        const cat = tx
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.id, mp.categoryId))
          .get();
        if (!cat)
          throw new HttpError(400, 'invalid_input', `Unknown categoryId "${mp.categoryId}".`);
        const mfr = resolveProposedManufacturerOnSubmit(tx, mp.manufacturerId, mp.manufacturerName);
        const id = createId();
        if (mp.clientRef) refToModelProposalId.set(mp.clientRef, id);
        createdModels.push(
          tx
            .insert(modelCreationProposals)
            .values({
              id,
              name: mp.name,
              modelNumber: mp.modelNumber?.trim() || null,
              categoryId: mp.categoryId,
              manufacturerId: mfr.manufacturerId,
              manufacturerName: mfr.manufacturerName,
              trackingMode: mp.trackingMode,
              isContainer: mp.isContainer,
              weightGrams: mp.weightGrams ?? null,
              defaultReplacementCostCents: mp.defaultReplacementCostCents ?? null,
              specs: (mp.specs as ModelSpecs | undefined) ?? { schemaVersion: 1, custom: {} },
              ports: (mp.ports as ItemModel['ports'] | undefined) ?? EMPTY_LIST,
              requirements:
                (mp.requirements as ItemModel['requirements'] | undefined) ?? EMPTY_LIST,
              provides: (mp.provides as ItemModel['provides'] | undefined) ?? EMPTY_LIST,
              providesInternally:
                (mp.providesInternally as ItemModel['providesInternally'] | undefined) ??
                EMPTY_LIST,
              notes: mp.notes,
              sourceSummary: mp.sourceSummary,
              createdByTokenId: principal.tokenId,
              status: 'pending',
              createdModelId: null,
              createdAt: now,
              reviewedAt: null,
            })
            .returning()
            .get(),
        );
      }

      const createdUnits = [];
      for (const up of body.unitProposals) {
        const linkedMpId = up.modelCreationRef
          ? (refToModelProposalId.get(up.modelCreationRef) ?? null)
          : (up.modelCreationProposalId ?? null);
        if (up.modelCreationRef && !linkedMpId) {
          throw new HttpError(
            400,
            'invalid_input',
            `Unknown modelCreationRef "${up.modelCreationRef}".`,
          );
        }
        const sup = resolveProposedSupplierOnSubmit(tx, up.supplierId, up.supplierName);
        createdUnits.push(
          tx
            .insert(unitCreationProposals)
            .values({
              id: createId(),
              modelId: up.modelId ?? null,
              modelCreationProposalId: linkedMpId,
              quantity: up.quantity,
              assetTag: up.assetTag?.trim() || null,
              name: up.name?.trim() || null,
              serial: up.serial?.trim() || null,
              status: up.status,
              homeLocationId: up.homeLocationId ?? null,
              parentUnitId: up.parentUnitId ?? null,
              mountKind: up.mountKind ?? null,
              weightGramsOverride: up.weightGramsOverride ?? null,
              specOverrides: normalizeProposedSpecOverrides(up.specOverrides),
              purchaseDate: up.purchaseDate ?? null,
              purchaseCostCents: up.purchaseCostCents ?? null,
              supplierId: sup.supplierId,
              supplierName: sup.supplierName,
              orderNumber: up.orderNumber?.trim() || null,
              warrantyMonths: up.warrantyMonths ?? null,
              notes: up.notes,
              sourceSummary: up.sourceSummary,
              createdByTokenId: principal.tokenId,
              proposalStatus: 'pending',
              createdUnitIds: [],
              createdAt: now,
              reviewedAt: null,
            })
            .returning()
            .get(),
        );
      }

      const createdBulks = [];
      for (const bp of body.bulkProposals) {
        const linkedMpId = bp.modelCreationRef
          ? (refToModelProposalId.get(bp.modelCreationRef) ?? null)
          : (bp.modelCreationProposalId ?? null);
        if (bp.modelCreationRef && !linkedMpId) {
          throw new HttpError(
            400,
            'invalid_input',
            `Unknown modelCreationRef "${bp.modelCreationRef}".`,
          );
        }
        createdBulks.push(
          tx
            .insert(bulkStockProposals)
            .values({
              id: createId(),
              modelId: bp.modelId ?? null,
              modelCreationProposalId: linkedMpId,
              mode: bp.mode,
              quantity: bp.quantity,
              locationId: bp.locationId ?? null,
              containerUnitId: bp.containerUnitId ?? null,
              notes: bp.notes,
              sourceSummary: bp.sourceSummary,
              createdByTokenId: principal.tokenId,
              status: 'pending',
              createdBulkStockId: null,
              createdAt: now,
              reviewedAt: null,
            })
            .returning()
            .get(),
        );
      }

      return {
        modelProposals: createdModels,
        unitProposals: createdUnits,
        bulkProposals: createdBulks,
      };
    });
    return c.json(result, 201);
  });
}
