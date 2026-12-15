// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Cost-free read-only offline venue mirror backed by IndexedDB in the browser
 * and an automatic `'memory'` fallback in Node test environments.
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
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(mode: 'auto' | 'indexeddb' | 'memory' = 'auto') {
    if (mode === 'memory') {
      this.mode = 'memory';
    } else if (mode === 'indexeddb' || typeof globalThis.indexedDB !== 'undefined') {
      this.mode = typeof globalThis.indexedDB !== 'undefined' ? 'indexeddb' : 'memory';
    } else {
      this.mode = 'memory';
    }
  }

  /** Returns the active storage backend (`'indexeddb'` or `'memory'`). */
  public get backend(): 'indexeddb' | 'memory' {
    return this.mode;
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) db.createObjectStore(STORE_KV);
        if (!db.objectStoreNames.contains(STORE_BUNDLES)) db.createObjectStore(STORE_BUNDLES);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
    });
    return this.dbPromise;
  }

  private async idbGet<T>(storeName: string, key: string): Promise<T | null> {
    const db = await this.openDb();
    return new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  private async idbPut(storeName: string, key: string, value: unknown): Promise<void> {
    const db = await this.openDb();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private async idbDelete(storeName: string, key: string): Promise<void> {
    const db = await this.openDb();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private async idbKeys(storeName: string): Promise<string[]> {
    const db = await this.openDb();
    return new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAllKeys();
      req.onsuccess = () => resolve((req.result as string[]) ?? []);
      req.onerror = () => reject(req.error);
    });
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
    await this.idbPut(STORE_KV, 'catalog_snapshot', clean);
  }

  /** Loads the cached cost-free catalog snapshot, or `null` if none exists. */
  public async loadCatalogSnapshot(): Promise<OfflineCatalogSnapshot | null> {
    if (this.mode === 'memory') {
      return (this.memKv.get('catalog_snapshot') as OfflineCatalogSnapshot | undefined) ?? null;
    }
    return this.idbGet<OfflineCatalogSnapshot>(STORE_KV, 'catalog_snapshot');
  }

  /** Pins a cost-free event bundle for offline venue read-only access. */
  public async saveEventBundle(bundle: OfflineEventBundle): Promise<void> {
    const clean = stripCostsFromBundle(bundle);
    if (this.mode === 'memory') {
      this.memBundles.set(bundle.event.id, clean);
      return;
    }
    await this.idbPut(STORE_BUNDLES, bundle.event.id, clean);
  }

  /** Loads a pinned event bundle by `eventId`, or `null` if not pinned. */
  public async loadEventBundle(eventId: string): Promise<OfflineEventBundle | null> {
    if (this.mode === 'memory') {
      return this.memBundles.get(eventId) ?? null;
    }
    return this.idbGet<OfflineEventBundle>(STORE_BUNDLES, eventId);
  }

  /** Removes a pinned event bundle. */
  public async removeEventBundle(eventId: string): Promise<void> {
    if (this.mode === 'memory') {
      this.memBundles.delete(eventId);
      return;
    }
    await this.idbDelete(STORE_BUNDLES, eventId);
  }

  /** Lists all pinned event IDs stored offline. */
  public async listPinnedEventIds(): Promise<string[]> {
    if (this.mode === 'memory') {
      return Array.from(this.memBundles.keys());
    }
    return this.idbKeys(STORE_BUNDLES);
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
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_KV, STORE_BUNDLES], 'readwrite');
      tx.objectStore(STORE_KV).clear();
      tx.objectStore(STORE_BUNDLES).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
