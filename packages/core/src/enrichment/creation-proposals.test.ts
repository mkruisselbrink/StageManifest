// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for creation proposal duplicate-model detection. */

import { describe, expect, it } from 'vitest';
import { findPossibleDuplicateModels } from '../types/creation-proposals.js';

describe('findPossibleDuplicateModels', () => {
  const catalog = [
    {
      id: 'm-sm58',
      name: 'Shure SM58 Vocal Mic',
      modelNumber: 'SM58-LC',
      categoryId: 'cat-mic',
      manufacturerId: 'mfr-shure',
      archivedAt: null,
    },
    {
      id: 'm-k12',
      name: 'QSC K12.2 Powered Speaker',
      modelNumber: 'K12.2',
      categoryId: 'cat-spk',
      manufacturerId: 'mfr-qsc',
      archivedAt: null,
    },
    {
      id: 'm-archived',
      name: 'Shure SM58',
      modelNumber: 'SM58',
      categoryId: 'cat-mic',
      manufacturerId: 'mfr-shure',
      archivedAt: '2025-01-01T00:00:00.000Z',
    },
  ];

  it('matches hyphen/punctuation variants and ignores archived models', () => {
    const res = findPossibleDuplicateModels('Shure SM-58 Vocal Mic', null, catalog);
    expect(res).toHaveLength(1);
    expect(res[0]?.modelId).toBe('m-sm58');
    expect(res[0]?.score).toBe(100);
  });

  it('matches by model number even when display name differs', () => {
    const res = findPossibleDuplicateModels('Active 12-inch PA Top', 'K12.2', catalog);
    expect(res[0]?.modelId).toBe('m-k12');
    expect(res[0]?.score).toBe(95);
  });

  it('returns empty array for unrelated models', () => {
    const res = findPossibleDuplicateModels('Radial J48 Active DI', 'J48', catalog);
    expect(res).toEqual([]);
  });
});
