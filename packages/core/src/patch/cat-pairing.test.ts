// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for Kit-based CAT Box ↔ CAT Tails pairing. */

import { describe, expect, it } from 'vitest';
import type { ItemModel, Kit, KitItem } from '../types/catalog.js';
import { emptyModelSpecs, emptyVersionedList } from '../specs/types.js';
import { findKitPairedCatTails, isCatBoxModel, isCatTailsModel } from './cat-pairing.js';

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

describe('Kit-based CAT Box <-> CAT Tails pairing', () => {
  it('matches CAT Box <-> CAT Tails pairs from Kits and prioritizes pinned serialized units', () => {
    const boxFfmm = makeCatModel('box-ffmm', 'CAT Box FFMM', 'chassis', [
      { connectorType: 'xlr-3f', count: 2 },
      { connectorType: 'xlr-3m', count: 2 },
    ]);
    const tailsMmff = makeCatModel('tails-mmff', 'CAT Tails MMFF', 'flying', [
      { connectorType: 'xlr-3m', count: 2 },
      { connectorType: 'xlr-3f', count: 2 },
    ]);
    expect(isCatBoxModel(boxFfmm)).toBe(true);
    expect(isCatTailsModel(tailsMmff)).toBe(true);

    const kits: Kit[] = [
      {
        id: 'kit-a',
        slug: 'cat-snake-a',
        name: 'CAT Snake Pair A',
        description: '',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'kit-b',
        slug: 'cat-snake-b',
        name: 'CAT Snake Pair B',
        description: '',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const kitItems: KitItem[] = [
      {
        id: 'ki-1',
        kitId: 'kit-a',
        modelId: 'box-ffmm',
        pinnedUnitId: 'u-box-1',
        quantity: 1,
        notes: '',
      },
      {
        id: 'ki-2',
        kitId: 'kit-a',
        modelId: 'tails-mmff',
        pinnedUnitId: 'u-tails-1',
        quantity: 1,
        notes: '',
      },
      {
        id: 'ki-3',
        kitId: 'kit-b',
        modelId: 'box-ffmm',
        pinnedUnitId: 'u-box-2',
        quantity: 1,
        notes: '',
      },
      {
        id: 'ki-4',
        kitId: 'kit-b',
        modelId: 'tails-mmff',
        pinnedUnitId: 'u-tails-2',
        quantity: 1,
        notes: '',
      },
    ];

    const matchB = findKitPairedCatTails(
      'box-ffmm',
      'u-box-2',
      [boxFfmm, tailsMmff],
      kits,
      kitItems,
    );
    expect(matchB?.kitName).toBe('CAT Snake Pair B');
    expect(matchB?.tailsModel.id).toBe('tails-mmff');
    expect(matchB?.pinnedUnitId).toBe('u-tails-2');

    const matchModelOnly = findKitPairedCatTails(
      'box-ffmm',
      null,
      [boxFfmm, tailsMmff],
      kits,
      kitItems,
    );
    expect(matchModelOnly?.kitName).toBe('CAT Snake Pair A');
    expect(matchModelOnly?.pinnedUnitId).toBe('u-tails-1');

    // Returns null when no kit defines a pair
    expect(findKitPairedCatTails('box-ffmm', null, [boxFfmm, tailsMmff], [], [])).toBeNull();
  });
});
