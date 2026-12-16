// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * 3-way stale check and granular per-key field diffing/merging for AI enrichment proposals.
 */

import type { ItemModel } from '../types/catalog.js';
import type {
  EnrichmentDiffResult,
  EnrichmentFieldDiff,
  EnrichmentProposal,
} from '../types/enrichment.js';
import {
  JSON_SCHEMA_VERSION,
  type ModelSpecs,
  type SpecCustomValue,
  type VersionedList,
} from '../types/specs.js';

function stableEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function normalizeList<T>(val: VersionedList<T> | null): VersionedList<T> | null {
  if (!val || typeof val !== 'object') return null;
  if (Array.isArray(val)) {
    return { schemaVersion: JSON_SCHEMA_VERSION, items: val as readonly T[] };
  }
  const items = Array.isArray((val as { items?: unknown }).items)
    ? (val.items as readonly T[])
    : [];
  return { schemaVersion: JSON_SCHEMA_VERSION, items };
}

/**
 * Computes field-level and per-key `specs_json` diffs between a live `ItemModel`
 * and an `EnrichmentProposal`, flagging staleness when `model.updatedAt !== proposal.baseUpdatedAt`.
 */
export function computeEnrichmentDiff(
  model: ItemModel,
  proposal: EnrichmentProposal,
): EnrichmentDiffResult {
  const changes: EnrichmentFieldDiff[] = [];

  if (proposal.proposedName != null && proposal.proposedName !== model.name) {
    changes.push({
      fieldPath: 'name',
      currentValue: model.name,
      proposedValue: proposal.proposedName,
    });
  }

  if (proposal.proposedModelNumber != null && proposal.proposedModelNumber !== model.modelNumber) {
    changes.push({
      fieldPath: 'modelNumber',
      currentValue: model.modelNumber,
      proposedValue: proposal.proposedModelNumber,
    });
  }

  if (
    proposal.proposedManufacturerId != null &&
    proposal.proposedManufacturerId !== model.manufacturerId
  ) {
    changes.push({
      fieldPath: 'manufacturerId',
      currentValue: model.manufacturerId,
      proposedValue: proposal.proposedManufacturerId,
    });
  }

  if (proposal.proposedCategoryId != null && proposal.proposedCategoryId !== model.categoryId) {
    changes.push({
      fieldPath: 'categoryId',
      currentValue: model.categoryId,
      proposedValue: proposal.proposedCategoryId,
    });
  }

  if (proposal.proposedWeightGrams !== null && proposal.proposedWeightGrams !== model.weightGrams) {
    changes.push({
      fieldPath: 'weightGrams',
      currentValue: model.weightGrams,
      proposedValue: proposal.proposedWeightGrams,
    });
  }

  if (proposal.proposedNotes !== null && proposal.proposedNotes !== model.notes) {
    changes.push({
      fieldPath: 'notes',
      currentValue: model.notes,
      proposedValue: proposal.proposedNotes,
    });
  }

  if (proposal.proposedSpecs !== null) {
    const curSpecs = model.specs as unknown as Record<string, unknown>;
    const propSpecs = proposal.proposedSpecs as unknown as Record<string, unknown>;
    const topKeys = new Set([...Object.keys(curSpecs), ...Object.keys(propSpecs)]);

    for (const key of Array.from(topKeys).sort()) {
      if (key === 'schemaVersion' || key === 'custom') continue;
      if (propSpecs[key] === undefined) continue;
      // Explicit null proposes deleting an existing key
      if (propSpecs[key] === null) {
        if (curSpecs[key] !== undefined) {
          changes.push({
            fieldPath: `specs.${key}`,
            currentValue: curSpecs[key],
            proposedValue: null,
          });
        }
        continue;
      }
      if (!stableEqual(curSpecs[key], propSpecs[key])) {
        changes.push({
          fieldPath: `specs.${key}`,
          currentValue: curSpecs[key] ?? null,
          proposedValue: propSpecs[key],
        });
      }
    }

    const curCustom = model.specs.custom ?? {};
    const propCustom =
      proposal.proposedSpecs.custom && typeof proposal.proposedSpecs.custom === 'object'
        ? (proposal.proposedSpecs.custom as Record<string, unknown>)
        : {};
    for (const key of Object.keys(propCustom).sort()) {
      if (propCustom[key] === null) {
        if (curCustom[key] !== undefined) {
          changes.push({
            fieldPath: `specs.custom.${key}`,
            currentValue: curCustom[key],
            proposedValue: null,
          });
        }
        continue;
      }
      if (!stableEqual(curCustom[key], propCustom[key])) {
        changes.push({
          fieldPath: `specs.custom.${key}`,
          currentValue: curCustom[key] ?? null,
          proposedValue: propCustom[key],
        });
      }
    }
  }

  if (proposal.proposedPorts !== null && !stableEqual(model.ports, proposal.proposedPorts)) {
    changes.push({
      fieldPath: 'ports',
      currentValue: model.ports,
      proposedValue: proposal.proposedPorts,
    });
  }

  if (
    proposal.proposedRequirements !== null &&
    !stableEqual(model.requirements, proposal.proposedRequirements)
  ) {
    changes.push({
      fieldPath: 'requirements',
      currentValue: model.requirements,
      proposedValue: proposal.proposedRequirements,
    });
  }

  if (
    proposal.proposedProvides !== null &&
    !stableEqual(model.provides, proposal.proposedProvides)
  ) {
    changes.push({
      fieldPath: 'provides',
      currentValue: model.provides,
      proposedValue: proposal.proposedProvides,
    });
  }

  if (
    proposal.proposedProvidesInternally !== null &&
    !stableEqual(model.providesInternally, proposal.proposedProvidesInternally)
  ) {
    changes.push({
      fieldPath: 'providesInternally',
      currentValue: model.providesInternally,
      proposedValue: proposal.proposedProvidesInternally,
    });
  }

  return {
    isStale: model.updatedAt !== proposal.baseUpdatedAt,
    baseUpdatedAt: proposal.baseUpdatedAt,
    currentUpdatedAt: model.updatedAt,
    changes,
  };
}

