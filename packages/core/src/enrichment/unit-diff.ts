// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * 3-way stale check and granular per-key field diffing/merging for unit-level
 * AI enrichment proposals (`UnitEnrichmentProposal`), sibling to `diff.ts`.
 */

import type { AssetUnit } from '../types/catalog.js';
import type {
  UnitEnrichmentDiffResult,
  UnitEnrichmentProposal,
  UnitFieldDiff,
} from '../types/enrichment.js';
import {
  JSON_SCHEMA_VERSION,
  type SpecCustomValue,
  type UnitSpecOverrides,
} from '../specs/types.js';

function stableEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * Computes field-level and per-key `spec_overrides_json` diffs between a live
 * `AssetUnit` and a `UnitEnrichmentProposal`, flagging staleness when
 * `unit.updatedAt !== proposal.baseUpdatedAt`.
 */
export function computeUnitEnrichmentDiff(
  unit: AssetUnit,
  proposal: UnitEnrichmentProposal,
): UnitEnrichmentDiffResult {
  const changes: UnitFieldDiff[] = [];

  if (proposal.proposedAssetTag != null && proposal.proposedAssetTag !== unit.assetTag) {
    changes.push({
      fieldPath: 'assetTag',
      currentValue: unit.assetTag,
      proposedValue: proposal.proposedAssetTag,
    });
  }

  if (proposal.proposedSerialNumber !== null && proposal.proposedSerialNumber !== unit.serial) {
    changes.push({
      fieldPath: 'serial',
      currentValue: unit.serial,
      proposedValue: proposal.proposedSerialNumber,
    });
  }

  if (
    proposal.proposedWeightGramsOverride !== null &&
    proposal.proposedWeightGramsOverride !== unit.weightGramsOverride
  ) {
    changes.push({
      fieldPath: 'weightGramsOverride',
      currentValue: unit.weightGramsOverride,
      proposedValue: proposal.proposedWeightGramsOverride,
    });
  }

  if (proposal.proposedNotes !== null && proposal.proposedNotes !== unit.notes) {
    changes.push({
      fieldPath: 'notes',
      currentValue: unit.notes,
      proposedValue: proposal.proposedNotes,
    });
  }

  if (
    proposal.proposedPurchaseDate != null &&
    proposal.proposedPurchaseDate !== unit.purchaseDate
  ) {
    changes.push({
      fieldPath: 'purchaseDate',
      currentValue: unit.purchaseDate,
      proposedValue: proposal.proposedPurchaseDate,
    });
  }

  if (
    proposal.proposedPurchaseCostCents != null &&
    proposal.proposedPurchaseCostCents !== unit.purchaseCostCents
  ) {
    changes.push({
      fieldPath: 'purchaseCostCents',
      currentValue: unit.purchaseCostCents,
      proposedValue: proposal.proposedPurchaseCostCents,
    });
  }

  if (proposal.proposedSupplierId != null && proposal.proposedSupplierId !== unit.supplierId) {
    changes.push({
      fieldPath: 'supplierId',
      currentValue: unit.supplierId,
      proposedValue: proposal.proposedSupplierId,
    });
  } else if (proposal.proposedSupplierId == null && proposal.proposedSupplierName != null) {
    changes.push({
      fieldPath: 'supplierId',
      currentValue: unit.supplierId,
      proposedValue: { newSupplierName: proposal.proposedSupplierName },
    });
  }

  if (proposal.proposedOrderNumber != null && proposal.proposedOrderNumber !== unit.orderNumber) {
    changes.push({
      fieldPath: 'orderNumber',
      currentValue: unit.orderNumber,
      proposedValue: proposal.proposedOrderNumber,
    });
  }

  if (
    proposal.proposedWarrantyMonths != null &&
    proposal.proposedWarrantyMonths !== unit.warrantyMonths
  ) {
    changes.push({
      fieldPath: 'warrantyMonths',
      currentValue: unit.warrantyMonths,
      proposedValue: proposal.proposedWarrantyMonths,
    });
  }

  if (proposal.proposedParentUnitId != null) {
    const nextParentId =
      proposal.proposedParentUnitId === '' ? null : proposal.proposedParentUnitId;
    if (nextParentId !== unit.parentUnitId) {
      changes.push({
        fieldPath: 'parentUnitId',
        currentValue: unit.parentUnitId,
        proposedValue: nextParentId,
      });
    }
  }

  if (
    proposal.proposedMountKind != null &&
    proposal.proposedParentUnitId !== '' &&
    proposal.proposedMountKind !== unit.mountKind
  ) {
    changes.push({
      fieldPath: 'mountKind',
      currentValue: unit.mountKind,
      proposedValue: proposal.proposedMountKind,
    });
  }

  if (proposal.proposedSpecOverrides !== null) {
    const curOverrides = (unit.specOverrides ?? {
      schemaVersion: JSON_SCHEMA_VERSION,
      custom: {},
    }) as unknown as Record<string, unknown>;
    const propOverrides = proposal.proposedSpecOverrides as unknown as Record<string, unknown>;
    const topKeys = new Set([...Object.keys(curOverrides), ...Object.keys(propOverrides)]);

    for (const key of Array.from(topKeys).sort()) {
      if (key === 'schemaVersion' || key === 'custom') continue;
      if (propOverrides[key] === undefined) continue;
      if (!stableEqual(curOverrides[key], propOverrides[key])) {
        changes.push({
          fieldPath: `specOverrides.${key}`,
          currentValue: curOverrides[key] ?? null,
          proposedValue: propOverrides[key],
        });
      }
    }

    const curCustom = unit.specOverrides?.custom ?? {};
    const propCustom =
      proposal.proposedSpecOverrides.custom &&
      typeof proposal.proposedSpecOverrides.custom === 'object'
        ? proposal.proposedSpecOverrides.custom
        : {};
    for (const key of Object.keys(propCustom).sort()) {
      if (!stableEqual(curCustom[key], propCustom[key])) {
        changes.push({
          fieldPath: `specOverrides.custom.${key}`,
          currentValue: curCustom[key] ?? null,
          proposedValue: propCustom[key],
        });
      }
    }
  }

  return {
    isStale: unit.updatedAt !== proposal.baseUpdatedAt,
    baseUpdatedAt: proposal.baseUpdatedAt,
    currentUpdatedAt: unit.updatedAt,
    changes,
  };
}

