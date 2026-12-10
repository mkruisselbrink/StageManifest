// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Exact integer-cents money parsing, formatting, and summation utilities.
 * Never uses floating-point multiplication for decimal-to-cents conversion.
 */

/**
 * Parses a decimal currency string (e.g. `"599.00"`, `"$1,234.5"`, `"42"`) into exact
 * non-negative integer cents. Returns `null` for empty/whitespace-only input, and throws
 * on malformed, negative, or >2-decimal inputs.
 */
export function parseDecimalToCents(raw: string | number | null | undefined): number | null {
  if (raw == null) return null;
  const cleaned = String(raw)
    .trim()
    .replace(/^[$€£¥]/, '')
    .replace(/,/g, '')
    .trim();
  if (cleaned === '') return null;

  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) {
    throw new Error(`Invalid currency amount: "${String(raw)}"`);
  }

  const whole = Number.parseInt(match[1], 10);
  const fracStr = (match[2] ?? '').padEnd(2, '0');
  const frac = Number.parseInt(fracStr, 10);
  const cents = whole * 100 + frac;

  if (!Number.isSafeInteger(cents)) {
    throw new Error(`Currency amount exceeds safe integer range: "${String(raw)}"`);
  }
  return cents;
}

/**
 * Formats non-negative integer cents as a localized currency string (default `'USD'`).
 */
export function formatCents(
  cents: number,
  currency: string = 'USD',
  locale: string = 'en-US',
): string {
  if (!Number.isSafeInteger(cents)) {
    throw new Error(`Expected integer cents, received ${String(cents)}`);
  }
  const major = cents / 100;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    const sign = cents < 0 ? '-' : '';
    const abs = Math.abs(cents);
    const whole = Math.floor(abs / 100);
    const frac = String(abs % 100).padStart(2, '0');
    return `${sign}${currency} ${whole}.${frac}`;
  }
}

/**
 * Sums an array of nullable integer-cent values, returning exact integer cents.
 */
export function sumCents(values: readonly (number | null | undefined)[]): number {
  let total = 0;
  for (const val of values) {
    if (val != null) {
      if (!Number.isSafeInteger(val)) {
        throw new Error(`Non-integer cent value in sumCents: ${String(val)}`);
      }
      total += val;
    }
  }
  return total;
}
