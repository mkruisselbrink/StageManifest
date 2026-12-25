// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Zod v4 request DTO schemas for auth, tokens, taxonomy, interconnects,
 * models, units, bulk stock, kits, maintenance issues, and enrichment proposals.
 */

import { z } from 'zod';
import { AcousticProfileSummarySchema } from './schemas-acoustics.js';
import {
  ConnectorGenderSchema,
  EnrichmentStatusSchema,
  IssueSeveritySchema,
  IssueStatusSchema,
  MountKindSchema,
  NonEmptyString,
  NonNegInt,
  NullableNonNegInt,
  NullableString,
  PosInt,
  SpecSchemaKeySchema,
  TokenScopeSchema,
  TrackingModeSchema,
  UnitStatusSchema,
  VersionedListSchema,
  VersionedSpecsSchema,
} from './validation.js';

// Auth & API Tokens
export const LoginSchema = z.object({
  email: NonEmptyString,
  password: z.string().min(1),
});

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

export const CreateTokenSchema = z.object({
  name: NonEmptyString,
  scopes: z.array(TokenScopeSchema).min(1),
  expiresAt: NullableString,
});

// Taxonomy (Categories, Manufacturers, Suppliers, Locations)
export const CreateCategorySchema = z.object({
  name: NonEmptyString,
  slug: z.string().trim().min(1).optional(),
  specSchemaKey: SpecSchemaKeySchema.nullable().optional(),
  defaultTrackingMode: TrackingModeSchema.default('serialized'),
  defaultPorts: VersionedListSchema.optional(),
  sortOrder: z.number().int().default(0),
});

export const PatchCategorySchema = z.object({
  name: z.string().trim().min(1).optional(),
  slug: z.string().trim().min(1).optional(),
  specSchemaKey: SpecSchemaKeySchema.nullable().optional(),
  defaultTrackingMode: TrackingModeSchema.optional(),
  defaultPorts: VersionedListSchema.optional(),
  sortOrder: z.number().int().optional(),
});

export const CreateManufacturerSchema = z.object({
  name: NonEmptyString,
  slug: z.string().trim().min(1).optional(),
  url: NullableString,
  notes: z.string().default(''),
});

export const PatchManufacturerSchema = z.object({
  name: z.string().trim().min(1).optional(),
  slug: z.string().trim().min(1).optional(),
  url: NullableString,
  notes: z.string().optional(),
});

export const CreateSupplierSchema = z.object({
  name: NonEmptyString,
  url: NullableString,
  contactInfo: z.string().default(''),
  notes: z.string().default(''),
});

export const PatchSupplierSchema = z.object({
  name: z.string().trim().min(1).optional(),
  url: NullableString,
  contactInfo: z.string().optional(),
  notes: z.string().optional(),
});

export const CreateLocationSchema = z.object({
  name: NonEmptyString,
  parentLocationId: NullableString,
  notes: z.string().default(''),
});

export const PatchLocationSchema = z.object({
  name: z.string().trim().min(1).optional(),
  parentLocationId: NullableString,
  notes: z.string().optional(),
});

// Signal Types & Connector Types
export const CreateSignalTypeSchema = z.object({
  id: z.string().optional(),
  label: NonEmptyString,
  groupName: z.string().optional(),
  notes: z.string().default(''),
  sortOrder: z.number().int().default(500),
});

export const PatchSignalTypeSchema = z.object({
  label: z.string().trim().min(1).optional(),
  groupName: z.string().trim().min(1).optional(),
  notes: z.string().optional(),
  sortOrder: z.number().int().optional(),
});

export const CreateConnectorTypeSchema = z.object({
  id: z.string().optional(),
  label: NonEmptyString,
  family: z.string().optional(),
  gender: ConnectorGenderSchema.default('male'),
  matesWith: z.array(z.string()).default([]),
  warnMatesWith: z.array(z.string()).default([]),
  sortOrder: z.number().int().default(600),
});

export const PatchConnectorTypeSchema = z.object({
  label: z.string().trim().min(1).optional(),
  family: z.string().trim().min(1).optional(),
  gender: ConnectorGenderSchema.optional(),
  matesWith: z.array(z.string()).optional(),
  warnMatesWith: z.array(z.string()).optional(),
  sortOrder: z.number().int().optional(),
});

export const CreateStandTypeSchema = z.object({
  id: z.string().optional(),
  label: NonEmptyString,
  defaultElevationFt: z.number().finite().min(0).max(50).default(0),
  showInMicPatch: z.boolean().default(true),
  notes: z.string().default(''),
  sortOrder: z.number().int().default(200),
});

export const PatchStandTypeSchema = z.object({
  label: z.string().trim().min(1).optional(),
  defaultElevationFt: z.number().finite().min(0).max(50).optional(),
  showInMicPatch: z.boolean().optional(),
  notes: z.string().optional(),
  sortOrder: z.number().int().optional(),
});

