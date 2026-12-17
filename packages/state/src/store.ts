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
  type AssetUnit,
  type AutoTagFormat,
  type BulkStock,
  type Category,
  type ConnectorTypeRecord,
  type ItemModel,
  type Kit,
  type KitItem,
  type Location,
  type Manufacturer,
  type SignalTypeRecord,
  type StageEvent,
  type StandTypeRecord,
  type Supplier,
  type UnitIssue,
  type UnitSystem,
  type UserSummary,
  type WirelessFamilyRecord,
} from '@stagemanifest/core';
import { ApiError, StageManifestClient, type OfflineEventBundle } from './http-client.js';
import { OfflineMirrorStore } from './offline-store.js';

/** Theme preference stored in browser localStorage. */
export type ThemeMode = 'system' | 'light' | 'dark';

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
  public readonly client: StageManifestClient;
  public readonly offline: OfflineMirrorStore;
  private readonly listeners = new Set<StoreListener>();
  private state: AppStateSnapshot;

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
    this.state = {
      authLoading: true,
      authenticated: false,
      hasUsers: true,
      user: null,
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
      unitSystem: 'imperial',
      theme: 'system',
      lastSyncedAt: null,
    };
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
    const res = await this.client.updateSettings({ companyName });
    this.setState({ companyName: res.companyName, autoTagFormat: res.autoTagFormat });
    return res.companyName;
  }

  /** Persists the admin auto-allocated asset tag format (prefix, start, width) and updates local state. */
  public async updateAutoTagFormat(autoTagFormat: Partial<AutoTagFormat>): Promise<AutoTagFormat> {
    const res = await this.client.updateSettings({ autoTagFormat });
    this.setState({ autoTagFormat: res.autoTagFormat });
    return res.autoTagFormat;
  }

  /**
   * Handles a `401` unauthorized response: marks the user unauthenticated so the
   * login screen is shown, while preserving offline pinned bundles.
   */
  public handleUnauthorized(): void {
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
      const me = await this.client.getMe();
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
    const res = await this.client.login(email, password);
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
    try {
      await this.client.logout();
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

  /** Refreshes catalog, taxonomy, kits, issues, and events from the server and updates offline mirror. */
  public async refreshAll(): Promise<void> {
    const isAdmin = this.state.user?.role === 'admin';
    const [
      cats,
      mfrs,
      sups,
      locs,
      sigs,
      conns,
      stands,
      wireless,
      mods,
      units,
      bulk,
      kits,
      issues,
      events,
      modelProposals,
      unitProposals,
      creationProposals,
    ] = await Promise.all([
      this.client.listCategories(),
      this.client.listManufacturers(),
      this.client.listSuppliers(),
      this.client.listLocations(),
      this.client.listSignalTypes(),
      this.client.listConnectorTypes(),
      this.client.listStandTypes(),
      this.client.listWirelessFamilies(),
      this.client.listModels('includeArchived=true'),
      this.client.listUnits(),
      this.client.listBulkStock(),
      this.client.listKits(),
      this.client.listIssues(),
      this.client.listEvents(),
      isAdmin
        ? this.client.listEnrichmentProposals('pending').catch(() => ({ proposals: [] }))
        : Promise.resolve({ proposals: [] }),
      isAdmin
        ? this.client.listUnitEnrichmentProposals('pending').catch(() => ({ proposals: [] }))
        : Promise.resolve({ proposals: [] }),
      isAdmin
        ? this.client
            .listCreationProposals('pending')
            .catch(() => ({ modelProposals: [], unitProposals: [], bulkProposals: [] }))
        : Promise.resolve({ modelProposals: [], unitProposals: [], bulkProposals: [] }),
    ]);
    const syncedAt = new Date().toISOString();
    const activeModels = mods.models.filter((m) => m.archivedAt === null);
    this.setState({
      categories: cats.categories,
      manufacturers: mfrs.manufacturers,
      suppliers: sups.suppliers,
      locations: locs.locations,
      signalTypes: sigs.signalTypes,
      connectorTypes: conns.connectorTypes,
      standTypes: stands.standTypes,
      wirelessFamilies: wireless.wirelessFamilies,
      models: activeModels,
      allModels: mods.models,
      units: units.units,
      bulkStock: bulk.bulkStock,
      kits: kits.kits,
      kitItems: kits.kitItems,
      issues: issues.issues,
      events: events.events,
      pendingEnrichmentCount:
        (modelProposals.proposals?.length ?? 0) +
        (unitProposals.proposals?.length ?? 0) +
        (creationProposals.modelProposals?.length ?? 0) +
        (creationProposals.unitProposals?.length ?? 0) +
        (creationProposals.bulkProposals?.length ?? 0),
      lastSyncedAt: syncedAt,
    });
    await this.offline.saveCatalogSnapshot({
      syncedAt,
      instanceTimezone: this.state.instanceTimezone,
      categories: cats.categories,
      manufacturers: mfrs.manufacturers,
      suppliers: sups.suppliers,
      signalTypes: sigs.signalTypes,
      connectorTypes: conns.connectorTypes,
      standTypes: stands.standTypes,
      wirelessFamilies: wireless.wirelessFamilies,
      models: mods.models,
      units: units.units,
      locations: locs.locations,
      bulkStock: bulk.bulkStock,
      kits: kits.kits,
      kitItems: kits.kitItems,
      issues: issues.issues,
    });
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
    if (this.state.offlineMode || !this.state.pinnedEventIds.includes(eventId)) return null;
    try {
      const bundle = await this.client.getOfflineEventBundle(eventId);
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
    const bundle = await this.client.getOfflineEventBundle(eventId);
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
