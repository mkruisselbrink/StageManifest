// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { emptyModelSpecs, emptyVersionedList } from '../specs/types.js';
import type { BulkStock, ItemModel } from '../types/catalog.js';
import { EMBED_DOMAIN_GROUPS, type EmbeddedSummaryInput } from '../types/embedded-docs.js';
import type { EventItem, StageEvent } from '../types/events.js';
import { solveEventReadiness } from './solver.js';

function makeModel(id: string, name: string, partial: Partial<ItemModel> = {}): ItemModel {
  return {
    id,
    slug: id,
    name,
    modelNumber: null,
    manufacturerId: null,
    categoryId: 'cat-1',
    trackingMode: 'bulk',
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

function makeEventItem(id: string, modelId: string, quantity: number): EventItem {
  return {
    id,
    eventId: 'ev-1',
    modelId,
    quantity,
    packedQuantity: 0,
    returnedQuantity: 0,
    packContainerUnitId: null,
    source: 'manual',
    parentEventItemId: null,
    sourceBulkStockId: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

const BASE_EVENT: StageEvent = {
  id: 'ev-1',
  name: 'Festival',
  eventKind: 'gig',
  venue: 'Park',
  address: '',
  client: '',
  contactName: '',
  contactPhone: '',
  startAt: '2026-06-10T10:00:00.000Z',
  endAt: '2026-06-10T22:00:00.000Z',
  loadOutAt: null,
  returnAt: null,
  status: 'planned',
  packingSnapshotAt: null,
  notes: '',
  crewNotes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('solveEventReadiness with embeddedSummaries aggregation', () => {
  it('sums linkedModelDemands within same appKind and takes max() across appKinds sharing domainGroup', () => {
    const paTop = makeModel('m-pa', 'Point Source Top');
    const diBox = makeModel('m-di', 'Active DI');

    const summaries: EmbeddedSummaryInput[] = [
      {
        schemaVersion: 1,
        docId: 'doc-sp-1',
        docLabel: 'Main Stage',
        appKind: 'stageplot',
        generatorVersion: 1,
        title: 'Main Stage',
        linkedModelDemands: [
          {
            modelId: 'm-pa',
            modelName: 'Point Source Top',
            quantity: 2,
            domainGroup: 'pa_speakers',
          },
          { modelId: 'm-di', modelName: 'Active DI', quantity: 3 },
        ],
        cableRunDemands: [],
        capabilityDemands: [],
        preflight: { errorCount: 0, warningCount: 0, highlights: [] },
        unlinkedAdvisories: [],
      },
      {
        schemaVersion: 1,
        docId: 'doc-sp-2',
        docLabel: 'Side Stage',
        appKind: 'stageplot',
        generatorVersion: 1,
        title: 'Side Stage',
        linkedModelDemands: [
          {
            modelId: 'm-pa',
            modelName: 'Point Source Top',
            quantity: 2,
            domainGroup: 'pa_speakers',
          },
          { modelId: 'm-di', modelName: 'Active DI', quantity: 1 },
        ],
        cableRunDemands: [],
        capabilityDemands: [],
        preflight: { errorCount: 0, warningCount: 0, highlights: [] },
        unlinkedAdvisories: [],
      },
      {
        schemaVersion: 1,
        docId: 'doc-wss-1',
        docLabel: 'PA Sim',
        appKind: 'speakersim',
        generatorVersion: 1,
        title: 'PA Sim',
        linkedModelDemands: [
          {
            modelId: 'm-pa',
            modelName: 'Point Source Top',
            quantity: 6,
            domainGroup: 'pa_speakers',
          },
        ],
        cableRunDemands: [],
        capabilityDemands: [],
        preflight: { errorCount: 0, warningCount: 0, highlights: [] },
        unlinkedAdvisories: [],
      },
    ];

    // StagePlot total for m-pa = 2 + 2 = 4; SpeakerSim = 6; max(4, 6) = 6.
    // Pack only 5 tops and 4 DIs -> PA shortfall = 1, DI shortfall = 0.
    const report = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [makeEventItem('ei-1', 'm-pa', 5), makeEventItem('ei-2', 'm-di', 4)],
      assignments: [],
      containerOverrides: [],
      waivers: [],
      models: [paTop, diBox],
      units: [],
      bulkStock: [],
      embeddedSummaries: summaries,
    });

    expect(report.isReady).toBe(false);
    const paDemand = report.embeddedModelDemands?.find((d) => d.modelId === 'm-pa');
    expect(paDemand).toEqual({
      modelId: 'm-pa',
      modelName: 'Point Source Top',
      requiredQuantity: 6,
      packedQuantity: 5,
      shortfall: 1,
      domainGroup: 'pa_speakers',
      appKinds: ['speakersim', 'stageplot'],
    });
    const diDemand = report.embeddedModelDemands?.find((d) => d.modelId === 'm-di');
    expect(diDemand).toEqual({
      modelId: 'm-di',
      modelName: 'Active DI',
      requiredQuantity: 4,
      packedQuantity: 4,
      shortfall: 0,
      appKinds: ['stageplot'],
    });
  });

  it('expands quantity > 1 cableRunDemands, runs length-aware matching, and supersedes generic cable kinds', () => {
    const mic = makeModel('m-mic', 'Vocal Mic', {
      requirements: {
        schemaVersion: 1,
        items: [{ kind: 'xlr-cable', quantity: 1 }],
      },
    });
    const xlr25 = makeModel('m-xlr25', '25ft XLR', {
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          signalTypes: ['audio-analog-mic-line'],
          lengthFt: 25,
          lengthM: null,
          endA: {
            form: 'flying',
            connectors: [{ connectorType: 'xlr-3m', count: 1 }],
          },
          endB: {
            form: 'flying',
            connectors: [{ connectorType: 'xlr-3f', count: 1 }],
          },
        },
      },
      provides: {
        schemaVersion: 1,
        items: [{ kind: 'xlr-cable', capacity: 1 }],
      },
    });

    const summary: EmbeddedSummaryInput = {
      schemaVersion: 1,
      docId: 'doc-1',
      docLabel: 'Main Stage',
      appKind: 'stageplot',
      generatorVersion: 1,
      title: 'Main Stage',
      linkedModelDemands: [{ modelId: 'm-mic', modelName: 'Vocal Mic', quantity: 2 }],
      cableRunDemands: [
        {
          id: 'run-voc',
          label: 'Vocal XLR',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 20,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
          readinessKind: 'xlr-cable',
          quantity: 3,
        },
      ],
      capabilityDemands: [{ kind: 'xlr-cable', quantity: 3, supersedesGenericKind: true }],
      preflight: { errorCount: 0, warningCount: 0, highlights: [] },
      unlinkedAdvisories: [],
    };

    // Only 2 XLR cables packed for 3 expanded runs -> 3rd run is missing, generic xlr-cable superseded.
    const shortReport = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [makeEventItem('ei-mic', 'm-mic', 2), makeEventItem('ei-xlr', 'm-xlr25', 2)],
      assignments: [],
      containerOverrides: [],
      waivers: [],
      models: [mic, xlr25],
      units: [],
      bulkStock: [],
      embeddedSummaries: [summary],
    });

    expect(shortReport.isReady).toBe(false);
    expect(shortReport.supersededKinds).toContain('xlr-cable');
    expect(shortReport.items.find((i) => i.kind === 'xlr-cable')).toBeUndefined();
    expect(shortReport.embeddedCableRuns).toHaveLength(3);
    expect(shortReport.embeddedCableRuns?.map((r) => r.runId)).toEqual([
      'doc-1:run-voc#0',
      'doc-1:run-voc#1',
      'doc-1:run-voc#2',
    ]);
    expect(shortReport.embeddedCableRuns?.filter((r) => r.status === 'ok')).toHaveLength(2);
    expect(shortReport.embeddedCableRuns?.filter((r) => r.status === 'missing')).toHaveLength(1);

    // Pack 3 XLR cables -> all 3 expanded runs match and event isReady === true
    const readyReport = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [makeEventItem('ei-mic', 'm-mic', 2), makeEventItem('ei-xlr', 'm-xlr25', 3)],
      assignments: [],
      containerOverrides: [],
      waivers: [],
      models: [mic, xlr25],
      units: [],
      bulkStock: [],
      embeddedSummaries: [summary],
    });
    expect(readyReport.isReady).toBe(true);
    expect(readyReport.embeddedCableRuns?.every((r) => r.status === 'ok')).toBe(true);
  });

  it('aggregates capabilityDemands with waivers, surfaces unknown kinds & unlinked/preflight advisories', () => {
    const stand = makeModel('m-stand', 'Boom Stand', {
      provides: { schemaVersion: 1, items: [{ kind: 'mic-stand', capacity: 1 }] },
    });
    const stock: BulkStock[] = [
      {
        id: 'bs-1',
        modelId: 'm-stand',
        locationId: null,
        containerUnitId: null,
        quantity: 6,
        notes: '',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const summary: EmbeddedSummaryInput = {
      schemaVersion: 1,
      docId: 'doc-1',
      docLabel: 'Stage A',
      appKind: 'stageplot',
      generatorVersion: 1,
      title: 'Stage A',
      linkedModelDemands: [],
      cableRunDemands: [],
      capabilityDemands: [
        { kind: 'mic-stand', quantity: 4 },
        { kind: 'future-dante-fiber-snake', quantity: 2, label: 'Future Fiber Snake' },
      ],
      preflight: {
        errorCount: 1,
        warningCount: 2,
        infoCount: 1,
        highlights: [
          {
            severity: 'error',
            code: 'AC_OVERLOAD',
            title: 'Circuit 1 > 80%',
            actName: 'Headliner',
          },
        ],
      },
      unlinkedAdvisories: [
        {
          label: 'Guest Guitar Amp',
          entityKind: 'item',
          actName: 'Opener',
          reason: 'Not linked to catalog model',
        },
      ],
    };

    // Pack 2 mic stands + waive 2 mic stands -> net shortfall = 0, unknown kind surfaced in advisories
    const report = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [makeEventItem('ei-stand', 'm-stand', 2)],
      assignments: [],
      containerOverrides: [],
      waivers: [
        {
          id: 'w-1',
          eventId: 'ev-1',
          requirementKind: 'mic-stand',
          waivedQuantity: 2,
          reason: 'Venue provides 2 stands',
        },
      ],
      models: [stand],
      units: [],
      bulkStock: stock,
      embeddedSummaries: [summary],
    });

    expect(report.isReady).toBe(true);
    const standItem = report.items.find((i) => i.kind === 'mic-stand');
    expect(standItem?.rawNeeded).toBe(4);
    expect(standItem?.waived).toBe(2);
    expect(standItem?.covered).toBe(2);
    expect(standItem?.shortfall).toBe(0);

    expect(report.embeddedPreflight).toEqual({
      documentCount: 1,
      errorCount: 1,
      warningCount: 2,
      infoCount: 1,
      highlights: [
        {
          docId: 'doc-1',
          docLabel: 'Stage A',
          appKind: 'stageplot',
          severity: 'error',
          code: 'AC_OVERLOAD',
          title: 'Circuit 1 > 80%',
          actName: 'Headliner',
        },
      ],
    });

    expect(report.embeddedAdvisories).toEqual([
      {
        docId: 'doc-1',
        docLabel: 'Stage A',
        appKind: 'stageplot',
        kind: 'unknown_capability',
        code: 'unknown_capability_kind',
        label: 'Future Fiber Snake',
        quantity: 2,
        reason: 'Unrecognized capability kind "future-dante-fiber-snake"',
      },
      {
        docId: 'doc-1',
        docLabel: 'Stage A',
        appKind: 'stageplot',
        kind: 'unlinked_gear',
        code: 'unlinked_gear',
        label: 'Guest Guitar Amp',
        entityKind: 'item',
        actName: 'Opener',
        reason: 'Not linked to catalog model',
      },
    ]);
  });

  it('flags too_short cable runs as not ready and matches compatible wireless family channels', () => {
    const xlr15 = makeModel('m-xlr15', '15ft XLR', {
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          signalTypes: ['audio-analog-mic-line'],
          lengthFt: 15,
          lengthM: null,
          endA: {
            form: 'flying',
            connectors: [{ connectorType: 'xlr-3m', count: 1 }],
          },
          endB: {
            form: 'flying',
            connectors: [{ connectorType: 'xlr-3f', count: 1 }],
          },
        },
      },
    });
    const rx = makeModel('m-ewdx', 'EW-DX EM 2', {
      specs: {
        ...emptyModelSpecs(),
        wirelessType: 'mic-rx',
        systemFamily: 'Sennheiser EW-DX',
        band: 'Q1-6',
        rfChannelCount: 2,
      },
    });

    const summary: EmbeddedSummaryInput = {
      schemaVersion: 1,
      docId: 'doc-1',
      docLabel: 'Main Stage',
      appKind: 'stageplot',
      generatorVersion: 1,
      title: 'Main Stage',
      linkedModelDemands: [],
      cableRunDemands: [
        {
          id: 'long-run',
          label: 'Long XLR',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 40,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
          readinessKind: 'xlr-cable',
        },
      ],
      capabilityDemands: [{ kind: 'wireless-mic-rx:sennheiser-ew-d:Q1-6', quantity: 2 }],
      preflight: { errorCount: 0, warningCount: 0, highlights: [] },
      unlinkedAdvisories: [],
    };

    const report = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [makeEventItem('ei-xlr', 'm-xlr15', 1), makeEventItem('ei-rx', 'm-ewdx', 1)],
      assignments: [],
      containerOverrides: [],
      waivers: [],
      models: [xlr15, rx],
      units: [],
      bulkStock: [],
      wirelessFamilies: [
        {
          id: 'sennheiser-ew-d',
          label: 'Sennheiser EW-D',
          compatibleWith: ['sennheiser-ew-dx'],
          notes: '',
          sortOrder: 1,
          isBuiltin: true,
        },
        {
          id: 'sennheiser-ew-dx',
          label: 'Sennheiser EW-DX',
          compatibleWith: ['sennheiser-ew-d'],
          notes: '',
          sortOrder: 2,
          isBuiltin: true,
        },
      ],
      embeddedSummaries: [summary],
    });

    expect(report.isReady).toBe(false);
    expect(report.embeddedCableRuns?.[0]?.status).toBe('too_short');
    expect(report.embeddedCableRuns?.[0]?.longestAvailableFt).toBe(15);
    const rfItem = report.items.find((i) => i.kind.startsWith('wireless-mic-rx:'));
    expect(rfItem?.covered).toBe(2);
    expect(rfItem?.shortfall).toBe(0);
  });

  it('retains non-cable superseded capabilityDemands (mic-stand, cat-box-send) while superseding generic model requirements and deduplicating cableRunDemands', () => {
    const mic = makeModel('m-mic', 'Vocal Mic', {
      requirements: {
        schemaVersion: 1,
        items: [
          { kind: 'mic-stand', quantity: 1 },
          { kind: 'xlr-cable', quantity: 1 },
        ],
      },
    });
    const xlr25 = makeModel('m-xlr25', '25ft XLR', {
      specs: {
        ...emptyModelSpecs(),
        interconnect: {
          signalTypes: ['audio-analog-mic-line'],
          lengthFt: 25,
          lengthM: null,
          endA: {
            form: 'flying',
            connectors: [{ connectorType: 'xlr-3m', count: 1 }],
          },
          endB: {
            form: 'flying',
            connectors: [{ connectorType: 'xlr-3f', count: 1 }],
          },
        },
      },
      provides: {
        schemaVersion: 1,
        items: [{ kind: 'xlr-cable', capacity: 1 }],
      },
    });
    const stand = makeModel('m-stand', 'Tall Boom Stand', {
      provides: {
        schemaVersion: 1,
        items: [{ kind: 'mic-stand', capacity: 1 }],
      },
    });

    const summary: EmbeddedSummaryInput = {
      schemaVersion: 1,
      docId: 'doc-1',
      docLabel: 'Main Stage',
      appKind: 'stageplot',
      generatorVersion: 1,
      title: 'Main Stage',
      linkedModelDemands: [{ modelId: 'm-mic', modelName: 'Vocal Mic', quantity: 2 }],
      cableRunDemands: [
        {
          id: 'run-voc',
          label: 'Vocal XLR',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 20,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
          readinessKind: 'xlr-cable',
          quantity: 2,
        },
      ],
      capabilityDemands: [
        { kind: 'mic-stand', quantity: 4, supersedesGenericKind: true },
        { kind: 'cat-box-send', quantity: 1, supersedesGenericKind: true },
        { kind: 'xlr-cable', quantity: 2, supersedesGenericKind: true },
      ],
      preflight: { errorCount: 0, warningCount: 0, highlights: [] },
      unlinkedAdvisories: [],
    };

    const report = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [
        makeEventItem('ei-mic', 'm-mic', 2),
        makeEventItem('ei-xlr', 'm-xlr25', 2),
        makeEventItem('ei-stand', 'm-stand', 2),
      ],
      assignments: [],
      containerOverrides: [],
      waivers: [],
      models: [mic, xlr25, stand],
      units: [],
      bulkStock: [],
      embeddedSummaries: [summary],
    });

    // mic-stand: model requirement (2) is superseded by stage plot's authoritative 4 (NOT 2+4=6, NOT dropped to 0); 2 packed -> short 2
    const standItem = report.items.find((i) => i.kind === 'mic-stand');
    expect(standItem).toBeDefined();
    expect(standItem?.rawNeeded).toBe(4);
    expect(standItem?.covered).toBe(2);
    expect(standItem?.shortfall).toBe(2);

    // cat-box-send: retained as shortfall 1 (not dropped)
    const catBoxItem = report.items.find((i) => i.kind === 'cat-box-send');
    expect(catBoxItem).toBeDefined();
    expect(catBoxItem?.rawNeeded).toBe(1);
    expect(catBoxItem?.shortfall).toBe(1);

    // xlr-cable: present in cableRunDemands -> NOT double-counted in items; model requirement superseded cleanly
    expect(report.items.find((i) => i.kind === 'xlr-cable')).toBeUndefined();
    expect(report.supersededKinds).toEqual(['mic-stand', 'xlr-cable']);
    expect(report.embeddedCableRuns).toHaveLength(2);
    expect(report.embeddedCableRuns?.every((r) => r.status === 'ok')).toBe(true);
    expect(report.isReady).toBe(false);
  });

  it('reconciles both PA_SPEAKERS and SUBWOOFERS via max() across stageplot and speakersim while summing stage monitors and pa_amp_rack independently', () => {
    const paTop = makeModel('m-pa', 'Line Array Top');
    const paSub = makeModel('m-sub', 'Dual 18 Sub');
    const wedge = makeModel('m-wedge', 'Stage Monitor Wedge');
    const ampRack = makeModel('m-amp', 'PA Amp Rack');

    const summaries: EmbeddedSummaryInput[] = [
      {
        schemaVersion: 1,
        docId: 'doc-sp-main',
        docLabel: 'Main Stage Plot',
        appKind: 'stageplot',
        generatorVersion: 1,
        title: 'Main Stage Plot',
        linkedModelDemands: [
          {
            modelId: 'm-pa',
            modelName: 'Line Array Top',
            quantity: 4,
            domainGroup: EMBED_DOMAIN_GROUPS.PA_SPEAKERS,
          },
          {
            modelId: 'm-sub',
            modelName: 'Dual 18 Sub',
            quantity: 2,
            domainGroup: EMBED_DOMAIN_GROUPS.SUBWOOFERS,
          },
          {
            modelId: 'm-wedge',
            modelName: 'Stage Monitor Wedge',
            quantity: 3,
            domainGroup: EMBED_DOMAIN_GROUPS.STAGE_MONITORS,
          },
          {
            modelId: 'm-amp',
            modelName: 'PA Amp Rack',
            quantity: 1,
          },
        ],
        cableRunDemands: [],
        capabilityDemands: [],
        preflight: { errorCount: 0, warningCount: 0, highlights: [] },
        unlinkedAdvisories: [],
      },
      {
        schemaVersion: 1,
        docId: 'doc-sp-b',
        docLabel: 'Side Stage Plot',
        appKind: 'stageplot',
        generatorVersion: 1,
        title: 'Side Stage Plot',
        linkedModelDemands: [
          {
            modelId: 'm-wedge',
            modelName: 'Stage Monitor Wedge',
            quantity: 2,
            domainGroup: EMBED_DOMAIN_GROUPS.STAGE_MONITORS,
          },
          {
            modelId: 'm-amp',
            modelName: 'PA Amp Rack',
            quantity: 1,
          },
        ],
        cableRunDemands: [],
        capabilityDemands: [],
        preflight: { errorCount: 0, warningCount: 0, highlights: [] },
        unlinkedAdvisories: [],
      },
      {
        schemaVersion: 1,
        docId: 'doc-wss-pa',
        docLabel: 'PA Acoustic Sim',
        appKind: 'speakersim',
        generatorVersion: 1,
        title: 'PA Acoustic Sim',
        linkedModelDemands: [
          {
            modelId: 'm-pa',
            modelName: 'Line Array Top',
            quantity: 6,
            domainGroup: EMBED_DOMAIN_GROUPS.PA_SPEAKERS,
          },
          {
            modelId: 'm-sub',
            modelName: 'Dual 18 Sub',
            quantity: 4,
            domainGroup: EMBED_DOMAIN_GROUPS.SUBWOOFERS,
          },
          {
            modelId: 'm-amp',
            modelName: 'PA Amp Rack',
            quantity: 1,
          },
        ],
        cableRunDemands: [],
        capabilityDemands: [],
        preflight: { errorCount: 0, warningCount: 0, highlights: [] },
        unlinkedAdvisories: [],
      },
    ];

    // PA tops: max(stageplot=4, speakersim=6) = 6
    // PA subs: max(stageplot=2, speakersim=4) = 4
    // Stage monitors: stageplot(3+2) = 5 (sums independently)
    // PA amp rack (undefined domainGroup): stageplot(1+1) + speakersim(1) = 3 (sums independently)
    const report = solveEventReadiness({
      event: BASE_EVENT,
      eventItems: [
        makeEventItem('ei-pa', 'm-pa', 6),
        makeEventItem('ei-sub', 'm-sub', 3),
        makeEventItem('ei-wedge', 'm-wedge', 5),
        makeEventItem('ei-amp', 'm-amp', 3),
      ],
      assignments: [],
      containerOverrides: [],
      waivers: [],
      models: [paTop, paSub, wedge, ampRack],
      units: [],
      bulkStock: [],
      embeddedSummaries: summaries,
    });

    expect(report.isReady).toBe(false);
    expect(report.embeddedModelDemands?.find((d) => d.modelId === 'm-pa')).toEqual({
      modelId: 'm-pa',
      modelName: 'Line Array Top',
      requiredQuantity: 6,
      packedQuantity: 6,
      shortfall: 0,
      domainGroup: EMBED_DOMAIN_GROUPS.PA_SPEAKERS,
      appKinds: ['speakersim', 'stageplot'],
    });
    expect(report.embeddedModelDemands?.find((d) => d.modelId === 'm-sub')).toEqual({
      modelId: 'm-sub',
      modelName: 'Dual 18 Sub',
      requiredQuantity: 4,
      packedQuantity: 3,
      shortfall: 1,
      domainGroup: EMBED_DOMAIN_GROUPS.SUBWOOFERS,
      appKinds: ['speakersim', 'stageplot'],
    });
    expect(report.embeddedModelDemands?.find((d) => d.modelId === 'm-wedge')).toEqual({
      modelId: 'm-wedge',
      modelName: 'Stage Monitor Wedge',
      requiredQuantity: 5,
      packedQuantity: 5,
      shortfall: 0,
      domainGroup: EMBED_DOMAIN_GROUPS.STAGE_MONITORS,
      appKinds: ['stageplot'],
    });
    expect(report.embeddedModelDemands?.find((d) => d.modelId === 'm-amp')).toEqual({
      modelId: 'm-amp',
      modelName: 'PA Amp Rack',
      requiredQuantity: 3,
      packedQuantity: 3,
      shortfall: 0,
      appKinds: ['speakersim', 'stageplot'],
    });
  });
});
