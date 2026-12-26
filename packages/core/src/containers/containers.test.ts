// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { AssetUnit, BulkStock, ItemModel, Location } from '../types/catalog.js';
import type {
  EventContainerOverride,
  EventItem,
  EventUnitAssignment,
  StageEvent,
} from '../types/events.js';
import { emptyModelSpecs, emptyVersionedList } from '../specs/types.js';
import { expandPlannedEventContainers, materializeEventPackSnapshot } from './expand-event.js';
import {
  buildContainerTree,
  getContainerNode,
  MAX_CONTAINER_DEPTH,
  validateParentAssignment,
} from './tree.js';
import { deriveUnitLocation } from './unit-location.js';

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
    defaultReplacementCostCents: 10000,
    weightGrams: 1000,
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

describe('container tree, cycle guard & rollups', () => {
  it('rejects self-parenting, cycles, and excessive depth', () => {
    const u1 = makeUnit('u1', 'm1');
    const u2 = makeUnit('u2', 'm1', { parentUnitId: 'u1', mountKind: 'mounted' });
    const map = new Map([
      ['u1', u1],
      ['u2', u2],
    ]);

    expect(validateParentAssignment('u1', 'u1', map).reason).toBe('self_parent');
    expect(validateParentAssignment('u1', 'u2', map).reason).toBe('cycle');
    expect(validateParentAssignment('u2', 'u1', map).ok).toBe(true);

    // Build chain of MAX_CONTAINER_DEPTH + 1 units
    const deepMap = new Map<string, AssetUnit>();
    for (let i = 0; i <= MAX_CONTAINER_DEPTH; i++) {
      deepMap.set(
        `d${i}`,
        makeUnit(`d${i}`, 'm1', {
          parentUnitId: i === 0 ? null : `d${i - 1}`,
          mountKind: i === 0 ? null : 'stored',
        }),
      );
    }
    deepMap.set('extra', makeUnit('extra', 'm1'));
    expect(validateParentAssignment('extra', `d${MAX_CONTAINER_DEPTH}`, deepMap).reason).toBe(
      'max_depth_exceeded',
    );
  });

  it('computes recursive weight, value, unit, and bulk rollups', () => {
    const rackModel = makeModel('m-rack', '4U Rack', {
      isContainer: true,
      weightGrams: 5000,
      defaultReplacementCostCents: 20000,
    });
    const rmeModel = makeModel('m-rme', 'RME UFX III', {
      weightGrams: 3000,
      defaultReplacementCostCents: 300000,
    });
    const xlrModel = makeModel('m-xlr', '25ft XLR', {
      trackingMode: 'bulk',
      weightGrams: 400,
      defaultReplacementCostCents: 2500,
    });

    const rack = makeUnit('u-rack', 'm-rack');
    const rme = makeUnit('u-rme', 'm-rme', {
      parentUnitId: 'u-rack',
      mountKind: 'mounted',
      purchaseCostCents: 280000,
    });
    const bulk: BulkStock = {
      id: 'b1',
      modelId: 'm-xlr',
      locationId: null,
      containerUnitId: 'u-rack',
      quantity: 4,
      notes: '',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const modelsById = new Map([
      ['m-rack', rackModel],
      ['m-rme', rmeModel],
      ['m-xlr', xlrModel],
    ]);
    const tree = buildContainerTree([rack, rme], [bulk], modelsById);
    expect(tree).toHaveLength(1);
    expect(tree[0].rollups).toEqual({
      unitCount: 2,
      bulkItemCount: 4,
      totalWeightGrams: 5000 + 3000 + 4 * 400,
      missingWeightCount: 0,
      totalValueCents: 20000 + 280000 + 4 * 2500,
    });
  });
});

describe('deriveUnitLocation', () => {
  it('prioritizes active event over container over home location', () => {
    const loc: Location = {
      id: 'loc-1',
      name: 'Studio',
      parentLocationId: null,
      notes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const rack = makeUnit('u-rack', 'm-rack', { homeLocationId: 'loc-1' });
    const rme = makeUnit('u-rme', 'm-rme', { parentUnitId: 'u-rack', mountKind: 'mounted' });
    const ev: StageEvent = {
      id: 'ev-1',
      name: 'Show',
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
      status: 'on_site',
      packingSnapshotAt: null,
      notes: '',
      crewNotes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const assignment: EventUnitAssignment = {
      id: 'a-1',
      eventId: 'ev-1',
      eventItemId: 'ei-1',
      unitId: 'u-rme',
      bindingMode: 'container_child',
      packContainerUnitId: 'u-rack',
      overrideBlockingIssue: false,
      packedAt: '2026-06-10T09:00:00.000Z',
      returnedAt: null,
    };

    const onSite = deriveUnitLocation(rme, {
      unitsById: new Map([
        ['u-rack', rack],
        ['u-rme', rme],
      ]),
      locationsById: new Map([['loc-1', loc]]),
      eventsById: new Map([['ev-1', ev]]),
      assignments: [assignment],
    });
    expect(onSite.state).toBe('on_site');
    expect(onSite.containerChain.map((c) => c.id)).toEqual(['u-rack']);
    expect(onSite.homeLocation?.name).toBe('Studio');
  });

  it('always inherits outermost container homeLocationId even when child has stale homeLocationId', () => {
    const locOld: Location = {
      id: 'loc-old',
      name: 'Old Room',
      parentLocationId: null,
      notes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const locNew: Location = {
      id: 'loc-new',
      name: 'New Room',
      parentLocationId: null,
      notes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const rack = makeUnit('u-rack', 'm-rack', { homeLocationId: 'loc-new' });
    const child = makeUnit('u-child', 'm-rx', {
      parentUnitId: 'u-rack',
      mountKind: 'mounted',
      homeLocationId: 'loc-old',
    });
    const derived = deriveUnitLocation(child, {
      unitsById: new Map([
        ['u-rack', rack],
        ['u-child', child],
      ]),
      locationsById: new Map([
        ['loc-old', locOld],
        ['loc-new', locNew],
      ]),
      eventsById: new Map(),
      assignments: [],
    });
    expect(derived.state).toBe('in_container');
    expect(derived.homeLocation?.id).toBe('loc-new');
    expect(derived.homeLocation?.name).toBe('New Room');
  });
});

describe('expandPlannedEventContainers & idempotent materializeEventPackSnapshot', () => {
  it('respects exclude/swap overrides and is idempotent on re-entry', () => {
    const kitCase = makeUnit('u-case', 'm-case');
    const mic1 = makeUnit('u-mic1', 'm-mic', { parentUnitId: 'u-case', mountKind: 'stored' });
    const mic2 = makeUnit('u-mic2', 'm-mic', { parentUnitId: 'u-case', mountKind: 'stored' });
    const spareMic = makeUnit('u-spare', 'm-mic');
    const trunkBulk: BulkStock = {
      id: 'b-xlr',
      modelId: 'm-xlr',
      locationId: null,
      containerUnitId: 'u-case',
      quantity: 4,
      notes: '',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const baseItems: EventItem[] = [
      {
        id: 'ei-case',
        eventId: 'ev-1',
        modelId: 'm-case',
        quantity: 1,
        packedQuantity: 0,
        returnedQuantity: 0,
        packContainerUnitId: null,
        source: 'manual',
        parentEventItemId: null,
        sourceBulkStockId: null,
        notes: '',
        createdAt: '2026-06-01T00:00:00.000Z',
      },
    ];
    const baseAssignments: EventUnitAssignment[] = [
      {
        id: 'a-case',
        eventId: 'ev-1',
        eventItemId: 'ei-case',
        unitId: 'u-case',
        bindingMode: 'pinned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
    ];
    const overrides: EventContainerOverride[] = [
      {
        id: 'ov-1',
        eventId: 'ev-1',
        targetUnitId: 'u-mic1',
        targetBulkStockId: null,
        action: 'exclude',
        replacementUnitId: null,
        reason: 'Not needed',
        createdAt: '2026-06-01T00:00:00.000Z',
      },
      {
        id: 'ov-2',
        eventId: 'ev-1',
        targetUnitId: 'u-mic2',
        targetBulkStockId: null,
        action: 'swap',
        replacementUnitId: 'u-spare',
        reason: 'Using spare',
        createdAt: '2026-06-01T00:00:00.000Z',
      },
    ];

    const expanded = expandPlannedEventContainers({
      eventId: 'ev-1',
      eventItems: baseItems,
      assignments: baseAssignments,
      overrides,
      units: [kitCase, mic1, mic2, spareMic],
      bulkStock: [trunkBulk],
    });
    expect(expanded.childUnits.map((c) => c.unit.id)).toEqual(['u-spare']);
    expect(expanded.childBulk.map((b) => b.bulkStock.id)).toEqual(['b-xlr']);

    const snap1 = materializeEventPackSnapshot(
      {
        eventId: 'ev-1',
        eventItems: baseItems,
        assignments: baseAssignments,
        overrides,
        units: [kitCase, mic1, mic2, spareMic],
        bulkStock: [trunkBulk],
      },
      '2026-06-05T10:00:00.000Z',
    );
    expect(snap1.newEventItems).toHaveLength(2);
    expect(snap1.newAssignments).toHaveLength(1);

    // Re-materializing with already-present rows produces zero duplicates
    const snap2 = materializeEventPackSnapshot(
      {
        eventId: 'ev-1',
        eventItems: [...baseItems, ...snap1.newEventItems],
        assignments: [...baseAssignments, ...snap1.newAssignments],
        overrides,
        units: [kitCase, mic1, mic2, spareMic],
        bulkStock: [trunkBulk],
      },
      '2026-06-05T10:05:00.000Z',
    );
    expect(snap2.newEventItems).toHaveLength(0);
    expect(snap2.newAssignments).toHaveLength(0);
    expect(snap2.updatedEventItemQuantities).toHaveLength(0);
  });

  it('increments container_child event item quantity when a second unit with attached child is assigned', () => {
    const spk1 = makeUnit('u-spk1', 'm-spk');
    const bag1 = makeUnit('u-bag1', 'm-bag', { parentUnitId: 'u-spk1', mountKind: 'attached' });
    const spk2 = makeUnit('u-spk2', 'm-spk');
    const bag2 = makeUnit('u-bag2', 'm-bag', { parentUnitId: 'u-spk2', mountKind: 'attached' });

    const baseItems: EventItem[] = [
      {
        id: 'ei-spk',
        eventId: 'ev-1',
        modelId: 'm-spk',
        quantity: 2,
        packedQuantity: 0,
        returnedQuantity: 0,
        packContainerUnitId: null,
        source: 'manual',
        parentEventItemId: null,
        sourceBulkStockId: null,
        notes: '',
        createdAt: '2026-06-01T00:00:00.000Z',
      },
    ];
    const firstAssign: EventUnitAssignment[] = [
      {
        id: 'a-spk1',
        eventId: 'ev-1',
        eventItemId: 'ei-spk',
        unitId: 'u-spk1',
        bindingMode: 'assigned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
    ];
    const snap1 = materializeEventPackSnapshot(
      {
        eventId: 'ev-1',
        eventItems: baseItems,
        assignments: firstAssign,
        overrides: [],
        units: [spk1, bag1, spk2, bag2],
        bulkStock: [],
      },
      '2026-06-05T10:00:00.000Z',
    );
    expect(snap1.newEventItems).toHaveLength(1);
    expect(snap1.newEventItems[0]!.quantity).toBe(1);

    // Assign second speaker with attached bag2 -> existing container_child item should bump to quantity 2
    const secondAssign: EventUnitAssignment = {
      id: 'a-spk2',
      eventId: 'ev-1',
      eventItemId: 'ei-spk',
      unitId: 'u-spk2',
      bindingMode: 'assigned',
      packContainerUnitId: null,
      overrideBlockingIssue: false,
      packedAt: null,
      returnedAt: null,
    };
    const snap2 = materializeEventPackSnapshot(
      {
        eventId: 'ev-1',
        eventItems: [...baseItems, ...snap1.newEventItems],
        assignments: [...firstAssign, ...snap1.newAssignments, secondAssign],
        overrides: [],
        units: [spk1, bag1, spk2, bag2],
        bulkStock: [],
      },
      '2026-06-05T10:05:00.000Z',
    );
    expect(snap2.newEventItems).toHaveLength(0);
    expect(snap2.newAssignments).toHaveLength(1);
    expect(snap2.newAssignments[0]!.unitId).toBe('u-bag2');
    expect(snap2.updatedEventItemQuantities).toEqual([
      { id: snap1.newEventItems[0]!.id, quantity: 2 },
    ]);
  });

  it('does not steal parentEventItemId when both parent and child container are explicitly pinned', () => {
    const r1 = makeUnit('u-r1', 'm-rack');
    const sub = makeUnit('u-sub', 'm-case', { parentUnitId: 'u-r1', mountKind: 'stored' });
    const mic = makeUnit('u-mic', 'm-mic', { parentUnitId: 'u-sub', mountKind: 'stored' });
    const exp = expandPlannedEventContainers({
      eventId: 'ev-1',
      eventItems: [
        {
          id: 'ei-r1',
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
          createdAt: '2026-06-01T00:00:00.000Z',
        },
        {
          id: 'ei-sub',
          eventId: 'ev-1',
          modelId: 'm-case',
          quantity: 1,
          packedQuantity: 0,
          returnedQuantity: 0,
          packContainerUnitId: null,
          source: 'manual',
          parentEventItemId: null,
          sourceBulkStockId: null,
          notes: '',
          createdAt: '2026-06-01T00:00:00.000Z',
        },
      ],
      assignments: [
        {
          id: 'a-r1',
          eventId: 'ev-1',
          eventItemId: 'ei-r1',
          unitId: 'u-r1',
          bindingMode: 'pinned',
          packContainerUnitId: null,
          overrideBlockingIssue: false,
          packedAt: null,
          returnedAt: null,
        },
        {
          id: 'a-sub',
          eventId: 'ev-1',
          eventItemId: 'ei-sub',
          unitId: 'u-sub',
          bindingMode: 'pinned',
          packContainerUnitId: null,
          overrideBlockingIssue: false,
          packedAt: null,
          returnedAt: null,
        },
      ],
      overrides: [],
      units: [r1, sub, mic],
      bulkStock: [],
    });
    expect(exp.childUnits).toHaveLength(1);
    expect(exp.childUnits[0]!.unit.id).toBe('u-mic');
    expect(exp.childUnits[0]!.parentEventItemId).toBe('ei-sub');
    expect(exp.childUnits[0]!.packContainerUnitId).toBe('u-sub');
  });

  it('resolves root parentEventItemId when restoring a grandchild inside a materialized sub-container regardless of assignment order or live move', () => {
    const r1 = makeUnit('u-r1', 'm-rack');
    const r2 = makeUnit('u-r2', 'm-rack');
    // Sub was materialized under R2, then live-moved into R1 mid-pack; Mic2 is newly restored inside Sub
    const sub = makeUnit('u-00-sub', 'm-case', { parentUnitId: 'u-r1', mountKind: 'stored' });
    const mic1 = makeUnit('u-mic1', 'm-mic', { parentUnitId: 'u-00-sub', mountKind: 'stored' });
    const mic2 = makeUnit('u-mic2', 'm-mic', { parentUnitId: 'u-00-sub', mountKind: 'stored' });
    const items: EventItem[] = [
      {
        id: 'ei-r1',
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
        createdAt: '2026-06-01T00:00:00.000Z',
      },
      {
        id: 'ei-r2',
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
        createdAt: '2026-06-01T00:00:00.000Z',
      },
      {
        id: 'ei-sub',
        eventId: 'ev-1',
        modelId: 'm-case',
        quantity: 1,
        packedQuantity: 0,
        returnedQuantity: 0,
        packContainerUnitId: null,
        source: 'container_child',
        parentEventItemId: 'ei-r2',
        sourceBulkStockId: null,
        notes: '',
        createdAt: '2026-06-01T00:05:00.000Z',
      },
      {
        id: 'ei-mic',
        eventId: 'ev-1',
        modelId: 'm-mic',
        quantity: 1,
        packedQuantity: 0,
        returnedQuantity: 0,
        packContainerUnitId: null,
        source: 'container_child',
        parentEventItemId: 'ei-r2',
        sourceBulkStockId: null,
        notes: '',
        createdAt: '2026-06-01T00:05:00.000Z',
      },
    ];
    // Place container_child a-sub BEFORE pinned a-r1 and a-r2 (simulating SQLite unit_id ASC order)
    const assignments: EventUnitAssignment[] = [
      {
        id: 'a-sub',
        eventId: 'ev-1',
        eventItemId: 'ei-sub',
        unitId: 'u-00-sub',
        bindingMode: 'container_child',
        packContainerUnitId: 'u-r2',
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
      {
        id: 'a-r1',
        eventId: 'ev-1',
        eventItemId: 'ei-r1',
        unitId: 'u-r1',
        bindingMode: 'pinned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
      {
        id: 'a-r2',
        eventId: 'ev-1',
        eventItemId: 'ei-r2',
        unitId: 'u-r2',
        bindingMode: 'pinned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
      {
        id: 'a-mic1',
        eventId: 'ev-1',
        eventItemId: 'ei-mic',
        unitId: 'u-mic1',
        bindingMode: 'container_child',
        packContainerUnitId: 'u-00-sub',
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
    ];
    const snap = materializeEventPackSnapshot(
      {
        eventId: 'ev-1',
        eventItems: items,
        assignments,
        overrides: [],
        units: [r1, r2, sub, mic1, mic2],
        bulkStock: [],
      },
      '2026-06-01T00:10:00.000Z',
    );
    expect(snap.newEventItems).toHaveLength(0);
    expect(snap.updatedEventItemQuantities).toEqual([{ id: 'ei-mic', quantity: 2 }]);
    expect(snap.newAssignments).toHaveLength(1);
    expect(snap.newAssignments[0]!.unitId).toBe('u-mic2');
    expect(snap.newAssignments[0]!.eventItemId).toBe('ei-mic');
    expect(snap.newAssignments[0]!.packContainerUnitId).toBe('u-00-sub');
  });

  it('getContainerNode returns bulk-only and nested container contents using the shared tree rollups', () => {
    const bagModel = makeModel('m-bag', 'Cable Bag', {
      isContainer: true,
      weightGrams: 1200,
    });
    const cableModel = makeModel('m-xlr', 'XLR 25ft', {
      trackingMode: 'bulk',
      weightGrams: 350,
    });
    const bag = makeUnit('u-bag', 'm-bag', { assetTag: 'BAG-1' });
    const zeroPool: BulkStock = {
      id: 'b-empty',
      modelId: 'm-xlr',
      locationId: null,
      containerUnitId: 'u-bag',
      quantity: 0,
      notes: '',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const cablePool: BulkStock = {
      id: 'b-xlr',
      modelId: 'm-xlr',
      locationId: null,
      containerUnitId: 'u-bag',
      quantity: 6,
      notes: '',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const modelsById = new Map([
      ['m-bag', bagModel],
      ['m-xlr', cableModel],
    ]);

    const node = getContainerNode('u-bag', [bag], [zeroPool, cablePool], modelsById);
    expect(node).not.toBeNull();
    expect(node!.childUnits).toHaveLength(0);
    expect(node!.bulkPools).toEqual([cablePool]);
    expect(node!.rollups.bulkItemCount).toBe(6);
    expect(node!.rollups.totalWeightGrams).toBe(1200 + 6 * 350);
    expect(getContainerNode('u-missing', [bag], [cablePool], modelsById)).toBeNull();
  });
});
