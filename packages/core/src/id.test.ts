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
  it('preserves existing zero-padding width and increments highest numeric tag', () => {
    expect(allocateNextAssetTag(['00131', '01035', '02042'])).toBe('02043');
  });

  it('ignores non-numeric tags and defaults to width 5 on empty input', () => {
    expect(allocateNextAssetTag([])).toBe('00001');
    expect(allocateNextAssetTag(['RACK-A', '00099'])).toBe('00100');
  });

  it('expands width naturally when max+1 overflows existing digits', () => {
    expect(allocateNextAssetTag(['99999'])).toBe('100000');
  });
});