/**
 * Applies a selected subset of `approvedFieldPaths` from `proposal` onto `model`,
 * returning the updated `ItemModel` (pure, non-mutating).
 */
export function applyApprovedEnrichment(
  model: ItemModel,
  proposal: EnrichmentProposal,
  approvedFieldPaths: readonly string[],
  nowIso: string,
): ItemModel {
  const approved = new Set(approvedFieldPaths);
  const nextSpecsObj: Record<string, unknown> = { ...model.specs };
  const nextCustom: Record<string, SpecCustomValue> = { ...(model.specs.custom ?? {}) };

  if (proposal.proposedSpecs) {
    const propSpecs = proposal.proposedSpecs as unknown as Record<string, unknown>;
    const propCustom =
      proposal.proposedSpecs.custom && typeof proposal.proposedSpecs.custom === 'object'
        ? (proposal.proposedSpecs.custom as Record<string, unknown>)
        : {};
    for (const path of approved) {
      if (path.startsWith('specs.custom.')) {
        const key = path.slice('specs.custom.'.length);
        if (key in propCustom) {
          if (propCustom[key] === null) {
            delete nextCustom[key];
          } else {
            nextCustom[key] = propCustom[key] as SpecCustomValue;
          }
        }
      } else if (path.startsWith('specs.')) {
        const key = path.slice('specs.'.length);
        if (propSpecs[key] === null) {
          delete nextSpecsObj[key];
        } else if (propSpecs[key] !== undefined) {
          nextSpecsObj[key] = propSpecs[key];
        }
      }
    }
  }

  nextSpecsObj.schemaVersion = JSON_SCHEMA_VERSION;
  nextSpecsObj.custom = nextCustom;

  const normPorts = normalizeList(proposal.proposedPorts);
  const normReqs = normalizeList(proposal.proposedRequirements);
  const normProv = normalizeList(proposal.proposedProvides);
  const normProvInt = normalizeList(proposal.proposedProvidesInternally);

  return {
    ...model,
    name:
      approved.has('name') && proposal.proposedName != null
        ? proposal.proposedName
        : model.name,
    modelNumber:
      approved.has('modelNumber') && proposal.proposedModelNumber != null
        ? proposal.proposedModelNumber
        : model.modelNumber,
    manufacturerId:
      approved.has('manufacturerId') && proposal.proposedManufacturerId != null
        ? proposal.proposedManufacturerId
        : model.manufacturerId,
    categoryId:
      approved.has('categoryId') && proposal.proposedCategoryId != null
        ? proposal.proposedCategoryId
        : model.categoryId,
    weightGrams:
      approved.has('weightGrams') && proposal.proposedWeightGrams !== null
        ? proposal.proposedWeightGrams
        : model.weightGrams,
    notes:
      approved.has('notes') && proposal.proposedNotes !== null
        ? proposal.proposedNotes
        : model.notes,
    specs: nextSpecsObj as unknown as ModelSpecs,
    ports: approved.has('ports') && normPorts !== null ? normPorts : model.ports,
    requirements: approved.has('requirements') && normReqs !== null ? normReqs : model.requirements,
    provides: approved.has('provides') && normProv !== null ? normProv : model.provides,
    providesInternally:
      approved.has('providesInternally') && normProvInt !== null
        ? normProvInt
        : model.providesInternally,
    enrichmentStatus: 'verified',
    updatedAt: nowIso,
  };
}
