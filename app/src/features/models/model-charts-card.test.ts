// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * `happy-dom` regression tests for `<sm-model-detail-view>` lazy-loading of
 * `@stagemanifest/ui/acoustics` via `ACOUSTICS_CARD_LOADER`, verifying fallback
 * UI and retry recovery when the chunk loader rejects.
 */

import { DEFAULT_AUTO_TAG_FORMAT, type Attachment, type ItemModel } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, ModelDetailResponse } from '@stagemanifest/state';
import { LAZY_LOAD_FALLBACK_MESSAGE, resetLazyLoadCacheForTests } from 'stagebus/ui/lazy-load';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACOUSTICS_CARD_LOADER } from './model-charts-card.js';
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
    manufacturers: [],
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

function makeModelDetail(): ModelDetailResponse {
  const model: ItemModel = {
    id: 'm1',
    slug: 'stage-top-12',
    name: 'StageTop 12',
    modelNumber: 'ST12',
    manufacturerId: null,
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
  };
  const attachment: Attachment = {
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
    metadata: {
      acousticSummary: {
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
        horizontalPolar: [
          { frequencyHz: 1000, anglesDeg: [-90, 0, 90], attenuationDb: [-12, 0, -12] },
        ],
        verticalPolar: [
          { frequencyHz: 1000, anglesDeg: [-90, 0, 90], attenuationDb: [-12, 0, -12] },
        ],
      },
    },
  };
  return { model, units: [], attachments: [attachment] };
}

describe('<sm-model-detail-view> acoustics lazy-load resilience', () => {
  beforeEach(() => {
    resetLazyLoadCacheForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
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
        expect(view.renderRoot.querySelector('sm-speaker-acoustics-card')).toBeTruthy();
        expect(customElements.get('sm-speaker-acoustics-card')).toBeDefined();
      },
      { timeout: 3000 },
    );
  });
});
