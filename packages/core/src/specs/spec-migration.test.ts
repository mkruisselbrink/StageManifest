// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit tests for typed AV spec migration, schema/enum write validation,
 * non-blocking hygiene auditing, numeric RF MHz overlap detection, and
 * enrichment metadata cleanup + `null` key deletion.
 */

import { describe, expect, it } from 'vitest';
import {
  applyApprovedEnrichment,
  auditModelSpecsHygiene,
  buildRfOverview,
  computeEnrichmentDiff,
  computeRfOverlaps,
  emptyModelSpecs,
  emptyVersionedList,
  migrateLegacyModelSpecs,
  validateModelSpecsForWrite,
  type AssetUnit,
  type EnrichmentProposal,
  type ItemModel,
} from '../index.js';

describe('migrateLegacyModelSpecs', () => {
  it('parses real Snipe-IT drift strings into flat typed numeric fields and moves acPowerWatts -> powerDrawWatts', () => {
    const raw = {
      schemaVersion: 1,
      custom: {},
      acPowerWatts: 400,
      power: '500W RMS / 1000W Peak',
      coverage: '90° × 60°',
      frequencyRange: '50 to 15,000 Hz',
      radioFrequencyRange: '470-516MHz',
      usbSampleRate: '44.1 / 48 / 96 kHz',
      usbBitDepth: '24-bit',
      recordSampleRate: '48000 Hz',
      recordBitRate: '32',
      height: '90-160 cm',
      batteryType: 'ba70',
    };

    const res = migrateLegacyModelSpecs(raw);
    expect(res.changed).toBe(true);
    expect(res.specs.powerDrawWatts).toBe(400);
    expect((res.specs as unknown as Record<string, unknown>).acPowerWatts).toBeUndefined();
    expect(res.specs.ampPowerWattsRms).toBe(500);
    expect(res.specs.ampPowerWattsPeak).toBe(1000);
    expect(res.specs.coverageHorizontalDeg).toBe(90);
    expect(res.specs.coverageVerticalDeg).toBe(60);
    expect(res.specs.freqMinHz).toBe(50);
    expect(res.specs.freqMaxHz).toBe(15000);
    expect(res.specs.rfMinMhz).toBe(470);
    expect(res.specs.rfMaxMhz).toBe(516);
    expect(res.specs.maxUsbSampleRateKhz).toBe(96);
    expect(res.specs.usbBitDepth).toBe(24);
    expect(res.specs.maxRecordSampleRateKhz).toBe(48);
    expect(res.specs.recordBitDepth).toBe(32);
    expect(res.specs.minHeightCm).toBe(90);
    expect(res.specs.maxHeightCm).toBe(160);
    expect(res.specs.batteryType).toBe('BA 70');

    // Idempotent on second run
    const second = migrateLegacyModelSpecs(res.specs);
    expect(second.changed).toBe(false);
  });

  it('parks unparseable legacy strings into specs.custom without data loss', () => {
    const raw = {
      schemaVersion: 1,
      custom: {},
      power: 'Class-D Bi-Amped',
      usbBitDepth: '96',
      height: '150"',
    };
    const res = migrateLegacyModelSpecs(raw);
    expect(res.changed).toBe(true);
    expect(res.specs.custom.legacy_power).toBe('Class-D Bi-Amped');
    expect(res.specs.custom.legacy_usbBitDepth).toBe('96');
    // 150" parses as 381 cm
    expect(res.specs.minHeightCm).toBe(381);
    expect(res.specs.maxHeightCm).toBe(381);
    expect(res.parkedKeys).toContain('power');
    expect(res.parkedKeys).toContain('usbBitDepth');
  });
});

