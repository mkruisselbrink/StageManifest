// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for CAT Box ↔ CAT Tails gender-code and connector-order pairing. */

import { describe, expect, it } from 'vitest';
import type { ItemModel } from '../types/catalog.js';
import { emptyModelSpecs, emptyVersionedList } from '../types/specs.js';
import { findMatchingCatTailsModel, isCatBoxModel, isCatTailsModel } from './cat-pairing.js';

function makeCatModel(
  id: string,
  name: string,
  form: 'chassis' | 'flying',
  audioConnectors: readonly { readonly connectorType: string; readonly count: number }[],
): ItemModel {
  return {
    id,
    slug: id,
    name,
    manufacturerId: null,
    categoryId: 'cat-cables',
    modelNumber: '',
    trackingMode: 'serialized',
    defaultReplacementCostCents: 0,
    weightGrams: 0,
    specs: {
      ...emptyModelSpecs(),
      interconnect: {
        signalTypes: ['audio-analog-cat'],
        endA: { form, connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
        endB: { form, connectors: [...audioConnectors] },
        lengthFt: null,
        lengthM: null,
      },
    },
    ports: emptyVersionedList(),
    requirements: emptyVersionedList(),
    provides: emptyVersionedList(),
    providesInternally: emptyVersionedList(),
    isContainer: false,
    isPublic: false,
    enrichmentStatus: 'verified',
    imageAttachmentId: null,
    wssBuiltinSpeakerId: null,
    notes: '',
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('CAT Box <-> CAT Tails pairing', () => {
  it('pairs FFMM CAT Box with MMFF CAT Tails (not FFMM CAT Tails) even when FFMM is listed first', () => {
    const boxFfmm = makeCatModel('box-ffmm', 'SoundTools CAT Box FFMM', 'chassis', [
      { connectorType: 'xlr-3f', count: 2 },
      { connectorType: 'xlr-3m', count: 2 },
    ]);
    const boxMmff = makeCatModel('box-mmff', 'SoundTools CAT Box MMFF', 'chassis', [
      { connectorType: 'xlr-3m', count: 2 },
      { connectorType: 'xlr-3f', count: 2 },
    ]);
    const tailsFfmm = makeCatModel('tails-ffmm', 'SoundTools CAT Tails FFMM', 'flying', [
      { connectorType: 'xlr-3f', count: 2 },
      { connectorType: 'xlr-3m', count: 2 },
    ]);
    const tailsMmff = makeCatModel('tails-mmff', 'SoundTools CAT Tails MMFF', 'flying', [
      { connectorType: 'xlr-3f', count: 2 }, // Even if connectors were entered in the same order!
      { connectorType: 'xlr-3m', count: 2 },
    ]);

    expect(isCatBoxModel(boxFfmm)).toBe(true);
    expect(isCatTailsModel(tailsFfmm)).toBe(true);
    expect(isCatTailsModel(tailsMmff)).toBe(true);

    const catalog = [boxFfmm, boxMmff, tailsFfmm, tailsMmff];
    expect(findMatchingCatTailsModel(boxFfmm, catalog)?.id).toBe('tails-mmff');
    expect(findMatchingCatTailsModel(boxMmff, catalog)?.id).toBe('tails-ffmm');
  });

  it('pairs 4F CAT Box with 4M CAT Tails and inverts ordered connector sequences without explicit codes', () => {
    const box4f = makeCatModel('box-4f', '4-ch XLR-F CAT Box', 'chassis', [
      { connectorType: 'xlr-3f', count: 4 },
    ]);
    const tails4f = makeCatModel('tails-4f', '4-ch XLR-F CAT Tails', 'flying', [
      { connectorType: 'xlr-3f', count: 4 },
    ]);
    const tails4m = makeCatModel('tails-4m', '4-ch XLR-M CAT Tails', 'flying', [
      { connectorType: 'xlr-3m', count: 4 },
    ]);

    expect(findMatchingCatTailsModel(box4f, [box4f, tails4f, tails4m])?.id).toBe('tails-4m');

    const unnamedBox = makeCatModel('box-mix', 'Custom 2x2 CAT Box', 'chassis', [
      { connectorType: 'xlr-3f', count: 2 },
      { connectorType: 'xlr-3m', count: 2 },
    ]);
    const sameOrderTails = makeCatModel('tails-same', 'Custom 2x2 Tails A', 'flying', [
      { connectorType: 'xlr-3f', count: 2 },
      { connectorType: 'xlr-3m', count: 2 },
    ]);
    const invertedOrderTails = makeCatModel('tails-inv', 'Custom 2x2 Tails B', 'flying', [
      { connectorType: 'xlr-3m', count: 2 },
      { connectorType: 'xlr-3f', count: 2 },
    ]);

    expect(
      findMatchingCatTailsModel(unnamedBox, [unnamedBox, sameOrderTails, invertedOrderTails])?.id,
    ).toBe('tails-inv');
  });
});
