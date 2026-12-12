// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { AssetUnit, BulkStock, ItemModel } from '../types/catalog.js';
import type { EventItem, EventUnitAssignment, StageEvent } from '../types/events.js';
import { emptyModelSpecs, emptyVersionedList } from '../types/specs.js';
import { solveBipartiteAllocation, type FlowDemandNode, type FlowSupplyNode } from './max-flow.js';
import { solveEventReadiness } from './solver.js';

function bruteForceMaxCover(
  supplies: readonly FlowSupplyNode[],
  demands: readonly FlowDemandNode[],
): number {
  // Expand supplies into unit-capacity items for small random graphs
  const unitSupplies: readonly string[][] = [];
  for (const s of supplies) {
    for (let c = 0; c < s.capacity; c++) {
      (unitSupplies as string[][]).push([...s.satisfiesKinds]);
    }
  }
  const rem = new Map<string, number>(demands.map((d) => [d.kind, d.needed]));

  const dfs = (idx: number): number => {
    if (idx === unitSupplies.length) return 0;
    let best = dfs(idx + 1); // leave unused
    for (const kind of unitSupplies[idx]) {
      const r = rem.get(kind) ?? 0;
      if (r > 0) {
        rem.set(kind, r - 1);
        const val = 1 + dfs(idx + 1);
        if (val > best) best = val;
        rem.set(kind, r);
      }
    }
    return best;
  };
  return dfs(0);
}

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

