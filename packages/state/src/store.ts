// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Framework-agnostic reactive application state store (`AppStateStore`) combining
 * `StageManifestClient` with the cost-free read-only `OfflineMirrorStore`.
 */

import {
  DEFAULT_AUTO_TAG_FORMAT,
  DEFAULT_CONNECTOR_TYPES,
  DEFAULT_SIGNAL_TYPES,
  DEFAULT_STAND_TYPES,
  DEFAULT_WIRELESS_FAMILIES,
} from '@stagemanifest/core';
import type {
  AssetUnit,
  AutoTagFormat,
  BulkStock,
  Category,
  ConnectorTypeRecord,
  ItemModel,
  Kit,
  KitItem,
  Location,
  Manufacturer,
  SignalTypeRecord,
  StageEvent,
  StandTypeRecord,
  Supplier,
  UnitIssue,
  UnitSystem,
  UserSummary,
  WirelessFamilyRecord,
} from '@stagemanifest/core';
import { ApiError, StageManifestClient, type OfflineEventBundle } from './http-client.js';
import { OfflineMirrorStore } from './offline-store.js';
import { StoreAuthActions } from './store/auth.js';
import { StoreCatalogActions } from './store/catalog.js';
import type { StoreDomainContext } from './store/context.js';
import { StoreEnrichmentActions } from './store/enrichment.js';
import { StoreEventsActions } from './store/events.js';
import { StorePatchActions } from './store/patch.js';
import { StoreSharesActions } from './store/shares.js';
import { createInitialAppState, toOfflineCatalogSnapshot } from './store/snapshot.js';
import { StoreTaxonomyActions } from './store/taxonomy.js';
import { StoreUnitsActions } from './store/units.js';

/** Theme preference stored in browser localStorage. */
export type ThemeMode = 'system' | 'light' | 'dark';

/** Domain slices that can be refreshed individually via `AppStateStore.refresh()`. */
export type RefreshSlice =
  | 'categories'
  | 'manufacturers'
  | 'suppliers'
  | 'locations'
  | 'signalTypes'
  | 'connectorTypes'
  | 'standTypes'
  | 'wirelessFamilies'
  | 'models'
  | 'units'
  | 'bulkStock'
  | 'kits'
  | 'issues'
  | 'events'
  | 'enrichmentCount';

const ALL_REFRESH_SLICES: readonly RefreshSlice[] = [
  'categories',
  'manufacturers',
  'suppliers',
  'locations',
  'signalTypes',
  'connectorTypes',
  'standTypes',
  'wirelessFamilies',
  'models',
  'units',
  'bulkStock',
  'kits',
  'issues',
  'events',
  'enrichmentCount',
];

/** Complete immutable snapshot of application UI state. */
export interface AppStateSnapshot {
  readonly authLoading: boolean;
  readonly authenticated: boolean;
  readonly hasUsers: boolean;
  readonly user: UserSummary | null;
  readonly instanceCurrency: string;
  readonly instanceTimezone: string;
  readonly companyName: string | null;
  readonly autoTagFormat: AutoTagFormat;
  readonly offlineMode: boolean;
  readonly pinnedEventIds: readonly string[];
  readonly categories: readonly Category[];
  readonly manufacturers: readonly Manufacturer[];
  readonly suppliers: readonly Supplier[];
  readonly locations: readonly Location[];
  readonly signalTypes: readonly SignalTypeRecord[];
  readonly connectorTypes: readonly ConnectorTypeRecord[];
  readonly standTypes: readonly StandTypeRecord[];
  readonly wirelessFamilies: readonly WirelessFamilyRecord[];
  /** Active (non-archived) catalog models for browsing and creation pickers. */
  readonly models: readonly ItemModel[];
  /** All models including archived records, for resolving existing unit/bulk/kit references. */
  readonly allModels: readonly ItemModel[];
  readonly units: readonly AssetUnit[];
  readonly bulkStock: readonly BulkStock[];
  readonly kits: readonly Kit[];
  readonly kitItems: readonly KitItem[];
  readonly issues: readonly UnitIssue[];
  readonly events: readonly StageEvent[];
  readonly pendingEnrichmentCount: number;
  readonly unitSystem: UnitSystem;
  readonly theme: ThemeMode;
  readonly lastSyncedAt: string | null;
}

