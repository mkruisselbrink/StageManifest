// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit tests for `EventDetailController` verifying `loadSeq` and `eventId` race guards
 * in `reloadPackOnly()` and `reloadPatchSheet()`.
 */

import { DEFAULT_AUTO_TAG_FORMAT, type EventPatchSheetPayload } from '@stagemanifest/core';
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

function makePatchSheet(eventId = 'ev-a'): EventPatchSheetPayload {
  return {
    acts: [],
    devices: [],
    inputPatches: [],
    outputPatches: [],
    rollup: {
      eventId,
      totalActiveInputsPeak: 0,
      totalActiveOutputsPeak: 0,
      gearDemand: [],
      standDemand: [],
      externalStandSummary: [],
      cableRuns: [],
      cableDemand: [],
      supersededCableRequirementKinds: [],
      supersededCableShortfallKinds: [],
    },
    validation: [],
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
  it('discards late reloadPackOnly and reloadPatchSheet responses after reset() or eventId switch', async () => {
    const packA = deferred<EventDetailResponse>();
    const patchA = deferred<EventPatchSheetPayload>();
    const getEvent = vi.fn((id: string) =>
      id === 'ev-a' ? packA.promise : Promise.resolve(makeDetail(id)),
    );
    const getEventPatchSheet = vi.fn((id: string) =>
      id === 'ev-a' ? patchA.promise : Promise.resolve(makePatchSheet()),
    );

    const store = {
      events: { getEvent },
      patch: { getEventPatchSheet },
    } as unknown as AppStateStore;
    const state = createSnapshot();
    let currentEventId = 'ev-a';
    const host: ReactiveControllerHost = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate: vi.fn(),
      updateComplete: Promise.resolve(true),
    };
    const onPatchSheetLoaded = vi.fn();
    const controller = new EventDetailController(
      host,
      () => ({ store, state, eventId: currentEventId }),
      {
        onEventLoaded: vi.fn(),
        onPatchSheetLoaded,
        onToast: vi.fn(),
      },
    );

    const pendingPack = controller.reload('pack');
    const pendingPatch = controller.reload('patch');

    // Switch event and reset before ev-a responses resolve
    currentEventId = 'ev-b';
    controller.reset();

    packA.resolve(makeDetail('ev-a'));
    patchA.resolve(makePatchSheet());
    await pendingPack;
    await pendingPatch;

    expect(controller.detail).toBeNull();
    expect(controller.patchSheet).toBeNull();
    expect(onPatchSheetLoaded).not.toHaveBeenCalled();

    // Also test eventId switch without explicit reset()
    currentEventId = 'ev-a';
    const packA2 = deferred<EventDetailResponse>();
    const patchA2 = deferred<EventPatchSheetPayload>();
    getEvent.mockImplementationOnce(() => packA2.promise);
    getEventPatchSheet.mockImplementationOnce(() => patchA2.promise);

    const pendingPack2 = controller.reload('pack');
    const pendingPatch2 = controller.reload('patch');
    currentEventId = 'ev-b';

    packA2.resolve(makeDetail('ev-a'));
    patchA2.resolve(makePatchSheet());
    await pendingPack2;
    await pendingPatch2;

    expect(controller.detail).toBeNull();
    expect(controller.patchSheet).toBeNull();
    expect(onPatchSheetLoaded).not.toHaveBeenCalled();
  });

  it('ignores rejected reloadPackOnly after reset() or eventId switch without calling reloadAll()', async () => {
    const packA = deferred<EventDetailResponse>();
    const getEvent = vi.fn(() => packA.promise);
    const getEventReadiness = vi.fn();

    const store = {
      events: { getEvent, getEventReadiness },
      patch: { getEventPatchSheet: vi.fn() },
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
