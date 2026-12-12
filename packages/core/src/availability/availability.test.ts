// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { AssetUnit, BulkStock, ItemModel } from '../types/catalog.js';
import type { EventItem, EventUnitAssignment, StageEvent } from '../types/events.js';
import { emptyModelSpecs, emptyVersionedList } from '../types/specs.js';
import { evaluateEventConflicts } from './conflicts.js';
import {
  canTransitionEventStatus,
  canWritePackedCheckoffs,
  canWriteReturnCheckoffs,
  validateEventTransition,
} from './state-machine.js';
import { maxConcurrentDemand } from './sweep-line.js';

function makeEvent(
  id: string,
  startAt: string,
  endAt: string,
  status: StageEvent['status'] = 'planned',
): StageEvent {
  return {
    id,
    name: id,
    eventKind: 'gig',
    venue: '',
    address: '',
    client: '',
    contactName: '',
    contactPhone: '',
    startAt,
    endAt,
    loadOutAt: null,
    returnAt: null,
    status,
    packingSnapshotAt: null,
    notes: '',
    crewNotes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeModel(id: string, trackingMode: ItemModel['trackingMode'] = 'serialized'): ItemModel {
  return {
    id,
    slug: id,
    name: id,
    modelNumber: null,
    manufacturerId: null,
    categoryId: 'cat-1',
    trackingMode,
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
  };
}

describe('maxConcurrentDemand (sweep-line C1)', () => {
  it('avoids false shortfall on non-transitive overlaps (Fri + Sun overlapping Fri-Sun)', () => {
    const res = maxConcurrentDemand(
      [
        {
          eventId: 'A-fri',
          start: '2026-06-12T08:00:00.000Z',
          end: '2026-06-12T20:00:00.000Z',
          quantity: 2,
        },
        {
          eventId: 'B-wknd',
          start: '2026-06-12T08:00:00.000Z',
          end: '2026-06-14T20:00:00.000Z',
          quantity: 2,
        },
        {
          eventId: 'C-sun',
          start: '2026-06-14T08:00:00.000Z',
          end: '2026-06-14T20:00:00.000Z',
          quantity: 2,
        },
      ],
      '2026-06-12T08:00:00.000Z',
      '2026-06-14T20:00:00.000Z',
    );
    // Max concurrent at any instant is 4 (Fri: A+B, Sun: B+C), NOT 6 (A+B+C)!
    expect(res.peakDemand).toBe(4);
  });

  it('processes ends before starts at identical timestamps', () => {
    const res = maxConcurrentDemand(
      [
        {
          eventId: 'E1',
          start: '2026-06-10T10:00:00.000Z',
          end: '2026-06-10T14:00:00.000Z',
          quantity: 3,
        },
        {
          eventId: 'E2',
          start: '2026-06-10T14:00:00.000Z',
          end: '2026-06-10T18:00:00.000Z',
          quantity: 3,
        },
      ],
      '2026-06-10T10:00:00.000Z',
      '2026-06-10T18:00:00.000Z',
    );
    expect(res.peakDemand).toBe(3);
  });
});

describe('event state machine (N2, P2)', () => {
  it('supports planned -> packing <-> packed -> on_site -> returned & on_site -> packing', () => {
    expect(canTransitionEventStatus('planned', 'packing')).toBe(true);
    expect(canTransitionEventStatus('packing', 'planned')).toBe(true);
    expect(canTransitionEventStatus('packing', 'packed')).toBe(true);
    expect(canTransitionEventStatus('packed', 'packing')).toBe(true);
    expect(canTransitionEventStatus('on_site', 'packing')).toBe(true);
    expect(canTransitionEventStatus('on_site', 'cancelled')).toBe(false);

    expect(canWritePackedCheckoffs('packing')).toBe(true);
    expect(canWritePackedCheckoffs('packed')).toBe(false);
    expect(canWriteReturnCheckoffs('packed')).toBe(true);
    expect(canWriteReturnCheckoffs('on_site')).toBe(true);
    expect(canWriteReturnCheckoffs('packing')).toBe(false);
  });

  it('requires admin confirmation when closing with unreturned units, but allows consumable shortfall', () => {
    const ev = makeEvent('ev-1', '2026-06-10T10:00:00.000Z', '2026-06-10T18:00:00.000Z', 'on_site');
    const mMic = makeModel('m-mic', 'serialized');
    const mBat = makeModel('m-bat', 'consumable');
    const items: EventItem[] = [
      {
        id: 'ei-1',
        eventId: 'ev-1',
        modelId: 'm-mic',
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
        modelId: 'm-bat',
        quantity: 4,
        packedQuantity: 4,
        returnedQuantity: 0,
        packContainerUnitId: null,
        source: 'manual',
        parentEventItemId: null,
        sourceBulkStockId: 'b-1',
        notes: '',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const assignments: EventUnitAssignment[] = [
      {
        id: 'a-1',
        eventId: 'ev-1',
        eventItemId: 'ei-1',
        unitId: 'u-1',
        bindingMode: 'pinned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: '2026-06-10T09:00:00.000Z',
        returnedAt: null,
      },
    ];
    const modelsById = new Map([
      ['m-mic', mMic],
      ['m-bat', mBat],
    ]);

    const blocked = validateEventTransition(ev, 'returned', items, assignments, modelsById);
    expect(blocked.ok).toBe(false);
    expect(blocked.requiresAdminConfirmation).toBe(true);
    expect(blocked.incompleteItems).toHaveLength(1); // Only the unreturned mic, NOT the AA batteries!
  });

  it('ignores unpacked serialized units on return (P0-1) and catches unassigned serialized demand on pack (N3)', () => {
    const mSpk = makeModel('m-spk', 'serialized');
    const items: EventItem[] = [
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
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const packedOne: EventUnitAssignment[] = [
      {
        id: 'a-1',
        eventId: 'ev-1',
        eventItemId: 'ei-spk',
        unitId: 'u-1',
        bindingMode: 'assigned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: '2026-06-10T09:00:00.000Z',
        returnedAt: null,
      },
    ];
    const modelsById = new Map([['m-spk', mSpk]]);

    // N3: 1 of 2 speakers assigned -> packing -> packed must warn about unassigned demand
    const packingEv = makeEvent(
      'ev-1',
      '2026-06-10T10:00:00.000Z',
      '2026-06-10T18:00:00.000Z',
      'packing',
    );
    const packCheck = validateEventTransition(packingEv, 'packed', items, packedOne, modelsById);
    expect(packCheck.ok).toBe(false);
    expect(packCheck.requiresConfirmation).toBe(true);
    expect(packCheck.incompleteItems).toHaveLength(1);
    expect(packCheck.incompleteItems?.[0]?.unitId).toBeUndefined();
    expect(packCheck.incompleteItems?.[0]?.actualQuantity).toBe(1);
    expect(packCheck.incompleteItems?.[0]?.expectedQuantity).toBe(2);

    // P0-1: u-1 packed & returned, u-2 never packed -> returned must succeed cleanly!
    const onSiteEv = makeEvent(
      'ev-1',
      '2026-06-10T10:00:00.000Z',
      '2026-06-10T18:00:00.000Z',
      'on_site',
    );
    const returnAssignments: EventUnitAssignment[] = [
      { ...packedOne[0]!, returnedAt: '2026-06-10T19:00:00.000Z' },
      {
        id: 'a-2',
        eventId: 'ev-1',
        eventItemId: 'ei-spk',
        unitId: 'u-2',
        bindingMode: 'pinned',
        packContainerUnitId: null,
        overrideBlockingIssue: false,
        packedAt: null,
        returnedAt: null,
      },
    ];
    const retCheck = validateEventTransition(
      onSiteEv,
      'returned',
      items,
      returnAssignments,
      modelsById,
    );
    expect(retCheck.ok).toBe(true);
  });
});

describe('evaluateEventConflicts', () => {
  it('warns when loose bulk demand requires opening a trunk (N6)', () => {
    const ev = makeEvent('ev-1', '2026-06-10T10:00:00.000Z', '2026-06-10T18:00:00.000Z', 'planned');
    const xlr = makeModel('m-xlr', 'bulk');
    const bulkStock: BulkStock[] = [
      {
        id: 'b-loose',
        modelId: 'm-xlr',
        locationId: 'loc-1',
        containerUnitId: null,
        quantity: 2,
        notes: '',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'b-trunk',
        modelId: 'm-xlr',
        locationId: null,
        containerUnitId: 'u-trunk',
        quantity: 4,
        notes: '',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const conflicts = evaluateEventConflicts({
      targetEventId: 'ev-1',
      nowIso: '2026-06-09T12:00:00.000Z',
      events: [ev],
      eventItems: [
        {
          id: 'ei-1',
          eventId: 'ev-1',
          modelId: 'm-xlr',
          quantity: 5,
          packedQuantity: 0,
          returnedQuantity: 0,
          packContainerUnitId: null,
          source: 'manual',
          parentEventItemId: null,
          sourceBulkStockId: 'b-loose',
          notes: '',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      assignments: [],
      containerOverrides: [],
      models: [xlr],
      units: [] as AssetUnit[],
      bulkStock,
      issues: [],
    });

    expect(conflicts.some((c) => c.kind === 'model_stock_shortfall')).toBe(false);
    expect(
      conflicts.some((c) => c.kind === 'loose_bulk_requires_trunk' && c.severity === 'warning'),
    ).toBe(true);
  });

  it('allows needs_repair units on repair events without false errors or overbooking overlapping gigs', () => {
    const model = makeModel('m-rx', 'serialized');
    const u1: AssetUnit = {
      id: 'u-1',
      modelId: 'm-rx',
      assetTag: '00001',
      name: 'RX 1',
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
    };
    const u2: AssetUnit = {
      ...u1,
      id: 'u-2',
      assetTag: '00002',
      name: 'RX 2',
      status: 'needs_repair',
    };
    const evRepair: StageEvent = {
      ...makeEvent('ev-rep', '2026-06-10T10:00:00.000Z', '2026-06-10T18:00:00.000Z'),
      eventKind: 'repair',
    };
    const evGig = makeEvent('ev-gig', '2026-06-10T12:00:00.000Z', '2026-06-10T16:00:00.000Z');
    const baseInput = {
      nowIso: '2026-06-09T12:00:00.000Z',
      events: [evRepair, evGig],
      eventItems: [
        {
          id: 'ei-rep',
          eventId: 'ev-rep',
          modelId: 'm-rx',
          quantity: 1,
          packedQuantity: 0,
          returnedQuantity: 0,
          packContainerUnitId: null,
          source: 'manual' as const,
          parentEventItemId: null,
          sourceBulkStockId: null,
          notes: '',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'ei-gig',
          eventId: 'ev-gig',
          modelId: 'm-rx',
          quantity: 1,
          packedQuantity: 0,
          returnedQuantity: 0,
          packContainerUnitId: null,
          source: 'manual' as const,
          parentEventItemId: null,
          sourceBulkStockId: null,
          notes: '',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      assignments: [
        {
          id: 'a-rep',
          eventId: 'ev-rep',
          eventItemId: 'ei-rep',
          unitId: 'u-2',
          bindingMode: 'pinned' as const,
          packContainerUnitId: null,
          overrideBlockingIssue: false,
          packedAt: null,
          returnedAt: null,
        },
      ],
      containerOverrides: [],
      models: [model],
      units: [u1, u2],
      bulkStock: [],
      issues: [
        {
          id: 'iss-1',
          unitId: 'u-2',
          severity: 'blocking' as const,
          status: 'open' as const,
          title: 'Dead RF output',
          description: '',
          resolutionNotes: '',
          reportedByUserId: null,
          resolvedByUserId: null,
          reportedEventId: null,
          resolvedAt: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    };

    const repairConflicts = evaluateEventConflicts({ ...baseInput, targetEventId: 'ev-rep' });
    expect(repairConflicts).toEqual([]);

    const gigConflicts = evaluateEventConflicts({ ...baseInput, targetEventId: 'ev-gig' });
    expect(gigConflicts).toEqual([]);

    // Zero-demand repair event overlapping an overbooked gig must not emit false Overbooked on itself
    const overbookedGigInput = {
      ...baseInput,
      eventItems: baseInput.eventItems.map((it) =>
        it.id === 'ei-gig' ? { ...it, quantity: 2 } : it,
      ),
    };
    expect(evaluateEventConflicts({ ...overbookedGigInput, targetEventId: 'ev-rep' })).toEqual([]);
    expect(
      evaluateEventConflicts({ ...overbookedGigInput, targetEventId: 'ev-gig' }).some(
        (c) => c.kind === 'model_stock_shortfall',
      ),
    ).toBe(true);

    // Bound needs_repair unit must not be double-counted in supply when repair event requests more units than exist
    const oversizedRepairInput = {
      ...baseInput,
      units: [u2],
      events: [evRepair],
      eventItems: [{ ...baseInput.eventItems[0]!, quantity: 2 }],
    };
    const oversizedConflicts = evaluateEventConflicts({
      ...oversizedRepairInput,
      targetEventId: 'ev-rep',
    });
    expect(oversizedConflicts.some((c) => c.kind === 'model_stock_shortfall')).toBe(true);
  });
});
