// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { formatWeight, parseWeightToGrams, sumWeights } from './weight.js';

describe('weight utilities', () => {
  it('converts metric and imperial inputs to integer grams', () => {
    expect(parseWeightToGrams(12.5, 'kg')).toBe(12500);
    expect(parseWeightToGrams(500, 'g')).toBe(500);
    expect(parseWeightToGrams(10, 'lb')).toBe(4536);
    expect(parseWeightToGrams(8, 'oz')).toBe(227);
  });

  it('formats weights in metric and imperial systems', () => {
    expect(formatWeight(450, 'metric')).toBe('450 g');
    expect(formatWeight(15400, 'metric')).toBe('15.40 kg');
    expect(formatWeight(227, 'imperial')).toBe('8.0 oz');
    expect(formatWeight(4536, 'imperial')).toBe('10.0 lb');
  });

  it('sums weights while counting missing entries', () => {
    expect(sumWeights([1000, null, 2500, undefined])).toEqual({
      totalGrams: 3500,
      missingCount: 2,
    });
  });
});