export const CreateWirelessFamilySchema = z.object({
  id: z.string().optional(),
  label: NonEmptyString,
  compatibleWith: z.array(z.string()).default([]),
  notes: z.string().default(''),
  sortOrder: z.number().int().default(200),
});

export const PatchWirelessFamilySchema = z.object({
  label: z.string().trim().min(1).optional(),
  compatibleWith: z.array(z.string()).optional(),
  notes: z.string().optional(),
  sortOrder: z.number().int().optional(),
});

// Item Models & Serialized Asset Units
export const CreateModelSchema = z.object({
  name: NonEmptyString,
  slug: z.string().trim().min(1).optional(),
  modelNumber: NullableString,
  manufacturerId: NullableString,
  categoryId: NonEmptyString,
  trackingMode: TrackingModeSchema.default('serialized'),
  isContainer: z.boolean().default(false),
  isPublic: z.boolean().default(false),
  defaultReplacementCostCents: NullableNonNegInt,
  weightGrams: NullableNonNegInt,
  wssBuiltinSpeakerId: NullableString,
  specs: VersionedSpecsSchema.optional(),
  ports: VersionedListSchema.optional(),
  requirements: VersionedListSchema.optional(),
  provides: VersionedListSchema.optional(),
  providesInternally: VersionedListSchema.optional(),
  notes: z.string().default(''),
});

export const PatchModelSchema = z.object({
  name: z.string().trim().min(1).optional(),
  modelNumber: NullableString,
  manufacturerId: NullableString,
  categoryId: NonEmptyString.optional(),
  trackingMode: TrackingModeSchema.optional(),
  isContainer: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  defaultReplacementCostCents: NullableNonNegInt,
  weightGrams: NullableNonNegInt,
  imageAttachmentId: NullableString,
  wssBuiltinSpeakerId: NullableString,
  specs: VersionedSpecsSchema.optional(),
  ports: VersionedListSchema.optional(),
  requirements: VersionedListSchema.optional(),
  provides: VersionedListSchema.optional(),
  providesInternally: VersionedListSchema.optional(),
  enrichmentStatus: EnrichmentStatusSchema.optional(),
  archivedAt: NullableString,
  notes: z.string().optional(),
});

export const CreateUnitSchema = z.object({
  modelId: NonEmptyString,
  assetTag: z.string().trim().min(1).optional(),
  name: NullableString,
  serial: NullableString,
  orderNumber: NullableString,
  parentUnitId: NullableString,
  mountKind: MountKindSchema.nullable().optional(),
  homeLocationId: NullableString,
  purchaseCostCents: NullableNonNegInt,
  purchaseDate: NullableString,
  supplierId: NullableString,
  warrantyMonths: NullableNonNegInt,
  weightGramsOverride: NullableNonNegInt,
  specOverrides: VersionedSpecsSchema.optional(),
  status: UnitStatusSchema.default('available'),
  notes: z.string().default(''),
});

export const PatchUnitSchema = z.object({
  assetTag: z.string().trim().min(1).optional(),
  name: NullableString,
  serial: NullableString,
  orderNumber: NullableString,
  parentUnitId: NullableString,
  mountKind: MountKindSchema.nullable().optional(),
  homeLocationId: NullableString,
  purchaseCostCents: NullableNonNegInt,
  purchaseDate: NullableString,
  supplierId: NullableString,
  warrantyMonths: NullableNonNegInt,
  weightGramsOverride: NullableNonNegInt,
  specOverrides: VersionedSpecsSchema.optional(),
  status: UnitStatusSchema.optional(),
  notes: z.string().optional(),
});

// Bulk Stock, Kits, Issues & Enrichment Proposals
export const UpsertBulkStockSchema = z.object({
  modelId: NonEmptyString,
  locationId: NullableString,
  containerUnitId: NullableString,
  quantity: NonNegInt,
  notes: z.string().optional(),
});

export const TransferBulkStockSchema = z.object({
  sourceBulkStockId: NonEmptyString,
  targetLocationId: NullableString,
  targetContainerUnitId: NullableString,
  quantity: PosInt,
});

export const MergeBulkStockSchema = z.object({
  sourceBulkStockId: NonEmptyString,
  targetBulkStockId: NonEmptyString,
});

const KitItemInputSchema = z.object({
  modelId: NonEmptyString,
  pinnedUnitId: NullableString,
  quantity: PosInt.optional(),
  notes: z.string().default(''),
});

export const CreateKitSchema = z.object({
  name: NonEmptyString,
  slug: z.string().trim().min(1).optional(),
  description: z.string().default(''),
  items: z.array(KitItemInputSchema).default([]),
});

export const PatchKitSchema = z.object({
  name: z.string().trim().min(1).optional(),
  description: z.string().optional(),
  items: z.array(KitItemInputSchema).optional(),
});

export const CreateIssueSchema = z.object({
  unitId: NonEmptyString,
  title: NonEmptyString,
  description: z.string().default(''),
  severity: IssueSeveritySchema.default('warning'),
  reportedEventId: NullableString,
  markNeedsRepair: z.boolean().optional(),
});

