// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit tests for `EventDetailController` verifying `loadSeq` and `eventId` race guards
 * in `reloadPackOnly()` and `reloadReadinessOnly()`.
 */

import { DEFAULT_AUTO_TAG_FORMAT, type EventReadinessReport } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import type { ReactiveControllerHost } from 'lit';
import { describe, expect, it, vi } from 'vitest';
import { EventDetailController } from './event-detail-controller.js';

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

function makeDetail(id: string): EventDetailResponse {
  return {
    event: {
      id,
      name: `Event ${id}`,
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

function makeReadiness(eventId = 'ev-a'): EventReadinessReport {
  return {
    eventId,
    isReady: true,
    items: [],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('EventDetailController race guards', () => {
  it('discards late reloadPackOnly and reloadReadinessOnly responses after reset() or eventId switch', async () => {
    const packA = deferred<EventDetailResponse>();
    const readinessA = deferred<{ readiness: EventReadinessReport }>();
    const getEvent = vi.fn((id: string) =>
      id === 'ev-a' ? packA.promise : Promise.resolve(makeDetail(id)),
    );
    const getEventReadiness = vi.fn((id: string) =>
      id === 'ev-a' ? readinessA.promise : Promise.resolve({ readiness: makeReadiness(id) }),
    );
    const getEventConflicts = vi.fn().mockResolvedValue({ conflicts: [] });
    const listEmbeddedDocuments = vi.fn().mockResolvedValue({ documents: [] });

    const store = {
      events: { getEvent, getEventReadiness, getEventConflicts, listEmbeddedDocuments },
    } as unknown as AppStateStore;
    const state = createSnapshot();
    let currentEventId = 'ev-a';
    const host: ReactiveControllerHost = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate: vi.fn(),
      updateComplete: Promise.resolve(true),
    };
    const controller = new EventDetailController(
      host,
      () => ({ store, state, eventId: currentEventId }),
      {
        onEventLoaded: vi.fn(),
        onToast: vi.fn(),
      },
    );

    const pendingPack = controller.reload('pack');
    const pendingReadiness = controller.reload('readiness');

    // Switch event and reset before ev-a responses resolve
    currentEventId = 'ev-b';
    controller.reset();

    packA.resolve(makeDetail('ev-a'));
    readinessA.resolve({ readiness: makeReadiness('ev-a') });
    await pendingPack;
    await pendingReadiness;

    expect(controller.detail).toBeNull();
    expect(controller.readiness).toBeNull();

    // Also test eventId switch without explicit reset()
    currentEventId = 'ev-a';
    const packA2 = deferred<EventDetailResponse>();
    const readinessA2 = deferred<{ readiness: EventReadinessReport }>();
    getEvent.mockImplementationOnce(() => packA2.promise);
    getEventReadiness.mockImplementationOnce(() => readinessA2.promise);

    const pendingPack2 = controller.reload('pack');
    const pendingReadiness2 = controller.reload('readiness');
    currentEventId = 'ev-b';

    packA2.resolve(makeDetail('ev-a'));
    readinessA2.resolve({ readiness: makeReadiness('ev-a') });
    await pendingPack2;
    await pendingReadiness2;

    expect(controller.detail).toBeNull();
    expect(controller.readiness).toBeNull();
  });

  it('ignores rejected reloadPackOnly after reset() or eventId switch without calling reloadAll()', async () => {
    const packA = deferred<EventDetailResponse>();
    const getEvent = vi.fn(() => packA.promise);
    const getEventReadiness = vi.fn();

    const store = {
      events: { getEvent, getEventReadiness },
    } as unknown as AppStateStore;
    const state = createSnapshot();
    let currentEventId = 'ev-a';
    const host: ReactiveControllerHost = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate: vi.fn(),
      updateComplete: Promise.resolve(true),
    };
    const controller = new EventDetailController(
      host,
      () => ({ store, state, eventId: currentEventId }),
      {
        onEventLoaded: vi.fn(),
        onToast: vi.fn(),
      },
    );

    const pendingPack = controller.reload('pack');
    currentEventId = 'ev-b';
    controller.reset();

    packA.reject(new Error('Network error'));
    await pendingPack;

    expect(getEventReadiness).not.toHaveBeenCalled();
    expect(controller.loadError).toBe('');
  });
});
