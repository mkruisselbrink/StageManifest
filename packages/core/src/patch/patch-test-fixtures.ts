// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shared test builders and catalog fixtures for Event Patch List unit tests. */

import {
  emptyModelSpecs,
  emptyVersionedList,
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

/** Builds an `ItemModel` test fixture with sensible defaults. */
export function makeModel(id: string, name: string, partial: Partial<ItemModel> = {}): ItemModel {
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

/** Builds an `EventAct` test fixture. */
export function makeAct(id: string, name: string, partial: Partial<EventAct> = {}): EventAct {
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

/** Builds an `EventPatchDevice` test fixture. */
export function makeDevice(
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

/** Builds an `EventInputPatch` test fixture. */
export function makeInput(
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

/** Builds an `EventOutputPatch` test fixture. */
export function makeOutput(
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

/** Shared festival event fixture for patch tests. */
export const EVENT: StageEvent = {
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

/** Builds an `EventItem` test fixture for `EVENT`. */
export function makeEventItem(id: string, modelId: string, quantity: number): EventItem {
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

/** Builds a `BulkStock` test fixture. */
export function makeBulk(id: string, modelId: string, quantity: number): BulkStock {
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

/** Standard category set for patch tests. */
export const CATEGORIES: readonly Category[] = [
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

/** Allen & Heath SQ-5 mixer fixture. */
export const MIXER_MODEL = makeModel('m-sq5', 'Allen & Heath SQ-5', {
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

/** Allen & Heath DX168 stagebox fixture. */
export const STAGEBOX_MODEL = makeModel('m-dx168', 'Allen & Heath DX168', {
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

/** 6x2 analog stage subsnake fixture. */
export const SUBSNAKE_6X2 = makeModel('m-snake62', '6x2 Stage Subsnake', {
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

/** 4-channel send-only CAT Box fixture. */
export const CATBOX_SEND_ONLY = makeModel('m-catbox', 'CAT Box 4-Ch Send', {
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

/** Shure SM58 dynamic microphone fixture. */
export const SM58_MODEL = makeModel('m-sm58', 'Shure SM58', {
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

/** Neumann KM 184 condenser microphone fixture. */
export const CONDENSER_MODEL = makeModel('m-km184', 'Neumann KM 184', {
  specs: { ...emptyModelSpecs(), micType: 'Condenser', phantomPowerRequired: true },
  ports: {
    schemaVersion: 1,
    items: [{ direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 1 }],
  },
});

/** Royer R-121 ribbon microphone fixture. */
export const RIBBON_MODEL = makeModel('m-r121', 'Royer R-121', {
  specs: { ...emptyModelSpecs(), micType: 'Ribbon', phantomPowerRequired: false },
  ports: {
    schemaVersion: 1,
    items: [{ direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 1 }],
  },
});

/** Unbalanced TS stage keyboard fixture. */
export const TS_SYNTH_MODEL = makeModel('m-synth', 'Stage Keyboard', {
  ports: {
    schemaVersion: 1,
    items: [
      { direction: 'out', connector: 'ts-6.35-m', signal: 'audio-analog-mic-line', count: 1 },
    ],
  },
});

/** Powered stage monitor wedge fixture. */
export const WEDGE_MODEL = makeModel('m-wedge', 'Stage Monitor Wedge', {
  categoryId: 'cat-speakers',
  ports: {
    schemaVersion: 1,
    items: [{ direction: 'in', connector: 'xlr-3f', signal: 'audio-analog-mic-line', count: 1 }],
  },
});

/** Tall boom microphone stand fixture. */
export const TALL_STAND = makeModel('m-stand-tall', 'K&M 210/9 Tall Boom', {
  categoryId: 'cat-stands',
  trackingMode: 'bulk',
  specs: { ...emptyModelSpecs(), standType: 'tall_boom' },
});

/** Extra-tall stand fixture. */
export const EXTRA_TALL_STAND = makeModel('m-stand-xtall', 'Manfrotto Extra-Tall Stand', {
  categoryId: 'cat-stands',
  trackingMode: 'bulk',
  specs: { ...emptyModelSpecs(), standType: 'extra_tall' },
});

/** 25 ft XLR cable fixture. */
export const XLR_25_MODEL = makeModel('m-xlr25', 'XLR Cable 25 ft', {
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

/** 100 ft shielded Cat6 cable fixture. */
export const CAT6_100_MODEL = makeModel('m-cat6-100', 'Shielded Cat6 100 ft', {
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

/** Full catalog list of shared patch test models. */
export const ALL_MODELS = [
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