const BASE_EVENT: StageEvent = {
  id: 'ev-1',
  name: 'Gig',
  eventKind: 'gig',
  venue: '',
  address: '',
  client: '',
  contactName: '',
  contactPhone: '',
  startAt: '2026-06-10T10:00:00.000Z',
  endAt: '2026-06-10T18:00:00.000Z',
  loadOutAt: null,
  returnAt: null,
  status: 'planned',
  packingSnapshotAt: null,
  notes: '',
  crewNotes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('solveBipartiteAllocation (max-flow vs brute force)', () => {
  it('avoids greedy sub-optimality on overlapping multi-purpose capabilities', () => {
    // Greedy giving flexible supply s1 to A leaves s2 (only A) stranded.
    const supplies: FlowSupplyNode[] = [
      { id: 's1', capacity: 1, satisfiesKinds: ['A', 'B'] },
      { id: 's2', capacity: 1, satisfiesKinds: ['A'] },
    ];
    const demands: FlowDemandNode[] = [
      { kind: 'A', needed: 1 },
      { kind: 'B', needed: 1 },
    ];
    const res = solveBipartiteAllocation(supplies, demands);
    expect(res.totalCovered).toBe(2);
    expect(res.coveredByKind.get('A')).toBe(1);
    expect(res.coveredByKind.get('B')).toBe(1);
  });

  it('matches brute-force optimum across 40 seeded random bipartite instances', () => {
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const kinds = ['K0', 'K1', 'K2', 'K3'];

    for (let trial = 0; trial < 40; trial++) {
      const supplies: FlowSupplyNode[] = [];
      for (let i = 0; i < 4; i++) {
        const subset = kinds.filter(() => rand() > 0.45);
        supplies.push({
          id: `s${i}`,
          capacity: 1 + Math.floor(rand() * 2),
          satisfiesKinds: subset.length > 0 ? subset : [kinds[i % kinds.length]],
        });
      }
      const demands: FlowDemandNode[] = kinds.map((k) => ({
        kind: k,
        needed: Math.floor(rand() * 3),
      }));

      const exact = solveBipartiteAllocation(supplies, demands);
      const brute = bruteForceMaxCover(supplies, demands);
      expect(exact.totalCovered).toBe(brute);
    }
  });
});

describe('solveEventReadiness (CAT box pairs, wireless mic/IEM, internal rack capacity)', () => {
  it('requires exactly 1 shielded CAT6 for a CAT box pair and flags missing mate on half-pair', () => {
    const catSend = makeModel('m-cat-send', 'CAT Box M/F', {
      requirements: {
        schemaVersion: 1,
        items: [
          { kind: 'cat-box-return', quantity: 1 },
          { kind: 'shielded-cat6', quantity: 1 },
        ],
      },
      provides: { schemaVersion: 1, items: [{ kind: 'cat-box-send', capacity: 1 }] },
    });
    const catRet = makeModel('m-cat-ret', 'CAT Box F/M', {
      requirements: { schemaVersion: 1, items: [{ kind: 'cat-box-send', quantity: 1 }] },
      provides: { schemaVersion: 1, items: [{ kind: 'cat-box-return', capacity: 1 }] },
    });
    const cat6 = makeModel('m-cat6', '100ft Shielded CAT6', {
      trackingMode: 'bulk',
      provides: { schemaVersion: 1, items: [{ kind: 'shielded-cat6', capacity: 1 }] },
    });

    // Half-pair: only send box packed
    const halfReport = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [
        {
          id: 'ei-1',
          eventId: 'ev-1',
          modelId: 'm-cat-send',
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
      assignments: [],
      containerOverrides: [],
      waivers: [],
      models: [catSend, catRet, cat6],
      units: [makeUnit('00202', 'm-cat-send'), makeUnit('00203', 'm-cat-ret')],
      bulkStock: [
        {
          id: 'b-cat6',
          modelId: 'm-cat6',
          locationId: null,
          containerUnitId: null,
          quantity: 2,
          notes: '',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
    expect(halfReport.isReady).toBe(false);
    expect(halfReport.items.find((i) => i.kind === 'cat-box-return')?.shortfall).toBe(1);
    expect(halfReport.items.find((i) => i.kind === 'shielded-cat6')?.netNeeded).toBe(1);

    // Full pair + 1 CAT6 cable -> 100% ready (NOT 2 cables!)
    const fullReport = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [
        {
          id: 'ei-1',
          eventId: 'ev-1',
          modelId: 'm-cat-send',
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
        {
          id: 'ei-2',
          eventId: 'ev-1',
          modelId: 'm-cat-ret',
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
        {
          id: 'ei-3',
          eventId: 'ev-1',
          modelId: 'm-cat6',
          quantity: 1,
          packedQuantity: 0,
          returnedQuantity: 0,
          packContainerUnitId: null,
          source: 'manual',
          parentEventItemId: null,
          sourceBulkStockId: 'b-cat6',
          notes: '',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      assignments: [],
      containerOverrides: [],
      waivers: [],
      models: [catSend, catRet, cat6],
      units: [makeUnit('00202', 'm-cat-send'), makeUnit('00203', 'm-cat-ret')],
      bulkStock: [],
    });
    expect(fullReport.isReady).toBe(true);
    expect(fullReport.items.find((i) => i.kind === 'shielded-cat6')?.netNeeded).toBe(1);
  });

  it('matches wireless mic TX/RX and reversed IEM TX/RX by systemFamily + normalized band and ignores capsules', () => {
    const micTx = makeModel('m-tx', 'EW-D SKM-S', {
      specs: {
        ...emptyModelSpecs(),
        wirelessType: 'mic-tx',
        systemFamily: 'Sennheiser EW-D',
        band: 'Q1-6 (470–526 MHz)',
      },
    });
    const micRx = makeModel('m-rx', 'EW-D EM', {
      specs: {
        ...emptyModelSpecs(),
        wirelessType: 'mic-rx',
        systemFamily: 'sennheiser ew-d',
        band: 'R1-6',
        rfChannelCount: 1,
      },
    });
    const iemTx = makeModel('m-iem-tx', 'G4 IEM TX', {
      specs: {
        ...emptyModelSpecs(),
        wirelessType: 'iem-tx',
        systemFamily: 'Sennheiser G4',
        band: 'A',
        rfChannelCount: 2,
      },
    });
    const iemRx = makeModel('m-iem-rx', 'G4 IEM Bodypack', {
      specs: {
        ...emptyModelSpecs(),
        wirelessType: 'iem-rx',
        systemFamily: 'Sennheiser G4',
        band: 'A',
      },
    });
    const capsule = makeModel('m-cap', 'MMD 835 Capsule', {
      specs: { ...emptyModelSpecs(), wirelessType: 'capsule' },
    });

    const uTx = makeUnit('u-tx', 'm-tx');
    const uRx = makeUnit('u-rx', 'm-rx'); // R1-6 != Q1-6 -> mismatch!
    const uIemTx = makeUnit('u-iem-tx', 'm-iem-tx');
    const uIemRx = makeUnit('u-iem-rx', 'm-iem-rx');
    const uCap = makeUnit('u-cap', 'm-cap', { parentUnitId: 'u-tx', mountKind: 'attached' });

    const items: EventItem[] = [
      {
        id: 'ei-tx',
        eventId: 'ev-1',
        modelId: 'm-tx',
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
      {
        id: 'ei-rx',
        eventId: 'ev-1',
        modelId: 'm-rx',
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
      {
        id: 'ei-itx',
        eventId: 'ev-1',
        modelId: 'm-iem-tx',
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
      {
        id: 'ei-irx',
        eventId: 'ev-1',
        modelId: 'm-iem-rx',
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
        id: 'a-tx',
        eventId: 'ev-1',
        eventItemId: 'ei-tx',
        unitId: 'u-tx',
        bindingMode: 'pinned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
      {
        id: 'a-rx',
        eventId: 'ev-1',
        eventItemId: 'ei-rx',
        unitId: 'u-rx',
        bindingMode: 'pinned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
      {
        id: 'a-itx',
        eventId: 'ev-1',
        eventItemId: 'ei-itx',
        unitId: 'u-iem-tx',
        bindingMode: 'pinned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
      {
        id: 'a-irx',
        eventId: 'ev-1',
        eventItemId: 'ei-irx',
        unitId: 'u-iem-rx',
        bindingMode: 'pinned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
    ];

    const report = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: items,
      assignments,
      containerOverrides: [],
      waivers: [],
      models: [micTx, micRx, iemTx, iemRx, capsule],
      units: [uTx, uRx, uIemTx, uIemRx, uCap],
      bulkStock: [],
    });

    const micReq = report.items.find((i) => i.kind === 'wireless-mic-rx:sennheiser-ew-d:Q1-6');
    const iemReq = report.items.find((i) => i.kind === 'wireless-iem-tx:sennheiser-g4:A');
    expect(micReq?.shortfall).toBe(1); // Q1-6 TX unmatched by R1-6 RX
    expect(iemReq?.shortfall).toBe(0); // IEM RX matched by IEM TX on band A
    expect(report.items).toHaveLength(2); // capsule produced zero false requirements
  });

  it('caps internal rack satisfaction by providesInternally.capacity', () => {
    const rack = makeModel('m-rack', '4U Rack', {
      isContainer: true,
      providesInternally: { schemaVersion: 1, items: [{ kind: 'iec-c13-power', capacity: 2 }] },
    });
    const device = makeModel('m-dev', 'Preamp', {
      requirements: {
        schemaVersion: 1,
        items: [{ kind: 'iec-c13-power', quantity: 1, satisfiableInternally: true }],
      },
    });
    const uRack = makeUnit('u-rack', 'm-rack');
    const u1 = makeUnit('u-1', 'm-dev', { parentUnitId: 'u-rack', mountKind: 'mounted' });
    const u2 = makeUnit('u-2', 'm-dev', { parentUnitId: 'u-rack', mountKind: 'mounted' });
    const u3 = makeUnit('u-3', 'm-dev', { parentUnitId: 'u-rack', mountKind: 'mounted' });

    const report = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [
        {
          id: 'ei-r',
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
          id: 'a-r',
          eventId: 'ev-1',
          eventItemId: 'ei-r',
          unitId: 'u-rack',
          bindingMode: 'pinned',
          packContainerUnitId: null,
          overrideBlockingIssue: false,
          packedAt: null,
          returnedAt: null,
        },
      ],
      containerOverrides: [],
      waivers: [],
      models: [rack, device],
      units: [uRack, u1, u2, u3],
      bulkStock: [] as BulkStock[],
    });

    const pwr = report.items.find((i) => i.kind === 'iec-c13-power');
    expect(pwr?.rawNeeded).toBe(3);
    expect(pwr?.internallySatisfied).toBe(2);
    expect(pwr?.shortfall).toBe(1);
  });

  it('auto-derives cable supplies and candidate suggestions from specs.interconnect without double-counting explicit provides', () => {
    const speaker = makeModel('m-spk', 'Powered Speaker', {
      requirements: {
        schemaVersion: 1,
        items: [
          { kind: 'xlr-cable', quantity: 2 },
          { kind: 'iec-c13-power', quantity: 1 },
        ],
      },
    });
    // Cable with ONLY specs.interconnect (no manual provides_json)
    const xlrAuto = makeModel('m-xlr-auto', 'XLR 25ft (Interconnect Only)', {
      trackingMode: 'bulk',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          signalTypes: ['audio-analog-mic-line'],
          lengthFt: 25,
          lengthM: 7.62,
          endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
        },
      },
    });
    // Cable with BOTH specs.interconnect AND explicit provides (must NOT double-count as capacity 2!)
    const xlrBoth = makeModel('m-xlr-both', 'XLR 50ft (Legacy Explicit + Interconnect)', {
      trackingMode: 'bulk',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          signalTypes: ['audio-analog-mic-line'],
          lengthFt: 50,
          lengthM: 15.24,
          endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
        },
      },
      provides: { schemaVersion: 1, items: [{ kind: 'xlr-cable', capacity: 1 }] },
    });
    // Unpacked IEC cord with ONLY specs.interconnect -> must appear as candidate suggestion!
    const iecAuto = makeModel('m-iec-auto', 'IEC Power Cord 10ft', {
      trackingMode: 'bulk',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          signalTypes: ['power-ac'],
          lengthFt: 10,
          lengthM: 3.05,
          endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'iec-c13-f', count: 1 }] },
        },
      },
    });

    const report = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [
        {
          id: 'ei-spk',
          eventId: 'ev-1',
          modelId: 'm-spk',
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
        {
          id: 'ei-xlr-both',
          eventId: 'ev-1',
          modelId: 'm-xlr-both',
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
      assignments: [],
      containerOverrides: [],
      waivers: [],
      models: [speaker, xlrAuto, xlrBoth, iecAuto],
      units: [makeUnit('u-spk-1', 'm-spk')],
      bulkStock: [
        {
          id: 'b-xlr-auto',
          modelId: 'm-xlr-auto',
          locationId: null,
          containerUnitId: null,
          quantity: 4,
          notes: '',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'b-iec-auto',
          modelId: 'm-iec-auto',
          locationId: null,
          containerUnitId: null,
          quantity: 3,
          notes: '',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    // 1x xlrBoth covers 1 of 2 needed (NOT 2!) -> shortfall 1, and xlrAuto appears in candidates!
    const xlrItem = report.items.find((i) => i.kind === 'xlr-cable');
    expect(xlrItem?.covered).toBe(1);
    expect(xlrItem?.shortfall).toBe(1);
    expect(xlrItem?.candidateModels.some((c) => c.modelId === 'm-xlr-auto')).toBe(true);

    // iecAuto appears as candidate for iec-c13-power without explicit provides_json!
    const iecItem = report.items.find((i) => i.kind === 'iec-c13-power');
    expect(iecItem?.shortfall).toBe(1);
    expect(iecItem?.candidateModels).toHaveLength(1);
    expect(iecItem?.candidateModels[0]?.modelId).toBe('m-iec-auto');
    expect(iecItem?.candidateModels[0]?.availableQuantity).toBe(3);

    // Packing 1x xlrAuto + 1x iecAuto satisfies everything!
    const readyReport = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [
        {
          id: 'ei-spk',
          eventId: 'ev-1',
          modelId: 'm-spk',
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
        {
          id: 'ei-xlr-both',
          eventId: 'ev-1',
          modelId: 'm-xlr-both',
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
        {
          id: 'ei-xlr-auto',
          eventId: 'ev-1',
          modelId: 'm-xlr-auto',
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
        {
          id: 'ei-iec-auto',
          eventId: 'ev-1',
          modelId: 'm-iec-auto',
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
      assignments: [],
      containerOverrides: [],
      waivers: [],
      models: [speaker, xlrAuto, xlrBoth, iecAuto],
      units: [makeUnit('u-spk-1', 'm-spk')],
      bulkStock: [],
    });
    expect(readyReport.isReady).toBe(true);
  });
});