/**
 * Applies only the human-approved subset of field paths from `proposal` onto
 * `unit`, returning an immutable updated `AssetUnit`.
 */
export function applyApprovedUnitEnrichment(
  unit: AssetUnit,
  proposal: UnitEnrichmentProposal,
  approvedFieldPaths: ReadonlySet<string>,
  nowIso: string,
  resolvedSupplierId?: string | null,
): AssetUnit {
  let assetTag = unit.assetTag;
  let serial = unit.serial;
  let weightGramsOverride = unit.weightGramsOverride;
  let notes = unit.notes;
  let purchaseDate = unit.purchaseDate;
  let purchaseCostCents = unit.purchaseCostCents;
  let supplierId = unit.supplierId;
  let orderNumber = unit.orderNumber;
  let warrantyMonths = unit.warrantyMonths;
  let parentUnitId = unit.parentUnitId;
  let mountKind = unit.mountKind;
  let homeLocationId = unit.homeLocationId;

  const nextOverrides: Record<string, unknown> = {
    ...(unit.specOverrides as unknown as Record<string, unknown>),
    schemaVersion: JSON_SCHEMA_VERSION,
  };
  const nextCustom: Record<string, SpecCustomValue> = {
    ...(unit.specOverrides?.custom ?? {}),
  };

  if (approvedFieldPaths.has('assetTag') && proposal.proposedAssetTag != null) {
    assetTag = proposal.proposedAssetTag;
  }
  if (approvedFieldPaths.has('serial') && proposal.proposedSerialNumber !== null) {
    serial = proposal.proposedSerialNumber;
  }
  if (
    approvedFieldPaths.has('weightGramsOverride') &&
    proposal.proposedWeightGramsOverride !== null
  ) {
    weightGramsOverride = proposal.proposedWeightGramsOverride;
  }
  if (approvedFieldPaths.has('notes') && proposal.proposedNotes !== null) {
    notes = proposal.proposedNotes;
  }
  if (approvedFieldPaths.has('purchaseDate') && proposal.proposedPurchaseDate != null) {
    purchaseDate = proposal.proposedPurchaseDate;
  }
  if (approvedFieldPaths.has('purchaseCostCents') && proposal.proposedPurchaseCostCents != null) {
    purchaseCostCents = proposal.proposedPurchaseCostCents;
  }
  if (approvedFieldPaths.has('supplierId')) {
    const nextSup = resolvedSupplierId ?? proposal.proposedSupplierId ?? null;
    if (nextSup !== null) supplierId = nextSup;
  }
  if (approvedFieldPaths.has('orderNumber') && proposal.proposedOrderNumber != null) {
    orderNumber = proposal.proposedOrderNumber;
  }
  if (approvedFieldPaths.has('warrantyMonths') && proposal.proposedWarrantyMonths != null) {
    warrantyMonths = proposal.proposedWarrantyMonths;
  }
  if (approvedFieldPaths.has('parentUnitId') && proposal.proposedParentUnitId != null) {
    if (proposal.proposedParentUnitId === '') {
      parentUnitId = null;
      mountKind = null;
    } else {
      parentUnitId = proposal.proposedParentUnitId;
      homeLocationId = null;
      if (mountKind === null) {
        mountKind = proposal.proposedMountKind ?? 'stored';
      }
    }
  }
  if (
    approvedFieldPaths.has('mountKind') &&
    proposal.proposedMountKind != null &&
    parentUnitId !== null
  ) {
    mountKind = proposal.proposedMountKind;
  }

  if (proposal.proposedSpecOverrides !== null) {
    const propOverrides = proposal.proposedSpecOverrides as unknown as Record<string, unknown>;
    for (const path of approvedFieldPaths) {
      if (path.startsWith('specOverrides.custom.')) {
        const key = path.slice('specOverrides.custom.'.length);
        const val = proposal.proposedSpecOverrides.custom?.[key];
        if (val !== undefined) nextCustom[key] = val;
      } else if (path.startsWith('specOverrides.')) {
        const key = path.slice('specOverrides.'.length);
        if (key === 'schemaVersion' || key === 'custom') continue;
        if (propOverrides[key] !== undefined) nextOverrides[key] = propOverrides[key];
      }
    }
  }

  nextOverrides.custom = nextCustom;

  return {
    ...unit,
    assetTag,
    serial,
    weightGramsOverride,
    notes,
    purchaseDate,
    purchaseCostCents,
    supplierId,
    orderNumber,
    warrantyMonths,
    parentUnitId,
    mountKind,
    homeLocationId,
    specOverrides: nextOverrides as unknown as UnitSpecOverrides,
    updatedAt: nowIso,
  };
}
