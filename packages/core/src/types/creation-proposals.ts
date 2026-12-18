// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * First-class sibling types and duplicate-matching helpers for AI/MCP Creation Proposals:
 * - New Catalog Models (`ModelCreationProposal`)
 * - New Serialized Asset Units (`UnitCreationProposal`)
 * - Bulk / Consumable Stock Additions (`BulkStockProposal`)
 */

import type { ItemModel, MountKind, TrackingMode, UnitStatus } from './catalog.js';
import type {
  StagedProposalAttachmentKind,
  StagedUnitProposalAttachmentKind,
} from './enrichment.js';
import type { ModelSpecs, UnitSpecOverrides, VersionedList } from './specs.js';

/** Lifecycle status for creation proposals (no superseding — multiple new items can coexist). */
export type CreationProposalStatus = 'pending' | 'approved' | 'rejected';

/** Bulk stock proposal mode: `'add'` increments an existing/new pool; `'set'` overwrites exact quantity. */
export type BulkStockProposalMode = 'add' | 'set';

/** Staged file attached to a pending `ModelCreationProposal`. */
export interface StagedModelCreationAttachment {
  readonly id: string;
  readonly proposalId: string;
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

/** Staged file attached to a pending `UnitCreationProposal` (including `'receipt'`). */
export interface StagedUnitCreationAttachment {
  readonly id: string;
  readonly proposalId: string;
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

/** Proposed new catalog model awaiting admin approval in `/enrichment`. */
export interface ModelCreationProposal {
  readonly id: string;
  readonly name: string;
  readonly modelNumber: string | null;
  readonly categoryId: string;
  readonly manufacturerId: string | null;
  readonly manufacturerName: string | null;
  readonly trackingMode: TrackingMode;
  readonly isContainer: boolean;
  readonly weightGrams: number | null;
  readonly defaultReplacementCostCents: number | null;
  readonly specs: ModelSpecs;
  readonly ports: ItemModel['ports'];
  readonly requirements: ItemModel['requirements'];
  readonly provides: ItemModel['provides'];
  readonly providesInternally: ItemModel['providesInternally'];
  readonly notes: string;
  readonly sourceSummary: string;
  readonly createdByTokenId: string | null;
  readonly status: CreationProposalStatus;
  readonly createdModelId: string | null;
  readonly createdAt: string;
  readonly reviewedAt: string | null;
}

/** Proposed new serialized unit(s) awaiting admin approval in `/enrichment`. */
export interface UnitCreationProposal {
  readonly id: string;
  /** Existing catalog model ID (mutually exclusive with `modelCreationProposalId`). */
  readonly modelId: string | null;
  /** Pending `ModelCreationProposal.id` when both model and unit(s) come from the same intake. */
  readonly modelCreationProposalId: string | null;
  /** Number of identical serialized units to create on approval (`>= 1`; must be `1` when `serial` or `assetTag` is set). */
  readonly quantity: number;
  /** Optional explicit asset tag; omitted (`null`) to auto-allocate sequentially at approval time. */
  readonly assetTag: string | null;
  readonly name: string | null;
  readonly serial: string | null;
  readonly status: UnitStatus;
  readonly homeLocationId: string | null;
  readonly parentUnitId: string | null;
  readonly mountKind: MountKind | null;
  readonly weightGramsOverride: number | null;
  readonly specOverrides: UnitSpecOverrides;
  readonly purchaseDate: string | null;
  readonly purchaseCostCents: number | null;
  readonly supplierId: string | null;
  readonly supplierName: string | null;
  readonly orderNumber: string | null;
  readonly warrantyMonths: number | null;
  readonly notes: string;
  readonly sourceSummary: string;
  readonly createdByTokenId: string | null;
  readonly proposalStatus: CreationProposalStatus;
  readonly createdUnitIds: readonly string[];
  readonly createdAt: string;
  readonly reviewedAt: string | null;
}

/** Proposed bulk/consumable stock addition awaiting admin approval in `/enrichment`. */
export interface BulkStockProposal {
  readonly id: string;
  readonly modelId: string | null;
  readonly modelCreationProposalId: string | null;
  readonly mode: BulkStockProposalMode;
  readonly quantity: number;
  readonly locationId: string | null;
  readonly containerUnitId: string | null;
  readonly notes: string;
  readonly sourceSummary: string;
  readonly createdByTokenId: string | null;
  readonly status: CreationProposalStatus;
  readonly createdBulkStockId: string | null;
  readonly createdAt: string;
  readonly reviewedAt: string | null;
}

/** Single model/quantity entry inside a `KitProposal`. */
export interface ProposedKitItem {
  readonly modelId: string;
  readonly quantity: number;
  readonly pinnedUnitId: string | null;
  readonly notes: string;
}

/** Proposed reusable kit creation or update awaiting admin approval in `/enrichment`. */
export interface KitProposal {
  readonly id: string;
  /** Target kit ID when proposing an update, or `null` when proposing a brand-new kit. */
  readonly kitId: string | null;
  readonly name: string;
  readonly slug: string | null;
  readonly description: string | null;
  readonly items: VersionedList<ProposedKitItem>;
  readonly sourceSummary: string;
  readonly createdByTokenId: string | null;
  readonly status: CreationProposalStatus;
  readonly resultKitId: string | null;
  readonly createdAt: string;
  readonly reviewedAt: string | null;
}

/** Fuzzy existing-model match surfaced on a `ModelCreationProposal` card to prevent duplicates. */
export interface DuplicateModelMatch {
  readonly modelId: string;
  readonly name: string;
  readonly modelNumber: string | null;
  readonly categoryId: string;
  readonly manufacturerId: string | null;
  readonly score: number;
  readonly reason: string;
}

function compactNorm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/**
 * Identifies up to `limit` existing active catalog models that closely match a
 * proposed new model's name or model number (e.g., `"Shure SM-58"` ↔ `"Shure SM58"`).
 */
export function findPossibleDuplicateModels(
  proposedName: string,
  proposedModelNumber: string | null | undefined,
  models: readonly Pick<
    ItemModel,
    'id' | 'name' | 'modelNumber' | 'categoryId' | 'manufacturerId' | 'archivedAt'
  >[],
  limit = 5,
): DuplicateModelMatch[] {
  const normName = compactNorm(proposedName);
  const normNum = proposedModelNumber ? compactNorm(proposedModelNumber) : '';
  const propTokens = new Set(tokenize(proposedName));
  if (!normName && !normNum) return [];

  const matches: DuplicateModelMatch[] = [];
  for (const m of models) {
    if (m.archivedAt !== null) continue;
    const mNormName = compactNorm(m.name);
    const mNormNum = m.modelNumber ? compactNorm(m.modelNumber) : '';

    let score = 0;
    let reason = '';

    if (normName && mNormName === normName) {
      score = 100;
      reason = 'Exact name match';
    } else if (normNum && normNum.length >= 3 && mNormNum && mNormNum === normNum) {
      score = 95;
      reason = 'Exact model number match';
    } else if (
      normNum &&
      normNum.length >= 3 &&
      (mNormName.includes(normNum) || (mNormNum && normName.includes(mNormNum)))
    ) {
      score = 85;
      reason = 'Model number appears in name';
    } else if (
      normName.length >= 4 &&
      mNormName.length >= 4 &&
      (mNormName.includes(normName) || normName.includes(mNormName))
    ) {
      score = 75;
      reason = 'Name substring match';
    } else if (propTokens.size >= 2) {
      const mTokens = tokenize(m.name);
      if (mTokens.length > 0) {
        let overlap = 0;
        for (const t of mTokens) {
          if (propTokens.has(t)) overlap += 1;
        }
        const ratio = overlap / Math.max(propTokens.size, mTokens.length);
        if (overlap >= 2 && ratio >= 0.5) {
          score = Math.round(50 + ratio * 30);
          reason = 'Similar name tokens';
        }
      }
    }

    if (score > 0) {
      matches.push({
        modelId: m.id,
        name: m.name,
        modelNumber: m.modelNumber,
        categoryId: m.categoryId,
        manufacturerId: m.manufacturerId,
        score,
        reason,
      });
    }
  }

  return matches.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, limit);
}
