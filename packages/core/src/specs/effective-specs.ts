// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Computes effective specifications and weight for a serialized unit by merging
 * model-level defaults with per-unit overrides.
 */

import type { AssetUnit, ItemModel } from '../types/catalog.js';
import { JSON_SCHEMA_VERSION, type ModelSpecs, type SpecCustomValue } from '../types/specs.js';

/**
 * Returns the effective `ModelSpecs` for `unit` by merging `model.specs` with `unit.specOverrides`.
 *
 * Merge semantics:
 * - Defined top-level fields on `unit.specOverrides` replace the model value (arrays are replaced wholesale).
 * - `custom` sub-bags are merged per key (`{ ...model.specs.custom, ...unit.specOverrides.custom }`).
 */
export function getEffectiveUnitSpecs(
  model: Pick<ItemModel, 'specs'>,
  unit?: Pick<AssetUnit, 'specOverrides'> | null,
): ModelSpecs {
  if (!unit) {
    return model.specs;
  }
  const mergedCustom: Record<string, SpecCustomValue> = {
    ...model.specs.custom,
    ...unit.specOverrides.custom,
  };

  const result: Record<string, unknown> = { ...model.specs };
  for (const [key, value] of Object.entries(unit.specOverrides)) {
    if (key === 'schemaVersion' || key === 'custom' || value === undefined) continue;
    result[key] = value;
  }
  result.schemaVersion = JSON_SCHEMA_VERSION;
  result.custom = mergedCustom;
  return result as unknown as ModelSpecs;
}

/**
 * Returns the effective weight in integer grams for a unit, preferring `weightGramsOverride`.
 */
export function getEffectiveUnitWeightGrams(
  model: Pick<ItemModel, 'weightGrams'>,
  unit?: Pick<AssetUnit, 'weightGramsOverride'> | null,
): number | null {
  return unit?.weightGramsOverride ?? model.weightGrams ?? null;
}
