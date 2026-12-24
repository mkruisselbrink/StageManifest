// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` serving as the single data owner for `<sm-event-detail-view>`.
 * Manages event detail, readiness, conflicts, patch sheet, stage plots, offline venue
 * bundle fallback, and explicit `reload('all' | 'pack' | 'patch')` invalidation.
 */

import type {
  EmbeddedDocumentSummaryResponse,
  EventConflict,
  EventPatchSheetPayload,
  EventReadinessReport,
} from '@stagemanifest/core';
import { cacheManualUrls } from '@stagemanifest/pwa/client';
import type {
  AppStateSnapshot,
  AppStateStore,
  EventDetailResponse,
  EventReadinessPatchSummary,
  EventStagePlotsResponse,
  OfflineEventBundle,
} from '@stagemanifest/state';
import type { ReactiveController, ReactiveControllerHost } from 'lit';

/** Explicit refresh scope for `EventDetailController.reload()`. */
export type EventDetailReloadPart = 'all' | 'pack' | 'patch' | 'readiness';

/** Single data owner controller for the Event Detail workspace. */
export class EventDetailController implements ReactiveController {
  public detail: EventDetailResponse | null = null;
  public loadError = '';
  public readiness: EventReadinessReport | null = null;
  public patchSummary: EventReadinessPatchSummary | null = null;
  public conflicts: readonly EventConflict[] = [];
  public offlineBundle: OfflineEventBundle | null = null;
  public patchSheet: EventPatchSheetPayload | null = null;
  public stagePlotsData: EventStagePlotsResponse | null = null;
  public embeddedDocs: readonly EmbeddedDocumentSummaryResponse[] = [];

  private readonly host: ReactiveControllerHost;
  private readonly getContext: () => {
    readonly store: AppStateStore;
    readonly state: AppStateSnapshot;
    readonly eventId: string;
  };
  private readonly callbacks: {
    readonly onEventLoaded: (status: string) => void;
    readonly onPatchSheetLoaded?: (sheet: EventPatchSheetPayload) => void;
    readonly onCatalogContextInvalidated?: () => void;
    readonly onToast: (message: string, variant: 'info' | 'success' | 'error') => void;
  };
  private loadSeq = 0;

  public readonly cacheManuals = async (urls: readonly string[]): Promise<void> => {
    await cacheManualUrls(urls);
  };

  constructor(
    host: ReactiveControllerHost,
    getContext: () => {
      readonly store: AppStateStore;
      readonly state: AppStateSnapshot;
      readonly eventId: string;
    },
    callbacks: {
      readonly onEventLoaded: (status: string) => void;
      readonly onPatchSheetLoaded?: (sheet: EventPatchSheetPayload) => void;
      readonly onCatalogContextInvalidated?: () => void;
      readonly onToast: (message: string, variant: 'info' | 'success' | 'error') => void;
    },
  ) {
    this.host = host;
    this.getContext = getContext;
    this.callbacks = callbacks;
    host.addController(this);
  }

  public hostConnected(): void {
    // Lifecycle managed via explicit reset() / reload() calls from host.
  }

  /** Returns true when operating from offline mode or a cached offline venue bundle. */
  public get isEffectiveOffline(): boolean {
    const { state } = this.getContext();
    return Boolean(state?.offlineMode) || this.offlineBundle !== null;
  }

  /** Resets all cached event state when switching to a different `eventId`. */
  public reset(): void {
    this.loadSeq += 1;
    this.detail = null;
    this.clearReadiness();
    this.offlineBundle = null;
    this.patchSheet = null;
    this.stagePlotsData = null;
    this.embeddedDocs = [];
    this.loadError = '';
  }

  /** Reloads the requested event data slice (`'all'`, `'pack'`, `'patch'`, or `'readiness'`). */
  public async reload(part: EventDetailReloadPart = 'all'): Promise<void> {
    if (part === 'pack') {
      await this.reloadPackOnly();
      return;
    }
    if (part === 'patch') {
      await this.reloadPatchSheet();
      return;
    }
    if (part === 'readiness') {
      await this.reloadReadinessOnly();
      return;
    }
    await this.reloadAll();
  }

  /** Refreshes the pinned offline bundle for the current event. */
  public async refreshPin(): Promise<void> {
    const { store, eventId } = this.getContext();
    if (await store.pinEventOffline(eventId, this.cacheManuals)) {
      this.callbacks.onToast('Refreshed offline venue bundle', 'success');
    }
  }

  private clearReadiness(): void {
    this.readiness = null;
    this.patchSummary = null;
    this.conflicts = [];
  }

  private applyOfflineBundle(bundle: OfflineEventBundle): void {
    this.offlineBundle = bundle;
    this.embeddedDocs = (bundle.embeddedDocuments ?? []).filter((d) => d.appKind === 'stageplot');
    this.detail = {
      event: bundle.event,
      items: bundle.items,
      assignments: bundle.assignments,
      containerOverrides: bundle.containerOverrides,
      waivers: bundle.waivers,
    };
    this.callbacks.onEventLoaded(bundle.event.status);
    this.clearReadiness();
    this.host.requestUpdate();
  }