describe('auditModelSpecsHygiene & validateModelSpecsForWrite', () => {
  it('flags unknown keys, invalid enum values, and lavalier xlr-3m port mismatches', () => {
    const specs = {
      ...emptyModelSpecs(),
      formFactor: 'Lavalier',
      pickupPatterns: ['Shotgun'],
      monoInputs: 4,
    };
    const warnings = auditModelSpecsHygiene({
      specs,
      schemaKey: 'microphone',
      ports: [
        {
          direction: 'out',
          connector: 'xlr-3m',
          signal: 'audio-analog-mic-line',
          count: 1,
          label: 'Mic Out',
        },
      ],
    });
    expect(warnings.some((w) => w.code === 'unknown_spec_key' && w.key === 'monoInputs')).toBe(
      true,
    );
    expect(
      warnings.some((w) => w.code === 'invalid_spec_value' && w.key === 'pickupPatterns'),
    ).toBe(true);
    expect(warnings.some((w) => w.code === 'port_form_factor_mismatch')).toBe(true);
  });

  it('validates new writes strictly while allowing null deletions on enrichment proposals', () => {
    const errors = validateModelSpecsForWrite({
      specs: {
        micType: 'Dynamic',
        pickupPatterns: ['Cardioid'],
        monoInputs: 2,
      },
      schemaKey: 'microphone',
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('Unknown spec key "monoInputs"');

    const deletionErrors = validateModelSpecsForWrite({
      specs: { monoInputs: null, powerDrawWatts: 15, rackUnits: 1 },
      schemaKey: 'microphone',
      allowNullDeletions: true,
    });
    expect(deletionErrors).toEqual([]);
  });
});

describe('computeRfOverlaps', () => {
  it('detects numeric MHz overlap intervals across wireless groups', () => {
    const makeModel = (
      id: string,
      family: string,
      band: string,
      min: number,
      max: number,
    ): ItemModel => ({
      id,
      slug: id,
      name: id,
      modelNumber: id,
      manufacturerId: null,
      categoryId: 'cat-rf',
      trackingMode: 'serialized',
      isContainer: false,
      isPublic: false,
      defaultReplacementCostCents: null,
      weightGrams: null,
      imageAttachmentId: null,
      wssBuiltinSpeakerId: null,
      specs: {
        ...emptyModelSpecs(),
        wirelessType: 'mic-rx',
        systemFamily: family,
        band,
        rfMinMhz: min,
        rfMaxMhz: max,
        rfChannelCount: 2,
      },
      ports: emptyVersionedList(),
      requirements: emptyVersionedList(),
      provides: emptyVersionedList(),
      providesInternally: emptyVersionedList(),
      enrichmentStatus: 'verified',
      notes: '',
      archivedAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    const makeUnit = (id: string, modelId: string): AssetUnit => ({
      id,
      modelId,
      assetTag: id,
      name: id,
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
    });

    const groups = buildRfOverview({
      models: [
        makeModel('m1', 'Sennheiser EW-D', 'Q1-6', 470, 526),
        makeModel('m2', 'Sennheiser EW-D', 'R1-6', 520, 576),
        makeModel('m3', 'Shure SLX-D', 'G58', 470, 514),
      ],
      units: [makeUnit('u1', 'm1'), makeUnit('u2', 'm2'), makeUnit('u3', 'm3')],
      wirelessCategoryIds: new Set(['cat-rf']),
      events: [],
      assignments: [],
    });

    const overlaps = computeRfOverlaps(groups);
    expect(overlaps).toHaveLength(2);
    expect(overlaps[0]).toMatchObject({ overlapMinMhz: 470, overlapMaxMhz: 514 });
    expect(overlaps[1]).toMatchObject({ overlapMinMhz: 520, overlapMaxMhz: 526 });
  });
});

describe('Enrichment metadata cleanup & null key deletion', () => {
  it('computes and applies name/modelNumber/manufacturer/category updates and null spec key removals', () => {
    const model: ItemModel = {
      id: 'm-1',
      slug: 'old-mic-name',
      name: 'Old Mic Name',
      modelNumber: '',
      manufacturerId: null,
      categoryId: 'cat-misc',
      trackingMode: 'serialized',
      isContainer: false,
      isPublic: false,
      defaultReplacementCostCents: null,
      weightGrams: 300,
      imageAttachmentId: null,
      wssBuiltinSpeakerId: null,
      specs: {
        ...emptyModelSpecs(),
        micType: 'Dynamic',
        monoInputs: 2,
        custom: { staleFlag: 'yes', keepMe: 'ok' },
      },
      ports: emptyVersionedList(),
      requirements: emptyVersionedList(),
      provides: emptyVersionedList(),
      providesInternally: emptyVersionedList(),
      enrichmentStatus: 'verified',
      notes: '',
      archivedAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const proposal: EnrichmentProposal = {
      id: 'p-1',
      modelId: 'm-1',
      baseUpdatedAt: '2026-01-01T00:00:00.000Z',
      proposedName: 'Shure SM58',
      proposedModelNumber: 'SM58-LC',
      proposedManufacturerId: 'mfg-shure',
      proposedCategoryId: 'cat-mics',
      proposedSpecs: {
        schemaVersion: 1,
        monoInputs: null,
        freqMinHz: 50,
        custom: { staleFlag: null },
      } as unknown as ItemModel['specs'],
      proposedPorts: null,
      proposedRequirements: null,
      proposedProvides: null,
      proposedProvidesInternally: null,
      proposedWeightGrams: null,
      proposedNotes: null,
      sourceSummary: 'Catalog hygiene pass',
      createdByTokenId: null,
      status: 'pending',
      createdAt: '2026-01-02T00:00:00.000Z',
      reviewedAt: null,
    };

    const diff = computeEnrichmentDiff(model, proposal);
    const paths = diff.changes.map((c) => c.fieldPath);
    expect(paths).toContain('name');
    expect(paths).toContain('modelNumber');
    expect(paths).toContain('manufacturerId');
    expect(paths).toContain('categoryId');
    expect(paths).toContain('specs.monoInputs');
    expect(paths).toContain('specs.freqMinHz');
    expect(paths).toContain('specs.custom.staleFlag');

    const updated = applyApprovedEnrichment(model, proposal, paths, '2026-01-03T00:00:00.000Z');
    expect(updated.name).toBe('Shure SM58');
    expect(updated.modelNumber).toBe('SM58-LC');
    expect(updated.manufacturerId).toBe('mfg-shure');
    expect(updated.categoryId).toBe('cat-mics');
    expect(updated.specs.freqMinHz).toBe(50);
    expect((updated.specs as unknown as Record<string, unknown>).monoInputs).toBeUndefined();
    expect(updated.specs.custom.staleFlag).toBeUndefined();
    expect(updated.specs.custom.keepMe).toBe('ok');
  });
});
