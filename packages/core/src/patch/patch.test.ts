// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Unit tests for Event Patch List routing, Festival Base inheritance, cross-act rollup, validation, and Two-Tier Cable Readiness. */

import { describe, expect, it } from 'vitest';
import {
  buildFestivalChangeoverMatrix,
  computeEventPatchRollup,
  deriveInterconnectKindLabel,
  emptyModelSpecs,
  emptyVersionedList,
  formatPatchStandDisplay,
  formatStandTypeLabel,
  resolveEffectiveActPatches,
  resolveInputSignalChain,
  resolveOutputSignalChain,
  solveEventReadiness,
  validateEventPatches,
  type BulkStock,
  type Category,
  type EventAct,
  type EventInputPatch,
  type EventItem,
  type EventOutputPatch,
  type EventPatchDevice,
  type ItemModel,
  type StageEvent,
} from '../index.js';

function makeModel(id: string, name: string, partial: Partial<ItemModel> = {}): ItemModel {
  return {
    id,
    slug: id,
    name,
    modelNumber: null,
    manufacturerId: null,
    categoryId: 'cat-mics',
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

function makeAct(id: string, name: string, partial: Partial<EventAct> = {}): EventAct {
  return {
    id,
    eventId: 'ev-1',
    name,
    actKind: 'act',
    sortOrder: 1,
    setStartAt: null,
    setEndAt: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

function makeDevice(
  id: string,
  role: EventPatchDevice['role'],
  label: string,
  modelId: string,
  partial: Partial<EventPatchDevice> = {},
): EventPatchDevice {
  return {
    id,
    eventId: 'ev-1',
    role,
    label,
    modelId,
    assignedUnitId: null,
    upstreamDeviceId: null,
    upstreamStartChannel: null,
    upstreamReturnStartChannel: null,
    trunkLengthFt: null,
    sortOrder: 0,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

function makeInput(
  id: string,
  actId: string,
  channelNumber: number,
  sourceName: string,
  partial: Partial<EventInputPatch> = {},
): EventInputPatch {
  return {
    id,
    eventId: 'ev-1',
    actId,
    channelNumber,
    sourceName,
    gearModelId: null,
    gearOwner: 'ours',
    phantom48v: false,
    standType: 'tall_boom',
    standNote: '',
    sharedStandWithPatchId: null,
    standOwner: 'ours',
    entryDeviceId: null,
    entryChannel: null,
    routingHops: emptyVersionedList(),
    mixerDeviceId: null,
    mixerChannel: null,
    signalType: 'audio-analog-mic-line',
    cableModelId: null,
    cableLengthFt: 25,
    changeoverMode: 'reusable',
    basePatchId: null,
    overrideAction: null,
    notes: '',
    sortOrder: channelNumber,
    ...partial,
  };
}

function makeOutput(
  id: string,
  actId: string,
  outputNumber: number,
  busName: string,
  partial: Partial<EventOutputPatch> = {},
): EventOutputPatch {
  return {
    id,
    eventId: 'ev-1',
    actId,
    outputNumber,
    busName,
    mixerDeviceId: null,
    mixerOutputLabel: `Out ${outputNumber}`,
    routingHops: emptyVersionedList(),
    returnDeviceId: null,
    returnChannel: null,
    destinationLabel: '',
    destinationModelId: null,
    destinationOwner: 'ours',
    signalType: 'audio-analog-mic-line',
    cableModelId: null,
    cableLengthFt: 25,
    changeoverMode: 'reusable',
    basePatchId: null,
    overrideAction: null,
    notes: '',
    sortOrder: outputNumber,
    ...partial,
  };
}

const EVENT: StageEvent = {
  id: 'ev-1',
  name: 'Summer Festival',
  eventKind: 'gig',
  venue: 'Civic Park',
  address: '',
  client: '',
  contactName: '',
  contactPhone: '',
  startAt: '2026-07-01T18:00:00.000Z',
  endAt: '2026-07-01T23:00:00.000Z',
  loadOutAt: '2026-07-01T14:00:00.000Z',
  returnAt: '2026-07-02T10:00:00.000Z',
  status: 'planned',
  packingSnapshotAt: null,
  notes: '',
  crewNotes: '',
  createdAt: '2026-06-01T00:00:00.000Z',
  updatedAt: '2026-06-01T00:00:00.000Z',
};

function makeEventItem(id: string, modelId: string, quantity: number): EventItem {
  return {
    id,
    eventId: EVENT.id,
    modelId,
    quantity,
    packedQuantity: 0,
    returnedQuantity: 0,
    packContainerUnitId: null,
    source: 'manual',
    parentEventItemId: null,
    sourceBulkStockId: null,
    notes: '',
    createdAt: '2026-06-01T00:00:00.000Z',
  };
}

function makeBulk(id: string, modelId: string, quantity: number): BulkStock {
  return {
    id,
    modelId,
    locationId: null,
    containerUnitId: null,
    quantity,
    notes: '',
    updatedAt: '2026-06-01T00:00:00.000Z',
  };
}

const CATEGORIES: readonly Category[] = [
  {
    id: 'cat-mics',
    slug: 'microphones',
    name: 'Microphones',
    specSchemaKey: 'microphone',
    defaultTrackingMode: 'serialized',
    defaultPorts: emptyVersionedList(),
    sortOrder: 0,
  },
  {
    id: 'cat-mixers',
    slug: 'mixers',
    name: 'Mixers',
    specSchemaKey: 'mixer_interface',
    defaultTrackingMode: 'serialized',
    defaultPorts: emptyVersionedList(),
    sortOrder: 1,
  },
  {
    id: 'cat-stands',
    slug: 'stands',
    name: 'Stands',
    specSchemaKey: 'stand',
    defaultTrackingMode: 'bulk',
    defaultPorts: emptyVersionedList(),
    sortOrder: 2,
  },
  {
    id: 'cat-cables',
    slug: 'cables',
    name: 'Cables',
    specSchemaKey: 'cable',
    defaultTrackingMode: 'bulk',
    defaultPorts: emptyVersionedList(),
    sortOrder: 3,
  },
  {
    id: 'cat-speakers',
    slug: 'speakers',
    name: 'Speakers',
    specSchemaKey: 'speaker',
    defaultTrackingMode: 'serialized',
    defaultPorts: emptyVersionedList(),
    sortOrder: 4,
  },
];

const MIXER_MODEL = makeModel('m-sq5', 'Allen & Heath SQ-5', {
  categoryId: 'cat-mixers',
  specs: { ...emptyModelSpecs(), preampCount: 16, outputCount: 12 },
  ports: {
    schemaVersion: 1,
    items: [
      { direction: 'in', connector: 'xlr-3f', signal: 'audio-analog-mic-line', count: 16 },
      { direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 12 },
      {
        direction: 'bidirectional',
        connector: 'ethercon-f',
        signal: 'audio-digital-slink',
        count: 1,
      },
    ],
  },
});

const STAGEBOX_MODEL = makeModel('m-dx168', 'Allen & Heath DX168', {
  categoryId: 'cat-mixers',
  specs: { ...emptyModelSpecs(), preampCount: 16, outputCount: 8 },
  ports: {
    schemaVersion: 1,
    items: [
      { direction: 'in', connector: 'xlr-3f', signal: 'audio-analog-mic-line', count: 16 },
      { direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 8 },
      {
        direction: 'bidirectional',
        connector: 'ethercon-f',
        signal: 'audio-digital-slink',
        count: 1,
      },
    ],
  },
});

const SUBSNAKE_6X2 = makeModel('m-snake62', '6x2 Stage Subsnake', {
  categoryId: 'cat-cables',
  specs: {
    ...emptyModelSpecs(),
    interconnect: {
      lengthFt: 50,
      lengthM: null,
      signalTypes: ['audio-analog-mic-line'],
      endA: {
        form: 'chassis',
        connectors: [
          { connectorType: 'xlr-3f', count: 6 },
          { connectorType: 'xlr-3m', count: 2 },
        ],
      },
      endB: {
        form: 'flying',
        connectors: [
          { connectorType: 'xlr-3m', count: 6 },
          { connectorType: 'xlr-3f', count: 2 },
        ],
      },
    },
  },
});

const CATBOX_SEND_ONLY = makeModel('m-catbox', 'CAT Box 4-Ch Send', {
  categoryId: 'cat-cables',
  specs: {
    ...emptyModelSpecs(),
    interconnect: {
      lengthFt: 0,
      lengthM: null,
      signalTypes: ['audio-analog-cat', 'audio-analog-mic-line'],
      endA: {
        form: 'chassis',
        connectors: [{ connectorType: 'xlr-3f', count: 4 }],
      },
      endB: {
        form: 'chassis',
        connectors: [{ connectorType: 'ethercon-f', count: 1 }],
      },
    },
  },
});

const SM58_MODEL = makeModel('m-sm58', 'Shure SM58', {
  specs: { ...emptyModelSpecs(), micType: 'Dynamic', phantomPowerRequired: false },
  ports: {
    schemaVersion: 1,
    items: [{ direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 1 }],
  },
  requirements: {
    schemaVersion: 1,
    items: [{ kind: 'xlr-cable', quantity: 1 }],
  },
});

const CONDENSER_MODEL = makeModel('m-km184', 'Neumann KM 184', {
  specs: { ...emptyModelSpecs(), micType: 'Condenser', phantomPowerRequired: true },
  ports: {
    schemaVersion: 1,
    items: [{ direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 1 }],
  },
});

const RIBBON_MODEL = makeModel('m-r121', 'Royer R-121', {
  specs: { ...emptyModelSpecs(), micType: 'Ribbon', phantomPowerRequired: false },
  ports: {
    schemaVersion: 1,
    items: [{ direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 1 }],
  },
});

const TS_SYNTH_MODEL = makeModel('m-synth', 'Stage Keyboard', {
  ports: {
    schemaVersion: 1,
    items: [
      { direction: 'out', connector: 'ts-6.35-m', signal: 'audio-analog-mic-line', count: 1 },
    ],
  },
});

const WEDGE_MODEL = makeModel('m-wedge', 'Stage Monitor Wedge', {
  categoryId: 'cat-speakers',
  ports: {
    schemaVersion: 1,
    items: [{ direction: 'in', connector: 'xlr-3f', signal: 'audio-analog-mic-line', count: 1 }],
  },
});

const TALL_STAND = makeModel('m-stand-tall', 'K&M 210/9 Tall Boom', {
  categoryId: 'cat-stands',
  trackingMode: 'bulk',
  specs: { ...emptyModelSpecs(), standType: 'tall_boom' },
});

const EXTRA_TALL_STAND = makeModel('m-stand-xtall', 'Manfrotto Extra-Tall Stand', {
  categoryId: 'cat-stands',
  trackingMode: 'bulk',
  specs: { ...emptyModelSpecs(), standType: 'extra_tall' },
});

const XLR_25_MODEL = makeModel('m-xlr25', 'XLR Cable 25 ft', {
  categoryId: 'cat-cables',
  trackingMode: 'bulk',
  specs: {
    ...emptyModelSpecs(),
    interconnect: {
      lengthFt: 25,
      lengthM: null,
      signalTypes: ['audio-analog-mic-line'],
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
    },
  },
});

const CAT6_100_MODEL = makeModel('m-cat6-100', 'Shielded Cat6 100 ft', {
  categoryId: 'cat-cables',
  trackingMode: 'bulk',
  specs: {
    ...emptyModelSpecs(),
    interconnect: {
      lengthFt: 100,
      lengthM: null,
      signalTypes: ['audio-analog-cat', 'audio-digital-slink', 'network-ethernet'],
      endA: { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
    },
  },
});

const ALL_MODELS = [
  MIXER_MODEL,
  STAGEBOX_MODEL,
  SUBSNAKE_6X2,
  CATBOX_SEND_ONLY,
  SM58_MODEL,
  CONDENSER_MODEL,
  RIBBON_MODEL,
  TS_SYNTH_MODEL,
  WEDGE_MODEL,
  TALL_STAND,
  EXTRA_TALL_STAND,
  XLR_25_MODEL,
  CAT6_100_MODEL,
];

describe('Event Patch List routing & multi-hop resolution', () => {
  it('resolves multi-hop Subsnake -> Stagebox -> Mixer chains and explicit routingHops overrides', () => {
    const mixer = makeDevice('dev-mix', 'mixer', 'FOH SQ-5', MIXER_MODEL.id);
    const stagebox = makeDevice('dev-dx', 'stagebox', 'DX168', STAGEBOX_MODEL.id, {
      upstreamDeviceId: mixer.id,
      upstreamStartChannel: 1,
      trunkLengthFt: 100,
    });
    const snake = makeDevice('dev-snk', 'subsnake', 'SL Drum Snake', SUBSNAKE_6X2.id, {
      upstreamDeviceId: stagebox.id,
      upstreamStartChannel: 5,
      upstreamReturnStartChannel: 3,
    });
    const devicesById = new Map([mixer, stagebox, snake].map((d) => [d.id, d]));

    const autoInput = makeInput('in-1', 'act-1', 1, 'Kick', {
      entryDeviceId: snake.id,
      entryChannel: 2,
    });
    const autoChain = resolveInputSignalChain(autoInput, devicesById);
    expect(autoChain.hasCycle).toBe(false);
    expect(autoChain.mixerDeviceId).toBe(mixer.id);
    expect(autoChain.mixerChannel).toBe(6);
    expect(autoChain.hops.map((h) => `${h.deviceLabel}:${h.channel}`)).toEqual([
      'SL Drum Snake:2',
      'DX168:6',
      'FOH SQ-5:6',
    ]);
    expect(autoChain.summary).toBe(
      'SL Drum Snake Ch\u00A02 → DX168 Ch\u00A06 → FOH SQ-5 Ch\u00A06',
    );

    const overrideInput = makeInput('in-2', 'act-1', 2, 'Snare', {
      entryDeviceId: snake.id,
      entryChannel: 4,
      routingHops: {
        schemaVersion: 1,
        items: [
          { deviceId: snake.id, channel: 4 },
          { deviceId: stagebox.id, channel: 12 },
          { deviceId: mixer.id, channel: 12 },
        ],
      },
    });
    const ovChain = resolveInputSignalChain(overrideInput, devicesById);
    expect(ovChain.mixerChannel).toBe(12);
    expect(ovChain.hops[1]?.channel).toBe(12);

    const outPatch = makeOutput('out-1', 'act-1', 1, 'Wedge SL', {
      mixerDeviceId: mixer.id,
      mixerOutputLabel: 'Aux 1',
      returnDeviceId: snake.id,
      returnChannel: 2,
    });
    const outChain = resolveOutputSignalChain(outPatch, devicesById);
    expect(outChain.hops.map((h) => h.deviceId)).toEqual([mixer.id, stagebox.id, snake.id]);
    expect(outChain.hops[1]?.channel).toBe(4); // returnStartChannel 3 + (2 - 1) = 4
  });

  it('detects cyclic upstream links safely without looping infinitely', () => {
    const devA = makeDevice('a', 'subsnake', 'Box A', CATBOX_SEND_ONLY.id, {
      upstreamDeviceId: 'b',
      upstreamStartChannel: 1,
    });
    const devB = makeDevice('b', 'stagebox', 'Box B', STAGEBOX_MODEL.id, {
      upstreamDeviceId: 'a',
      upstreamStartChannel: 1,
    });
    const devicesById = new Map([devA, devB].map((d) => [d.id, d]));
    const chain = resolveInputSignalChain(
      makeInput('in-c', 'act-1', 1, 'Cycle', { entryDeviceId: 'a', entryChannel: 1 }),
      devicesById,
    );
    expect(chain.hasCycle).toBe(true);
  });
});

describe('Festival Base inheritance, stand display & Changeover Matrix', () => {
  it('propagates festival_base rows, applies replace/unused overrides, resolves shared stands, and builds matrix', () => {
    const base = makeAct('act-base', 'Festival House Base', {
      actKind: 'festival_base',
      sortOrder: 0,
    });
    const act1 = makeAct('act-1', 'Act 1: Opener', { sortOrder: 1 });
    const act2 = makeAct('act-2', 'Act 2: Headliner', { sortOrder: 2 });

    const baseIn1 = makeInput('in-b1', base.id, 1, 'Main L', {
      gearModelId: CONDENSER_MODEL.id,
      phantom48v: true,
      standType: 'extra_tall',
      standNote: 'K&M Stereo Bar',
      changeoverMode: 'shared_house',
    });
    const baseIn2 = makeInput('in-b2', base.id, 2, 'Main R', {
      gearModelId: CONDENSER_MODEL.id,
      phantom48v: true,
      standType: 'extra_tall',
      sharedStandWithPatchId: baseIn1.id,
      changeoverMode: 'shared_house',
    });
    const baseIn3 = makeInput('in-b3', base.id, 3, 'Lead Vox', {
      gearModelId: SM58_MODEL.id,
      standType: 'tall_boom',
      changeoverMode: 'reusable',
    });

    const act1Unused3 = makeInput('in-a1-u3', act1.id, 3, 'Lead Vox', {
      basePatchId: baseIn3.id,
      overrideAction: 'unused',
    });
    const act2Override3 = makeInput('in-a2-r3', act2.id, 3, 'Lead Vox (Condenser)', {
      basePatchId: baseIn3.id,
      overrideAction: 'replace',
      gearModelId: CONDENSER_MODEL.id,
      phantom48v: true,
      standType: 'tall_boom',
    });
    const act2Guest4 = makeInput('in-a2-g4', act2.id, 4, 'Guest Violin', {
      gearModelId: SM58_MODEL.id,
      standType: 'custom',
      standNote: 'Clip mount',
    });

    const resolved = resolveEffectiveActPatches(
      [act2, act1, base],
      [],
      [baseIn1, baseIn2, baseIn3, act1Unused3, act2Override3, act2Guest4],
      [],
    );
    expect(resolved.map((r) => r.act.id)).toEqual([base.id, act1.id, act2.id]);
    const rAct1 = resolved[1]!;
    expect(rAct1.inputs.find((i) => i.patch.channelNumber === 1)?.origin).toBe('inherited_base');
    expect(rAct1.inputs.find((i) => i.patch.channelNumber === 3)?.origin).toBe('unused_base');
    expect(rAct1.inputs.find((i) => i.patch.channelNumber === 3)?.isActive).toBe(false);

    expect(formatStandTypeLabel('extra_tall')).toBe('Extra-Tall / Light Stand');
    expect(formatPatchStandDisplay(baseIn1, rAct1.inputs)).toBe(
      'Extra-Tall / Light Stand · K&M Stereo Bar',
    );
    expect(formatPatchStandDisplay(baseIn2, rAct1.inputs)).toBe(
      '↳\u00a0Shared\u00a0w/ Ch 1 (Main L)',
    );

    const modelsById = new Map(ALL_MODELS.map((m) => [m.id, m]));
    const matrix = buildFestivalChangeoverMatrix(
      [base, act1, act2],
      [],
      [baseIn1, baseIn2, baseIn3, act1Unused3, act2Override3, act2Guest4],
      [],
      modelsById,
    );
    const ch3 = matrix.inputRows.find((r) => r.slotNumber === 3)!;
    expect(ch3.hasAnyChange).toBe(true);
    expect(ch3.cellsByActId[act1.id]?.status).toBe('unused');
    expect(ch3.cellsByActId[act2.id]?.status).toBe('changed');
    expect(ch3.cellsByActId[act2.id]?.changes).toContain('+48V ON');
    const ch4 = matrix.inputRows.find((r) => r.slotNumber === 4)!;
    expect(ch4.cellsByActId[act2.id]?.status).toBe('added');
  });
});

describe('Cross-act peak rollup, shared stands, validation & Two-Tier Cable Readiness', () => {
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
