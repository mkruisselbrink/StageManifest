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
      defaultPorts: emptyVersionedList(),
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

  it('handles missing custom object and bare-array lists in enrichment proposals without crashing', () => {
    const model = makeModel('m-raw', 'SQ-5', {
      specs: { schemaVersion: 1 } as unknown as ItemModel['specs'],
    });
    const malformedProposal = {
      id: 'p-raw',
      modelId: 'm-raw',
      baseUpdatedAt: model.updatedAt,
      proposedSpecs: { schemaVersion: 1, preampCount: 16 } as unknown as ItemModel['specs'],
      proposedPorts: [
        { label: 'Input 1-16', connectorTypeId: 'xlr-3f', direction: 'in', count: 16 },
      ] as unknown as EnrichmentProposal['proposedPorts'],
      proposedRequirements: null,
      proposedProvides: null,
      proposedProvidesInternally: null,
      proposedWeightGrams: null,
      proposedNotes: null,
      sourceSummary: 'MCP test',
      createdByTokenId: null,
      status: 'pending' as const,
      createdAt: '2026-01-15T00:00:00.000Z',
      reviewedAt: null,
    };

    const diff = computeEnrichmentDiff(model, malformedProposal);
    expect(diff.changes.map((c) => c.fieldPath)).toEqual(['specs.preampCount', 'ports']);
    const applied = applyApprovedEnrichment(
      model,
      malformedProposal,
      ['specs.preampCount', 'ports'],
      '2026-02-01T00:00:00.000Z',
    );
    expect(applied.specs.preampCount).toBe(16);
    expect(applied.specs.custom).toEqual({});
    expect(applied.ports.schemaVersion).toBe(1);
    expect(applied.ports.items).toHaveLength(1);
  });

  it('counts unpriced bulk model once per model in category missingCostItemCount to match missingCostItems.length', () => {
    const cat: Category = {
      id: 'cat-cables',
      slug: 'cables',
      name: 'Cables',
      specSchemaKey: 'cable',
      defaultTrackingMode: 'bulk',
      defaultPorts: emptyVersionedList(),
      sortOrder: 1,
    };
    const mUnpriced = makeModel('m-bulk', '25ft XLR', {
      categoryId: 'cat-cables',
      trackingMode: 'bulk',
      defaultReplacementCostCents: null,
    });
    const bulk: BulkStock = {
      id: 'b-1',
      modelId: 'm-bulk',
      locationId: null,
      containerUnitId: null,
      quantity: 12,
      notes: '',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const report = computeInventoryValuation([cat], [mUnpriced], [], [bulk]);
    expect(report.missingCostItems).toHaveLength(1);
    expect(report.byCategory[0]!.missingCostItemCount).toBe(1);
  });

  it('includes planned container children in RF overview assignedEvents', () => {
    const rackModel = makeModel('m-rack', '4U RF Rack', {
      categoryId: 'cat-cases',
      isContainer: true,
    });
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
    const rack = makeUnit('u-rack', 'm-rack');
    const rx = makeUnit('u-rx', 'm-rx', { parentUnitId: 'u-rack', mountKind: 'mounted' });
    const groups = buildRfOverview({
      models: [rackModel, rxModel],
      units: [rack, rx],
      wirelessCategoryIds: new Set(['cat-wireless']),
      events: [
        {
          id: 'ev-1',
          name: 'Spring Gala',
          eventKind: 'gig',
          venue: '',
          address: '',
          client: '',
          contactName: '',
          contactPhone: '',
          startAt: '2026-06-01T10:00:00.000Z',
          endAt: '2026-06-01T18:00:00.000Z',
          loadOutAt: null,
          returnAt: null,
          status: 'planned',
          packingSnapshotAt: null,
          notes: '',
          crewNotes: '',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      eventItems: [
        {
          id: 'ei-1',
          eventId: 'ev-1',
          modelId: 'm-rack',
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
      ],
      assignments: [
        {
          id: 'a-1',
          eventId: 'ev-1',
          eventItemId: 'ei-1',
          unitId: 'u-rack',
          bindingMode: 'pinned',
          packContainerUnitId: null,
          overrideBlockingIssue: false,
          packedAt: null,
          returnedAt: null,
        },
      ],
      containerOverrides: [],
    });
    expect(groups).toHaveLength(1);
    expect(groups[0]!.units[0]!.assignedEvents).toEqual([
      {
        id: 'ev-1',
        name: 'Spring Gala',
        startAt: '2026-06-01T10:00:00.000Z',
        status: 'planned',
      },
    ]);
  });
});
