// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit tests for exact integer-cent inventory and event valuation rollups.
 */

import { describe, expect, it } from 'vitest';
import type { AssetUnit, BulkStock, Category, ItemModel } from '../types/catalog.js';
import type { EventItem, EventUnitAssignment } from '../types/events.js';
import { emptyModelSpecs, emptyVersionedList } from '../specs/types.js';
import { computeEventValuation, computeInventoryValuation } from './valuation.js';

function makeCategory(id: string, name: string): Category {
  return {
    id,
    slug: id,
    name,
    specSchemaKey: null,
    defaultTrackingMode: 'serialized',
    defaultPorts: emptyVersionedList(),
    sortOrder: 0,
  };
}

function makeModel(id: string, partial: Partial<ItemModel> = {}): ItemModel {
  return {
    id,
    slug: id,
    name: `Model ${id}`,
    modelNumber: null,
    manufacturerId: null,
    categoryId: 'cat-spk',
    trackingMode: 'serialized',
    isContainer: false,
    isPublic: false,
    defaultReplacementCostCents: 100000,
    weightGrams: 5000,
    imageAttachmentId: null,
    wssBuiltinSpeakerId: null,
    specs: emptyModelSpecs(),
    ports: emptyVersionedList(),
    requirements: emptyVersionedList(),
    provides: emptyVersionedList(),
    providesInternally: emptyVersionedList(),
    enrichmentStatus: 'verified',
    archivedAt: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

function makeUnit(id: string, modelId: string, partial: Partial<AssetUnit> = {}): AssetUnit {
  return {
    id,
    modelId,
    assetTag: id,
    name: null,
    serial: null,
    orderNumber: null,
    parentUnitId: null,
    mountKind: null,
    homeLocationId: null,
    purchaseCostCents: 90000,
    purchaseDate: null,
    supplierId: null,
    warrantyMonths: null,
    weightGramsOverride: null,
    specOverrides: emptyModelSpecs(),
    status: 'available',
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

describe('computeInventoryValuation', () => {
  it('aggregates serialized and bulk valuations, excludes retired/archived items, and audits missing costs', () => {
    const categories = [
      makeCategory('cat-spk', 'Speakers'),
      makeCategory('cat-cbl', 'Cables'),
      makeCategory('cat-empty', 'Empty'),
    ];
    const models = [
      makeModel('m-spk', {
        name: 'EV Everse 8',
        categoryId: 'cat-spk',
        defaultReplacementCostCents: 80000,
      }),
      makeModel('m-unpriced', {
        name: 'Mystery Box',
        categoryId: 'cat-spk',
        defaultReplacementCostCents: null,
      }),
      makeModel('m-xlr', {
        name: 'XLR 25ft',
        categoryId: 'cat-cbl',
        trackingMode: 'bulk',
        defaultReplacementCostCents: 2500,
      }),
      makeModel('m-unpriced-bulk', {
        name: 'Free Tie-Line',
        categoryId: 'cat-cbl',
        trackingMode: 'bulk',
        defaultReplacementCostCents: null,
      }),
      makeModel('m-archived-bulk', {
        name: 'Old Tape',
        categoryId: 'cat-cbl',
        trackingMode: 'bulk',
        defaultReplacementCostCents: 1000,
        archivedAt: '2026-01-02T00:00:00.000Z',
      }),
      makeModel('m-unknown-cat', {
        name: 'Orphan Cat Gear',
        categoryId: 'cat-orphan',
        defaultReplacementCostCents: null,
      }),
    ];
    const units = [
      makeUnit('u1', 'm-spk', { purchaseCostCents: 75000 }),
      makeUnit('u2', 'm-spk', { purchaseCostCents: 75000, status: 'retired' }), // excluded
      makeUnit('u3', 'm-unpriced', { purchaseCostCents: 40000 }), // replacement falls back to purchase
      makeUnit('u4', 'm-unpriced', { purchaseCostCents: null }), // missing cost audit
      makeUnit('u5', 'm-unknown-cat', { purchaseCostCents: 10000 }), // fallback category row
    ];
    const bulkStock: BulkStock[] = [
      {
        id: 'b1',
        modelId: 'm-xlr',
        locationId: 'loc-1',
        containerUnitId: null,
        quantity: 6,
        notes: '',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'b2',
        modelId: 'm-xlr',
        locationId: 'loc-2',
        containerUnitId: null,
        quantity: 4,
        notes: '',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'b3',
        modelId: 'm-unpriced-bulk',
        locationId: 'loc-1',
        containerUnitId: null,
        quantity: 3,
        notes: '',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'b4',
        modelId: 'm-archived-bulk',
        locationId: 'loc-1',
        containerUnitId: null,
        quantity: 5,
        notes: '',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'b5',
        modelId: 'm-xlr',
        locationId: 'loc-3',
        containerUnitId: null,
        quantity: 0,
        notes: '',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const report = computeInventoryValuation(categories, models, units, bulkStock);

    // Speakers: u1 (purchase 75k, repl 80k) + u3 (purchase 40k, repl 40k) + u4 (0, 0, missing)
    // Cables: 10 * 2500 = 25k purchase/repl + m-unpriced-bulk missing
    // Orphan: u5 (10k purchase, 10k repl)
    expect(report.totalPurchaseCostCents).toBe(75000 + 40000 + 25000 + 10000);
    expect(report.totalReplacementValueCents).toBe(80000 + 40000 + 25000 + 10000);
    expect(report.byCategory.map((r) => r.categoryId)).toEqual([
      'cat-spk',
      'cat-cbl',
      'cat-orphan',
    ]);
    expect(report.missingCostItems).toEqual([
      { kind: 'unit', id: 'u4', label: 'Mystery Box (u4)', categoryId: 'cat-spk' },
      {
        kind: 'model',
        id: 'm-unpriced-bulk',
        label: 'Free Tie-Line (bulk ×3)',
        categoryId: 'cat-cbl',
      },
    ]);
  });
});

describe('computeEventValuation', () => {
  it('computes purchase, replacement, and missing-cost totals across assigned, unbound, and bulk items', () => {
    const mSpk = makeModel('m-spk', { defaultReplacementCostCents: 80000 });
    const mNoCost = makeModel('m-nocost', { defaultReplacementCostCents: null });
    const mBulk = makeModel('m-bulk', {
      trackingMode: 'bulk',
      defaultReplacementCostCents: 2500,
    });
    const mBulkNoCost = makeModel('m-bulk-nocost', {
      trackingMode: 'bulk',
      defaultReplacementCostCents: null,
    });

    const u1 = makeUnit('u1', 'm-spk', { purchaseCostCents: 70000 });
    const u2 = makeUnit('u2', 'm-nocost', { purchaseCostCents: 30000 });
    const u3 = makeUnit('u3', 'm-nocost', { purchaseCostCents: null });

    const items: EventItem[] = [
      {
        id: 'ei-1',
        eventId: 'ev-1',
        modelId: 'm-spk',
        quantity: 2, // 1 assigned (u1) + 1 unbound
        packedQuantity: 0,
        returnedQuantity: 0,
        packContainerUnitId: null,
        source: 'manual',
        parentEventItemId: null,
        sourceBulkStockId: null,
        notes: '',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'ei-2',
        eventId: 'ev-1',
        modelId: 'm-nocost',
        quantity: 3, // u2 (has purchase fallback), u3 (missing), + 1 unbound (missing)
        packedQuantity: 0,
        returnedQuantity: 0,
        packContainerUnitId: null,
        source: 'manual',
        parentEventItemId: null,
        sourceBulkStockId: null,
        notes: '',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'ei-3',
        eventId: 'ev-1',
        modelId: 'm-bulk',
        quantity: 4,
        packedQuantity: 0,
        returnedQuantity: 0,
        packContainerUnitId: null,
        source: 'manual',
        parentEventItemId: null,
        sourceBulkStockId: null,
        notes: '',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'ei-4',
        eventId: 'ev-1',
        modelId: 'm-bulk-nocost',
        quantity: 2,
        packedQuantity: 0,
        returnedQuantity: 0,
        packContainerUnitId: null,
        source: 'manual',
        parentEventItemId: null,
        sourceBulkStockId: null,
        notes: '',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'ei-missing-model',
        eventId: 'ev-1',
        modelId: 'm-deleted',
        quantity: 1,
        packedQuantity: 0,
        returnedQuantity: 0,
        packContainerUnitId: null,
        source: 'manual',
        parentEventItemId: null,
        sourceBulkStockId: null,
        notes: '',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const assignments: EventUnitAssignment[] = [
      {
        id: 'a1',
        eventId: 'ev-1',
        eventItemId: 'ei-1',
        unitId: 'u1',
        bindingMode: 'assigned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
      {
        id: 'a2',
        eventId: 'ev-1',
        eventItemId: 'ei-2',
        unitId: 'u2',
        bindingMode: 'assigned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
      {
        id: 'a3',
        eventId: 'ev-1',
        eventItemId: 'ei-2',
        unitId: 'u3',
        bindingMode: 'assigned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
    ];

    const res = computeEventValuation(
      items,
      assignments,
      new Map([
        ['m-spk', mSpk],
        ['m-nocost', mNoCost],
        ['m-bulk', mBulk],
        ['m-bulk-nocost', mBulkNoCost],
      ]),
      new Map([
        ['u1', u1],
        ['u2', u2],
        ['u3', u3],
      ]),
    );

    // Purchase: u1 (70k) + u2 (30k) + m-bulk (4 * 2500 = 10k) = 110000
    // Replacement: u1 (80k) + 1 unbound spk (80k) + u2 (30k) + m-bulk (10k) = 200000
    // Missing: u3 (1) + 1 unbound m-nocost (1) + 2 m-bulk-nocost (2) = 4
    expect(res.totalPurchaseCostCents).toBe(110000);
    expect(res.totalReplacementValueCents).toBe(200000);
    expect(res.missingCostCount).toBe(4);
  });
});
