// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Exact integer-gram weight conversion, formatting, and summation utilities.
 */

import { KILOGRAMS_PER_POUND } from 'stagebus/utils';

/** Preferred display unit system for weights and cable lengths. */
export type UnitSystem = 'metric' | 'imperial';

/** Supported weight input units for parsing to integer grams. */
export type WeightInputUnit = 'g' | 'kg' | 'lb' | 'oz';

const GRAMS_PER_LB = KILOGRAMS_PER_POUND * 1000;
const GRAMS_PER_OZ = GRAMS_PER_LB / 16;

/**
 * Converts a numeric weight in the specified unit to rounded non-negative integer grams.
 */
export function parseWeightToGrams(value: number, unit: WeightInputUnit): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid weight value: ${String(value)}`);
  }
  switch (unit) {
    case 'g':
      return Math.round(value);
    case 'kg':
      return Math.round(value * 1000);
    case 'lb':
      return Math.round(value * GRAMS_PER_LB);
    case 'oz':
      return Math.round(value * GRAMS_PER_OZ);
  }
}

/**
 * Converts integer grams to kilograms (display approximation).
 */
export function gramsToKg(grams: number): number {
  return grams / 1000;
}

/**
 * Converts integer grams to pounds (display approximation).
 */
export function gramsToLb(grams: number): number {
  return grams / GRAMS_PER_LB;
}

/**
 * Formats integer grams for display in `'metric'` (`g` / `kg`) or `'imperial'` (`oz` / `lb`).
 */
export function formatWeight(grams: number, unitSystem: UnitSystem = 'metric'): string {
  if (!Number.isFinite(grams) || grams < 0) {
    throw new Error(`Invalid weight in grams: ${String(grams)}`);
  }
  if (unitSystem === 'imperial') {
    const lb = gramsToLb(grams);
    if (lb < 1) {
      return `${(grams / GRAMS_PER_OZ).toFixed(1)} oz`;
    }
    return `${lb.toFixed(1)} lb`;
  }
  if (grams < 1000) {
    return `${Math.round(grams)} g`;
  }
  return `${gramsToKg(grams).toFixed(2)} kg`;
}

/**
 * Sums nullable integer-gram weights and counts how many entries were missing (`null`/`undefined`).
 */
export function sumWeights(values: readonly (number | null | undefined)[]): {
  readonly totalGrams: number;
  readonly missingCount: number;
} {
  let totalGrams = 0;
  let missingCount = 0;
  for (const val of values) {
    if (val == null) {
      missingCount++;
    } else {
      totalGrams += Math.round(val);
    }
  }
  return { totalGrams, missingCount };
}