export const PatchIssueSchema = z.object({
  title: z.string().trim().min(1).optional(),
  description: z.string().optional(),
  severity: IssueSeveritySchema.optional(),
  status: IssueStatusSchema.optional(),
  resolutionNotes: z.string().optional(),
  markUnitAvailable: z.boolean().optional(),
});

const AttachmentKindSchema = z.enum([
  'photo',
  'frequency_response_chart',
  'polar_pattern_chart',
  'gll_data',
  'manual_pdf',
  'datasheet_pdf',
  'wss_speaker',
  'wss_project',
  'stage_underlay',
  'receipt',
  'import_dump',
  'other',
]);

const StagedProposalAttachmentKindSchema = z.enum([
  'manual_pdf',
  'datasheet_pdf',
  'photo',
  'frequency_response_chart',
  'polar_pattern_chart',
  'gll_data',
  'wss_speaker',
  'other',
]);

export const PatchAttachmentSchema = z
  .object({
    kind: AttachmentKindSchema.optional(),
    acousticSummary: AcousticProfileSummarySchema.optional(),
  })
  .refine((v) => v.kind !== undefined || v.acousticSummary !== undefined, {
    message: 'Provide kind and/or acousticSummary.',
  });

const AttachmentReclassificationProposalSchema = z.object({
  attachmentId: NonEmptyString,
  proposedKind: StagedProposalAttachmentKindSchema,
});

export const CreateProposalSchema = z.object({
  proposedName: NullableString,
  proposedModelNumber: NullableString,
  proposedManufacturerId: NullableString,
  proposedCategoryId: NullableString,
  proposedSpecs: z.unknown().optional(),
  proposedPorts: z.unknown().optional(),
  proposedRequirements: z.unknown().optional(),
  proposedProvides: z.unknown().optional(),
  proposedProvidesInternally: z.unknown().optional(),
  proposedWeightGrams: NullableNonNegInt,
  proposedNotes: NullableString,
  proposedAttachmentReclassifications: z
    .array(AttachmentReclassificationProposalSchema)
    .max(50)
    .nullable()
    .optional(),
  sourceSummary: z.string().default(''),
});

export const ApproveProposalSchema = z.object({
  approvedFields: z.array(z.string()).optional(),
  approvedAttachmentIds: z.array(z.string()).optional(),
  approvedReclassificationIds: z.array(z.string()).optional(),
  forceStale: z.boolean().optional(),
});

export const MergeModelSchema = z.object({
  targetModelId: NonEmptyString,
  fillBlankSpecs: z.boolean().optional(),
});

export const BulkEditUnitsSchema = z.object({
  unitIds: z.array(NonEmptyString).min(1).max(200),
  status: UnitStatusSchema.optional(),
  specOverridesPatch: z.record(z.string(), z.unknown()).optional(),
  appendNote: z.string().max(1000).optional(),
});

export const BulkEditModelsSchema = z.object({
  modelIds: z.array(NonEmptyString).min(1).max(200),
  categoryId: NonEmptyString.optional(),
  manufacturerId: NullableString,
  applyCategoryDefaultPorts: z.boolean().optional(),
});

const NullableIsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be an ISO date (YYYY-MM-DD)')
  .nullable()
  .optional();

export const CreateUnitProposalSchema = z.object({
  unitId: NonEmptyString,
  proposedSpecOverrides: z.unknown().optional(),
  proposedAssetTag: z.string().trim().min(1).max(64).nullable().optional(),
  proposedSerialNumber: NullableString,
  proposedWeightGramsOverride: NullableNonNegInt,
  proposedNotes: NullableString,
  proposedPurchaseDate: NullableIsoDate,
  proposedPurchaseCostCents: NullableNonNegInt,
  proposedSupplierId: NullableString,
  proposedSupplierName: NullableString,
  proposedOrderNumber: NullableString,
  proposedWarrantyMonths: NullableNonNegInt,
  proposedParentUnitId: z.string().trim().max(64).nullable().optional(),
  proposedMountKind: MountKindSchema.nullable().optional(),
  sourceSummary: z.string().default(''),
});

export const BatchEnrichmentProposalsSchema = z.object({
  modelProposals: z
    .array(
      CreateProposalSchema.extend({
        modelId: NonEmptyString,
      }),
    )
    .max(50)
    .default([]),
  unitProposals: z.array(CreateUnitProposalSchema).max(50).default([]),
});

export const BatchReviewEnrichmentSchema = z.object({
  action: z.enum(['approve', 'reject']),
  modelProposalIds: z.array(NonEmptyString).max(500).default([]),
  unitProposalIds: z.array(NonEmptyString).max(500).default([]),
  selectedFieldsByProposalId: z.record(z.string(), z.array(z.string())).optional(),
  selectedAttachmentIdsByProposalId: z.record(z.string(), z.array(z.string())).optional(),
  selectedReclassificationIdsByProposalId: z.record(z.string(), z.array(z.string())).optional(),
});
