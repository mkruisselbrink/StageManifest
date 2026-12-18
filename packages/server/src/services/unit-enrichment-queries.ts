// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure normalization and transactional supplier-resolution helpers shared by
 * single and batch unit enrichment routes.
 */

import { createId, type UnitEnrichmentProposal, type UnitSpecOverrides } from '@stagemanifest/core';
import { eq } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { suppliers } from '../db/schema.js';
import { HttpError } from '../http/errors.js';

type Orm = Pick<DatabaseAdapter['orm'], 'select' | 'insert'>;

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

/**
 * Resolves `proposedSupplierId` / `proposedSupplierName` on proposal submission:
 * validates an explicit supplier ID or matches an existing supplier case-insensitively
 * without mutating the `suppliers` table prior to admin approval.
 */
export function resolveProposedSupplierOnSubmit(
  orm: Orm,
  proposedSupplierId: string | null | undefined,
  proposedSupplierName: string | null | undefined,
): { readonly supplierId: string | null; readonly supplierName: string | null } {
  if (proposedSupplierId) {
    const found = orm
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(eq(suppliers.id, proposedSupplierId))
      .get();
    if (!found) {
      throw new HttpError(400, 'invalid_input', `Unknown supplierId "${proposedSupplierId}".`);
    }
    return { supplierId: found.id, supplierName: null };
  }
  const trimmed = proposedSupplierName?.trim() ?? '';
  if (!trimmed) return { supplierId: null, supplierName: null };
  const all = orm.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).all();
  const match = all.find((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase());
  if (match) return { supplierId: match.id, supplierName: null };
  return { supplierId: null, supplierName: trimmed };
}

/**
 * Resolves or creates a supplier row transactionally on admin approval when a
 * unit proposal specified a new `proposedSupplierName` and `supplierId` is approved.
 */
export function resolveOrCreateSupplierOnApprove(
  orm: Orm,
  proposal: UnitEnrichmentProposal,
  approvedFields: ReadonlySet<string>,
  nowIso: string,
): string | null {
  if (!approvedFields.has('supplierId')) return null;
  if (proposal.proposedSupplierId) return proposal.proposedSupplierId;
  const trimmed = proposal.proposedSupplierName?.trim() ?? '';
  if (!trimmed) return null;
  const all = orm.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).all();
  const existing = all.find((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase());
  if (existing) return existing.id;
  const newId = createId();
  orm
    .insert(suppliers)
    .values({
      id: newId,
      name: trimmed,
      url: null,
      contactInfo: '',
      notes: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .run();
  return newId;
}
