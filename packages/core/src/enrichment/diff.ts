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
import { JSON_SCHEMA_VERSION, type ModelSpecs, type SpecCustomValue } from '../types/specs.js';

function stableEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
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
      if (!stableEqual(curSpecs[key], propSpecs[key])) {
        changes.push({
          fieldPath: `specs.${key}`,
          currentValue: curSpecs[key] ?? null,
          proposedValue: propSpecs[key],
        });
      }
    }

    const curCustom = model.specs.custom;
    const propCustom = proposal.proposedSpecs.custom;
    for (const key of Object.keys(propCustom).sort()) {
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
  const nextCustom: Record<string, SpecCustomValue> = { ...model.specs.custom };

  if (proposal.proposedSpecs) {
    const propSpecs = proposal.proposedSpecs as unknown as Record<string, unknown>;
    for (const path of approved) {
      if (path.startsWith('specs.custom.')) {
        const key = path.slice('specs.custom.'.length);
        if (key in proposal.proposedSpecs.custom) {
          nextCustom[key] = proposal.proposedSpecs.custom[key];
        }
      } else if (path.startsWith('specs.')) {
        const key = path.slice('specs.'.length);
        if (propSpecs[key] !== undefined) {
          nextSpecsObj[key] = propSpecs[key];
        }
      }
    }
  }

  nextSpecsObj.schemaVersion = JSON_SCHEMA_VERSION;
  nextSpecsObj.custom = nextCustom;

  return {
    ...model,
    weightGrams:
      approved.has('weightGrams') && proposal.proposedWeightGrams !== null
        ? proposal.proposedWeightGrams
        : model.weightGrams,
    notes:
      approved.has('notes') && proposal.proposedNotes !== null
        ? proposal.proposedNotes
        : model.notes,
    specs: nextSpecsObj as unknown as ModelSpecs,
    ports:
      approved.has('ports') && proposal.proposedPorts !== null
        ? proposal.proposedPorts
        : model.ports,
    requirements:
      approved.has('requirements') && proposal.proposedRequirements !== null
        ? proposal.proposedRequirements
        : model.requirements,
    provides:
      approved.has('provides') && proposal.proposedProvides !== null
        ? proposal.proposedProvides
        : model.provides,
    providesInternally:
      approved.has('providesInternally') && proposal.proposedProvidesInternally !== null
        ? proposal.proposedProvidesInternally
        : model.providesInternally,
    enrichmentStatus: 'verified',
    updatedAt: nowIso,
  };
}
