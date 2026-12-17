// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Transactional resolution and approval helpers for `model_creation_proposals`
 * and `unit_creation_proposals`.
 */

import {
  allocateNextAssetTag,
  createId,
  slugify,
  type AssetUnit,
  type Attachment,
  type BulkStock,
  type BulkStockProposal,
  type ItemModel,
  type ModelCreationProposal,
  type MountKind,
  type TrackingMode,
  type UnitCreationProposal,
  type UnitStatus,
} from '@stagemanifest/core';
import { and, eq } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { loadAutoTagFormat } from './settings-helpers.js';
import {
  assetUnits,
  bulkStockProposals,
  categories,
  itemModels,
  locations,
  manufacturers,
  modelCreationProposalAttachments,
  modelCreationProposals,
  suppliers,
  unitCreationProposalAttachments,
  unitCreationProposals,
} from '../db/schema.js';
import { HttpError } from '../http/router.js';
import { promoteStagedCreationAttachments } from '../storage/creation-attachments.js';
import { approveBulkStockProposalInTx } from './creation-proposals-bulk.js';

type TxOrm = Pick<DatabaseAdapter['orm'], 'select' | 'insert' | 'update' | 'delete'>;

/** Resolves `manufacturerId` / `manufacturerName` on submit without mutating `manufacturers` prior to approval. */
export function resolveProposedManufacturerOnSubmit(
  orm: TxOrm,
  manufacturerId: string | null | undefined,
  manufacturerName: string | null | undefined,
): { readonly manufacturerId: string | null; readonly manufacturerName: string | null } {
  if (manufacturerId) {
    const found = orm
      .select({ id: manufacturers.id })
      .from(manufacturers)
      .where(eq(manufacturers.id, manufacturerId))
      .get();
    if (!found) {
      throw new HttpError(400, 'invalid_input', `Unknown manufacturerId "${manufacturerId}".`);
    }
    return { manufacturerId: found.id, manufacturerName: null };
  }
  const trimmed = manufacturerName?.trim() ?? '';
  if (!trimmed) return { manufacturerId: null, manufacturerName: null };
  const all = orm
    .select({ id: manufacturers.id, name: manufacturers.name })
    .from(manufacturers)
    .all();
  const match = all.find((m) => m.name.trim().toLowerCase() === trimmed.toLowerCase());
  if (match) return { manufacturerId: match.id, manufacturerName: null };
  return { manufacturerId: null, manufacturerName: trimmed };
}

