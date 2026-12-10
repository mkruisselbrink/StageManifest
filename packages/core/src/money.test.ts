// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { formatCents, parseDecimalToCents, sumCents } from './money.js';

describe('money utilities', () => {
  it('parses decimal strings to exact integer cents without floating-point drift', () => {
    expect(parseDecimalToCents('19.99')).toBe(1999);
    expect(parseDecimalToCents('599.00')).toBe(59900);
    expect(parseDecimalToCents('$1,234.5')).toBe(123450);
    expect(parseDecimalToCents('42')).toBe(4200);
    expect(parseDecimalToCents('0.01')).toBe(1);
    expect(parseDecimalToCents('')).toBeNull();
    expect(parseDecimalToCents(null)).toBeNull();
  });

  it('rejects negative, malformed, or >2 decimal values', () => {
    expect(() => parseDecimalToCents('-10.00')).toThrow();
    expect(() => parseDecimalToCents('12.345')).toThrow();
    expect(() => parseDecimalToCents('abc')).toThrow();
  });

  it('formats and sums integer cents cleanly', () => {
    expect(formatCents(123450, 'USD', 'en-US')).toBe('$1,234.50');
    expect(sumCents([1999, null, 501, undefined])).toBe(2500);
  });
});
