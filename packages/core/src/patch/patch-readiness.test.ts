// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for Two-Tier Cable Readiness, symmetric connectors, hybrid adapters, and warehouse stock matching. */

import { describe, expect, it } from 'vitest';
import {
  buildFestivalChangeoverMatrix,
  computeEventPatchRollup,
  deriveInterconnectKindLabel,
  emptyModelSpecs,
  solveEventReadiness,
  validateEventPatches,
  type EventInputPatch,
  type EventOutputPatch,
} from '../index.js';
import {
  ALL_MODELS,
  CAT6_100_MODEL,
  CATBOX_SEND_ONLY,
  CATEGORIES,
  EVENT,
  makeAct,
  makeBulk,
  makeDevice,
  makeEventItem,
  makeInput,
  makeModel,
  makeOutput,
  MIXER_MODEL,
  SM58_MODEL,
  STAGEBOX_MODEL,
  XLR_25_MODEL,
} from './patch-test-fixtures.js';

describe('Two-Tier Cable Readiness, symmetric connectors & hybrid adapters', () => {
  it('supports symmetric jack-to-jack standards (NL4, TRS), 3-hop CAT Box -> CAT Tails chains, peak cableDemand, and Two-Tier isReady shortfalls', () => {
    const catTails = makeModel('m-cattails', 'SoundTools CAT Tails Send', {
      categoryId: 'cat-cables',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          lengthFt: 3,
          lengthM: null,
          signalTypes: ['audio-analog-cat', 'audio-analog-mic-line'],
          endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 4 }] },
          endB: { form: 'chassis', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
        },
      },
    });
    const passiveAmp = makeModel('m-amp', 'Power Amp NL4', {
      categoryId: 'cat-mixers',
      ports: {
        schemaVersion: 1,
        items: [{ direction: 'out', connector: 'nl4-f', signal: 'audio-analog-speaker', count: 4 }],
      },
    });
    const passiveSpk = makeModel('m-pas-spk', 'Passive Wedge NL4', {
      categoryId: 'cat-speakers',
      ports: {
        schemaVersion: 1,
        items: [{ direction: 'in', connector: 'nl4-f', signal: 'audio-analog-speaker', count: 1 }],
      },
    });
    const activeDi = makeModel('m-di', 'Radial J48 Active DI', {
      categoryId: 'cat-mics',
      ports: {
        schemaVersion: 1,
        items: [
          {
            direction: 'out',
            connector: 'xlr-3m',
            signal: 'audio-analog-mic-line',
            count: 1,
            phantomPowerRequired: true,
          },
        ],
      },
    });

    const act1 = makeAct('a1', 'Act 1', { sortOrder: 1 });
    const act2 = makeAct('a2', 'Act 2', { sortOrder: 2 });
    const mixer = makeDevice('d-mix', 'mixer', 'FOH SQ-5', MIXER_MODEL.id);
    const amp = makeDevice('d-amp', 'mixer', 'Monitor Amp', passiveAmp.id);
    const tails = makeDevice('d-tails', 'subsnake', 'FOH CAT Tails', catTails.id, {
      upstreamDeviceId: mixer.id,
      upstreamStartChannel: 1,
    });
    const box = makeDevice('d-box', 'subsnake', 'Stage CAT Box', CATBOX_SEND_ONLY.id, {
      upstreamDeviceId: tails.id,
      upstreamStartChannel: 1,
      trunkLengthFt: 100,
    });

    const inputs: EventInputPatch[] = [
      // Act 1: 3-hop CAT Box -> CAT Tails -> Mixer + shared_house without festival_base + 3-node stand cycle
      makeInput('i1', act1.id, 1, 'Bass DI', {
        gearModelId: activeDi.id,
        phantom48v: false, // Active DI port requires 48V -> missing_phantom_48v
        entryDeviceId: box.id,
        entryChannel: 1,
        changeoverMode: 'shared_house',
        sharedStandWithPatchId: 'i2',
        cableLengthFt: 25,
      }),
      makeInput('i2', act1.id, 2, 'Vox A1', {
        gearModelId: SM58_MODEL.id,
        entryDeviceId: box.id,
        entryChannel: 2,
        sharedStandWithPatchId: 'i3',
        cableLengthFt: 25,
      }),
      makeInput('i3', act1.id, 3, 'Vox A2', {
        gearModelId: SM58_MODEL.id,
        entryDeviceId: box.id,
        entryChannel: 3,
        sharedStandWithPatchId: 'i1', // 3-node cycle i1 -> i2 -> i3 -> i1
        cableLengthFt: 25,
      }),
      // Act 2: cloned shared_house slot + 2 reusable SM58s + 1 dedicated SM58
      makeInput('i4', act2.id, 1, 'Bass DI', {
        gearModelId: activeDi.id,
        phantom48v: true,
        entryDeviceId: box.id,
        entryChannel: 1,
        changeoverMode: 'shared_house',
        cableLengthFt: 25,
      }),
      makeInput('i5', act2.id, 2, 'Headliner Vox', {
        gearModelId: SM58_MODEL.id,
        entryDeviceId: box.id,
        entryChannel: 2,
        changeoverMode: 'dedicated_prewired',
        cableLengthFt: 25,
      }),
    ];
    const outputs: EventOutputPatch[] = [
      makeOutput('o1', act1.id, 1, 'Mon 1', {
        mixerDeviceId: amp.id,
        mixerOutputLabel: 'Amp Ch 1',
        destinationModelId: passiveSpk.id,
        signalType: 'audio-analog-speaker',
        cableLengthFt: 0, // 0 ft -> no cable run required
      }),
    ];

    const models = [...ALL_MODELS, catTails, passiveAmp, passiveSpk, activeDi];
    const rollup = computeEventPatchRollup({
      event: EVENT,
      acts: [act1, act2],
      devices: [mixer, amp, tails, box],
      inputPatches: inputs,
      outputPatches: outputs,
      eventItems: [makeEventItem('ei-sm', SM58_MODEL.id, 3)], // 0 packed XLR cables!
      assignments: [],
      containerOverrides: [],
      categories: CATEGORIES,
      models,
      units: [],
      bulkStock: [makeBulk('b-xlr', XLR_25_MODEL.id, 10), makeBulk('b-cat', CAT6_100_MODEL.id, 2)],
    });

    // Only ONE Cat6 trunk run (Stage CAT Box -> CAT Tails), NOT a phantom second trunk from CAT Tails -> Mixer
    expect(rollup.cableRuns.filter((r) => r.runId.startsWith('trunk:'))).toHaveLength(1);
    // Peak XLR cable demand = 1 dedicated + max(3 in Act 1, 1 in Act 2) = 4 (NOT 5 summed across acts!)
    const xlrDemand = rollup.cableDemand.find((c) => c.modelId === XLR_25_MODEL.id)!;
    expect(xlrDemand.quantityToAdd).toBe(4);
    // shared_house without festival_base counted ONCE (not 2)
    expect(rollup.gearDemand.find((g) => g.modelId === activeDi.id)?.peakNeededQty).toBe(1);
    // Two-Tier Readiness stays isReady=false while xlr-cable runs are missing
    expect(rollup.supersededCableShortfallKinds).toContain('xlr-cable');
    const readiness = solveEventReadiness({
      event: EVENT,
      eventItems: [makeEventItem('ei-sm', SM58_MODEL.id, 3)],
      assignments: [],
      waivers: [],
      containerOverrides: [],
      models,
      units: [],
      bulkStock: [],
      supersededRequirementKinds: new Set(rollup.supersededCableRequirementKinds),
      supersededShortfalls: new Set(rollup.supersededCableShortfallKinds),
    });
    expect(readiness.isReady).toBe(false);

    const issues = validateEventPatches({
      acts: [act1, act2],
      devices: [mixer, amp, tails, box],
      inputPatches: inputs,
      outputPatches: outputs,
      models,
      rollup,
    });
    // Zero false hop_direction_mismatch on CAT Tails and zero false connector_mismatch on NL4 female-to-female!
    expect(issues.filter((i) => i.code === 'hop_direction_mismatch')).toHaveLength(0);
    expect(issues.filter((i) => i.code === 'connector_mismatch')).toHaveLength(0);
    // Active DI port 48V + 3-node stand cycle both caught
    expect(issues.some((i) => i.code === 'missing_phantom_48v' && i.patchId === 'i1')).toBe(true);
    expect(issues.filter((i) => i.code === 'invalid_shared_stand').length).toBeGreaterThanOrEqual(
      3,
    );
  });

  it('avoids permanent+flex double-counting, fails isReady on unmet trunks & estimated runs, allows multi-mixer numbered outputs, and handles TRS + dropped/replaced matrix slots', () => {
    const trsSynth = makeModel('m-synth', 'Stage Synth TRS', {
      categoryId: 'cat-mics',
      ports: {
        schemaVersion: 1,
        items: [
          { direction: 'out', connector: 'trs-6.35-f', signal: 'audio-analog-mic-line', count: 2 },
        ],
      },
    });
    const dualPortMixer = makeModel('m-dual-mix', 'Hybrid Mixer XLR+TRS', {
      categoryId: 'cat-mixers',
      specs: { ...emptyModelSpecs(), preampCount: 8, outputCount: 4 },
      ports: {
        schemaVersion: 1,
        items: [
          { direction: 'in', connector: 'xlr-3f', signal: 'audio-analog-mic-line', count: 4 },
          { direction: 'in', connector: 'trs-6.35-f', signal: 'audio-analog-mic-line', count: 4 },
          { direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 4 },
        ],
      },
    });
    const trs25 = makeModel('m-trs25', 'TRS Cable 25 ft', {
      categoryId: 'cat-cables',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          lengthFt: 25,
          lengthM: 7.62,
          signalTypes: ['audio-analog-mic-line'],
          endA: { form: 'flying', connectors: [{ connectorType: 'trs-6.35-m', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'trs-6.35-m', count: 1 }] },
        },
      },
    });
    const smallAmp = makeModel('m-small-amp', '4-Ch Monitor Amp', {
      categoryId: 'cat-mixers',
      specs: { ...emptyModelSpecs(), outputCount: 4 },
      ports: {
        schemaVersion: 1,
        items: [
          { direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 4 },
        ],
      },
    });
    const models = [...ALL_MODELS, trsSynth, dualPortMixer, trs25, smallAmp];

    // 1. Permanent (15ft) + Act1 flex (25ft) + Act2 flex (15ft + estimated run) with 1 packed 25ft XLR -> peak delta = 2 (no cross-act double count)
    const a1 = makeAct('a1', 'Act 1', { sortOrder: 1 });
    const a2 = makeAct('a2', 'Act 2', { sortOrder: 2 });
    const dMix = makeDevice('d-mix', 'mixer', 'FOH Hybrid', dualPortMixer.id);
    const dAmp = makeDevice('d-amp', 'mixer', 'Monitor Amp', smallAmp.id);
    const dDx = makeDevice('d-dx', 'stagebox', 'DX168', STAGEBOX_MODEL.id, {
      upstreamDeviceId: dMix.id,
      upstreamStartChannel: 1,
      trunkLengthFt: 100,
    });
    const inputs: EventInputPatch[] = [
      makeInput('p1', a1.id, 1, 'Dedicated Vox', {
        gearModelId: SM58_MODEL.id,
        mixerDeviceId: dMix.id,
        mixerChannel: 1,
        changeoverMode: 'dedicated_prewired',
        cableLengthFt: 15,
      }),
      makeInput('f1', a1.id, 2, 'Act 1 Lead', {
        gearModelId: SM58_MODEL.id,
        mixerDeviceId: dMix.id,
        mixerChannel: 2,
        cableLengthFt: 25,
      }),
      makeInput('f2', a2.id, 2, 'Act 2 Lead', {
        gearModelId: SM58_MODEL.id,
        mixerDeviceId: dMix.id,
        mixerChannel: 2,
        cableLengthFt: 15,
      }),
      // Multi-port mixer TRS input matches packed TRS cable (not forced to xlr-3f!)
      makeInput('t1', a1.id, 3, 'Keys TRS', {
        gearModelId: trsSynth.id,
        mixerDeviceId: dMix.id,
        mixerChannel: 5,
        cableLengthFt: 25,
      }),
      // Estimated-length input run (cableLengthFt: null)
      makeInput('e1', a2.id, 4, 'Guest Vox Est', {
        gearModelId: SM58_MODEL.id,
        mixerDeviceId: dMix.id,
        mixerChannel: 4,
        cableLengthFt: null,
      }),
    ];
    // Output 5 on 4-output Monitor Amp labeled "Amp Ch 1" must NOT false-positive mixer_output_overflow
    const outputs: EventOutputPatch[] = [
      makeOutput('o5', a1.id, 5, 'Mon 5', {
        mixerDeviceId: dAmp.id,
        mixerOutputLabel: 'Amp Ch 1',
        cableLengthFt: 0,
      }),
    ];
    const rollup = computeEventPatchRollup({
      event: EVENT,
      acts: [a1, a2],
      devices: [dMix, dAmp, dDx],
      inputPatches: inputs,
      outputPatches: outputs,
      eventItems: [makeEventItem('ei-x', XLR_25_MODEL.id, 1), makeEventItem('ei-t', trs25.id, 1)],
      assignments: [],
      containerOverrides: [],
      categories: CATEGORIES,
      models,
      units: [],
      bulkStock: [
        makeBulk('b-x', XLR_25_MODEL.id, 10),
        makeBulk('b-t', trs25.id, 4),
        makeBulk('b-c', CAT6_100_MODEL.id, 2),
      ],
    });
    // Act 2 has 3 simultaneous XLR runs (p1 + f2 + e1) vs 1 packed -> delta = 2; Act 1 has 2 vs 1 -> delta = 1; peak = 2 (no cross-act double count)
    expect(rollup.cableDemand.find((c) => c.modelId === XLR_25_MODEL.id)?.quantityToAdd).toBe(2);
    // TRS run on dual-port mixer matched the packed TRS cable cleanly
    const trsRun = rollup.cableRuns.find((r) => r.patchId === 't1')!;
    expect(trsRun.packedMatch.status).toBe('ok');
    expect(trsRun.packedMatch.matchedModelId).toBe(trs25.id);
    // Unmet trunk (shielded-cat6) causes solveEventReadiness isReady = false even when no model has a legacy shielded-cat6 requirement
    expect(rollup.supersededCableShortfallKinds).toContain('shielded-cat6');
    const readiness = solveEventReadiness({
      event: EVENT,
      eventItems: [],
      assignments: [],
      waivers: [],
      containerOverrides: [],
      models,
      units: [],
      bulkStock: [],
      supersededRequirementKinds: new Set(rollup.supersededCableRequirementKinds),
      supersededShortfalls: new Set(rollup.supersededCableShortfallKinds),
    });
    expect(readiness.isReady).toBe(false);

    const issues = validateEventPatches({
      acts: [a1, a2],
      devices: [dMix, dAmp, dDx],
      inputPatches: inputs,
      outputPatches: outputs,
      models,
      rollup,
    });
    expect(issues.filter((i) => i.code === 'mixer_output_overflow')).toHaveLength(0);
    expect(issues.filter((i) => i.code === 'connector_mismatch')).toHaveLength(0);

    // 2. Changeover matrix flags dropped channels (present in Act 1, absent in Act 2) and prefers active guest over unused_base
    const modelsById = new Map(models.map((m) => [m.id, m]));
    const matrix = buildFestivalChangeoverMatrix(
      [a1, a2],
      [dMix, dAmp],
      inputs,
      outputs,
      modelsById,
    );
    const ch3Row = matrix.inputRows.find((r) => r.slotNumber === 3)!;
    expect(ch3Row.hasAnyChange).toBe(true);
    expect(ch3Row.cellsByActId[a2.id]?.status).toBe('empty');

    const baseAct = makeAct('b0', 'Festival Base', { actKind: 'festival_base', sortOrder: 0 });
    const baseIn = makeInput('bi1', baseAct.id, 1, 'House Vox', { gearModelId: SM58_MODEL.id });
    const actWithUnusedAndGuest: EventInputPatch[] = [
      baseIn,
      makeInput('ov1', a1.id, 1, 'House Vox', { basePatchId: baseIn.id, overrideAction: 'unused' }),
      makeInput('g1', a1.id, 1, 'Guest Brass', { gearModelId: SM58_MODEL.id, sortOrder: 9 }),
    ];
    const m2 = buildFestivalChangeoverMatrix(
      [baseAct, a1],
      [],
      actWithUnusedAndGuest,
      [],
      modelsById,
    );
    const cell = m2.inputRows[0]!.cellsByActId[a1.id]!;
    expect(cell.label).toBe('Guest Brass');
    expect(cell.changes).not.toContain('Duplicate Slot');
  });

  it('handles explicit adapter cables on hybrid mixers, metric-only cable self-matching, non-legacy signal readiness shortfalls, and unpacked warehouse stock', () => {
    const hybridMixer = makeModel('m-hyb', 'Hybrid Mixer', {
      categoryId: 'cat-mixers',
      specs: { ...emptyModelSpecs(), preampCount: 8, outputCount: 4 },
      ports: {
        schemaVersion: 1,
        items: [
          { direction: 'in', connector: 'xlr-3f', signal: 'audio-analog-mic-line', count: 4 },
          { direction: 'in', connector: 'trs-6.35-f', signal: 'audio-analog-mic-line', count: 4 },
        ],
      },
    });
    const laptop = makeModel('m-lap', 'Playback Laptop 3.5mm', {
      categoryId: 'cat-mics',
      ports: {
        schemaVersion: 1,
        items: [
          { direction: 'out', connector: 'trs-3.5-f', signal: 'audio-analog-mic-line', count: 1 },
        ],
      },
    });
    const tsGuitar = makeModel('m-gtr', 'Acoustic Guitar TS', {
      categoryId: 'cat-mics',
      ports: {
        schemaVersion: 1,
        items: [
          { direction: 'out', connector: 'ts-6.35-f', signal: 'audio-analog-inst', count: 1 },
        ],
      },
    });
    const adapterCable = makeModel('m-adp', '3.5mm TRS to 1/4" TRS 10 ft', {
      categoryId: 'cat-cables',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          lengthFt: 10,
          lengthM: null,
          signalTypes: ['audio-analog-mic-line'],
          endA: { form: 'flying', connectors: [{ connectorType: 'trs-3.5-m', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'trs-6.35-m', count: 1 }] },
        },
      },
    });
    const metricXlr10m = makeModel('m-xlr10m', 'XLR Cable 10 m', {
      categoryId: 'cat-cables',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          lengthFt: null,
          lengthM: 10,
          signalTypes: ['audio-analog-mic-line'],
          endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        },
      },
    });
    const xlr50 = makeModel('m-xlr50', 'XLR Cable 50 ft', {
      categoryId: 'cat-cables',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          lengthFt: 50,
          lengthM: 15.24,
          signalTypes: ['audio-analog-mic-line'],
          endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        },
      },
    });
    const tsCable15 = makeModel('m-ts15', 'TS Instrument Cable 15 ft', {
      categoryId: 'cat-cables',
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          lengthFt: 15,
          lengthM: null,
          signalTypes: ['audio-analog-inst'],
          endA: { form: 'flying', connectors: [{ connectorType: 'ts-6.35-m', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'ts-6.35-m', count: 1 }] },
        },
      },
    });

    // Metric-only cable is classified as 'Cable', not 'Adapter'
    expect(deriveInterconnectKindLabel(metricXlr10m.specs.interconnect!)).toBe('Cable');

    const act = makeAct('a1', 'Main Set');
    const dMix = makeDevice('d-hyb', 'mixer', 'FOH Hybrid', hybridMixer.id);
    const models = [
      ...ALL_MODELS,
      hybridMixer,
      laptop,
      tsGuitar,
      adapterCable,
      metricXlr10m,
      xlr50,
      tsCable15,
    ];
    const inputs: EventInputPatch[] = [
      // 1. Explicit adapter cable into multi-port hybrid mixer selects trs-6.35-f (not xlr-3f!)
      makeInput('i-adp', act.id, 1, 'Playback', {
        gearModelId: laptop.id,
        mixerDeviceId: dMix.id,
        mixerChannel: 5,
        cableModelId: adapterCable.id,
        cableLengthFt: null,
      }),
      // 2. Metric-only explicit cable (10 m) matches itself without false too_short
      makeInput('i-met', act.id, 2, 'Metric Vox', {
        gearModelId: SM58_MODEL.id,
        mixerDeviceId: dMix.id,
        mixerChannel: 1,
        cableModelId: metricXlr10m.id,
        cableLengthFt: null,
      }),
      // 3. Unmet non-legacy signal run (audio-analog-inst TS -> hybrid trs-6.35-f via symmetric warn)
      makeInput('i-ts', act.id, 3, 'Guitar TS', {
        gearModelId: tsGuitar.id,
        mixerDeviceId: dMix.id,
        mixerChannel: 6,
        signalType: 'audio-analog-inst',
        cableLengthFt: 15,
      }),
      // 4. Three 25ft XLR runs when 2× 50ft XLR are already packed + 2× 25ft XLR remain unpacked in warehouse
      makeInput('i-x1', act.id, 4, 'Vox 1', {
        gearModelId: SM58_MODEL.id,
        mixerDeviceId: dMix.id,
        mixerChannel: 2,
        cableLengthFt: 25,
      }),
      makeInput('i-x2', act.id, 5, 'Vox 2', {
        gearModelId: SM58_MODEL.id,
        mixerDeviceId: dMix.id,
        mixerChannel: 3,
        cableLengthFt: 25,
      }),
      makeInput('i-x3', act.id, 6, 'Vox 3', {
        gearModelId: SM58_MODEL.id,
        mixerDeviceId: dMix.id,
        mixerChannel: 4,
        cableLengthFt: 25,
      }),
    ];

    const rollup = computeEventPatchRollup({
      event: EVENT,
      acts: [act],
      devices: [dMix],
      inputPatches: inputs,
      outputPatches: [],
      eventItems: [
        makeEventItem('ei-adp', adapterCable.id, 1),
        makeEventItem('ei-met', metricXlr10m.id, 1),
        makeEventItem('ei-x50', xlr50.id, 2),
      ],
      assignments: [],
      containerOverrides: [],
      categories: CATEGORIES,
      models,
      units: [],
      bulkStock: [
        makeBulk('b-x50', xlr50.id, 2), // all 2 packed -> 0 unpacked!
        makeBulk('b-x25', XLR_25_MODEL.id, 2), // 2 unpacked!
        makeBulk('b-ts', tsCable15.id, 2),
      ],
    });

    // Explicit adapter cable & metric-only 10m cable both match cleanly!
    expect(rollup.cableRuns.find((r) => r.patchId === 'i-adp')?.packedMatch.status).toBe('ok');
    expect(rollup.cableRuns.find((r) => r.patchId === 'i-met')?.packedMatch.status).toBe('ok');
    // Unmet TS run resolves warehouse TS cable via symmetric warn port selection and flags non-legacy shortfall
    const tsRun = rollup.cableRuns.find((r) => r.patchId === 'i-ts')!;
    expect(tsRun.destinationConnectorType).toBe('trs-6.35-f');
    expect(tsRun.warehouseFallback?.matchedModelId).toBe(tsCable15.id);
    expect(rollup.supersededCableShortfallKinds).toContain('audio-analog-inst');

    // Non-legacy signal shortfall causes solveEventReadiness().isReady === false
    const readiness = solveEventReadiness({
      event: EVENT,
      eventItems: [],
      assignments: [],
      waivers: [],
      containerOverrides: [],
      models,
      units: [],
      bulkStock: [],
      supersededRequirementKinds: new Set(rollup.supersededCableRequirementKinds),
      supersededShortfalls: new Set(rollup.supersededCableShortfallKinds),
    });
    expect(readiness.isReady).toBe(false);

    // Unpacked warehouse stock suggests +1× 25ft XLR (NOT already-100%-packed 50ft XLR!)
    expect(rollup.cableDemand.find((c) => c.modelId === xlr50.id)).toBeUndefined();
    expect(rollup.cableDemand.find((c) => c.modelId === XLR_25_MODEL.id)?.quantityToAdd).toBe(1);
  });
});
