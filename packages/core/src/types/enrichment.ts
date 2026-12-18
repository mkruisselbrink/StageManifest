// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Non-destructive AI enrichment proposal and field-level diff types.
 */

import type { MountKind } from './catalog.js';
import type {
  InternalProvision,
  ModelCapability,
  ModelPort,
  ModelRequirement,
} from './requirements.js';
import type { ModelSpecs, UnitSpecOverrides, VersionedList } from '../specs/types.js';

/** Lifecycle status of an `EnrichmentProposal`. */
export type ProposalStatus = 'pending' | 'approved' | 'rejected' | 'superseded';

/** Attachment kinds that external enrichment agents may propose for human approval. */
export type StagedProposalAttachmentKind =
  | 'manual_pdf'
  | 'datasheet_pdf'
  | 'photo'
  | 'frequency_response_chart'
  | 'polar_pattern_chart'
  | 'gll_data'
  | 'wss_speaker'
  | 'other';

/** Proposed reclassification of an existing model attachment's `kind`. */
export interface AttachmentReclassificationProposal {
  readonly attachmentId: string;
  readonly proposedKind: StagedProposalAttachmentKind;
}

/** Content-addressed file attachment staged on an `EnrichmentProposal` pending admin review. */
export interface StagedProposalAttachment {
  readonly id: string;
  readonly proposalId: string;
  readonly modelId: string;
  readonly kind: StagedProposalAttachmentKind;
  readonly filename: string;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly storagePath: string;
  readonly sourceUrl: string | null;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

/** Proposed changes submitted by an external agent (`catalog:enrich`) for human review. */
export interface EnrichmentProposal {
  readonly id: string;
  readonly modelId: string;
  readonly baseUpdatedAt: string;
  readonly proposedName?: string | null;
  readonly proposedModelNumber?: string | null;
  readonly proposedManufacturerId?: string | null;
  readonly proposedCategoryId?: string | null;
  readonly proposedSpecs: ModelSpecs | null;
  readonly proposedPorts: VersionedList<ModelPort> | null;
  readonly proposedRequirements: VersionedList<ModelRequirement> | null;
  readonly proposedProvides: VersionedList<ModelCapability> | null;
  readonly proposedProvidesInternally: VersionedList<InternalProvision> | null;
  readonly proposedWeightGrams: number | null;
  readonly proposedNotes: string | null;
  readonly proposedAttachmentReclassifications?:
    readonly AttachmentReclassificationProposal[] | null;
  readonly sourceSummary: string;
  readonly createdByTokenId: string | null;
  readonly status: ProposalStatus;
  readonly createdAt: string;
  readonly reviewedAt: string | null;
}

/** Single granular field or spec-key difference between live model and proposal. */
export interface EnrichmentFieldDiff {
  /** Field path, e.g. `'weightGrams'`, `'notes'`, `'specs.pickupPatterns'`, `'specs.custom.foo'`, `'requirements'`. */
  readonly fieldPath: string;
  readonly currentValue: unknown;
  readonly proposedValue: unknown;
}

/** Result of comparing a proposal against a live `ItemModel`, including stale detection. */
export interface EnrichmentDiffResult {
  readonly isStale: boolean;
  readonly baseUpdatedAt: string;
  readonly currentUpdatedAt: string;
  readonly changes: readonly EnrichmentFieldDiff[];
}

/** Attachment kinds permitted for staged unit enrichment proposals (includes admin-gated `receipt`). */
export type StagedUnitProposalAttachmentKind = StagedProposalAttachmentKind | 'receipt';

/** Content-addressed file attachment staged on a `UnitEnrichmentProposal` pending admin review. */
export interface StagedUnitProposalAttachment {
  readonly id: string;
  readonly proposalId: string;
  readonly unitId: string;
  readonly kind: StagedUnitProposalAttachmentKind;
  readonly filename: string;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly storagePath: string;
  readonly sourceUrl: string | null;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

/** Unit-level AI enrichment proposal (`unit_enrichment_proposals`), sibling to `EnrichmentProposal`. */
export interface UnitEnrichmentProposal {
  readonly id: string;
  readonly unitId: string;
  readonly baseUpdatedAt: string;
  readonly proposedSpecOverrides: UnitSpecOverrides | null;
  readonly proposedAssetTag?: string | null;
  readonly proposedSerialNumber: string | null;
  readonly proposedWeightGramsOverride: number | null;
  readonly proposedNotes: string | null;
  readonly proposedPurchaseDate?: string | null;
  readonly proposedPurchaseCostCents?: number | null;
  readonly proposedSupplierId?: string | null;
  readonly proposedSupplierName?: string | null;
  readonly proposedOrderNumber?: string | null;
  readonly proposedWarrantyMonths?: number | null;
  /** `''` proposes detaching to top-level (`parentUnitId = null`); `null`/`undefined` leaves unchanged. */
  readonly proposedParentUnitId?: string | null;
  readonly proposedMountKind?: MountKind | null;
  readonly sourceSummary: string;
  readonly createdByTokenId: string | null;
  readonly status: ProposalStatus;
  readonly createdAt: string;
  readonly reviewedAt: string | null;
}

/** Single granular field or spec-override difference between a live `AssetUnit` and proposal. */
export interface UnitFieldDiff {
  /** Field path, e.g. `'serial'`, `'weightGramsOverride'`, `'notes'`, `'specOverrides.rfBand'`, `'specOverrides.custom.foo'`. */
  readonly fieldPath: string;
  readonly currentValue: unknown;
  readonly proposedValue: unknown;
}

/** Result of comparing a `UnitEnrichmentProposal` against a live `AssetUnit`, including stale detection. */
export interface UnitEnrichmentDiffResult {
  readonly isStale: boolean;
  readonly baseUpdatedAt: string;
  readonly currentUpdatedAt: string;
  readonly changes: readonly UnitFieldDiff[];
}
