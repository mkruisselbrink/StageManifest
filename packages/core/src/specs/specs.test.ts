// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { slugify } from '../slug.js';
import type { AssetUnit, ItemModel } from '../types/catalog.js';
import { emptyModelSpecs, emptyVersionedList } from '../types/specs.js';
import { getEffectiveUnitSpecs } from './effective-specs.js';
import { filterCatalogModels, matchesModelSpecFacets } from './facet-filter.js';
import {
  getDefaultPortsForSchema,
  normalizeBand,
  validateModelSpecs,
  validateVersionedList,
} from './schema-registry.js';
import { validateModelSpecsForWrite } from './spec-validation.js';

function makeModel(overrides: Partial<ItemModel> = {}): ItemModel {
  return {
    id: 'm1',
    slug: 'ew-d-em',
    name: 'Sennheiser EW-D EM',
    modelNumber: 'EW-D EM',
    manufacturerId: 'mfr-senn',
    categoryId: 'cat-wireless',
    trackingMode: 'serialized',
    isContainer: false,
    isPublic: false,
    defaultReplacementCostCents: 60000,
    weightGrams: 1000,
    imageAttachmentId: null,
    wssBuiltinSpeakerId: null,
    specs: {
      ...emptyModelSpecs(),
      wirelessType: 'mic-rx',
      band: 'Q1-6',
      custom: { rackSize: '0.5U' },
    },
    ports: emptyVersionedList(),
    requirements: emptyVersionedList(),
    provides: emptyVersionedList(),
    providesInternally: emptyVersionedList(),
    enrichmentStatus: 'unreviewed',
    archivedAt: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeUnit(overrides: Partial<AssetUnit> = {}): AssetUnit {
  return {
    id: 'u1',
    modelId: 'm1',
    assetTag: '00114',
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
    specOverrides: {
      ...emptyModelSpecs(),
      band: 'R1-6',
      custom: { labelColor: 'blue' },
    },
    status: 'available',
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('specs registry, normalization & facet filtering', () => {
  it('normalizes RF band strings cleanly', () => {
    expect(normalizeBand('Q1-6 (470–526 MHz)')).toBe('Q1-6');
    expect(normalizeBand('  Band r1-6 ')).toBe('R1-6');
    expect(normalizeBand('')).toBeNull();
  });

  it('merges per-unit overrides over model specs preserving custom keys', () => {
    const effective = getEffectiveUnitSpecs(makeModel(), makeUnit());
    expect(effective.band).toBe('R1-6');
    expect(effective.wirelessType).toBe('mic-rx');
    expect(effective.custom).toEqual({ rackSize: '0.5U', labelColor: 'blue' });
  });

  it('filters catalog models using per-unit RF band overrides and missingSpeakerRole', () => {
    const wireless = makeModel();
    const speakerNoRole = makeModel({
      id: 'm2',
      slug: 'ev-zlx-12bt',
      name: 'EV ZLX-12BT',
      categoryId: 'cat-speakers',
      specs: emptyModelSpecs(),
    });
    const unitsByModelId = new Map([[wireless.id, [makeUnit()]]]);

    const r1Matches = filterCatalogModels(
      [wireless, speakerNoRole],
      { specFacets: { band: ['r1-6 (520-576 MHz)'] } },
      { unitsByModelId },
    );
    expect(r1Matches.map((m) => m.id)).toEqual(['m1']);

    const missingRole = filterCatalogModels(
      [wireless, speakerNoRole],
      { missingSpeakerRole: true },
      { speakerCategoryIds: new Set(['cat-speakers']) },
    );
    expect(missingRole.map((m) => m.id)).toEqual(['m2']);
  });

  it('validates uniform versioned JSON wrappers', () => {
    expect(validateModelSpecs({ schemaVersion: 1, custom: { a: 'b' }, role: 'sub' }).role).toBe(
      'sub',
    );
    expect(() => validateModelSpecs({ schemaVersion: 2, custom: {} })).toThrow();
    expect(() => validateModelSpecs({ schemaVersion: 1, custom: {}, role: 'bogus' })).toThrow();
    expect(
      validateVersionedList({ schemaVersion: 1, items: ['x'] }, (x) => String(x)).items,
    ).toEqual(['x']);
    expect(() => validateVersionedList([], (x) => x)).toThrow();
  });

  it('matches interconnect signal, connector, and length facets via matchesModelSpecFacets', () => {
    const cable = makeModel({
      id: 'm-xlr-25',
      slug: 'xlr-25ft',
      name: '25ft XLR Mic Cable',
      categoryId: 'cat-cables',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          signalTypes: ['audio-analog-mic-line'],
          lengthFt: 25,
          lengthM: null,
          endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        },
      },
    });
    expect(
      matchesModelSpecFacets(cable, {
        'interconnect.signalType': 'audio-analog-mic-line',
        'interconnect.connector': 'xlr-3f',
        'interconnect.lengthFt': '25',
      }),
    ).toBe(true);
    expect(matchesModelSpecFacets(cable, { 'interconnect.connector': 'ethercon-m' })).toBe(false);
    expect(matchesModelSpecFacets(cable, { 'interconnect.lengthFt': '50' })).toBe(false);
  });

  it('slugifies display names with configurable fallback', () => {
    expect(slugify('  EV Everse 8 (Black) ')).toBe('ev-everse-8-black');
    expect(slugify('!!!', 'model')).toBe('model');
    expect(slugify('')).toBe('item');
  });

  it('provides starter default ports for the microphone schema', () => {
    const micDefaults = getDefaultPortsForSchema('microphone');
    expect(micDefaults.items).toEqual([
      {
        direction: 'out',
        connector: 'xlr-3m',
        signal: 'audio-analog-mic-line',
        count: 1,
        label: 'Mic Out',
      },
    ]);
    expect(getDefaultPortsForSchema('speaker').items).toEqual([]);
    expect(getDefaultPortsForSchema(null).items).toEqual([]);
  });

  it('validates structured optical and sensor fields on lens and camera spec schemas', () => {
    expect(
      validateModelSpecsForWrite({
        schemaKey: 'lens',
        specs: {
          schemaVersion: 1,
          custom: {},
          lensMount: 'Canon EF',
          frameSize: 'Full Frame',
          focalLengthMinMm: 24,
          focalLengthMaxMm: 105,
          maxApertureWide: 4,
          maxApertureTele: 4,
          imageStabilized: true,
          filterThreadMm: 77,
        },
      }),
    ).toEqual([]);

    expect(
      validateModelSpecsForWrite({
        schemaKey: 'camera',
        specs: {
          schemaVersion: 1,
          custom: {},
          lensMount: 'MFT',
          frameSize: 'MFT',
          megapixels: 8.3,
          maxVideoResolution: '4K',
          maxVideoFps: 60,
          dynamicRangeStops: 13,
          ibis: false,
          mediaTypes: ['USB-C SSD'],
        },
      }),
    ).toEqual([]);

    const badRes = validateModelSpecsForWrite({
      schemaKey: 'camera',
      specs: {
        schemaVersion: 1,
        custom: {},
        maxVideoResolution: '12K',
      },
    });
    expect(badRes.length).toBeGreaterThan(0);
  });
});
