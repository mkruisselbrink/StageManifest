// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Multi-facet catalog search and dynamic AV specification filter engine.
 */

import type { AssetUnit, ItemModel, TrackingMode } from '../types/catalog.js';
import { getEffectiveUnitSpecs } from './effective-specs.js';
import { normalizeBand } from './schema-registry.js';

/** Filter criteria applied to the catalog browser. */
export interface CatalogFilterQuery {
  readonly search?: string;
  readonly categoryId?: string;
  readonly manufacturerId?: string;
  readonly trackingMode?: TrackingMode;
  readonly containersOnly?: boolean;
  readonly includeArchived?: boolean;
  readonly missingManual?: boolean;
  readonly missingSpeakerRole?: boolean;
  /** Map of `ModelSpecs` field keys (or `custom.<key>`) to one or more accepted facet values. */
  readonly specFacets?: Readonly<Record<string, readonly string[]>>;
}

/** Additional per-model context required for search and facet filtering. */
export interface CatalogFilterContext {
  readonly manufacturerNames?: ReadonlyMap<string, string>;
  readonly categoryNames?: ReadonlyMap<string, string>;
  readonly unitsByModelId?: ReadonlyMap<string, readonly AssetUnit[]>;
  readonly modelIdsWithManual?: ReadonlySet<string>;
  readonly speakerCategoryIds?: ReadonlySet<string>;
}

function normalizeToken(value: unknown): string {
  return String(value).trim().toLowerCase();
}

function extractSpecValues(
  specs: Readonly<Record<string, unknown>>,
  facetKey: string,
): readonly string[] {
  if (facetKey.startsWith('interconnect.')) {
    const ic = specs.interconnect as
      | {
          readonly signalTypes?: readonly string[];
          readonly lengthFt?: number | null;
          readonly endA?: {
            readonly connectors?: ReadonlyArray<{ readonly connectorType: string }>;
          };
          readonly endB?: {
            readonly connectors?: ReadonlyArray<{ readonly connectorType: string }>;
          };
        }
      | undefined;
    if (!ic) return [];
    if (facetKey === 'interconnect.signalType') {
      return (ic.signalTypes ?? []).map((s) => normalizeToken(s));
    }
    if (facetKey === 'interconnect.connector') {
      const all = [...(ic.endA?.connectors ?? []), ...(ic.endB?.connectors ?? [])];
      return all.map((c) => normalizeToken(c.connectorType));
    }
    if (facetKey === 'interconnect.lengthFt') {
      return ic.lengthFt != null ? [normalizeToken(ic.lengthFt)] : [];
    }
    return [];
  }

  let raw: unknown;
  if (facetKey.startsWith('custom.')) {
    const customKey = facetKey.slice('custom.'.length);
    const customBag = specs.custom as Readonly<Record<string, unknown>> | undefined;
    raw = customBag?.[customKey];
  } else {
    raw = specs[facetKey];
  }

  if (raw == null) return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => normalizeToken(item));
  }
  if (facetKey === 'band' && typeof raw === 'string') {
    const norm = normalizeBand(raw);
    return norm ? [norm.toLowerCase()] : [];
  }
  return [normalizeToken(raw)];
}

function matchesSpecFacet(
  model: ItemModel,
  units: readonly AssetUnit[],
  facetKey: string,
  accepted: readonly string[],
): boolean {
  if (accepted.length === 0) return true;
  const acceptedSet = new Set(
    accepted.map((v) =>
      facetKey === 'band'
        ? (normalizeBand(v)?.toLowerCase() ?? normalizeToken(v))
        : normalizeToken(v),
    ),
  );

  const modelValues = extractSpecValues(
    model.specs as unknown as Record<string, unknown>,
    facetKey,
  );
  if (modelValues.some((v) => acceptedSet.has(v))) {
    return true;
  }

  for (const unit of units) {
    const effective = getEffectiveUnitSpecs(model, unit);
    const unitValues = extractSpecValues(effective as unknown as Record<string, unknown>, facetKey);
    if (unitValues.some((v) => acceptedSet.has(v))) {
      return true;
    }
  }
  return false;
}

/**
 * Returns `true` if `model` (or any of its optional `units` via effective spec overrides)
 * satisfies every non-empty selected facet value in `facets`.
 */
export function matchesModelSpecFacets(
  model: ItemModel,
  facets: Readonly<Record<string, string | readonly string[]>>,
  units: readonly AssetUnit[] = [],
): boolean {
  for (const [key, expected] of Object.entries(facets)) {
    const accepted = Array.isArray(expected) ? expected : expected ? [expected] : [];
    if (accepted.length === 0) continue;
    if (!matchesSpecFacet(model, units, key, accepted)) return false;
  }
  return true;
}

/**
 * Filters `models` against search text, category/manufacturer/tracking filters,
 * enrichment queries, and dynamic AV spec facets (considering per-unit overrides).
 */
export function filterCatalogModels(
  models: readonly ItemModel[],
  query: CatalogFilterQuery,
  context: CatalogFilterContext = {},
): ItemModel[] {
  const searchTerm = query.search?.trim().toLowerCase() ?? '';
  const facetEntries = query.specFacets ? Object.entries(query.specFacets) : [];

  return models.filter((model) => {
    if (!query.includeArchived && model.archivedAt !== null) return false;
    if (query.categoryId && model.categoryId !== query.categoryId) return false;
    if (query.manufacturerId && model.manufacturerId !== query.manufacturerId) return false;
    if (query.trackingMode && model.trackingMode !== query.trackingMode) return false;
    if (query.containersOnly && !model.isContainer) return false;
    if (query.missingManual && context.modelIdsWithManual?.has(model.id)) return false;

    if (query.missingSpeakerRole) {
      const isSpeaker = context.speakerCategoryIds?.has(model.categoryId) ?? false;
      if (!isSpeaker || model.specs.role != null) return false;
    }

    const units = context.unitsByModelId?.get(model.id) ?? [];

    if (searchTerm) {
      const mfr = model.manufacturerId
        ? (context.manufacturerNames?.get(model.manufacturerId) ?? '')
        : '';
      const cat = context.categoryNames?.get(model.categoryId) ?? '';
      const haystack = [
        model.name,
        model.modelNumber ?? '',
        model.slug,
        model.notes,
        mfr,
        cat,
        ...units.flatMap((u) => [u.assetTag, u.name ?? '', u.serial ?? '']),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(searchTerm)) return false;
    }

    for (const [facetKey, accepted] of facetEntries) {
      if (!matchesSpecFacet(model, units, facetKey, accepted)) {
        return false;
      }
    }

    return true;
  });
}