  private async reloadPackOnly(): Promise<void> {
    const { store, state, eventId } = this.getContext();
    if (!eventId || state.offlineMode) return;
    const seq = this.loadSeq;
    const reqEventId = eventId;
    try {
      const detail = await store.events.getEvent(eventId);
      if (seq !== this.loadSeq || reqEventId !== this.getContext().eventId) return;
      this.detail = detail;
      this.callbacks.onCatalogContextInvalidated?.();
      this.host.requestUpdate();
    } catch {
      if (seq !== this.loadSeq || reqEventId !== this.getContext().eventId) return;
      await this.reloadAll();
    }
  }

  private async reloadPatchSheet(): Promise<void> {
    const { store, eventId } = this.getContext();
    if (!eventId || this.isEffectiveOffline) return;
    const seq = this.loadSeq;
    const reqEventId = eventId;
    const sheet = await store.patch.getEventPatchSheet(eventId).catch(() => null);
    if (!sheet || seq !== this.loadSeq || reqEventId !== this.getContext().eventId) return;
    this.patchSheet = sheet;
    this.callbacks.onPatchSheetLoaded?.(sheet);
    this.host.requestUpdate();
  }

  private async reloadReadinessOnly(): Promise<void> {
    const { store, eventId } = this.getContext();
    if (!eventId || this.isEffectiveOffline) return;
    const seq = this.loadSeq;
    const reqEventId = eventId;
    try {
      const [r, c, emb] = await Promise.all([
        store.events.getEventReadiness(eventId),
        store.events.getEventConflicts(eventId),
        store.events.listEmbeddedDocuments?.(eventId, 'stageplot')?.catch(() => ({
          documents: [],
        })) ?? Promise.resolve({ documents: [] }),
      ]);
      if (seq !== this.loadSeq || reqEventId !== this.getContext().eventId) return;
      this.readiness = r.readiness;
      this.patchSummary = r.patchSummary ?? null;
      this.conflicts = c.conflicts;
      this.embeddedDocs = emb.documents;
      this.callbacks.onCatalogContextInvalidated?.();
      this.host.requestUpdate();
    } catch {
      // Non-fatal readiness refresh error.
    }
  }

  private async reloadAll(): Promise<void> {
    const { store, state, eventId } = this.getContext();
    if (!eventId) return;
    const seq = ++this.loadSeq;
    this.loadError = '';

    if (state.offlineMode) {
      const bundle = await store.offline.loadEventBundle(eventId);
      if (seq !== this.loadSeq) return;
      if (bundle) {
        this.applyOfflineBundle(bundle);
      } else {
        this.offlineBundle = null;
        this.detail = null;
        this.clearReadiness();
        this.loadError = 'This event is not pinned for offline access. Reconnect to load it.';
        this.host.requestUpdate();
      }
      return;
    }

    try {
      const [detail, r, c, sp, emb] = await Promise.all([
        store.events.getEvent(eventId),
        store.events.getEventReadiness(eventId),
        store.events.getEventConflicts(eventId),
        store.events.getEventStagePlots(eventId).catch(() => null),
        store.events.listEmbeddedDocuments?.(eventId, 'stageplot')?.catch(() => ({
          documents: [],
        })) ?? Promise.resolve({ documents: [] }),
      ]);
      if (seq !== this.loadSeq) return;
      this.offlineBundle = null;
      this.detail = detail;
      this.callbacks.onEventLoaded(detail.event.status);
      this.readiness = r.readiness;
      this.patchSummary = r.patchSummary ?? null;
      this.conflicts = c.conflicts;
      this.stagePlotsData = sp;
      this.embeddedDocs = emb.documents;
      this.callbacks.onCatalogContextInvalidated?.();
      this.host.requestUpdate();
      if (state.pinnedEventIds.includes(eventId)) {
        void store.refreshPinnedEvent(eventId, this.cacheManuals);
      }
    } catch (err) {
      if (seq !== this.loadSeq) return;
      // Lie-fi fallback: if network is unreachable while pinned locally, display cached venue bundle
      if (err instanceof TypeError) {
        const cached = await store.offline.loadEventBundle(eventId);
        if (seq !== this.loadSeq) return;
        if (cached) {
          this.applyOfflineBundle(cached);
          this.callbacks.onToast(
            'Server unreachable — displaying pinned offline venue bundle',
            'info',
          );
          return;
        }
      }
      this.detail = null;
      this.clearReadiness();
      this.loadError = err instanceof Error ? err.message : 'Failed to load event.';
      this.callbacks.onToast(this.loadError, 'error');
      this.host.requestUpdate();
    }
  }
}
