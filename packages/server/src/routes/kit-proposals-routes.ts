// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Routes and list-enrichment helper for Reusable Kit Proposals (`POST /api/kit-proposals`,
 * `/approve`, `/reject`), mirroring `bulk_stock_proposals` under `catalog:enrich_propose` /
 * `catalog:enrich_review`.
 */

import {
  createId,
  JSON_SCHEMA_VERSION,
  slugify,
  type KitProposal,
  type ProposedKitItem,
} from '@stagemanifest/core';
import { desc, eq } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { assetUnits, itemModels, kitItems, kitProposals, kits } from '../db/schema.js';
import { recordActivity, requireAuth } from '../http/auth-context.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { CreateKitProposalSchema } from '../http/schemas-creation-proposals.js';
import { readValidatedJsonBody } from '../http/validation.js';

/** Loads kit proposals enriched with target kit info (for updates) and resolved model/unit labels. */
export function loadEnrichedKitProposals(db: DatabaseAdapter, statusFilter: string) {
  const rawKits =
    statusFilter === 'all'
      ? db.orm.select().from(kitProposals).orderBy(desc(kitProposals.createdAt)).all()
      : db.orm
          .select()
          .from(kitProposals)
          .where(eq(kitProposals.status, statusFilter as 'pending'))
          .orderBy(desc(kitProposals.createdAt))
          .all();

  if (rawKits.length === 0) return [];

  const allKits = db.orm.select().from(kits).all();
  const allKitItems = db.orm.select().from(kitItems).all();
  const allModels = db.orm
    .select({ id: itemModels.id, name: itemModels.name })
    .from(itemModels)
    .all();
  const allUnits = db.orm
    .select({ id: assetUnits.id, assetTag: assetUnits.assetTag, name: assetUnits.name })
    .from(assetUnits)
    .all();

  const kitById = new Map(allKits.map((k) => [k.id, k]));
  const modelById = new Map(allModels.map((m) => [m.id, m]));
  const unitById = new Map(allUnits.map((u) => [u.id, u]));

  return rawKits.map((proposal) => {
    const existingKit = proposal.kitId ? (kitById.get(proposal.kitId) ?? null) : null;
    const existingItems = existingKit
      ? allKitItems
          .filter((i) => i.kitId === existingKit.id)
          .map((i) => ({
            modelId: i.modelId,
            modelName: modelById.get(i.modelId)?.name ?? i.modelId,
            quantity: i.quantity,
            pinnedUnitId: i.pinnedUnitId,
            pinnedUnitTag: i.pinnedUnitId ? (unitById.get(i.pinnedUnitId)?.assetTag ?? null) : null,
            notes: i.notes,
          }))
      : [];
    const resolvedItems = proposal.items.items.map((i) => ({
      modelId: i.modelId,
      modelName: modelById.get(i.modelId)?.name ?? i.modelId,
      quantity: i.quantity,
      pinnedUnitId: i.pinnedUnitId,
      pinnedUnitTag: i.pinnedUnitId ? (unitById.get(i.pinnedUnitId)?.assetTag ?? null) : null,
      notes: i.notes,
    }));
    return {
      proposal: proposal as KitProposal,
      existingKit: existingKit
        ? { id: existingKit.id, name: existingKit.name, description: existingKit.description }
        : null,
      existingItems,
      resolvedItems,
    };
  });
}

