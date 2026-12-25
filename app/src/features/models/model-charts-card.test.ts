// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * `happy-dom` regression tests for `<sm-model-detail-view>` lazy-loading of
 * `<sm-model-acoustics-card>` via `ACOUSTICS_CARD_LOADER`, verifying fallback
 * UI, retry recovery, trigger predicates, and `sm-model-saved` reload wiring.
 */

import {
  DEFAULT_AUTO_TAG_FORMAT,
  type AcousticProfileSummary,
  type Attachment,
  type ItemModel,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, ModelDetailResponse } from '@stagemanifest/state';
import { clearLazyLoadEntry, LAZY_LOAD_FALLBACK_MESSAGE } from 'stagebus/ui/lazy-load';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACOUSTICS_CARD_LOADER, hasModelAcoustics } from './model-charts-card.js';
import './sm-model-detail-view.js';
import type { SmModelDetailView } from './sm-model-detail-view.js';

function createSnapshot(): AppStateSnapshot {
  return {
    authLoading: false,
    authenticated: true,
    hasUsers: true,
    user: { id: 'u1', email: 'tech@example.com', name: 'Tech', role: 'admin' },
    instanceCurrency: 'USD',
    instanceTimezone: 'UTC',
    companyName: null,
    autoTagFormat: DEFAULT_AUTO_TAG_FORMAT,
    offlineMode: false,
    pinnedEventIds: [],
    categories: [],
    manufacturers: [
      {
        id: 'mfr-1',
        slug: 'stageco',
        name: 'StageCo',
        url: null,
        notes: '',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    suppliers: [],
    locations: [],
    signalTypes: [],
    connectorTypes: [],
    standTypes: [],
    wirelessFamilies: [],
    models: [],
    allModels: [],
    units: [],
    bulkStock: [],
    kits: [],
    kitItems: [],
    issues: [],
    events: [],
    pendingEnrichmentCount: 0,
    unitSystem: 'imperial',
    theme: 'light',
    lastSyncedAt: null,
  };
}

const SAMPLE_SUMMARY: AcousticProfileSummary = {
  summaryVersion: 1,
  speakerId: 'st12',
  name: 'StageTop 12',
  manufacturer: 'StageCo',
  category: 'point-source',
  symmetry: 'quadrant',
  dimensionsMeters: { width: 0.36, height: 0.62, depth: 0.35 },
  nominalDispersionDeg: { horizontal: 90, vertical: 60 },
  passbandHz: { low3dB: 55, high3dB: 19000 },
  sensitivity1W1mDbSpl: 98,
  maxContinuousSpl1mDb: 132,
  onAxis: { frequenciesHz: [50, 100, 1000], magDb: [-4, 0, 0] },
  horizontalPolar: [{ frequencyHz: 1000, anglesDeg: [-90, 0, 90], attenuationDb: [-12, 0, -12] }],
  verticalPolar: [{ frequencyHz: 1000, anglesDeg: [-90, 0, 90], attenuationDb: [-12, 0, -12] }],
};

function makeModel(partial: Partial<ItemModel> = {}): ItemModel {
  return {
    id: 'm1',
    slug: 'stage-top-12',
    name: 'StageTop 12',
    modelNumber: 'ST12',
    manufacturerId: 'mfr-1',
    categoryId: 'cat-1',
    trackingMode: 'serialized',
    isContainer: false,
    isPublic: false,
    defaultReplacementCostCents: null,
    weightGrams: null,
    imageAttachmentId: null,
    wssBuiltinSpeakerId: null,
    specs: { schemaVersion: 1, custom: {} },
    ports: { schemaVersion: 1, items: [] },
    requirements: { schemaVersion: 1, items: [] },
    provides: { schemaVersion: 1, items: [] },
    providesInternally: { schemaVersion: 1, items: [] },
    enrichmentStatus: 'verified',
    archivedAt: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

function makeAttachment(partial: Partial<Attachment> = {}): Attachment {
  return {
    id: 'att-wss',
    entityType: 'model',
    entityId: 'm1',
    kind: 'wss_speaker',
    filename: 'stagetop.wss-speaker.json',
    mimeType: 'application/json',
    byteSize: 100,
    sha256: 'abc',
    storagePath: 'blobs/ab/abc',
    sourceUrl: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    metadata: { acousticSummary: SAMPLE_SUMMARY },
    ...partial,
  };
}

function makeModelDetail(partial: Partial<ModelDetailResponse> = {}): ModelDetailResponse {
  return {
    model: makeModel(),
    units: [],
    attachments: [makeAttachment()],
    speakersimAppUrl: '',
    ...partial,
  };
}

describe('<sm-model-detail-view> acoustics lazy-load resilience', () => {
  beforeEach(() => {
    clearLazyLoadEntry('acoustics');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('hasModelAcoustics detects gll_data, wss_speaker, wssBuiltinSpeakerId, or cached acousticSummary', () => {
    expect(hasModelAcoustics(makeModel(), [])).toBe(false);
    expect(
      hasModelAcoustics(makeModel(), [makeAttachment({ kind: 'manual_pdf', metadata: {} })]),
    ).toBe(false);
    expect(
      hasModelAcoustics(makeModel(), [makeAttachment({ kind: 'gll_data', metadata: {} })]),
    ).toBe(true);
    expect(
      hasModelAcoustics(makeModel(), [makeAttachment({ kind: 'wss_speaker', metadata: {} })]),
    ).toBe(true);
    expect(hasModelAcoustics(makeModel({ wssBuiltinSpeakerId: 'jbl-vrx932la' }), [])).toBe(true);
    expect(
      hasModelAcoustics(makeModel(), [
        makeAttachment({ kind: 'other', metadata: { acousticSummary: SAMPLE_SUMMARY } }),
      ]),
    ).toBe(true);
  });

  it('renders acoustics fallback UI when chunk rejects and recovers on Retry click', async () => {
    const loadSpy = vi
      .spyOn(ACOUSTICS_CARD_LOADER, 'load')
      .mockRejectedValueOnce(new Error('Chunk error'))
      .mockRejectedValueOnce(new Error('Chunk error'))
      .mockRejectedValueOnce(new Error('Chunk error'));

    const store = {
      catalog: { getModel: vi.fn().mockResolvedValue(makeModelDetail()) },
      offline: { loadAllEventBundles: vi.fn().mockResolvedValue([]) },
    } as unknown as AppStateStore;

    const view = document.createElement('sm-model-detail-view') as SmModelDetailView;
    view.store = store;
    view.state = createSnapshot();
    view.modelId = 'm1';
    view.initialTab = 'files';
    document.body.append(view);

    await vi.waitFor(
      () => {
        const fb = view.renderRoot.querySelector('[data-testid="acoustics-load-fallback"]');
        expect(fb).toBeTruthy();
      },
      { timeout: 3000 },
    );

    const fb = view.renderRoot.querySelector('[data-testid="acoustics-load-fallback"]')!;
    expect(fb.textContent).toContain(LAZY_LOAD_FALLBACK_MESSAGE);

    const retryBtn = fb.querySelector<HTMLButtonElement>('[data-testid="lazy-retry-btn"]')!;
    retryBtn.click();

    await vi.waitFor(
      () => {
        expect(loadSpy).toHaveBeenCalledTimes(4);
        expect(view.renderRoot.querySelector('[data-testid="acoustics-load-fallback"]')).toBeNull();
        expect(view.renderRoot.querySelector('sm-model-acoustics-card')).toBeTruthy();
        expect(customElements.get('sm-model-acoustics-card')).toBeDefined();
      },
      { timeout: 3000 },
    );
  });

  it('passes model props to <sm-model-acoustics-card> for gll_data-only models and reloads on sm-model-saved', async () => {
    const getModel = vi.fn().mockResolvedValue(
      makeModelDetail({
        model: makeModel({ wssBuiltinSpeakerId: 'builtin-top-12' }),
        attachments: [makeAttachment({ kind: 'gll_data', filename: 'top12.gll', metadata: {} })],
        speakersimAppUrl: 'https://speakersim.example.com',
      }),
    );
    const store = {
      catalog: { getModel },
      offline: { loadAllEventBundles: vi.fn().mockResolvedValue([]) },
    } as unknown as AppStateStore;

    const view = document.createElement('sm-model-detail-view') as SmModelDetailView;
    view.store = store;
    view.state = createSnapshot();
    view.modelId = 'm1';
    view.initialTab = 'files';
    document.body.append(view);

    await vi.waitFor(() => {
      const card = view.renderRoot.querySelector('sm-model-acoustics-card');
      expect(card).toBeTruthy();
    });

    const card = view.renderRoot.querySelector('sm-model-acoustics-card') as HTMLElement & {
      manufacturerName: string;
      speakersimAppUrl: string;
      isAdmin: boolean;
      offlineMode: boolean;
      theme: string;
    };
    expect(card.manufacturerName).toBe('StageCo');
    expect(card.speakersimAppUrl).toBe('https://speakersim.example.com');
    expect(card.isAdmin).toBe(true);
    expect(card.offlineMode).toBe(false);
    expect(card.theme).toBe('light');

    card.dispatchEvent(new CustomEvent('sm-model-saved', { bubbles: true, composed: true }));
    await vi.waitFor(() => {
      expect(getModel).toHaveBeenCalledTimes(2);
    });
  });
});