/** Listener invoked whenever `AppStateStore` state changes. */
export type StoreListener = (state: AppStateSnapshot) => void;

/** Reactive, zero-DOM state store for StageManifest web and test consumers. */
export class AppStateStore {
  private readonly client: StageManifestClient;
  public readonly offline: OfflineMirrorStore;
  public readonly auth: StoreAuthActions;
  public readonly taxonomy: StoreTaxonomyActions;
  public readonly catalog: StoreCatalogActions;
  public readonly units: StoreUnitsActions;
  public readonly events: StoreEventsActions;
  public readonly patch: StorePatchActions;
  public readonly enrichment: StoreEnrichmentActions;
  public readonly shares: StoreSharesActions;
  private readonly listeners = new Set<StoreListener>();
  private state: AppStateSnapshot;
  private pinnedRefreshTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    options: {
      readonly baseUrl?: string;
      readonly fetchImpl?: typeof fetch;
      readonly offlineMode?: 'auto' | 'indexeddb' | 'memory';
    } = {},
  ) {
    this.offline = new OfflineMirrorStore(options.offlineMode ?? 'auto');
    this.client = new StageManifestClient({
      baseUrl: options.baseUrl,
      fetchImpl: options.fetchImpl,
      onUnauthorized: () => this.handleUnauthorized(),
    });
    const ctx: StoreDomainContext = {
      client: this.client,
      refresh: (...slices) => this.refresh(...slices),
    };
    this.auth = new StoreAuthActions(ctx);
    this.taxonomy = new StoreTaxonomyActions(ctx);
    this.catalog = new StoreCatalogActions(ctx);
    this.units = new StoreUnitsActions(ctx);
    this.events = new StoreEventsActions(ctx);
    this.patch = new StorePatchActions(ctx);
    this.enrichment = new StoreEnrichmentActions(ctx);
    this.shares = new StoreSharesActions(ctx);
    this.state = createInitialAppState();
  }

  /** Builds a relative or absolute URL for an attachment file download. */
  public attachmentFileUrl(attachmentId: string): string {
    return this.client.attachmentFileUrl(attachmentId);
  }

  /** Builds a relative or absolute URL for an admin-only staged enrichment attachment preview. */
  public stagedAttachmentFileUrl(attachmentId: string): string {
    return this.client.stagedAttachmentFileUrl(attachmentId);
  }

  /** Returns the current immutable state snapshot. */
  public getSnapshot(): AppStateSnapshot {
    return this.state;
  }

  /** Subscribes to state updates and returns an unsubscribe callback. */
  public subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private setState(patch: Partial<AppStateSnapshot>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  /** Updates online/offline connectivity state and re-validates session on reconnect. */
  public setOnline(online: boolean): void {
    if (!online) {
      this.clearPinnedRefreshTimer();
      this.setState({ offlineMode: true });
      return;
    }
    if (this.state.offlineMode && !this.state.authenticated) {
      void this.init();
      return;
    }
    const wasOffline = this.state.offlineMode;
    this.setState({ offlineMode: false });
    if (wasOffline && this.state.authenticated) {
      void this.refreshAll().catch(() => {
        // Ignore transient reconnect error; next action will surface status
      });
    }
  }

  /** Updates display unit system (`imperial` or `metric`). */
  public setUnitSystem(unitSystem: UnitSystem): void {
    this.setState({ unitSystem });
  }

  /** Updates UI theme preference (`system`, `light`, or `dark`). */
  public setTheme(theme: ThemeMode): void {
    this.setState({ theme });
  }

  /** Updates the cached count of pending model + unit enrichment proposals for the admin sidebar. */
  public setPendingEnrichmentCount(pendingEnrichmentCount: number): void {
    const clamped = Math.max(0, Math.floor(pendingEnrichmentCount));
    if (clamped !== this.state.pendingEnrichmentCount) {
      this.setState({ pendingEnrichmentCount: clamped });
    }
  }

  /** Persists admin instance settings (such as Company / Organization Name) and updates local state. */
  public async updateCompanyName(companyName: string | null): Promise<string | null> {
    const res = await this.client.auth.updateSettings({ companyName });
    this.setState({ companyName: res.companyName, autoTagFormat: res.autoTagFormat });
    return res.companyName;
  }

  /** Persists the admin auto-allocated asset tag format (prefix, start, width) and updates local state. */
  public async updateAutoTagFormat(autoTagFormat: Partial<AutoTagFormat>): Promise<AutoTagFormat> {
    const res = await this.client.auth.updateSettings({ autoTagFormat });
    this.setState({ autoTagFormat: res.autoTagFormat });
    return res.autoTagFormat;
  }

  /**
   * Handles a `401` unauthorized response: marks the user unauthenticated so the
   * login screen is shown, while preserving offline pinned bundles.
   */
  public handleUnauthorized(): void {
    this.clearPinnedRefreshTimer();
    this.setState({
      authLoading: false,
      authenticated: false,
      user: null,
    });
  }

  /** Bootstraps auth state from `/api/auth/me` or falls back to cached offline data. */
  public async init(): Promise<void> {
    const pinnedEventIds = await this.offline.listPinnedEventIds();
    this.setState({ pinnedEventIds });

    try {
      const me = await this.client.auth.getMe();
      this.setState({
        authLoading: false,
        authenticated: me.authenticated,
        hasUsers: me.hasUsers,
        user: me.user ?? null,
        instanceCurrency: me.instanceCurrency,
        instanceTimezone: me.instanceTimezone,
        companyName: me.companyName ?? null,
        autoTagFormat: me.autoTagFormat ?? DEFAULT_AUTO_TAG_FORMAT,
        offlineMode: false,
      });
      if (me.authenticated) {
        await this.refreshAll();
      }
    } catch {
      const [cached, bundles] = await Promise.all([
        this.offline.loadCatalogSnapshot(),
        Promise.all(pinnedEventIds.map((id) => this.offline.loadEventBundle(id))),
      ]);
      const validBundles = bundles.filter((b): b is OfflineEventBundle => b !== null);
      const firstBundle = validBundles[0] ?? null;
      const pinnedEvents = validBundles
        .map((b) => b.event)
        .sort((a, b) => a.startAt.localeCompare(b.startAt));
      const cachedModels = cached?.models ?? firstBundle?.models ?? this.state.allModels;
      this.setState({
        authLoading: false,
        offlineMode: true,
        instanceTimezone:
          cached?.instanceTimezone ?? firstBundle?.instanceTimezone ?? this.state.instanceTimezone,
        categories: cached?.categories ?? firstBundle?.categories ?? this.state.categories,
        manufacturers: cached?.manufacturers ?? this.state.manufacturers,
        suppliers: cached?.suppliers ?? this.state.suppliers,
        signalTypes: cached?.signalTypes ?? this.state.signalTypes,
        connectorTypes: cached?.connectorTypes ?? this.state.connectorTypes,
        standTypes: cached?.standTypes ?? this.state.standTypes,
        wirelessFamilies: cached?.wirelessFamilies ?? this.state.wirelessFamilies,
        models: cachedModels.filter((m) => m.archivedAt === null),
        allModels: cachedModels,
        units: cached?.units ?? firstBundle?.units ?? this.state.units,
        locations: cached?.locations ?? firstBundle?.locations ?? this.state.locations,
        bulkStock: cached?.bulkStock ?? firstBundle?.bulkStock ?? this.state.bulkStock,
        kits: cached?.kits ?? this.state.kits,
        kitItems: cached?.kitItems ?? this.state.kitItems,
        issues: cached?.issues ?? firstBundle?.issues ?? this.state.issues,
        events: pinnedEvents.length > 0 ? pinnedEvents : this.state.events,
        lastSyncedAt: cached?.syncedAt ?? firstBundle?.syncedAt ?? this.state.lastSyncedAt,
      });
    }
  }

  /** Logs in via email/password and immediately loads catalog and events. */
  public async login(email: string, password: string): Promise<void> {
    const res = await this.client.auth.login(email, password);
    this.setState({
      authLoading: false,
      authenticated: true,
      hasUsers: true,
      user: res.user,
      offlineMode: false,
    });
    await this.refreshAll();
  }

  /**
   * Explicit user logout: calls `POST /api/auth/logout` AND wipes all offline
   * IndexedDB caches. Surfaces non-401 HTTP errors so CSRF/server
   * failures do not silently leave an active session cookie behind.
   */
  public async logout(onClearManualCache?: () => Promise<void>): Promise<void> {
    this.clearPinnedRefreshTimer();
    try {
      await this.client.auth.logout();
    } catch (err) {
      if (err instanceof ApiError && err.status !== 401) {
        throw err;
      }
      // Offline network error or already-expired 401: proceed with local wipe
    }
    await this.offline.clearAll();
    if (onClearManualCache) {
      await onClearManualCache();
    }
    this.setState({
      authenticated: false,
      user: null,
      pinnedEventIds: [],
      categories: [],
      manufacturers: [],
      suppliers: [],
      locations: [],
      signalTypes: DEFAULT_SIGNAL_TYPES,
      connectorTypes: DEFAULT_CONNECTOR_TYPES,
      standTypes: DEFAULT_STAND_TYPES,
      wirelessFamilies: DEFAULT_WIRELESS_FAMILIES,
      models: [],
      allModels: [],
      units: [],
      bulkStock: [],
      kits: [],
      kitItems: [],
      issues: [],
      events: [],
      pendingEnrichmentCount: 0,
      lastSyncedAt: null,
    });
  }

  /** Refreshes only the specified domain slices from the server and persists the offline mirror. */
  public async refresh(...slices: readonly RefreshSlice[]): Promise<void> {
    const requested = new Set<RefreshSlice>(slices.length > 0 ? slices : ALL_REFRESH_SLICES);
    const isAdmin = this.state.user?.role === 'admin';
    const patch: Record<string, unknown> = {};
    const tasks: Promise<void>[] = [];

    const run = <T>(
      slice: RefreshSlice,
      fetcher: () => Promise<T>,
      apply: (res: T) => void,
    ): void => {
      if (!requested.has(slice)) return;
      tasks.push(fetcher().then(apply));
    };

    run(
      'categories',
      () => this.client.taxonomy.listCategories(),
      (r) => (patch.categories = r.categories),
    );
    run(
      'manufacturers',
      () => this.client.taxonomy.listManufacturers(),
      (r) => (patch.manufacturers = r.manufacturers),
    );
    run(
      'suppliers',
      () => this.client.taxonomy.listSuppliers(),
      (r) => (patch.suppliers = r.suppliers),
    );
    run(
      'locations',
      () => this.client.taxonomy.listLocations(),
      (r) => (patch.locations = r.locations),
    );
    run(
      'signalTypes',
      () => this.client.taxonomy.listSignalTypes(),
      (r) => (patch.signalTypes = r.signalTypes),
    );
    run(
      'connectorTypes',
      () => this.client.taxonomy.listConnectorTypes(),
      (r) => (patch.connectorTypes = r.connectorTypes),
    );
    run(
      'standTypes',
      () => this.client.taxonomy.listStandTypes(),
      (r) => (patch.standTypes = r.standTypes),
    );
    run(
      'wirelessFamilies',
      () => this.client.taxonomy.listWirelessFamilies(),
      (r) => (patch.wirelessFamilies = r.wirelessFamilies),
    );
    run(
      'models',
      () => this.client.catalog.listModels('includeArchived=true'),
      (r) => {
        patch.allModels = r.models;
        patch.models = r.models.filter((m) => m.archivedAt === null);
      },
    );
    run(
      'units',
      () => this.client.units.listUnits(),
      (r) => (patch.units = r.units),
    );
    run(
      'bulkStock',
      () => this.client.units.listBulkStock(),
      (r) => (patch.bulkStock = r.bulkStock),
    );
    run(
      'kits',
      () => this.client.units.listKits(),
      (r) => {
        patch.kits = r.kits;
        patch.kitItems = r.kitItems;
      },
    );
    run(
      'issues',
      () => this.client.units.listIssues(),
      (r) => (patch.issues = r.issues),
    );
    run(
      'events',
      () => this.client.events.listEvents(),
      (r) => (patch.events = r.events),
    );
    run(
      'enrichmentCount',
      () =>
        isAdmin
          ? this.client.enrichment.getPendingEnrichmentCount().catch(() => ({ count: 0 }))
          : Promise.resolve({ count: 0 }),
      (r) => (patch.pendingEnrichmentCount = r.count),
    );

    await Promise.all(tasks);
    const syncedAt = new Date().toISOString();
    patch.lastSyncedAt = syncedAt;
    this.setState(patch as Partial<AppStateSnapshot>);

    const next = this.state;
    await this.offline.saveCatalogSnapshot(toOfflineCatalogSnapshot(syncedAt, next));

    if (
      next.pinnedEventIds.length > 0 &&
      !next.offlineMode &&
      (requested.has('units') ||
        requested.has('bulkStock') ||
        requested.has('kits') ||
        requested.has('events'))
    ) {
      this.schedulePinnedEventRefresh();
    }
  }

  private clearPinnedRefreshTimer(): void {
    if (this.pinnedRefreshTimer !== null) {
      clearTimeout(this.pinnedRefreshTimer);
      this.pinnedRefreshTimer = null;
    }
  }

  private schedulePinnedEventRefresh(): void {
    this.clearPinnedRefreshTimer();
    if (this.state.pinnedEventIds.length === 0 || this.state.offlineMode) return;
    this.pinnedRefreshTimer = setTimeout(() => {
      this.pinnedRefreshTimer = null;
      const pinnedIds = this.state.pinnedEventIds;
      if (pinnedIds.length === 0 || this.state.offlineMode) return;
      void Promise.allSettled(pinnedIds.map((id) => this.refreshPinnedEvent(id)));
    }, 200);
  }

  /** Refreshes catalog, taxonomy, kits, issues, and events from the server and updates offline mirror. */
  public async refreshAll(): Promise<void> {
    await this.refresh(...ALL_REFRESH_SLICES);
    this.clearPinnedRefreshTimer();
    // Best-effort refresh of any already-pinned offline venue bundles so post-pin edits stay fresh
    const pinnedIds = this.state.pinnedEventIds;
    if (pinnedIds.length > 0 && !this.state.offlineMode) {
      await Promise.allSettled(pinnedIds.map((id) => this.refreshPinnedEvent(id)));
    }
  }

  /** Re-downloads and updates an already-pinned offline event bundle if still pinned and online. */
  public async refreshPinnedEvent(
    eventId: string,
    onCacheAttachmentUrls?: (urls: readonly string[]) => Promise<void>,
  ): Promise<OfflineEventBundle | null> {
    this.clearPinnedRefreshTimer();
    if (this.state.offlineMode || !this.state.pinnedEventIds.includes(eventId)) return null;
    try {
      const bundle = await this.client.events.getOfflineEventBundle(eventId);
      await this.offline.saveEventBundle(bundle);
      if (onCacheAttachmentUrls) {
        const urls = bundle.attachments.map((a) => this.client.attachmentFileUrl(a.id));
        await onCacheAttachmentUrls(urls);
      }
      return bundle;
    } catch {
      return null;
    }
  }

  /** Pins an event's cost-free read-only venue bundle into offline storage. */
  public async pinEventOffline(
    eventId: string,
    onCacheAttachmentUrls?: (urls: readonly string[]) => Promise<void>,
  ): Promise<OfflineEventBundle> {
    const bundle = await this.client.events.getOfflineEventBundle(eventId);
    await this.offline.saveEventBundle(bundle);
    if (onCacheAttachmentUrls) {
      const urls = bundle.attachments.map((a) => this.client.attachmentFileUrl(a.id));
      await onCacheAttachmentUrls(urls);
    }
    const pinnedEventIds = await this.offline.listPinnedEventIds();
    this.setState({ pinnedEventIds });
    return bundle;
  }

  /** Unpins a previously pinned offline event bundle. */
  public async unpinEventOffline(eventId: string): Promise<void> {
    await this.offline.removeEventBundle(eventId);
    const pinnedEventIds = await this.offline.listPinnedEventIds();
    this.setState({ pinnedEventIds });
  }
}
