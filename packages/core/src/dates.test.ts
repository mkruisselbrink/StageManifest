// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
  effectiveEventWindow,
  isValidIsoDate,
  normalizeInstant,
  todayIsoDate,
  windowsOverlap,
} from './dates.js';

describe('dates utilities', () => {
  it('normalizes timestamps to canonical UTC ISO-8601 with milliseconds', () => {
    expect(normalizeInstant('2026-06-15T14:00:00-07:00')).toBe('2026-06-15T21:00:00.000Z');
    expect(normalizeInstant('2026-06-15T21:00:00Z')).toBe('2026-06-15T21:00:00.000Z');
    expect(() => normalizeInstant('not-a-date')).toThrow();
  });

  it('validates real calendar dates and formats local todayIsoDate', () => {
    expect(isValidIsoDate('2026-02-28')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(todayIsoDate(new Date(2026, 5, 7, 23, 30))).toBe('2026-06-07');
  });

  it('evaluates overdue strictly against rawEnd (not turnaround buffer)', () => {
    const ev = {
      startAt: '2026-06-10T10:00:00.000Z',
      endAt: '2026-06-10T18:00:00.000Z',
      status: 'on_site' as const,
    };
    const withinRaw = effectiveEventWindow(ev, '2026-06-10T17:00:00.000Z', 4);
    expect(withinRaw.isOverdue).toBe(false);
    expect(withinRaw.bufferedEnd).toBe('2026-06-10T22:00:00.000Z');

    const pastRawInsideBuffer = effectiveEventWindow(ev, '2026-06-10T19:00:00.000Z', 4);
    expect(pastRawInsideBuffer.isOverdue).toBe(true);
    expect(pastRawInsideBuffer.effectiveEnd).toBe('2026-06-10T22:00:00.000Z');

    const pastBuffer = effectiveEventWindow(ev, '2026-06-11T02:00:00.000Z', 4);
    expect(pastBuffer.isOverdue).toBe(true);
    expect(pastBuffer.effectiveEnd).toBe('2026-06-11T02:00:00.000Z');
  });

  it('treats back-to-back half-open intervals as non-overlapping', () => {
    expect(
      windowsOverlap(
        '2026-06-10T10:00:00.000Z',
        '2026-06-10T14:00:00.000Z',
        '2026-06-10T14:00:00.000Z',
        '2026-06-10T18:00:00.000Z',
      ),
    ).toBe(false);
    expect(
      windowsOverlap(
        '2026-06-10T10:00:00.000Z',
        '2026-06-10T14:01:00.000Z',
        '2026-06-10T14:00:00.000Z',
        '2026-06-10T18:00:00.000Z',
      ),
    ).toBe(true);
  });
});
