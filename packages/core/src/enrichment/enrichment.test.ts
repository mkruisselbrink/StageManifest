// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { applyApprovedEnrichment, computeEnrichmentDiff } from '../enrichment/diff.js';
import { buildRfOverview } from '../rf/rf-overview.js';
import type { AssetUnit, BulkStock, Category, ItemModel } from '../types/catalog.js';
import type { EnrichmentProposal } from '../types/enrichment.js';
import { emptyModelSpecs, emptyVersionedList } from '../types/specs.js';
import { computeInventoryValuation } from '../valuation/valuation.js';

function makeModel(id: string, name: string, partial: Partial<ItemModel> = {}): ItemModel {
  return {
    id,
    slug: id,
    name,
    modelNumber: null,
    manufacturerId: null,
    categoryId: 'cat-1',
    trackingMode: 'serialized',
    isContainer: false,
    isPublic: false,
    defaultReplacementCostCents: null,
    weightGrams: null,
    imageAttachmentId: null,
    wssBuiltinSpeakerId: null,
    specs: emptyModelSpecs(),
    ports: emptyVersionedList(),
    requirements: emptyVersionedList(),
    provides: emptyVersionedList(),
    providesInternally: emptyVersionedList(),
    enrichmentStatus: 'unreviewed',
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
    purchaseCostCents: null,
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

describe('RF overview, valuation & enrichment diff', () => {
  it('groups wireless units by effective per-unit RF band override', () => {
    const rxModel = makeModel('m-rx', 'EW-D EM', {
      categoryId: 'cat-wireless',
      specs: {
        ...emptyModelSpecs(),
        wirelessType: 'mic-rx',
        systemFamily: 'Sennheiser EW-D',
        band: 'Q1-6',
        rfChannelCount: 1,
      },
    });
    const u1 = makeUnit('00114', 'm-rx');
    const u2 = makeUnit('00115', 'm-rx', {
      specOverrides: { ...emptyModelSpecs(), band: 'R1-6 (520-576 MHz)' },
    });

    const groups = buildRfOverview({
      models: [rxModel],
      units: [u1, u2],
      wirelessCategoryIds: new Set(['cat-wireless']),
      events: [],
      assignments: [],
    });
    expect(groups.map((g) => g.band)).toEqual(['Q1-6', 'R1-6']);
    expect(groups[0].micRxChannels).toBe(1);
    expect(groups[1].micRxChannels).toBe(1);
  });

  it('computes exact integer-cent inventory valuation and flags missing costs', () => {
    const cat: Category = {
      id: 'cat-mics',
      slug: 'mics',
      name: 'Mics',
      specSchemaKey: 'microphone',
      defaultTrackingMode: 'serialized',
      sortOrder: 1,
    };
    const m1 = makeModel('m1', 'SM58', {
      categoryId: 'cat-mics',
      defaultReplacementCostCents: 9900,
    });
    const m2 = makeModel('m2', 'Mystery Mic', { categoryId: 'cat-mics' });
    const mXlr = makeModel('m3', '25ft XLR', {
      categoryId: 'cat-mics',
      trackingMode: 'bulk',
      defaultReplacementCostCents: 2500,
    });

    const u1 = makeUnit('01001', 'm1', { purchaseCostCents: 8900 });
    const u2 = makeUnit('01002', 'm2');
    const bulk: BulkStock = {
      id: 'b1',
      modelId: 'm3',
      locationId: null,
      containerUnitId: null,
      quantity: 4,
      notes: '',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const report = computeInventoryValuation([cat], [m1, m2, mXlr], [u1, u2], [bulk]);
    expect(report.totalPurchaseCostCents).toBe(8900 + 4 * 2500);
    expect(report.totalReplacementValueCents).toBe(9900 + 4 * 2500);
    expect(report.missingCostItems).toHaveLength(1);
    expect(report.missingCostItems[0].id).toBe('01002');
  });

  it('detects stale proposals and applies per-key specs_json approvals selectively', () => {
    const model = makeModel('m1', 'SM58', {
      updatedAt: '2026-02-01T00:00:00.000Z',
      weightGrams: 298,
      specs: { ...emptyModelSpecs(), micType: 'Dynamic', custom: { impedance: '150 Ohm' } },
    });
    const proposal: EnrichmentProposal = {
      id: 'p1',
      modelId: 'm1',
      baseUpdatedAt: '2026-01-01T00:00:00.000Z', // stale!
      proposedSpecs: {
        ...emptyModelSpecs(),
        micType: 'Dynamic',
        pickupPatterns: ['Cardioid'],
        custom: { impedance: '300 Ohm', switch: false },
      },
      proposedPorts: null,
      proposedRequirements: null,
      proposedProvides: null,
      proposedProvidesInternally: null,
      proposedWeightGrams: 330,
      proposedNotes: null,
      sourceSummary: 'Shure datasheet PDF',
      createdByTokenId: 'tok-1',
      status: 'pending',
      createdAt: '2026-01-15T00:00:00.000Z',
      reviewedAt: null,
    };

    const diff = computeEnrichmentDiff(model, proposal);
    expect(diff.isStale).toBe(true);
    expect(diff.changes.map((c) => c.fieldPath)).toEqual([
      'weightGrams',
      'specs.pickupPatterns',
      'specs.custom.impedance',
      'specs.custom.switch',
    ]);

    const updated = applyApprovedEnrichment(
      model,
      proposal,
      ['specs.pickupPatterns', 'specs.custom.switch'],
      '2026-02-02T00:00:00.000Z',
    );
    expect(updated.weightGrams).toBe(298); // rejected
    expect(updated.specs.pickupPatterns).toEqual(['Cardioid']); // approved
    expect(updated.specs.custom).toEqual({ impedance: '150 Ohm', switch: false });
    expect(updated.enrichmentStatus).toBe('verified');
  });
});
