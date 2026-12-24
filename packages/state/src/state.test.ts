// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit tests for `@stagemanifest/state`: HTTP client CSRF headers, cost-free
 * offline mirror (`memory` fallback), `401` cache preservation, and logout wipe.
 */

import type { ItemModel } from '@stagemanifest/core';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, StageManifestClient } from './http-client.js';
import { OfflineMirrorStore } from './offline-store.js';
import { AppStateStore } from './store.js';

function makeModelWithCost(): ItemModel {
  return {
    id: 'm1',
    slug: 'everse-8',
    name: 'EV Everse 8',
    modelNumber: 'EVERSE8',
    manufacturerId: null,
    categoryId: 'cat-spk',
    trackingMode: 'serialized',
    isContainer: false,
    isPublic: false,
    defaultReplacementCostCents: 79900,
    weightGrams: 7600,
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
}

describe('@stagemanifest/state', () => {
  it('strips cost, orderNumber, and purchaseDate fields defensively before saving to OfflineMirrorStore', async () => {
    const mirror = new OfflineMirrorStore('memory');
    expect(mirror.backend).toBe('memory');

    await mirror.saveCatalogSnapshot({
      syncedAt: '2026-06-01T00:00:00.000Z',
      categories: [],
      models: [makeModelWithCost()],
      units: [
        {
          id: 'u1',
          modelId: 'm1',
          assetTag: '00001',
          name: 'Everse #1',
          serial: 'EV-1',
          orderNumber: 'SW-9999',
          parentUnitId: null,
          mountKind: null,
          homeLocationId: null,
          purchaseCostCents: 74900,
          purchaseDate: '2026-02-14',
          supplierId: null,
          warrantyMonths: null,
          weightGramsOverride: null,
          specOverrides: { schemaVersion: 1, custom: {} },
          status: 'available',
          notes: '',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    const loaded = await mirror.loadCatalogSnapshot();
    expect(loaded).not.toBeNull();
    expect(loaded!.models[0].defaultReplacementCostCents).toBeNull();
    expect(loaded!.units[0].purchaseCostCents).toBeNull();
    expect(loaded!.units[0].orderNumber).toBeNull();
    expect(loaded!.units[0].purchaseDate).toBeNull();
  });

  it('preserves offline cache on 401 and wipes completely on explicit logout', async () => {
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/auth/logout')) {
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/api/categories')) {
        expect((init?.headers as Record<string, string>)['X-StageManifest-Request']).toBe('1');
        return new Response(
          JSON.stringify({ error: { code: 'unauthorized', message: 'Expired' } }),
          {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }
      return new Response('{}', { status: 200 });
    };

    const store = new AppStateStore({ fetchImpl: fakeFetch, offlineMode: 'memory' });
    await store.offline.saveCatalogSnapshot({
      syncedAt: '2026-06-01T00:00:00.000Z',
      categories: [],
      models: [makeModelWithCost()],
      units: [],
    });

    // Triggering 401 marks unauthenticated but preserves offline snapshot
    await expect(store.taxonomy.createCategory({ name: 'Test' })).rejects.toBeInstanceOf(ApiError);
    expect(store.getSnapshot().authenticated).toBe(false);
    expect(await store.offline.loadCatalogSnapshot()).not.toBeNull();

    // Explicit logout wipes offline snapshot
    let manualCacheCleared = false;
    await store.logout(async () => {
      manualCacheCleared = true;
    });
    expect(manualCacheCleared).toBe(true);
    expect(await store.offline.loadCatalogSnapshot()).toBeNull();
  });

  it('sends X-StageManifest-Request header on mutations and omits it on GET', async () => {
    const seenHeaders: Array<Record<string, string>> = [];
    const fakeFetch: typeof fetch = async (_input, init) => {
      seenHeaders.push((init?.headers as Record<string, string>) ?? {});
      return new Response(JSON.stringify({ categories: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    const client = new StageManifestClient({ fetchImpl: fakeFetch });
    await client.taxonomy.listCategories();
    await client.taxonomy.createCategory({ name: 'Microphones' });

    expect(seenHeaders[0]['X-StageManifest-Request']).toBeUndefined();
    expect(seenHeaders[1]['X-StageManifest-Request']).toBe('1');
  });

  it('hydrates pinned events, locations, and instanceTimezone on cold offline launch', async () => {
    const failingFetch: typeof fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    const store = new AppStateStore({ fetchImpl: failingFetch, offlineMode: 'memory' });
    await store.offline.saveCatalogSnapshot({
      syncedAt: '2026-06-01T12:00:00.000Z',
      instanceTimezone: 'America/Los_Angeles',
      categories: [],
      models: [makeModelWithCost()],
      units: [],
      locations: [
        {
          id: 'loc-1',
          name: 'Main Shop',
          parentLocationId: null,
          notes: '',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      bulkStock: [],
      issues: [],
    });
    await store.offline.saveEventBundle({
      syncedAt: '2026-06-01T12:00:00.000Z',
      instanceTimezone: 'America/Los_Angeles',
      event: {
        id: 'ev-pinned',
        name: 'Offline Venue Gig',
        eventKind: 'gig',
        venue: 'Basement Hall',
        address: '',
        client: '',
        contactName: '',
        contactPhone: '',
        startAt: '2026-06-10T18:00:00.000Z',
        endAt: '2026-06-10T23:00:00.000Z',
        loadOutAt: null,
        returnAt: null,
        status: 'packing',
        packingSnapshotAt: '2026-06-10T10:00:00.000Z',
        notes: '',
        crewNotes: '',
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z',
      },
      items: [],
      assignments: [],
      containerOverrides: [],
      waivers: [],
      models: [makeModelWithCost()],
      units: [],
      categories: [],
      attachments: [],
      embeddedDocuments: [
        {
          id: 'ed-1',
          eventId: 'ev-pinned',
          appKind: 'stageplot',
          label: 'Main Stage',
          sortOrder: 0,
          revision: 1,
          documentJson: '{}',
          documentSha256: 'abc',
          summary: {
            schemaVersion: 1,
            appKind: 'stageplot',
            generatorVersion: 1,
            title: 'Main Stage',
            linkedModelDemands: [],
            cableRunDemands: [],
            capabilityDemands: [],
            preflight: { errorCount: 0, warningCount: 0, highlights: [] },
            unlinkedAdvisories: [],
          },
          summarySha256: 'def',
          derivedExports: null,
          updatedAt: '2026-06-01T12:00:00.000Z',
          updatedByUserId: null,
        },
      ],
    });

    await store.init();
    const snap = store.getSnapshot();
    expect(snap.offlineMode).toBe(true);
    expect(snap.instanceTimezone).toBe('America/Los_Angeles');
    expect(snap.locations).toHaveLength(1);
    expect(snap.events.map((e) => e.id)).toEqual(['ev-pinned']);
    expect(snap.models[0]!.defaultReplacementCostCents).toBeNull();
    const reloaded = await store.offline.loadEventBundle('ev-pinned');
    expect(reloaded?.embeddedDocuments?.map((d) => d.label)).toEqual(['Main Stage']);
    expect(reloaded?.models[0]?.defaultReplacementCostCents).toBeNull();
  });

  it('does not log out user on 401 invalid_credentials from password change', async () => {
    let unauthorizedCount = 0;
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/password')) {
        return new Response(
          JSON.stringify({
            error: { code: 'invalid_credentials', message: 'Current password is incorrect.' },
          }),
          { status: 401, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ error: { code: 'unauthenticated', message: 'Expired' } }),
        { status: 401, headers: { 'content-type': 'application/json' } },
      );
    };
    const client = new StageManifestClient({
      fetchImpl: mockFetch,
      onUnauthorized: () => {
        unauthorizedCount++;
      },
    });
    await expect(client.auth.changePassword('wrong', 'new-pass-123')).rejects.toThrow(
      'Current password is incorrect.',
    );
    expect(unauthorizedCount).toBe(0);

    await expect(client.auth.getMe()).rejects.toThrow('Expired');
    expect(unauthorizedCount).toBe(1);
  });

  it('supports login, refreshAll, offline event pinning/unpinning, online reconnect, and logout error handling', async () => {
    const model = makeModelWithCost();
    const archivedModel = { ...model, id: 'm2', archivedAt: '2026-03-01T00:00:00.000Z' };
    let refreshHits = 0;
    let logoutStatus = 204;

    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' },
        });
      if (url.endsWith('/api/auth/login')) {
        return json({
          user: { id: 'u1', email: 'admin@example.com', name: 'Admin', role: 'admin' },
        });
      }
      if (url.endsWith('/api/auth/logout')) {
        return logoutStatus === 204
          ? new Response(null, { status: 204 })
          : json({ error: { code: 'csrf_failed', message: 'Forbidden' } }, logoutStatus);
      }
      if (url.includes('/api/categories')) {
        refreshHits++;
        return json({ categories: [] });
      }
      if (url.includes('/api/manufacturers')) return json({ manufacturers: [] });
      if (url.includes('/api/suppliers')) return json({ suppliers: [] });
      if (url.includes('/api/locations')) return json({ locations: [] });
      if (url.includes('/api/signal-types')) return json({ signalTypes: [] });
      if (url.includes('/api/connector-types')) return json({ connectorTypes: [] });
      if (url.includes('/api/stand-types')) return json({ standTypes: [] });
      if (url.includes('/api/wireless-families')) return json({ wirelessFamilies: [] });
      if (url.includes('/api/models')) return json({ models: [model, archivedModel] });
      if (url.includes('/api/units')) return json({ units: [] });
      if (url.includes('/api/bulk-stock')) return json({ bulkStock: [] });
      if (url.includes('/api/kits')) return json({ kits: [], kitItems: [] });
      if (url.includes('/api/issues')) return json({ issues: [] });
      if (url.includes('/api/events')) return json({ events: [] });
      if (url.includes('/api/offline/event-bundle/ev-1')) {
        return json({
          syncedAt: '2026-06-01T00:00:00.000Z',
          event: {
            id: 'ev-1',
            name: 'Pinned Show',
            eventKind: 'gig',
            venue: 'Hall',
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
          models: [model],
          units: [],
          categories: [],
          attachments: [
            {
              id: 'att-1',
              entityType: 'model',
              entityId: 'm1',
              kind: 'manual_pdf',
              filename: 'manual.pdf',
              mimeType: 'application/pdf',
              byteSize: 123,
              sha256: 'abc',
              sourceUrl: null,
              createdAt: '2026-06-01T00:00:00.000Z',
            },
          ],
        });
      }
      return json({});
    };

    const store = new AppStateStore({ fetchImpl: fakeFetch, offlineMode: 'memory' });
    let updates = 0;
    const unsub = store.subscribe(() => {
      updates++;
    });
    store.setUnitSystem('metric');
    store.setTheme('dark');
    expect(store.getSnapshot().unitSystem).toBe('metric');
    expect(store.getSnapshot().theme).toBe('dark');
    expect(updates).toBeGreaterThanOrEqual(2);

    await store.login('admin@example.com', 'pass');
    expect(store.getSnapshot().authenticated).toBe(true);
    expect(store.getSnapshot().models).toHaveLength(1);
    expect(store.getSnapshot().allModels).toHaveLength(2);
    expect(
      (await store.offline.loadCatalogSnapshot())?.models[0]?.defaultReplacementCostCents,
    ).toBeNull();

    // Pin, refresh, and unpin offline event bundle, invoking attachment cache callback
    let cachedUrls: readonly string[] = [];
    await store.pinEventOffline('ev-1', async (urls) => {
      cachedUrls = urls;
    });
    expect(cachedUrls).toEqual(['/api/attachments/att-1/file']);
    expect(store.getSnapshot().pinnedEventIds).toEqual(['ev-1']);
    expect(await store.offline.loadAllEventBundles()).toHaveLength(1);

    let refreshedUrls: readonly string[] = [];
    const refreshedBundle = await store.refreshPinnedEvent('ev-1', async (urls) => {
      refreshedUrls = urls;
    });
    expect(refreshedBundle?.event.id).toBe('ev-1');
    expect(refreshedUrls).toEqual(['/api/attachments/att-1/file']);

    // Offline -> online reconnect triggers refreshAll
    const hitsBefore = refreshHits;
    store.setOnline(false);
    expect(store.getSnapshot().offlineMode).toBe(true);
    store.setOnline(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(store.getSnapshot().offlineMode).toBe(false);
    expect(refreshHits).toBeGreaterThan(hitsBefore);

    await store.unpinEventOffline('ev-1');
    expect(store.getSnapshot().pinnedEventIds).toEqual([]);
    expect(await store.offline.loadEventBundle('ev-1')).toBeNull();

    // Non-401 logout error surfaces without wiping local state
    logoutStatus = 403;
    await expect(store.logout()).rejects.toBeInstanceOf(ApiError);
    expect(store.getSnapshot().authenticated).toBe(true);

    logoutStatus = 204;
    await store.logout();
    expect(store.getSnapshot().authenticated).toBe(false);
    expect(store.getSnapshot().pendingEnrichmentCount).toBe(0);
    unsub();
  });

  it('tracks pendingEnrichmentCount for admins during refreshAll and via setPendingEnrichmentCount', async () => {
    const requestedUrls: string[] = [];
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      if (url.endsWith('/api/auth/me')) {
        return json({
          authenticated: true,
          hasUsers: true,
          user: { id: 'u-admin', email: 'a@test.local', name: 'Admin', role: 'admin' },
          instanceCurrency: 'USD',
          instanceTimezone: 'UTC',
          companyName: null,
        });
      }
      if (url.endsWith('/api/enrichment/pending-count')) {
        return json({
          count: 3,
          modelCount: 2,
          unitCount: 1,
          creationModelCount: 0,
          creationUnitCount: 0,
          creationBulkCount: 0,
        });
      }
      if (url.endsWith('/api/categories')) return json({ categories: [] });
      if (url.endsWith('/api/manufacturers')) return json({ manufacturers: [] });
      if (url.endsWith('/api/suppliers')) return json({ suppliers: [] });
      if (url.endsWith('/api/locations')) return json({ locations: [] });
      if (url.endsWith('/api/signal-types')) return json({ signalTypes: [] });
      if (url.endsWith('/api/connector-types')) return json({ connectorTypes: [] });
      if (url.endsWith('/api/stand-types')) return json({ standTypes: [] });
      if (url.endsWith('/api/wireless-families')) return json({ wirelessFamilies: [] });
      if (url.includes('/api/models')) return json({ models: [] });
      if (url.endsWith('/api/units')) return json({ units: [] });
      if (url.endsWith('/api/bulk-stock')) return json({ bulkStock: [] });
      if (url.endsWith('/api/kits')) return json({ kits: [], kitItems: [] });
      if (url.endsWith('/api/issues')) return json({ issues: [] });
      if (url.endsWith('/api/events')) return json({ events: [] });
      return json({});
    };

    const store = new AppStateStore({ fetchImpl: fakeFetch, offlineMode: 'memory' });
    await store.init();
    expect(store.getSnapshot().pendingEnrichmentCount).toBe(3);

    store.setPendingEnrichmentCount(1);
    expect(store.getSnapshot().pendingEnrichmentCount).toBe(1);
    store.setPendingEnrichmentCount(-5);
    expect(store.getSnapshot().pendingEnrichmentCount).toBe(0);

    requestedUrls.length = 0;
    await store.refresh('kits');
    expect(requestedUrls).toEqual(['/api/kits']);
  });

  it('debounces pinned offline event bundle refresh on units, bulkStock, kits, and events slices but not categories', async () => {
    vi.useFakeTimers();
    try {
      const model = makeModelWithCost();
      let bundleFetchCount = 0;
      const fakeFetch: typeof fetch = async (input) => {
        const url = String(input);
        const json = (body: unknown) =>
          new Response(JSON.stringify(body), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        if (url.endsWith('/api/auth/me')) {
          return json({
            authenticated: true,
            hasUsers: true,
            user: { id: 'u1', email: 'a@test.local', name: 'Admin', role: 'admin' },
            instanceCurrency: 'USD',
            instanceTimezone: 'UTC',
            companyName: null,
          });
        }
        if (url.endsWith('/api/categories')) return json({ categories: [] });
        if (url.endsWith('/api/manufacturers')) return json({ manufacturers: [] });
        if (url.endsWith('/api/suppliers')) return json({ suppliers: [] });
        if (url.endsWith('/api/locations')) return json({ locations: [] });
        if (url.endsWith('/api/signal-types')) return json({ signalTypes: [] });
        if (url.endsWith('/api/connector-types')) return json({ connectorTypes: [] });
        if (url.endsWith('/api/stand-types')) return json({ standTypes: [] });
        if (url.endsWith('/api/wireless-families')) return json({ wirelessFamilies: [] });
        if (url.includes('/api/models')) return json({ models: [model] });
        if (url.endsWith('/api/units')) return json({ units: [] });
        if (url.endsWith('/api/bulk-stock')) return json({ bulkStock: [] });
        if (url.endsWith('/api/kits')) return json({ kits: [], kitItems: [] });
        if (url.endsWith('/api/issues')) return json({ issues: [] });
        if (url.endsWith('/api/events')) return json({ events: [] });
        if (url.includes('/api/offline/event-bundle/ev-1')) {
          bundleFetchCount += 1;
          return json({
            syncedAt: '2026-06-01T00:00:00.000Z',
            event: {
              id: 'ev-1',
              name: 'Pinned Show',
              eventKind: 'gig',
              venue: 'Hall',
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
            models: [model],
            units: [],
            categories: [],
            attachments: [],
          });
        }
        return json({});
      };

      const store = new AppStateStore({ fetchImpl: fakeFetch, offlineMode: 'memory' });
      await store.init();
      await store.pinEventOffline('ev-1');
      bundleFetchCount = 0;

      // Categories-only refresh must NOT schedule a pinned bundle refresh
      await store.refresh('categories');
      await vi.advanceTimersByTimeAsync(300);
      expect(bundleFetchCount).toBe(0);

      // Each of units, bulkStock, kits, events triggers a debounced pinned bundle refresh
      for (const slice of ['units', 'bulkStock', 'kits', 'events'] as const) {
        const before = bundleFetchCount;
        await store.refresh(slice);
        await vi.advanceTimersByTimeAsync(250);
        expect(bundleFetchCount).toBe(before + 1);
      }

      // Rapid back-to-back refreshes coalesce into a single pinned bundle fetch
      const beforeCoalesced = bundleFetchCount;
      await store.refresh('units');
      await store.refresh('kits');
      await vi.advanceTimersByTimeAsync(250);
      expect(bundleFetchCount).toBe(beforeCoalesced + 1);

      // setOnline(false) cancels pending debounced pinned refresh and offlineMode suppresses new ones
      const beforeOffline = bundleFetchCount;
      await store.refresh('units');
      store.setOnline(false);
      await vi.advanceTimersByTimeAsync(250);
      expect(bundleFetchCount).toBe(beforeOffline);

      await store.refresh('events');
      await vi.advanceTimersByTimeAsync(250);
      expect(bundleFetchCount).toBe(beforeOffline);

      // Reconnect online and verify logout() cancels pending debounced pinned refresh
      store.setOnline(true);
      await vi.advanceTimersByTimeAsync(50);
      const beforeLogout = bundleFetchCount;
      await store.refresh('kits');
      await store.logout();
      await vi.advanceTimersByTimeAsync(250);
      expect(bundleFetchCount).toBe(beforeLogout);
    } finally {
      vi.useRealTimers();
    }
  });

  it('exposes composed StageManifestClient modules and AppStateStore domain facades', () => {
    const client = new StageManifestClient();
    expect(client.auth).toBeDefined();
    expect(client.taxonomy).toBeDefined();
    expect(client.catalog).toBeDefined();
    expect(client.units).toBeDefined();
    expect(client.events).toBeDefined();
    expect(client.embeddedDocs).toBeDefined();
    expect(client.enrichment).toBeDefined();
    expect(client.shares).toBeDefined();

    const store = new AppStateStore({ offlineMode: 'memory' });
    expect(store.auth).toBeDefined();
    expect(store.taxonomy).toBeDefined();
    expect(store.catalog).toBeDefined();
    expect(store.units).toBeDefined();
    expect(store.events).toBeDefined();
    expect(store.enrichment).toBeDefined();
    expect(store.shares).toBeDefined();
  });

  it('clears pinnedRefreshTimer on handleUnauthorized() and avoids duplicate pin refresh in refreshAll()', async () => {
    vi.useFakeTimers();
    try {
      const model = makeModelWithCost();
      let bundleFetchCount = 0;
      let returnUnauthorized = false;
      const fakeFetch: typeof fetch = async (input) => {
        const url = String(input);
        const json = (body: unknown, status = 200) =>
          new Response(JSON.stringify(body), {
            status,
            headers: { 'Content-Type': 'application/json' },
          });
        if (returnUnauthorized) {
          return json({ error: { code: 'unauthorized', message: 'Expired' } }, 401);
        }
        if (url.endsWith('/api/auth/me')) {
          return json({
            authenticated: true,
            hasUsers: true,
            user: { id: 'u1', email: 'a@test.local', name: 'Admin', role: 'admin' },
            instanceCurrency: 'USD',
            instanceTimezone: 'UTC',
            companyName: null,
          });
        }
        if (url.endsWith('/api/categories')) return json({ categories: [] });
        if (url.endsWith('/api/manufacturers')) return json({ manufacturers: [] });
        if (url.endsWith('/api/suppliers')) return json({ suppliers: [] });
        if (url.endsWith('/api/locations')) return json({ locations: [] });
        if (url.endsWith('/api/signal-types')) return json({ signalTypes: [] });
        if (url.endsWith('/api/connector-types')) return json({ connectorTypes: [] });
        if (url.endsWith('/api/stand-types')) return json({ standTypes: [] });
        if (url.endsWith('/api/wireless-families')) return json({ wirelessFamilies: [] });
        if (url.includes('/api/models')) return json({ models: [model] });
        if (url.endsWith('/api/units')) return json({ units: [] });
        if (url.endsWith('/api/bulk-stock')) return json({ bulkStock: [] });
        if (url.endsWith('/api/kits')) return json({ kits: [], kitItems: [] });
        if (url.endsWith('/api/issues')) return json({ issues: [] });
        if (url.endsWith('/api/events')) return json({ events: [] });
        if (url.includes('/api/offline/event-bundle/ev-1')) {
          bundleFetchCount += 1;
          return json({
            syncedAt: '2026-06-01T00:00:00.000Z',
            event: {
              id: 'ev-1',
              name: 'Pinned Show',
              eventKind: 'gig',
              venue: 'Hall',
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
            models: [model],
            units: [],
            categories: [],
            attachments: [],
          });
        }
        return json({});
      };

      const store = new AppStateStore({ fetchImpl: fakeFetch, offlineMode: 'memory' });
      await store.init();
      await store.pinEventOffline('ev-1');
      bundleFetchCount = 0;

      // refreshAll() fetches pinned bundle once immediately and must NOT fire a duplicate debounced refresh
      await store.refreshAll();
      expect(bundleFetchCount).toBe(1);
      await vi.advanceTimersByTimeAsync(300);
      expect(bundleFetchCount).toBe(1);

      // Schedule a debounced pinned refresh via units slice, then trigger 401 -> handleUnauthorized()
      await store.refresh('units');
      returnUnauthorized = true;
      await expect(store.taxonomy.createCategory({ name: 'Should401' })).rejects.toBeInstanceOf(
        ApiError,
      );
      expect(store.getSnapshot().authenticated).toBe(false);

      await vi.advanceTimersByTimeAsync(300);
      expect(bundleFetchCount).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('refreshes exact slices once per domain mutation without redundant double-refreshes', async () => {
    const requestedUrls: string[] = [];
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      if (url.endsWith('/api/events')) return json({ events: [] });
      if (url.endsWith('/api/units')) return json({ units: [] });
      if (url.endsWith('/api/bulk-stock')) return json({ bulkStock: [] });
      if (url.includes('/api/models')) return json({ models: [] });
      if (url.endsWith('/api/categories')) return json({ categories: [] });
      return json({
        event: { id: 'ev-1' },
        model: { id: 'm-1' },
        unit: { id: 'u-1' },
        category: { id: 'c-1' },
      });
    };

    const store = new AppStateStore({ fetchImpl: fakeFetch, offlineMode: 'memory' });

    requestedUrls.length = 0;
    await store.events.createEvent({
      name: 'Gig',
      startAt: '2026-06-10T18:00:00.000Z',
      endAt: '2026-06-10T23:00:00.000Z',
    });
    expect(requestedUrls).toEqual(['/api/events', '/api/events']);

    requestedUrls.length = 0;
    await store.events.transitionEvent('ev-1', { targetStatus: 'packing' });
    expect(requestedUrls).toEqual([
      '/api/events/ev-1/transition',
      '/api/units',
      '/api/bulk-stock',
      '/api/events',
    ]);

    requestedUrls.length = 0;
    await store.catalog.createModel({
      name: 'SM58',
      categoryId: 'cat-mic',
      trackingMode: 'serialized',
    });
    expect(requestedUrls).toEqual(['/api/models', '/api/models?includeArchived=true']);

    requestedUrls.length = 0;
    await store.units.createUnit({ modelId: 'm-1', assetTag: '00010' });
    expect(requestedUrls).toEqual(['/api/units', '/api/units']);

    requestedUrls.length = 0;
    await store.taxonomy.createCategory({ name: 'Microphones' });
    expect(requestedUrls).toEqual(['/api/categories', '/api/categories']);
  });
});