/** Registers `POST /api/kit-proposals`, `/:id/approve`, and `/:id/reject`. */
export function registerKitProposalRoutes(app: AppHono): void {
  app.post('/api/kit-proposals', async (c) => {
    const principal = requireAuth(c, 'catalog:enrich_propose');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateKitProposalSchema);

    if (body.kitId) {
      const existing = db.orm
        .select({ id: kits.id })
        .from(kits)
        .where(eq(kits.id, body.kitId))
        .get();
      if (!existing) throw new HttpError(404, 'not_found', 'Target kit not found.');
    }

    const normalizedItems: ProposedKitItem[] = [];
    for (const item of body.items) {
      const model = db.orm
        .select({ id: itemModels.id })
        .from(itemModels)
        .where(eq(itemModels.id, item.modelId))
        .get();
      if (!model) {
        throw new HttpError(404, 'not_found', `Model not found: ${item.modelId}`);
      }
      const pinnedUnitId = item.pinnedUnitId ?? null;
      if (pinnedUnitId) {
        const unit = db.orm
          .select({ id: assetUnits.id, modelId: assetUnits.modelId })
          .from(assetUnits)
          .where(eq(assetUnits.id, pinnedUnitId))
          .get();
        if (!unit) throw new HttpError(404, 'not_found', `Pinned unit not found: ${pinnedUnitId}`);
        if (unit.modelId !== item.modelId) {
          throw new HttpError(
            400,
            'validation_error',
            `Pinned unit ${pinnedUnitId} does not belong to model ${item.modelId}.`,
          );
        }
      }
      normalizedItems.push({
        modelId: item.modelId,
        quantity: pinnedUnitId ? 1 : item.quantity,
        pinnedUnitId,
        notes: item.notes,
      });
    }

    const id = createId();
    const now = new Date().toISOString();
    const proposal = db.orm
      .insert(kitProposals)
      .values({
        id,
        kitId: body.kitId ?? null,
        name: body.name,
        slug: body.slug ?? null,
        description: body.description ?? null,
        items: { schemaVersion: JSON_SCHEMA_VERSION, items: normalizedItems },
        sourceSummary: body.sourceSummary,
        createdByTokenId: principal.tokenId ?? null,
        status: 'pending',
        resultKitId: null,
        createdAt: now,
        reviewedAt: null,
      })
      .returning()
      .get()!;

    return c.json({ proposal }, 201);
  });

  app.post('/api/kit-proposals/:id/approve', (c) => {
    const principal = requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const proposal = db.orm
      .select()
      .from(kitProposals)
      .where(eq(kitProposals.id, c.req.param('id')))
      .get();
    if (!proposal) throw new HttpError(404, 'not_found', 'Kit proposal not found.');
    if (proposal.status !== 'pending') {
      throw new HttpError(409, 'conflict', `Kit proposal is already ${proposal.status}.`);
    }

    const now = new Date().toISOString();
    const result = db.orm.transaction((tx) => {
      let targetKitId: string;
      let savedKit;

      if (proposal.kitId) {
        const existing = tx.select().from(kits).where(eq(kits.id, proposal.kitId)).get();
        if (!existing) throw new HttpError(404, 'not_found', 'Target kit no longer exists.');
        targetKitId = existing.id;
        savedKit = tx
          .update(kits)
          .set({
            name: proposal.name,
            description:
              proposal.description !== null ? proposal.description : existing.description,
            updatedAt: now,
          })
          .where(eq(kits.id, existing.id))
          .returning()
          .get()!;
        tx.delete(kitItems).where(eq(kitItems.kitId, existing.id)).run();
      } else {
        targetKitId = createId();
        const slug = (
          proposal.slug ?? `${slugify(proposal.name, 'kit')}-${targetKitId.slice(-6)}`
        ).trim();
        savedKit = tx
          .insert(kits)
          .values({
            id: targetKitId,
            slug,
            name: proposal.name,
            description: proposal.description ?? '',
            createdAt: now,
            updatedAt: now,
          })
          .returning()
          .get()!;
      }

      for (const item of proposal.items.items) {
        const pinned = item.pinnedUnitId ?? null;
        tx.insert(kitItems)
          .values({
            id: createId(),
            kitId: targetKitId,
            modelId: item.modelId,
            pinnedUnitId: pinned,
            quantity: pinned ? 1 : item.quantity,
            notes: item.notes,
          })
          .run();
      }

      const updatedProposal = tx
        .update(kitProposals)
        .set({ status: 'approved', resultKitId: targetKitId, reviewedAt: now })
        .where(eq(kitProposals.id, proposal.id))
        .returning()
        .get()!;

      recordActivity(db, {
        entityType: 'kit',
        entityId: targetKitId,
        action: proposal.kitId ? 'updated' : 'created',
        principal,
        summary: proposal.kitId
          ? `Approved kit update proposal for ${proposal.name}`
          : `Approved new kit proposal ${proposal.name}`,
      });

      const savedItems = tx.select().from(kitItems).where(eq(kitItems.kitId, targetKitId)).all();
      return { proposal: updatedProposal, kit: savedKit, items: savedItems };
    });

    return c.json(result, 200);
  });

  app.post('/api/kit-proposals/:id/reject', (c) => {
    requireAuth(c, 'catalog:enrich_review');
    const db = c.get('db');
    const proposal = db.orm
      .select()
      .from(kitProposals)
      .where(eq(kitProposals.id, c.req.param('id')))
      .get();
    if (!proposal) throw new HttpError(404, 'not_found', 'Kit proposal not found.');
    if (proposal.status !== 'pending') {
      throw new HttpError(409, 'conflict', `Kit proposal is already ${proposal.status}.`);
    }

    const updated = db.orm
      .update(kitProposals)
      .set({ status: 'rejected', reviewedAt: new Date().toISOString() })
      .where(eq(kitProposals.id, proposal.id))
      .returning()
      .get()!;

    return c.json({ proposal: updated }, 200);
  });
}
