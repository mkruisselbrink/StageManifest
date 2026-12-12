// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit tests for `@stagemanifest/state`: HTTP client CSRF headers, cost-free
 * offline mirror (`memory` fallback), `401` cache preservation, and logout wipe.
 */

import type { ItemModel } from '@stagemanifest/core';
import { describe, expect, it } from 'vitest';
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
    await expect(store.client.createCategory({ name: 'Test' })).rejects.toBeInstanceOf(ApiError);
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
    await client.listCategories();
    await client.createCategory({ name: 'Microphones' });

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
    });

    await store.init();
    const snap = store.getSnapshot();
    expect(snap.offlineMode).toBe(true);
    expect(snap.instanceTimezone).toBe('America/Los_Angeles');
    expect(snap.locations).toHaveLength(1);
    expect(snap.events.map((e) => e.id)).toEqual(['ev-pinned']);
    expect(snap.models[0]!.defaultReplacementCostCents).toBeNull();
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
    await expect(client.changePassword('wrong', 'new-pass-123')).rejects.toThrow(
      'Current password is incorrect.',
    );
    expect(unauthorizedCount).toBe(0);

    await expect(client.getMe()).rejects.toThrow('Expired');
    expect(unauthorizedCount).toBe(1);
  });
});
