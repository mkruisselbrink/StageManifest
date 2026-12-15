// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Cost-free read-only offline venue mirror backed by `stagebus/state` (`IdbRepository`)
 * in the browser and an automatic `'memory'` fallback in Node test environments.
 */

import type {
  AssetUnit,
  BulkStock,
  Category,
  ConnectorTypeRecord,
  ItemModel,
  Kit,
  KitItem,
  Location,
  Manufacturer,
  SignalTypeRecord,
  StandTypeRecord,
  Supplier,
  UnitIssue,
} from '@stagemanifest/core';
import { IdbRepository } from 'stagebus/state';
import type { OfflineEventBundle } from './http-client.js';

const DB_NAME = 'stagemanifest-offline-v1';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_BUNDLES = 'event_bundles';

/** Cost-free catalog snapshot stored in the offline mirror. */
export interface OfflineCatalogSnapshot {
  readonly syncedAt: string;
  readonly instanceTimezone?: string;
  readonly categories: readonly Category[];
  readonly manufacturers?: readonly Manufacturer[];
  readonly suppliers?: readonly Supplier[];
  readonly signalTypes?: readonly SignalTypeRecord[];
  readonly connectorTypes?: readonly ConnectorTypeRecord[];
  readonly standTypes?: readonly StandTypeRecord[];
  readonly models: readonly ItemModel[];
  readonly units: readonly AssetUnit[];
  readonly locations?: readonly Location[];
  readonly bulkStock?: readonly BulkStock[];
  readonly kits?: readonly Kit[];
  readonly kitItems?: readonly KitItem[];
  readonly issues?: readonly UnitIssue[];
}

/** Defensively strips all financial cost fields before persisting offline. */
function stripCostsFromModels(models: readonly ItemModel[]): ItemModel[] {
  return models.map((m) => ({ ...m, defaultReplacementCostCents: null }));
}

/** Defensively strips all purchase cost, order, and date fields from units before persisting offline. */
function stripCostsFromUnits(units: readonly AssetUnit[]): AssetUnit[] {
  return units.map((u) => ({
    ...u,
    purchaseCostCents: null,
    orderNumber: null,
    purchaseDate: null,
  }));
}

function stripCostsFromBundle(bundle: OfflineEventBundle): OfflineEventBundle {
  return {
    ...bundle,
    models: stripCostsFromModels(bundle.models),
    units: stripCostsFromUnits(bundle.units),
  };
}

/** Read-only offline storage adapter supporting `'indexeddb'` and `'memory'` backends. */
export class OfflineMirrorStore {
  private readonly mode: 'indexeddb' | 'memory';
  private readonly memKv = new Map<string, unknown>();
  private readonly memBundles = new Map<string, OfflineEventBundle>();
  private readonly repo: IdbRepository;

  constructor(mode: 'auto' | 'indexeddb' | 'memory' = 'auto') {
    if (mode === 'memory') {
      this.mode = 'memory';
    } else if (mode === 'indexeddb' || typeof globalThis.indexedDB !== 'undefined') {
      this.mode = typeof globalThis.indexedDB !== 'undefined' ? 'indexeddb' : 'memory';
    } else {
      this.mode = 'memory';
    }
    this.repo = new IdbRepository({
      dbName: DB_NAME,
      dbVersion: DB_VERSION,
      stores: [STORE_KV, STORE_BUNDLES],
      keyPath: null,
      fallbackMode: 'memory',
    });
  }

  /** Returns the active storage backend (`'indexeddb'` or `'memory'`). */
  public get backend(): 'indexeddb' | 'memory' {
    return this.mode;
  }

  /** Saves a cost-free catalog snapshot for offline browsing. */
  public async saveCatalogSnapshot(snapshot: OfflineCatalogSnapshot): Promise<void> {
    const clean: OfflineCatalogSnapshot = {
      syncedAt: snapshot.syncedAt,
      ...(snapshot.instanceTimezone ? { instanceTimezone: snapshot.instanceTimezone } : {}),
      categories: snapshot.categories,
      ...(snapshot.manufacturers ? { manufacturers: snapshot.manufacturers } : {}),
      ...(snapshot.suppliers ? { suppliers: snapshot.suppliers } : {}),
      ...(snapshot.signalTypes ? { signalTypes: snapshot.signalTypes } : {}),
      ...(snapshot.connectorTypes ? { connectorTypes: snapshot.connectorTypes } : {}),
      ...(snapshot.standTypes ? { standTypes: snapshot.standTypes } : {}),
      models: stripCostsFromModels(snapshot.models),
      units: stripCostsFromUnits(snapshot.units),
      ...(snapshot.locations ? { locations: snapshot.locations } : {}),
      ...(snapshot.bulkStock ? { bulkStock: snapshot.bulkStock } : {}),
      ...(snapshot.kits ? { kits: snapshot.kits } : {}),
      ...(snapshot.kitItems ? { kitItems: snapshot.kitItems } : {}),
      ...(snapshot.issues ? { issues: snapshot.issues } : {}),
    };
    if (this.mode === 'memory') {
      this.memKv.set('catalog_snapshot', clean);
      return;
    }
    await this.repo.put(STORE_KV, clean, 'catalog_snapshot');
  }

  /** Loads the cached cost-free catalog snapshot, or `null` if none exists. */
  public async loadCatalogSnapshot(): Promise<OfflineCatalogSnapshot | null> {
    if (this.mode === 'memory') {
      return (this.memKv.get('catalog_snapshot') as OfflineCatalogSnapshot | undefined) ?? null;
    }
    return (await this.repo.get<OfflineCatalogSnapshot>(STORE_KV, 'catalog_snapshot')) ?? null;
  }

  /** Pins a cost-free event bundle for offline venue read-only access. */
  public async saveEventBundle(bundle: OfflineEventBundle): Promise<void> {
    const clean = stripCostsFromBundle(bundle);
    if (this.mode === 'memory') {
      this.memBundles.set(bundle.event.id, clean);
      return;
    }
    await this.repo.put(STORE_BUNDLES, clean, bundle.event.id);
  }

  /** Loads a pinned event bundle by `eventId`, or `null` if not pinned. */
  public async loadEventBundle(eventId: string): Promise<OfflineEventBundle | null> {
    if (this.mode === 'memory') {
      return this.memBundles.get(eventId) ?? null;
    }
    return (await this.repo.get<OfflineEventBundle>(STORE_BUNDLES, eventId)) ?? null;
  }

  /** Removes a pinned event bundle. */
  public async removeEventBundle(eventId: string): Promise<void> {
    if (this.mode === 'memory') {
      this.memBundles.delete(eventId);
      return;
    }
    await this.repo.delete(STORE_BUNDLES, eventId);
  }

  /** Lists all pinned event IDs stored offline. */
  public async listPinnedEventIds(): Promise<string[]> {
    if (this.mode === 'memory') {
      return Array.from(this.memBundles.keys());
    }
    return this.repo.getAllKeys(STORE_BUNDLES);
  }

  /** Loads all pinned event bundles currently cached offline. */
  public async loadAllEventBundles(): Promise<OfflineEventBundle[]> {
    const ids = await this.listPinnedEventIds();
    const bundles = await Promise.all(ids.map((id) => this.loadEventBundle(id)));
    return bundles.filter((b): b is OfflineEventBundle => b !== null);
  }

  /** Wipes all offline caches — called ONLY on explicit user logout (never on `401`). */
  public async clearAll(): Promise<void> {
    if (this.mode === 'memory') {
      this.memKv.clear();
      this.memBundles.clear();
      return;
    }
    await this.repo.clearAll([STORE_KV, STORE_BUNDLES]);
  }
}
