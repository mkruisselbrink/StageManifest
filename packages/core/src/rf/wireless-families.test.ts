// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit tests for Wireless System Families compatibility resolution,
 * RF Overview cross-family grouping & role/frequency ordering, and
 * cross-family Event Wireless Readiness pairing (e.g. EW-D ↔ EW-DX).
 */

import { describe, expect, it } from 'vitest';
import { solveEventReadiness } from '../readiness/solver.js';
import type { AssetUnit, ItemModel } from '../types/catalog.js';
import type { StageEvent } from '../types/events.js';
import { buildRfOverview } from './rf-overview.js';
import {
  buildWirelessCompatibilityMap,
  DEFAULT_WIRELESS_FAMILIES,
  resolveWirelessFamilyGroupKey,
} from './wireless-families.js';

function makeModel(id: string, name: string, specs: ItemModel['specs']): ItemModel {
  return {
    id,
    name,
    slug: id,
    modelNumber: null,
    categoryId: 'cat-wireless',
    manufacturerId: null,
    trackingMode: 'serialized',
    isContainer: false,
    isPublic: false,
    weightGrams: null,
    defaultReplacementCostCents: null,
    specs,
    ports: { schemaVersion: 1, items: [] },
    requirements: { schemaVersion: 1, items: [] },
    provides: { schemaVersion: 1, items: [] },
    providesInternally: { schemaVersion: 1, items: [] },
    imageAttachmentId: null,
    wssBuiltinSpeakerId: null,
    enrichmentStatus: 'verified',
    notes: '',
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeUnit(id: string, assetTag: string, modelId: string): AssetUnit {
  return {
    id,
    assetTag,
    modelId,
    name: null,
    serial: null,
    status: 'available',
    homeLocationId: null,
    parentUnitId: null,
    mountKind: null,
    weightGramsOverride: null,
    specOverrides: { schemaVersion: 1, custom: {} },
    purchaseDate: null,
    purchaseCostCents: null,
    supplierId: null,
    orderNumber: null,
    warrantyMonths: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('Wireless Families compatibility & RF Overview ordering', () => {
  it('resolves connected components symmetrically and preserves unregistered families', () => {
    const map = buildWirelessCompatibilityMap(DEFAULT_WIRELESS_FAMILIES);
    expect(resolveWirelessFamilyGroupKey('Sennheiser EW-D', map)).toBe(
      'sennheiser-ew-d+sennheiser-ew-dx',
    );
    expect(resolveWirelessFamilyGroupKey('Sennheiser EW-DX', map)).toBe(
      'sennheiser-ew-d+sennheiser-ew-dx',
    );
    expect(resolveWirelessFamilyGroupKey('Shure ULX-D', map)).toBe('shure-ulx-d');
    expect(resolveWirelessFamilyGroupKey('Lectrosonics Venue', map)).toBe('lectrosonics-venue');
  });

  it('combines EW-D and EW-DX in the same band, orders groups by family then MHz (UNSPECIFIED last), and sorts units by role', () => {
    const ewdRx = makeModel('m-ewd-rx', 'EW-D EM', {
      schemaVersion: 1,
      systemFamily: 'Sennheiser EW-D',
      wirelessType: 'mic-rx',
      band: 'Q1-6',
      rfMinMhz: 470,
      rfMaxMhz: 526,
      rfChannelCount: 1,
      custom: {},
    });
    const ewdxTx = makeModel('m-ewdx-tx', 'EW-DX SK', {
      schemaVersion: 1,
      systemFamily: 'Sennheiser EW-DX',
      wirelessType: 'mic-tx',
      band: 'Q1-6',
      rfMinMhz: 470,
      rfMaxMhz: 526,
      custom: {},
    });
    const ewdAcc = makeModel('m-ewd-acc', 'EW-D ASA', {
      schemaVersion: 1,
      systemFamily: 'Sennheiser EW-D',
      wirelessType: 'other',
      band: 'Q1-6',
      rfMinMhz: 470,
      rfMaxMhz: 526,
      custom: {},
    });
    const ewdHigh = makeModel('m-ewd-high', 'EW-D EM R1-6', {
      schemaVersion: 1,
      systemFamily: 'Sennheiser EW-D',
      wirelessType: 'mic-rx',
      band: 'R1-6',
      rfMinMhz: 520,
      rfMaxMhz: 576,
      custom: {},
    });
    const unspec = makeModel('m-unspec', 'Generic Antenna', {
      schemaVersion: 1,
      systemFamily: 'Sennheiser EW-D',
      wirelessType: 'other',
      custom: {},
    });

    const groups = buildRfOverview({
      models: [ewdRx, ewdxTx, ewdAcc, ewdHigh, unspec],
      units: [
        makeUnit('u-acc', '00001', 'm-ewd-acc'),
        makeUnit('u-tx', '00002', 'm-ewdx-tx'),
        makeUnit('u-rx', '00003', 'm-ewd-rx'),
        makeUnit('u-high', '00004', 'm-ewd-high'),
        makeUnit('u-unspec', '00005', 'm-unspec'),
      ],
      wirelessCategoryIds: new Set(['cat-wireless']),
      events: [],
      assignments: [],
      wirelessFamilies: DEFAULT_WIRELESS_FAMILIES,
    });

    // Q1-6 (470 MHz) before R1-6 (520 MHz), and UNSPECIFIED last
    expect(groups.map((g) => g.band)).toEqual(['Q1-6', 'R1-6', 'UNSPECIFIED']);

    const q16 = groups[0]!;
    expect(q16.systemFamilies).toEqual(['sennheiser-ew-d', 'sennheiser-ew-dx']);
    expect(q16.micRxChannels).toBe(1);
    expect(q16.micTxCount).toBe(1);
    expect(q16.accessoryCount).toBe(1);
    // Role ordering inside card: mic-rx -> mic-tx -> other (even though asset tags are reversed)
    expect(q16.units.map((u) => u.wirelessType)).toEqual(['mic-rx', 'mic-tx', 'other']);
  });

  it('pairs EW-DX mic transmitter with EW-D mic receiver in Event Wireless Readiness', () => {
    const ewdRx = makeModel('m-ewd-rx', 'EW-D EM', {
      schemaVersion: 1,
      systemFamily: 'Sennheiser EW-D',
      wirelessType: 'mic-rx',
      band: 'Q1-6',
      rfChannelCount: 1,
      custom: {},
    });
    const ewdxTx = makeModel('m-ewdx-tx', 'EW-DX SKM-S', {
      schemaVersion: 1,
      systemFamily: 'Sennheiser EW-DX',
      wirelessType: 'mic-tx',
      band: 'Q1-6',
      custom: {},
    });
    const event: StageEvent = {
      id: 'ev-1',
      name: 'RF Test Gig',
      eventKind: 'gig',
      venue: 'Club',
      address: '',
      client: '',
      contactName: '',
      contactPhone: '',
      startAt: '2026-06-01T18:00:00.000Z',
      endAt: '2026-06-01T23:00:00.000Z',
      loadOutAt: null,
      returnAt: null,
      status: 'planned',
      packingSnapshotAt: null,
      notes: '',
      crewNotes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const report = solveEventReadiness({
      event,
      eventItems: [
        {
          id: 'ei-1',
          eventId: 'ev-1',
          modelId: 'm-ewd-rx',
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
          modelId: 'm-ewdx-tx',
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
      models: [ewdRx, ewdxTx],
      units: [makeUnit('u1', '001', 'm-ewd-rx'), makeUnit('u2', '002', 'm-ewdx-tx')],
      bulkStock: [],
      wirelessFamilies: DEFAULT_WIRELESS_FAMILIES,
    });

    expect(report.isReady).toBe(true);
    const rfItem = report.items.find((i) => i.kind.startsWith('wireless-mic-rx:'));
    expect(rfItem?.rawNeeded).toBe(1);
    expect(rfItem?.covered).toBe(1);
    expect(rfItem?.shortfall).toBe(0);
  });
});
