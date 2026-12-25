// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * `happy-dom` tests for `event-lazy.ts` and `<sm-event-detail-view>` verifying
 * rejecting tab/print chunk loaders surface fallback UI / error toasts and recover on retry.
 */

import { DEFAULT_AUTO_TAG_FORMAT } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import { clearLazyLoadEntry, LAZY_LOAD_FALLBACK_MESSAGE } from 'stagebus/ui/lazy-load';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EVENT_LAZY_LOADERS, getEventPrintTargetForTab, printEventTarget } from './event-lazy.js';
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
    for (const key of Object.keys(EVENT_LAZY_LOADERS)) {
      clearLazyLoadEntry(key);
    }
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
    vi.spyOn(EVENT_LAZY_LOADERS, 'print:advancing').mockRejectedValue(new Error('Network offline'));
    const host = document.createElement('div');
    const toasts: Array<{ message: string; variant: string }> = [];
    host.addEventListener('sm-toast', (e) => {
      toasts.push((e as CustomEvent<{ message: string; variant: string }>).detail);
    });
    document.body.append(host);

    const printed = await printEventTarget(host as unknown as SmEventDetailView, 'stage-plot', {
      maxRetries: 0,
      baseDelayMs: 0,
    });
    expect(printed).toBe(false);
    expect(toasts).toEqual([{ message: LAZY_LOAD_FALLBACK_MESSAGE, variant: 'error' }]);
  });

  it('renders fallback UI with Retry button when a lazy event tab fails to load', async () => {
    const spSpy = vi
      .spyOn(EVENT_LAZY_LOADERS, 'tab:stage-plot')
      .mockRejectedValue(new Error('Chunk fetch error'));
    vi.spyOn(EVENT_LAZY_LOADERS, 'print:advancing').mockResolvedValue({});

    const snapshot = createSnapshot();
    const store = {
      getSnapshot: () => snapshot,
      subscribe: () => () => {},
      events: {
        getEvent: vi.fn().mockResolvedValue(makeDetail()),
        getEventReadiness: vi.fn().mockResolvedValue({
          readiness: {
            eventId: 'ev-1',
            isReady: true,
            items: [],
            evaluatedAt: '2026-06-01T00:00:00.000Z',
          },
          stagePlotSummary: null,
        }),
        getEventConflicts: vi.fn().mockResolvedValue({ conflicts: [] }),
        listEmbeddedDocuments: vi.fn().mockResolvedValue({ documents: [] }),
        getEventEmbedContext: vi.fn().mockResolvedValue({
          stageplotAppUrl: '',
          speakersimAppUrl: '',
          eventContext: { id: 'ev-1', name: 'Main Stage Gig' },
          catalogContext: { packedItems: [], catalogModels: [] },
          eventAssets: [],
          companionDocuments: [],
        }),
      },
      offline: { loadEventBundle: vi.fn().mockResolvedValue(null) },
    } as unknown as AppStateStore;

    const el = document.createElement('sm-event-detail-view') as SmEventDetailView;
    el.store = store;
    el.state = createSnapshot();
    el.eventId = 'ev-1';
    el.initialTab = 'stage-plot';
    document.body.append(el);

    // Wait for initial render + loadOnce default retries (250ms + 500ms)
    await vi.waitFor(
      () => {
        const fb = el.renderRoot.querySelector('[data-testid="event-tab-fallback-stage-plot"]');
        expect(fb).toBeTruthy();
      },
      { timeout: 3000 },
    );

    const fallback = el.renderRoot.querySelector('[data-testid="event-tab-fallback-stage-plot"]')!;
    expect(fallback.textContent).toContain(LAZY_LOAD_FALLBACK_MESSAGE);

    // Now allow retry to succeed
    spSpy.mockResolvedValue({});
    const retryBtn = fallback.querySelector<HTMLButtonElement>('[data-testid="lazy-retry-btn"]')!;
    retryBtn.click();

    await vi.waitFor(() => {
      expect(
        el.renderRoot.querySelector('[data-testid="event-tab-fallback-stage-plot"]'),
      ).toBeNull();
      expect(
        el.renderRoot.querySelector('sm-event-embedded-doc-host[data-app-kind="stageplot"]'),
      ).toBeTruthy();
    });
  });

  it('maps speakersim print target to advancing and mounts speakersim embedded host', async () => {
    expect(getEventPrintTargetForTab('speakersim')).toBe('advancing');
    const simSpy = vi
      .spyOn(EVENT_LAZY_LOADERS, 'tab:speakersim')
      .mockRejectedValue(new Error('Chunk fetch error'));
    vi.spyOn(EVENT_LAZY_LOADERS, 'print:advancing').mockResolvedValue({});

    const snapshot = createSnapshot();
    const store = {
      getSnapshot: () => snapshot,
      subscribe: () => () => {},
      events: {
        getEvent: vi.fn().mockResolvedValue(makeDetail()),
        getEventReadiness: vi.fn().mockResolvedValue({
          readiness: {
            eventId: 'ev-1',
            isReady: true,
            items: [],
            evaluatedAt: '2026-06-01T00:00:00.000Z',
          },
          stagePlotSummary: null,
        }),
        getEventConflicts: vi.fn().mockResolvedValue({ conflicts: [] }),
        listEmbeddedDocuments: vi.fn().mockResolvedValue({ documents: [] }),
        getEventEmbedContext: vi.fn().mockResolvedValue({
          stageplotAppUrl: '',
          speakersimAppUrl: '',
          eventContext: { id: 'ev-1', name: 'Main Stage Gig' },
          catalogContext: { packedItems: [], catalogModels: [] },
          eventAssets: [],
          companionDocuments: [],
        }),
      },
      offline: { loadEventBundle: vi.fn().mockResolvedValue(null) },
    } as unknown as AppStateStore;

    const el = document.createElement('sm-event-detail-view') as SmEventDetailView;
    el.store = store;
    el.state = createSnapshot();
    el.eventId = 'ev-1';
    el.initialTab = 'speakersim';
    document.body.append(el);

    await vi.waitFor(
      () => {
        expect(
          el.renderRoot.querySelector('[data-testid="event-tab-fallback-speakersim"]'),
        ).toBeTruthy();
      },
      { timeout: 3000 },
    );

    simSpy.mockResolvedValue({});
    const retryBtn = el.renderRoot.querySelector<HTMLButtonElement>(
      '[data-testid="event-tab-fallback-speakersim"] [data-testid="lazy-retry-btn"]',
    )!;
    retryBtn.click();

    await vi.waitFor(() => {
      expect(
        el.renderRoot.querySelector('[data-testid="event-tab-fallback-speakersim"]'),
      ).toBeNull();
      expect(
        el.renderRoot.querySelector('sm-event-embedded-doc-host[data-app-kind="speakersim"]'),
      ).toBeTruthy();
    });
  });

  it('retries modal:advancing on a second Advancing Packet click after initial chunk failure', async () => {
    const advSpy = vi
      .spyOn(EVENT_LAZY_LOADERS, 'modal:advancing')
      .mockRejectedValueOnce(new Error('Chunk 404'))
      .mockRejectedValueOnce(new Error('Chunk 404'))
      .mockRejectedValueOnce(new Error('Chunk 404'));

    const snapshot = createSnapshot();
    const store = {
      getSnapshot: () => snapshot,
      subscribe: () => () => {},
      events: {
        getEvent: vi.fn().mockResolvedValue(makeDetail()),
        getEventReadiness: vi.fn().mockResolvedValue({
          readiness: {
            eventId: 'ev-1',
            isReady: true,
            items: [],
            evaluatedAt: '2026-06-01T00:00:00.000Z',
          },
          stagePlotSummary: null,
        }),
        getEventConflicts: vi.fn().mockResolvedValue({ conflicts: [] }),
        listEmbeddedDocuments: vi.fn().mockResolvedValue({ documents: [] }),
      },
      offline: { loadEventBundle: vi.fn().mockResolvedValue(null) },
    } as unknown as AppStateStore;

    const toasts: Array<{ message: string; variant: string }> = [];
    const el = document.createElement('sm-event-detail-view') as SmEventDetailView;
    el.addEventListener('sm-toast', (e) => {
      toasts.push((e as CustomEvent<{ message: string; variant: string }>).detail);
    });
    el.store = store;
    el.state = createSnapshot();
    el.eventId = 'ev-1';
    el.initialTab = 'plan';
    document.body.append(el);

    await vi.waitFor(() => {
      expect(el.renderRoot.querySelector('sm-event-detail-header')).toBeTruthy();
    });

    const header = el.renderRoot.querySelector('sm-event-detail-header')!;
    const getAdvBtn = () =>
      Array.from(header.shadowRoot!.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
        b.textContent?.includes('Advancing Packet'),
      )!;

    // 1st click: fails after retries -> closes modal and emits toast
    getAdvBtn().click();
    await vi.waitFor(
      () => {
        expect(toasts).toContainEqual({ message: LAZY_LOAD_FALLBACK_MESSAGE, variant: 'error' });
      },
      { timeout: 3000 },
    );
    await el.updateComplete;
    const modal1 = el.renderRoot.querySelector('sm-advancing-packet-modal') as HTMLElement & {
      open?: boolean;
    };
    expect(Boolean(modal1?.hasAttribute('open') || modal1?.open)).toBe(false);

    // 2nd click: should retry loading and upgrade/open the modal
    getAdvBtn().click();
    await vi.waitFor(
      () => {
        expect(advSpy).toHaveBeenCalledTimes(4);
        expect(customElements.get('sm-advancing-packet-modal')).toBeDefined();
      },
      { timeout: 3000 },
    );
  });

  it('reloads event detail on sm-saved without calling redundant store.refresh("events")', async () => {
    const refreshSpy = vi.fn().mockResolvedValue(undefined);
    const getEvent = vi.fn().mockResolvedValue(makeDetail());
    const snapshot = createSnapshot();
    const store = {
      getSnapshot: () => snapshot,
      subscribe: () => () => {},
      refresh: refreshSpy,
      events: {
        getEvent,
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
      offline: { loadEventBundle: vi.fn().mockResolvedValue(null) },
    } as unknown as AppStateStore;

    const el = document.createElement('sm-event-detail-view') as SmEventDetailView;
    el.store = store;
    el.state = createSnapshot();
    el.eventId = 'ev-1';
    el.initialTab = 'plan';
    document.body.append(el);

    await vi.waitFor(() => {
      expect(getEvent).toHaveBeenCalledTimes(1);
    });

    const editModal = el.renderRoot.querySelector('sm-event-edit-modal');
    expect(editModal).toBeTruthy();
    editModal!.dispatchEvent(
      new CustomEvent('sm-event-updated', { bubbles: true, composed: true }),
    );

    await vi.waitFor(() => {
      expect(getEvent).toHaveBeenCalledTimes(2);
    });
    expect(refreshSpy).not.toHaveBeenCalled();
  });
});
