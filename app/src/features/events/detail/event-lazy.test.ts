// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * `happy-dom` tests for `event-lazy.ts` and `<sm-event-detail-view>` verifying
 * rejecting tab/print chunk loaders surface fallback UI / error toasts and recover on retry.
 */

import { DEFAULT_AUTO_TAG_FORMAT } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import { LAZY_LOAD_FALLBACK_MESSAGE, resetLazyLoadCacheForTests } from 'stagebus/ui/lazy-load';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EVENT_LAZY_LOADERS, printEventTarget } from './event-lazy.js';
import './sm-event-detail-view.js';
import type { SmEventDetailView } from './sm-event-detail-view.js';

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

function makeDetail(): EventDetailResponse {
  return {
    event: {
      id: 'ev-1',
      name: 'Main Stage Gig',
      eventKind: 'gig',
      venue: 'Main Hall',
      address: '',
      client: '',
      contactName: '',
      contactPhone: '',
      startAt: '2026-06-10T18:00:00.000Z',
      endAt: '2026-06-10T23:00:00.000Z',
      loadOutAt: null,
      returnAt: null,
      status: 'planned',
      packingSnapshotAt: null,
      notes: '',
      crewNotes: '',
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-06-01T00:00:00.000Z',
    },
    items: [],
    assignments: [],
    containerOverrides: [],
    waivers: [],
  };
}

describe('event-lazy and <sm-event-detail-view> failure handling', () => {
  let origMatchMedia: unknown;

  beforeEach(() => {
    resetLazyLoadCacheForTests();
    origMatchMedia = window.matchMedia;
    (window as unknown as { matchMedia: unknown }).matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
    (window as unknown as { matchMedia: unknown }).matchMedia = origMatchMedia;
  });

  it('emits an error toast instead of rejecting when printEventTarget fails to load', async () => {
    vi.spyOn(EVENT_LAZY_LOADERS, 'print:patch').mockRejectedValue(new Error('Network offline'));
    const host = document.createElement('div');
    const toasts: Array<{ message: string; variant: string }> = [];
    host.addEventListener('sm-toast', (e) => {
      toasts.push((e as CustomEvent<{ message: string; variant: string }>).detail);
    });
    document.body.append(host);

    const printed = await printEventTarget(host as unknown as SmEventDetailView, 'patch', {
      maxRetries: 0,
      baseDelayMs: 0,
    });
    expect(printed).toBe(false);
    expect(toasts).toEqual([{ message: LAZY_LOAD_FALLBACK_MESSAGE, variant: 'error' }]);
  });

  it('renders fallback UI with Retry button when a lazy event tab fails to load', async () => {
    const patchSpy = vi
      .spyOn(EVENT_LAZY_LOADERS, 'tab:patch')
      .mockRejectedValue(new Error('Chunk fetch error'));
    vi.spyOn(EVENT_LAZY_LOADERS, 'print:patch').mockResolvedValue({});

    const snapshot = createSnapshot();
    const store = {
      getSnapshot: () => snapshot,
      subscribe: () => () => {},
      client: {
        events: {
          getEvent: vi.fn().mockResolvedValue(makeDetail()),
          getEventReadiness: vi.fn().mockResolvedValue({
            readiness: {
              eventId: 'ev-1',
              status: 'ready',
              items: [],
              totalRequired: 0,
              totalAssigned: 0,
              totalShortage: 0,
            },
            patchSummary: null,
          }),
          getEventConflicts: vi.fn().mockResolvedValue({ conflicts: [] }),
          getEventStagePlots: vi.fn().mockResolvedValue({ acts: [], plots: [] }),
        },
      },
      offline: { loadEventBundle: vi.fn().mockResolvedValue(null) },
    } as unknown as AppStateStore;

    const el = document.createElement('sm-event-detail-view') as SmEventDetailView;
    el.store = store;
    el.state = createSnapshot();
    el.eventId = 'ev-1';
    el.initialTab = 'patch';
    document.body.append(el);

    // Wait for initial render + loadOnce default retries (250ms + 500ms)
    await vi.waitFor(
      () => {
        const fb = el.renderRoot.querySelector('[data-testid="event-tab-fallback-patch"]');
        expect(fb).toBeTruthy();
      },
      { timeout: 3000 },
    );

    const fallback = el.renderRoot.querySelector('[data-testid="event-tab-fallback-patch"]')!;
    expect(fallback.textContent).toContain(LAZY_LOAD_FALLBACK_MESSAGE);

    // Now allow retry to succeed
    patchSpy.mockResolvedValue({});
    const retryBtn = fallback.querySelector<HTMLButtonElement>('[data-testid="lazy-retry-btn"]')!;
    retryBtn.click();

    await vi.waitFor(() => {
      expect(el.renderRoot.querySelector('[data-testid="event-tab-fallback-patch"]')).toBeNull();
      expect(el.renderRoot.querySelector('sm-event-patch-tab')).toBeTruthy();
    });
  });
});
