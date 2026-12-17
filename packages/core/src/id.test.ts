// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { allocateNextAssetTag, createId } from './id.js';

const UUID_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('createId (UUIDv7)', () => {
  it('generates valid RFC 9562 UUIDv7 strings', () => {
    const id = createId(1700000000000);
    expect(id).toMatch(UUID_V7_REGEX);
  });

  it('produces strictly monotonic IDs within the same millisecond', () => {
    const fixedMs = 1790000000000;
    const ids = Array.from({ length: 50 }, () => createId(fixedMs));
    for (let i = 1; i < ids.length; i++) {
      expect(ids[i] > ids[i - 1]).toBe(true);
    }
  });
});

describe('allocateNextAssetTag', () => {
  it('defaults to TMP-0001 and ignores numeric sticker sheets', () => {
    expect(allocateNextAssetTag([])).toBe('TMP-0001');
    expect(allocateNextAssetTag(['00131', '01035', '02042'])).toBe('TMP-0001');
    expect(allocateNextAssetTag(['02042', 'TMP-0001', 'tmp-0009'])).toBe('TMP-0010');
  });

  it('supports numeric-only format with custom start and width', () => {
    expect(
      allocateNextAssetTag(['00131', '01035', '02042'], { prefix: '', start: 1, width: 5 }),
    ).toBe('02043');
    expect(allocateNextAssetTag(['02042'], { prefix: '', start: 90001, width: 5 })).toBe('90001');
    expect(allocateNextAssetTag(['02042', '90005'], { prefix: '', start: 90001, width: 5 })).toBe(
      '90006',
    );
  });

  it('expands width naturally when max+1 overflows existing digits', () => {
    expect(allocateNextAssetTag(['99999'], { prefix: '', start: 1, width: 5 })).toBe('100000');
    expect(allocateNextAssetTag(['TMP-9999'])).toBe('TMP-10000');
  });
});