function resolveOrCreateManufacturer(
  tx: TxOrm,
  overrideId: string | null | undefined,
  proposal: ModelCreationProposal,
  nowIso: string,
): string | null {
  if (overrideId !== undefined) {
    if (!overrideId) return null;
    const found = tx
      .select({ id: manufacturers.id })
      .from(manufacturers)
      .where(eq(manufacturers.id, overrideId))
      .get();
    if (!found)
      throw new HttpError(400, 'invalid_input', `Unknown manufacturerId "${overrideId}".`);
    return found.id;
  }
  if (proposal.manufacturerId) return proposal.manufacturerId;
  const trimmed = proposal.manufacturerName?.trim() ?? '';
  if (!trimmed) return null;
  const all = tx
    .select({ id: manufacturers.id, name: manufacturers.name })
    .from(manufacturers)
    .all();
  const existing = all.find((m) => m.name.trim().toLowerCase() === trimmed.toLowerCase());
  if (existing) return existing.id;
  const newId = createId();
  const baseSlug = slugify(trimmed) || 'manufacturer';
  let slug = baseSlug;
  let n = 2;
  while (
    tx
      .select({ id: manufacturers.id })
      .from(manufacturers)
      .where(eq(manufacturers.slug, slug))
      .get()
  ) {
    slug = `${baseSlug}-${n++}`;
  }
  tx.insert(manufacturers)
    .values({
      id: newId,
      name: trimmed,
      slug,
      url: null,
      notes: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .run();
  return newId;
}

function resolveOrCreateSupplierForCreation(
  tx: TxOrm,
  supplierId: string | null,
  supplierName: string | null,
  nowIso: string,
): string | null {
  if (supplierId) return supplierId;
  const trimmed = supplierName?.trim() ?? '';
  if (!trimmed) return null;
  const all = tx.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).all();
  const existing = all.find((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase());
  if (existing) return existing.id;
  const newId = createId();
  tx.insert(suppliers)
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

function allocateUniqueSlug(tx: TxOrm, name: string): string {
  const base = slugify(name) || 'model';
  let candidate = base;
  let n = 2;
  while (
    tx.select({ id: itemModels.id }).from(itemModels).where(eq(itemModels.slug, candidate)).get()
  ) {
    candidate = `${base}-${n++}`;
  }
  return candidate;
}

/** Transactionally approves a pending `ModelCreationProposal`, optionally approving linked child proposals too. */
export function approveModelCreationInTx(
  tx: TxOrm,
  proposal: ModelCreationProposal,
  overrides: {
    readonly name?: string;
    readonly modelNumber?: string | null;
    readonly categoryId?: string;
    readonly manufacturerId?: string | null;
    readonly trackingMode?: TrackingMode;
    readonly isContainer?: boolean;
    readonly approveLinked?: boolean;
    readonly approvedAttachmentIds?: readonly string[];
  },
  nowIso: string,
): {
  readonly model: ItemModel;
  readonly attachments: readonly Attachment[];
  readonly createdUnits: readonly AssetUnit[];
  readonly updatedBulkStock: readonly BulkStock[];
  readonly discardedShas: readonly string[];
} {
  const name = (overrides.name ?? proposal.name).trim();
  const categoryId = overrides.categoryId ?? proposal.categoryId;
  const cat = tx.select().from(categories).where(eq(categories.id, categoryId)).get();
  if (!cat) throw new HttpError(400, 'invalid_input', `Unknown categoryId "${categoryId}".`);

  const manufacturerId = resolveOrCreateManufacturer(
    tx,
    overrides.manufacturerId,
    proposal,
    nowIso,
  );
  const trackingMode = overrides.trackingMode ?? proposal.trackingMode;
  const isContainer = overrides.isContainer ?? proposal.isContainer;
  const modelNumber =
    overrides.modelNumber !== undefined ? overrides.modelNumber : proposal.modelNumber;

  const ports =
    proposal.ports.items.length > 0 ? proposal.ports : (cat.defaultPorts ?? proposal.ports);
  const modelId = createId();
  const slug = allocateUniqueSlug(tx, name);

  tx.insert(itemModels)
    .values({
      id: modelId,
      slug,
      name,
      modelNumber: modelNumber?.trim() || null,
      manufacturerId,
      categoryId,
      trackingMode,
      isContainer,
      isPublic: false,
      defaultReplacementCostCents: proposal.defaultReplacementCostCents,
      weightGrams: proposal.weightGrams,
      imageAttachmentId: null,
      wssBuiltinSpeakerId: null,
      specs: proposal.specs,
      ports,
      requirements: proposal.requirements,
      provides: proposal.provides,
      providesInternally: proposal.providesInternally,
      enrichmentStatus: 'verified',
      archivedAt: null,
      notes: proposal.notes,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .run();

  const staged = tx
    .select()
    .from(modelCreationProposalAttachments)
    .where(eq(modelCreationProposalAttachments.proposalId, proposal.id))
    .all();
  const approvedSet = overrides.approvedAttachmentIds
    ? new Set(overrides.approvedAttachmentIds)
    : null;
  const toPromote = approvedSet ? staged.filter((s) => approvedSet.has(s.id)) : staged;
  const discardedShas = staged.filter((s) => !toPromote.includes(s)).map((s) => s.sha256);

  const promoted = promoteStagedCreationAttachments(tx, 'model', [modelId], toPromote, nowIso);
  const firstPhoto = promoted.find((a) => a.kind === 'photo');
  if (firstPhoto) {
    tx.update(itemModels)
      .set({ imageAttachmentId: firstPhoto.id })
      .where(eq(itemModels.id, modelId))
      .run();
  }
  tx.delete(modelCreationProposalAttachments)
    .where(eq(modelCreationProposalAttachments.proposalId, proposal.id))
    .run();
  tx.update(modelCreationProposals)
    .set({ status: 'approved', createdModelId: modelId, reviewedAt: nowIso })
    .where(eq(modelCreationProposals.id, proposal.id))
    .run();

  const linkedUnits = tx
    .select()
    .from(unitCreationProposals)
    .where(
      and(
        eq(unitCreationProposals.modelCreationProposalId, proposal.id),
        eq(unitCreationProposals.proposalStatus, 'pending'),
      ),
    )
    .all();
  for (const lu of linkedUnits) {
    tx.update(unitCreationProposals)
      .set({ modelId, modelCreationProposalId: null })
      .where(eq(unitCreationProposals.id, lu.id))
      .run();
  }

  const linkedBulks = tx
    .select()
    .from(bulkStockProposals)
    .where(
      and(
        eq(bulkStockProposals.modelCreationProposalId, proposal.id),
        eq(bulkStockProposals.status, 'pending'),
      ),
    )
    .all();
  for (const lb of linkedBulks) {
    tx.update(bulkStockProposals)
      .set({ modelId, modelCreationProposalId: null })
      .where(eq(bulkStockProposals.id, lb.id))
      .run();
  }

  const createdUnits: AssetUnit[] = [];
  const updatedBulkStock: BulkStock[] = [];
  const allDiscardedShas = [...discardedShas];

  if (overrides.approveLinked) {
    for (const lu of linkedUnits) {
      const resolvedLu: UnitCreationProposal = {
        ...lu,
        modelId,
        modelCreationProposalId: null,
      };
      const res = approveUnitCreationInTx(tx, resolvedLu, {}, nowIso);
      createdUnits.push(...res.units);
      allDiscardedShas.push(...res.discardedShas);
    }
    for (const lb of linkedBulks) {
      const resolvedLb: BulkStockProposal = {
        ...lb,
        modelId,
        modelCreationProposalId: null,
      };
      const res = approveBulkStockProposalInTx(tx, resolvedLb, {}, nowIso);
      updatedBulkStock.push(res.bulkStock);
    }
  }

  const model = tx.select().from(itemModels).where(eq(itemModels.id, modelId)).get()!;
  return {
    model,
    attachments: promoted,
    createdUnits,
    updatedBulkStock,
    discardedShas: allDiscardedShas,
  };
}

/** Transactionally approves a pending `UnitCreationProposal`, allocating sequential asset tags on approval. */
export function approveUnitCreationInTx(
  tx: TxOrm,
  proposal: UnitCreationProposal,
  overrides: {
    readonly quantity?: number;
    readonly assetTag?: string | null;
    readonly homeLocationId?: string | null;
    readonly parentUnitId?: string | null;
    readonly mountKind?: MountKind | null;
    readonly status?: UnitStatus;
    readonly approvedAttachmentIds?: readonly string[];
  },
  nowIso: string,
): {
  readonly units: readonly AssetUnit[];
  readonly attachments: readonly Attachment[];
  readonly discardedShas: readonly string[];
} {
  if (!proposal.modelId) {
    throw new HttpError(
      409,
      'parent_model_pending',
      'Approve or retarget the linked New Model proposal before approving this unit.',
    );
  }
  const model = tx.select().from(itemModels).where(eq(itemModels.id, proposal.modelId)).get();
  if (!model) throw new HttpError(404, 'not_found', 'Target catalog model no longer exists.');

  const quantity = overrides.quantity ?? proposal.quantity;
  const explicitTag =
    overrides.assetTag !== undefined ? overrides.assetTag?.trim() || null : proposal.assetTag;
  if (quantity > 1 && (explicitTag || proposal.serial)) {
    throw new HttpError(
      400,
      'invalid_input',
      'Quantity must be 1 when an explicit assetTag or serial number is set.',
    );
  }

  const homeLocationId =
    overrides.homeLocationId !== undefined ? overrides.homeLocationId : proposal.homeLocationId;
  if (homeLocationId) {
    const loc = tx
      .select({ id: locations.id })
      .from(locations)
      .where(eq(locations.id, homeLocationId))
      .get();
    if (!loc)
      throw new HttpError(400, 'invalid_input', `Unknown homeLocationId "${homeLocationId}".`);
  }

  const parentUnitId =
    overrides.parentUnitId !== undefined ? overrides.parentUnitId : proposal.parentUnitId;
  const mountKind =
    overrides.mountKind !== undefined
      ? overrides.mountKind
      : parentUnitId
        ? (proposal.mountKind ?? 'stored')
        : null;
  if (Boolean(parentUnitId) !== Boolean(mountKind)) {
    throw new HttpError(
      400,
      'invalid_input',
      'parentUnitId and mountKind must both be set or null.',
    );
  }
  if (parentUnitId) {
    const parent = tx
      .select({ id: assetUnits.id })
      .from(assetUnits)
      .where(eq(assetUnits.id, parentUnitId))
      .get();
    if (!parent)
      throw new HttpError(400, 'invalid_input', `Unknown parentUnitId "${parentUnitId}".`);
  }

  const supplierId = resolveOrCreateSupplierForCreation(
    tx,
    proposal.supplierId,
    proposal.supplierName,
    nowIso,
  );
  const status = overrides.status ?? proposal.status;

  const existingTags = tx
    .select({ assetTag: assetUnits.assetTag })
    .from(assetUnits)
    .all()
    .map((r) => r.assetTag);
  const autoTagFormat = loadAutoTagFormat(tx);
  const createdUnits: AssetUnit[] = [];

  for (let i = 0; i < quantity; i++) {
    const tag = explicitTag ?? allocateNextAssetTag(existingTags, autoTagFormat);
    if (existingTags.includes(tag)) {
      throw new HttpError(409, 'duplicate_asset_tag', `Asset tag "${tag}" already exists.`);
    }
    existingTags.push(tag);
    const unitId = createId();
    const unitName = quantity > 1 && proposal.name ? `${proposal.name} #${i + 1}` : proposal.name;
    tx.insert(assetUnits)
      .values({
        id: unitId,
        modelId: proposal.modelId,
        assetTag: tag,
        name: unitName,
        serial: proposal.serial,
        orderNumber: proposal.orderNumber,
        parentUnitId,
        mountKind,
        homeLocationId,
        purchaseCostCents: proposal.purchaseCostCents,
        purchaseDate: proposal.purchaseDate,
        supplierId,
        warrantyMonths: proposal.warrantyMonths,
        weightGramsOverride: proposal.weightGramsOverride,
        specOverrides: proposal.specOverrides,
        status,
        notes: proposal.notes,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .run();
    createdUnits.push(tx.select().from(assetUnits).where(eq(assetUnits.id, unitId)).get()!);
  }

  const staged = tx
    .select()
    .from(unitCreationProposalAttachments)
    .where(eq(unitCreationProposalAttachments.proposalId, proposal.id))
    .all();
  const approvedSet = overrides.approvedAttachmentIds
    ? new Set(overrides.approvedAttachmentIds)
    : null;
  const toPromote = approvedSet ? staged.filter((s) => approvedSet.has(s.id)) : staged;
  const discardedShas = staged.filter((s) => !toPromote.includes(s)).map((s) => s.sha256);

  const promoted = promoteStagedCreationAttachments(
    tx,
    'unit',
    createdUnits.map((u) => u.id),
    toPromote,
    nowIso,
  );
  tx.delete(unitCreationProposalAttachments)
    .where(eq(unitCreationProposalAttachments.proposalId, proposal.id))
    .run();
  tx.update(unitCreationProposals)
    .set({
      proposalStatus: 'approved',
      createdUnitIds: createdUnits.map((u) => u.id),
      reviewedAt: nowIso,
    })
    .where(eq(unitCreationProposals.id, proposal.id))
    .run();

  return { units: createdUnits, attachments: promoted, discardedShas };
}
