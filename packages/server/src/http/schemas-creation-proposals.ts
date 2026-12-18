// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Zod v4 validation schemas for AI/MCP Creation Proposals (`model_creation_proposals`,
 * `unit_creation_proposals`, `bulk_stock_proposals`, batch submission, approval overrides,
 * and duplicate retargeting).
 */

import { z } from 'zod';
import {
  MountKindSchema,
  NonEmptyString,
  NonNegInt,
  NullableNonNegInt,
  NullableString,
  TrackingModeSchema,
  UnitStatusSchema,
  VersionedListSchema,
  VersionedSpecsSchema,
} from './validation.js';

const NullableIsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be an ISO date (YYYY-MM-DD)')
  .nullable()
  .optional();

/** Schema for `POST /api/model-creation-proposals`. */
export const CreateModelCreationProposalSchema = z.object({
  clientRef: z.string().trim().min(1).optional(),
  name: NonEmptyString,
  modelNumber: NullableString,
  categoryId: NonEmptyString,
  manufacturerId: NullableString,
  manufacturerName: NullableString,
  trackingMode: TrackingModeSchema.default('serialized'),
  isContainer: z.boolean().default(false),
  weightGrams: NullableNonNegInt,
  defaultReplacementCostCents: NullableNonNegInt,
  specs: VersionedSpecsSchema.optional(),
  ports: VersionedListSchema.optional(),
  requirements: VersionedListSchema.optional(),
  provides: VersionedListSchema.optional(),
  providesInternally: VersionedListSchema.optional(),
  notes: z.string().default(''),
  sourceSummary: z.string().default(''),
});

/** Schema for `POST /api/model-creation-proposals/:id/approve`. */
export const ApproveModelCreationSchema = z.object({
  name: z.string().trim().min(1).optional(),
  modelNumber: NullableString,
  categoryId: z.string().trim().min(1).optional(),
  manufacturerId: NullableString,
  trackingMode: TrackingModeSchema.optional(),
  isContainer: z.boolean().optional(),
  approveLinked: z.boolean().default(false),
  approvedAttachmentIds: z.array(z.string()).optional(),
});

/** Schema for `POST /api/model-creation-proposals/:id/retarget`. */
export const RetargetModelCreationSchema = z.object({
  targetModelId: NonEmptyString,
});

/** Schema for `POST /api/model-creation-proposals/:id/reject`. */
export const RejectModelCreationSchema = z.object({
  cascadeReject: z.boolean().default(false),
});

/** Schema for `POST /api/unit-creation-proposals`. */
export const CreateUnitCreationProposalSchema = z
  .object({
    modelId: NullableString,
    modelCreationProposalId: NullableString,
    modelCreationRef: z.string().trim().min(1).optional(),
    quantity: z.number().int().min(1).max(50).default(1),
    assetTag: NullableString,
    name: NullableString,
    serial: NullableString,
    status: UnitStatusSchema.default('available'),
    homeLocationId: NullableString,
    parentUnitId: NullableString,
    mountKind: MountKindSchema.nullable().optional(),
    weightGramsOverride: NullableNonNegInt,
    specOverrides: z.record(z.string(), z.unknown()).optional(),
    purchaseDate: NullableIsoDate,
    purchaseCostCents: NullableNonNegInt,
    supplierId: NullableString,
    supplierName: NullableString,
    orderNumber: NullableString,
    warrantyMonths: NullableNonNegInt,
    notes: z.string().default(''),
    sourceSummary: z.string().default(''),
  })
  .refine(
    (d) =>
      (d.modelId ? 1 : 0) + (d.modelCreationProposalId ? 1 : 0) + (d.modelCreationRef ? 1 : 0) ===
      1,
    { message: 'Provide exactly one of modelId, modelCreationProposalId, or modelCreationRef.' },
  )
  .refine((d) => Boolean(d.parentUnitId) === Boolean(d.mountKind), {
    message: 'parentUnitId and mountKind must either both be set or both be null.',
  })
  .refine((d) => d.quantity === 1 || (!d.serial && !d.assetTag), {
    message: 'quantity must be 1 when serial or assetTag is specified.',
  });

/** Schema for `POST /api/unit-creation-proposals/:id/approve`. */
export const ApproveUnitCreationSchema = z.object({
  quantity: z.number().int().min(1).max(50).optional(),
  assetTag: NullableString,
  homeLocationId: NullableString,
  parentUnitId: NullableString,
  mountKind: MountKindSchema.nullable().optional(),
  status: UnitStatusSchema.optional(),
  approvedAttachmentIds: z.array(z.string()).optional(),
});

/** Schema for `POST /api/bulk-stock-proposals`. */
export const CreateBulkStockProposalSchema = z
  .object({
    modelId: NullableString,
    modelCreationProposalId: NullableString,
    modelCreationRef: z.string().trim().min(1).optional(),
    mode: z.enum(['add', 'set']).default('add'),
    quantity: NonNegInt,
    locationId: NullableString,
    containerUnitId: NullableString,
    notes: z.string().default(''),
    sourceSummary: z.string().default(''),
  })
  .refine(
    (d) =>
      (d.modelId ? 1 : 0) + (d.modelCreationProposalId ? 1 : 0) + (d.modelCreationRef ? 1 : 0) ===
      1,
    { message: 'Provide exactly one of modelId, modelCreationProposalId, or modelCreationRef.' },
  )
  .refine((d) => !(d.locationId && d.containerUnitId), {
    message: 'Set either locationId or containerUnitId, not both.',
  });

/** Schema for `POST /api/bulk-stock-proposals/:id/approve`. */
export const ApproveBulkStockProposalSchema = z.object({
  mode: z.enum(['add', 'set']).optional(),
  quantity: NonNegInt.optional(),
  locationId: NullableString,
  containerUnitId: NullableString,
});

/** Single item inside a proposed kit creation or update. */
export const ProposedKitItemSchema = z.object({
  modelId: z.string().trim().min(1),
  quantity: z.number().int().min(1).default(1),
  pinnedUnitId: NullableString,
  notes: z.string().default(''),
});

/** Schema for `POST /api/kit-proposals` (create new kit or update existing kit). */
export const CreateKitProposalSchema = z.object({
  kitId: NullableString,
  name: z.string().trim().min(1),
  slug: z.string().trim().min(1).nullable().optional(),
  description: z.string().nullable().optional(),
  items: z.array(ProposedKitItemSchema).min(1),
  sourceSummary: z.string().default(''),
});

/** Schema for `POST /api/creation-proposals/batch` (up to 50 total items). */
export const BatchCreationProposalsSchema = z
  .object({
    modelProposals: z.array(CreateModelCreationProposalSchema).default([]),
    unitProposals: z.array(CreateUnitCreationProposalSchema).default([]),
    bulkProposals: z.array(CreateBulkStockProposalSchema).default([]),
  })
  .refine((d) => d.modelProposals.length + d.unitProposals.length + d.bulkProposals.length <= 50, {
    message: 'Batch creation limit is 50 proposals per request.',
  });
