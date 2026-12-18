// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Transactional approval helper for `bulk_stock_proposals`. */

import {
  createId,
  type BulkStock,
  type BulkStockProposal,
  type BulkStockProposalMode,
} from '@stagemanifest/core';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { bulkStock, bulkStockProposals, itemModels } from '../db/schema.js';
import { HttpError } from '../http/errors.js';

type TxOrm = Pick<DatabaseAdapter['orm'], 'select' | 'insert' | 'update' | 'delete'>;

/** Transactionally approves a pending `BulkStockProposal` (`add` or `set` quantity on pool). */
export function approveBulkStockProposalInTx(
  tx: TxOrm,
  proposal: BulkStockProposal,
  overrides: {
    readonly mode?: BulkStockProposalMode;
    readonly quantity?: number;
    readonly locationId?: string | null;
    readonly containerUnitId?: string | null;
  },
  nowIso: string,
): { readonly bulkStock: BulkStock } {
  if (!proposal.modelId) {
    throw new HttpError(
      409,
      'parent_model_pending',
      'Approve or retarget the linked New Model proposal before approving this bulk stock proposal.',
    );
  }
  const model = tx.select().from(itemModels).where(eq(itemModels.id, proposal.modelId)).get();
  if (!model) throw new HttpError(404, 'not_found', 'Target catalog model no longer exists.');

  const mode = overrides.mode ?? proposal.mode;
  const quantity = overrides.quantity ?? proposal.quantity;
  const locationId =
    overrides.locationId !== undefined ? overrides.locationId : proposal.locationId;
  const containerUnitId =
    overrides.containerUnitId !== undefined ? overrides.containerUnitId : proposal.containerUnitId;
  if (locationId && containerUnitId) {
    throw new HttpError(
      400,
      'invalid_input',
      'Set either locationId or containerUnitId, not both.',
    );
  }

  const existing = locationId
    ? tx
        .select()
        .from(bulkStock)
        .where(and(eq(bulkStock.modelId, proposal.modelId), eq(bulkStock.locationId, locationId)))
        .get()
    : containerUnitId
      ? tx
          .select()
          .from(bulkStock)
          .where(
            and(
              eq(bulkStock.modelId, proposal.modelId),
              eq(bulkStock.containerUnitId, containerUnitId),
            ),
          )
          .get()
      : tx
          .select()
          .from(bulkStock)
          .where(
            and(
              eq(bulkStock.modelId, proposal.modelId),
              isNull(bulkStock.locationId),
              isNull(bulkStock.containerUnitId),
            ),
          )
          .get();

  let pool: BulkStock;
  if (existing) {
    const nextQty = mode === 'add' ? existing.quantity + quantity : quantity;
    pool = tx
      .update(bulkStock)
      .set({
        quantity: sql`${nextQty}`,
        notes: proposal.notes || existing.notes,
        updatedAt: nowIso,
      })
      .where(eq(bulkStock.id, existing.id))
      .returning()
      .get()!;
  } else {
    const id = createId();
    pool = tx
      .insert(bulkStock)
      .values({
        id,
        modelId: proposal.modelId,
        locationId: locationId ?? null,
        containerUnitId: containerUnitId ?? null,
        quantity,
        notes: proposal.notes,
        updatedAt: nowIso,
      })
      .returning()
      .get()!;
  }

  tx.update(bulkStockProposals)
    .set({ status: 'approved', createdBulkStockId: pool.id, reviewedAt: nowIso })
    .where(eq(bulkStockProposals.id, proposal.id))
    .run();

  return { bulkStock: pool };
}
