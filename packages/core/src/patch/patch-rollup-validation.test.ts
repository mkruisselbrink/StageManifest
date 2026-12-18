// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for cross-act peak rollup, shared stands, and hardware validation diagnostics. */

import { describe, expect, it } from 'vitest';
import {
  computeEventPatchRollup,
  solveEventReadiness,
  validateEventPatches,
  type BulkStock,
  type EventInputPatch,
  type EventItem,
  type EventOutputPatch,
} from '../index.js';
import {
  ALL_MODELS,
  CAT6_100_MODEL,
  CATBOX_SEND_ONLY,
  CATEGORIES,
  CONDENSER_MODEL,
  EVENT,
  EXTRA_TALL_STAND,
  makeAct,
  makeBulk,
  makeDevice,
  makeEventItem,
  makeInput,
  makeOutput,
  MIXER_MODEL,
  RIBBON_MODEL,
  SM58_MODEL,
  STAGEBOX_MODEL,
  TALL_STAND,
  TS_SYNTH_MODEL,
  WEDGE_MODEL,
  XLR_25_MODEL,
} from './patch-test-fixtures.js';

describe('Cross-act peak rollup, shared stands & hardware validation', () => {
  it('computes devices + shared_house + sum(dedicated) + max(reusable), skips sharedStandWithPatchId, and supersedes legacy cable kinds', () => {
    const act1 = makeAct('act-1', 'Act 1', { sortOrder: 1 });
    const act2 = makeAct('act-2', 'Act 2', { sortOrder: 2 });
    const mixer = makeDevice('dev-mix', 'mixer', 'FOH SQ-5', MIXER_MODEL.id);
    const dx = makeDevice('dev-dx', 'stagebox', 'DX168', STAGEBOX_MODEL.id, {
      upstreamDeviceId: mixer.id,
      upstreamStartChannel: 1,
      trunkLengthFt: 100,
    });

    const inputs: EventInputPatch[] = [
      // Act 1: 2 shared stereo condensers on ONE shared extra_tall stand + 2 reusable SM58s + 1 dedicated SM58
      makeInput('a1-1', act1.id, 1, 'Main L', {
        gearModelId: CONDENSER_MODEL.id,
        phantom48v: true,
        standType: 'extra_tall',
        standNote: 'K&M Stereo Bar',
        changeoverMode: 'shared_house',
        entryDeviceId: dx.id,
        entryChannel: 1,
        cableLengthFt: 25,
      }),
      makeInput('a1-2', act1.id, 2, 'Main R', {
        gearModelId: CONDENSER_MODEL.id,
        phantom48v: true,
        standType: 'extra_tall',
        sharedStandWithPatchId: 'a1-1',
        changeoverMode: 'shared_house',
        entryDeviceId: dx.id,
        entryChannel: 2,
        cableLengthFt: 25,
      }),
      makeInput('a1-3', act1.id, 3, 'Vox 1', {
        gearModelId: SM58_MODEL.id,
        standType: 'tall_boom',
        changeoverMode: 'reusable',
        entryDeviceId: dx.id,
        entryChannel: 3,
        cableLengthFt: 25,
      }),
      makeInput('a1-4', act1.id, 4, 'Vox 2', {
        gearModelId: SM58_MODEL.id,
        standType: 'tall_boom',
        changeoverMode: 'reusable',
        entryDeviceId: dx.id,
        entryChannel: 4,
        cableLengthFt: 25,
      }),
      makeInput('a1-5', act1.id, 5, 'Act 1 Dedicated', {
        gearModelId: SM58_MODEL.id,
        standType: 'none',
        changeoverMode: 'dedicated_prewired',
        entryDeviceId: dx.id,
        entryChannel: 5,
        cableLengthFt: 25,
      }),
      // Act 2: 1 reusable SM58 + 1 dedicated SM58 + 1 artist mic (excluded)
      makeInput('a2-1', act2.id, 1, 'Vox A2', {
        gearModelId: SM58_MODEL.id,
        standType: 'tall_boom',
        changeoverMode: 'reusable',
        entryDeviceId: dx.id,
        entryChannel: 1,
        cableLengthFt: 25,
      }),
      makeInput('a2-2', act2.id, 2, 'Act 2 Dedicated', {
        gearModelId: SM58_MODEL.id,
        standType: 'none',
        changeoverMode: 'dedicated_prewired',
        entryDeviceId: dx.id,
        entryChannel: 2,
        cableLengthFt: 25,
      }),
      makeInput('a2-3', act2.id, 3, 'Artist Mic', {
        gearModelId: SM58_MODEL.id,
        gearOwner: 'artist',
        standOwner: 'artist',
        standType: 'tall_boom',
        entryDeviceId: dx.id,
        entryChannel: 3,
        cableLengthFt: 25,
      }),
      makeInput('a2-4', act2.id, 4, 'Venue WW L', {
        gearModelId: SM58_MODEL.id,
        gearOwner: 'venue',
        standOwner: 'venue',
        standType: 'custom',
        standNote: 'Triad Orbit Dual Boom',
        entryDeviceId: dx.id,
        entryChannel: 4,
        cableLengthFt: 25,
      }),
      makeInput('a2-5', act2.id, 5, 'Venue WW R', {
        gearModelId: SM58_MODEL.id,
        gearOwner: 'venue',
        standOwner: 'venue',
        standType: 'custom',
        sharedStandWithPatchId: 'a2-4',
        entryDeviceId: dx.id,
        entryChannel: 5,
        cableLengthFt: 25,
      }),
    ];

    const eventItems: EventItem[] = [
      makeEventItem('ei-1', SM58_MODEL.id, 2),
      makeEventItem('ei-2', XLR_25_MODEL.id, 5),
      makeEventItem('ei-3', CAT6_100_MODEL.id, 1),
    ];
    const bulkStock: BulkStock[] = [
      makeBulk('bs-1', TALL_STAND.id, 6),
      makeBulk('bs-2', EXTRA_TALL_STAND.id, 2),
      makeBulk('bs-3', XLR_25_MODEL.id, 10),
      makeBulk('bs-4', CAT6_100_MODEL.id, 2),
    ];

    const rollup = computeEventPatchRollup({
      event: EVENT,
      acts: [act1, act2],
      devices: [mixer, dx],
      inputPatches: inputs,
      outputPatches: [],
      eventItems,
      assignments: [],
      containerOverrides: [],
      categories: CATEGORIES,
      models: ALL_MODELS,
      units: [],
      bulkStock,
    });

    // SM58: max(reusable: 2 in Act1, 1 in Act2) + sum(dedicated: 1 + 1) = 4 (artist mic excluded)
    const sm58Demand = rollup.gearDemand.find((g) => g.modelId === SM58_MODEL.id)!;
    expect(sm58Demand.peakNeededQty).toBe(4);
    expect(sm58Demand.packedQty).toBe(2);
    expect(sm58Demand.deltaToAdd).toBe(2);

    // Extra-Tall Stand: Ch 2 shares stand with Ch 1 -> peakNeededQty = 1 (NOT 2!)
    const extraTallDemand = rollup.standDemand.find((s) => s.standType === 'extra_tall')!;
    expect(extraTallDemand.peakNeededQty).toBe(1);
    expect(extraTallDemand.notes).toEqual(['K&M Stereo Bar']);
    expect(extraTallDemand.candidateStandModels[0]?.exactMatch).toBe(true);

    // Tall Boom Stand: max(2 in Act 1, 1 in Act 2; artist stand excluded from our standDemand) = 2
    const tallDemand = rollup.standDemand.find((s) => s.standType === 'tall_boom')!;
    expect(tallDemand.peakNeededQty).toBe(2);

    // Artist/Venue stands appear separately in externalStandSummary (stage reference, not pack-list sync)
    expect(rollup.externalStandSummary).toEqual([
      {
        owner: 'venue',
        standType: 'custom',
        label: 'Custom',
        peakNeededQty: 1,
        notes: ['Triad Orbit Dual Boom'],
        breakdown: [{ actName: 'Act 2', qty: 1 }],
      },
      {
        owner: 'artist',
        standType: 'tall_boom',
        label: 'Tall Boom',
        peakNeededQty: 1,
        notes: [],
        breakdown: [{ actName: 'Act 2', qty: 1 }],
      },
    ]);

    // Trunk Cat6 run + XLR runs supersede legacy count-based kinds
    expect(rollup.supersededCableRequirementKinds).toContain('xlr-cable');
    expect(rollup.supersededCableRequirementKinds).toContain('shielded-cat6');

    // Two-Tier Readiness suppresses xlr-cable count demand when supersededRequirementKinds is passed
    const readiness = solveEventReadiness({
      event: EVENT,
      eventItems,
      assignments: [],
      waivers: [],
      containerOverrides: [],
      models: ALL_MODELS,
      units: [],
      bulkStock,
      supersededRequirementKinds: new Set(rollup.supersededCableRequirementKinds),
    });
    expect(readiness.items.find((i) => i.kind === 'xlr-cable')).toBeUndefined();
    expect(readiness.supersededKinds).toContain('xlr-cable');
  });

  it('emits all key hardware validation diagnostics cleanly', () => {
    const act = makeAct('act-1', 'Main Set');
    const mixer = makeDevice('dev-mix', 'mixer', 'FOH SQ-5', MIXER_MODEL.id);
    const catBox = makeDevice('dev-cat', 'subsnake', 'SR CAT Box', CATBOX_SEND_ONLY.id, {
      upstreamDeviceId: mixer.id,
      upstreamStartChannel: 1,
      trunkLengthFt: 100,
    });

    const inputs: EventInputPatch[] = [
      // Ribbon with 48V ON (error) + duplicate CAT Box Ch 1 + mixer In 1
      makeInput('in-1', act.id, 1, 'Guitar Amp', {
        gearModelId: RIBBON_MODEL.id,
        phantom48v: true,
        entryDeviceId: catBox.id,
        entryChannel: 1,
        cableLengthFt: 100, // too short vs 25ft packed XLR
      }),
      // Condenser with 48V OFF (warning) + collides on CAT Box Ch 1
      makeInput('in-2', act.id, 2, 'OH L', {
        gearModelId: CONDENSER_MODEL.id,
        phantom48v: false,
        entryDeviceId: catBox.id,
        entryChannel: 1,
        standType: 'none',
        cableLengthFt: 25,
      }),
      // TS synth into XLR input (connector_mismatch) + CAT Box Ch 5 overflow (max 4) + shared stand pointing to handheld Ch 2
      makeInput('in-3', act.id, 3, 'Synth', {
        gearModelId: TS_SYNTH_MODEL.id,
        entryDeviceId: catBox.id,
        entryChannel: 5,
        sharedStandWithPatchId: 'in-2',
        cableLengthFt: 25,
      }),
    ];

    // Output routed through send-only CAT Box -> hop_direction_mismatch
    const outputs: EventOutputPatch[] = [
      makeOutput('out-1', act.id, 1, 'Wedge 1', {
        mixerDeviceId: mixer.id,
        mixerOutputLabel: 'Aux 1',
        returnDeviceId: catBox.id,
        returnChannel: 1,
        destinationModelId: WEDGE_MODEL.id,
        cableLengthFt: 25,
      }),
    ];

    const rollup = computeEventPatchRollup({
      event: EVENT,
      acts: [act],
      devices: [mixer, catBox],
      inputPatches: inputs,
      outputPatches: outputs,
      eventItems: [makeEventItem('ei-x', XLR_25_MODEL.id, 4)],
      assignments: [],
      containerOverrides: [],
      categories: CATEGORIES,
      models: ALL_MODELS,
      units: [],
      bulkStock: [],
    });

    const issues = validateEventPatches({
      acts: [act],
      devices: [mixer, catBox],
      inputPatches: inputs,
      outputPatches: outputs,
      models: ALL_MODELS,
      rollup,
    });
    const codes = new Set(issues.map((i) => i.code));
    expect(codes.has('ribbon_phantom_48v')).toBe(true);
    expect(codes.has('missing_phantom_48v')).toBe(true);
    expect(codes.has('duplicate_hop_channel')).toBe(true);
    expect(codes.has('duplicate_mixer_channel')).toBe(true);
    expect(codes.has('hop_channel_overflow')).toBe(true);
    expect(codes.has('hop_direction_mismatch')).toBe(true);
    expect(codes.has('connector_mismatch')).toBe(true);
    expect(codes.has('invalid_shared_stand')).toBe(true);
    expect(codes.has('cable_too_short')).toBe(true);
    expect(codes.has('cable_missing')).toBe(true); // 100ft Cat6 trunk missing
    expect(codes.has('pack_list_shortfall')).toBe(true);
    // Errors sort ahead of warnings
    const firstWarnIdx = issues.findIndex((i) => i.severity === 'warning');
    const lastErrIdx = issues.reduce((acc, iss, idx) => (iss.severity === 'error' ? idx : acc), -1);
    expect(lastErrIdx).toBeLessThan(firstWarnIdx);
  });
});
