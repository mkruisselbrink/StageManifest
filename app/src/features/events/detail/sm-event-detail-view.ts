// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event detail workspace (`<sm-event-detail-view>`) combining event header with
 * date window & edit modal, Plan tab (Gear List, Kits, Readiness, Conflicts,
 * Container Overrides, WSS import/export), Pack/Return tab, and dedicated
 * printable Pack Sheet.
 */

import type {
  EventConflict,
  EventPatchSheetPayload,
  EventReadinessReport,
} from '@stagemanifest/core';
import { cacheManualUrls, requestPersistentStorage } from '@stagemanifest/pwa/client';
import type {
  AppStateSnapshot,
  AppStateStore,
  EventDetailResponse,
  EventReadinessPatchSummary,
  EventStagePlotsResponse,
  OfflineEventBundle,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import {
  exportEventWssFile,
  importEventWssFile,
  nextWorkspaceTabIndex,
  removeEventLineItem,
  renderEventDetailDialogs,
  renderEventDetailHeader,
  renderEventLoadFallback,
  renderEventPrintOverlays,
  renderEventTabPanel,
} from './event-detail-helpers.js';
import { eventDetailStyles } from './sm-event-detail-view.css.js';
import '../sm-event-edit-modal.js';
import '../gear/sm-event-gear-list.js';
import '../print/sm-event-pack-sheet.js';
import '../pack/sm-event-pack-tab.js';
import '../print/sm-event-patch-sheet.js';
import '../patch/sm-event-patch-tab.js';
import '../gear/sm-event-readiness-panel.js';
import { renderEventShareModal } from '../../../shared/sm-share-link-modal.js';
import '../stage-plot/sm-advancing-packet-modal.js';
import { flushEventPrintSheets } from '../print/sm-event-advancing-packet.js';
import '../stage-plot/sm-event-stage-plot-tab.js';

/** Event Plan & Pack/Return detail workspace (`<sm-event-detail-view>`). */
export class SmEventDetailView extends LitElement {
  public static override styles = [baseControlStyles, eventDetailStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    eventId: { type: String },
    initialTab: { type: String },
    tab: { state: true },
    pendingTabSwitch: { state: true },
    detail: { state: true },
    loadError: { state: true },
    readiness: { state: true },
    patchSummary: { state: true },
    conflicts: { state: true },
    offlineBundle: { state: true },
    patchSheet: { state: true },
    stagePlotsData: { state: true },
    patchSelectedActId: { state: true },
    patchSelectedView: { state: true },
    printTarget: { state: true },
    showAdvancingModal: { state: true },
    showShareModal: { state: true },
    advOpts: { state: true },
    showEditEvent: { state: true },
    confirmRemoveItemId: { state: true },
    isCompactMobile: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public eventId = '';
  public initialTab: '' | 'plan' | 'patch' | 'stage-plot' | 'pack' = '';

  private tab: 'plan' | 'patch' | 'stage-plot' | 'pack' = 'plan';
  private pendingTabSwitch: 'plan' | 'patch' | 'stage-plot' | 'pack' | '__back__' | null = null;
  private tabInitialized = false;
  private detail: EventDetailResponse | null = null;
  private loadError = '';
  private readiness: EventReadinessReport | null = null;
  private patchSummary: EventReadinessPatchSummary | null = null;
  private conflicts: readonly EventConflict[] = [];
  private offlineBundle: OfflineEventBundle | null = null;
  private patchSheet: EventPatchSheetPayload | null = null;
  private stagePlotsData: EventStagePlotsResponse | null = null;
  private patchSelectedActId = '';
  private patchSelectedView = '';
  private printTarget: 'pack' | 'patch' | 'stage-plot' | 'advancing' = 'pack';
  private showAdvancingModal = false;
  private showShareModal = false;
  private advOpts = { plot: true, backbone: true, power: true, patch: true };
  private showEditEvent = false;
  private confirmRemoveItemId: string | null = null;
  private isCompactMobile =
    typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches;
  private mediaQueryList: MediaQueryList | null = null;
  private readonly handleMediaChange = (e: MediaQueryListEvent) => {
    this.isCompactMobile = e.matches;
  };
  private loadSeq = 0;
  private wasOffline = false;

  public override connectedCallback(): void {
    super.connectedCallback();
    if (typeof window !== 'undefined') {
      this.mediaQueryList = window.matchMedia('(max-width: 640px)');
      this.isCompactMobile = this.mediaQueryList.matches;
      this.mediaQueryList.addEventListener('change', this.handleMediaChange);
    }
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.mediaQueryList?.removeEventListener('change', this.handleMediaChange);
  }

  protected override updated(changed: Map<string, unknown>): void {
    const nowOffline = Boolean(this.state?.offlineMode);
    const offlineToggled = this.wasOffline !== nowOffline;
    this.wasOffline = nowOffline;
    if (changed.has('eventId') && this.eventId) {
      this.detail = null;
      this.clearReadiness();
      this.offlineBundle = null;
      this.patchSheet = null;
      this.stagePlotsData = null;
      this.patchSelectedActId = '';
      this.patchSelectedView = '';
      this.loadError = '';
      this.showEditEvent = false;
      this.confirmRemoveItemId = null;
      this.pendingTabSwitch = null;
      this.tabInitialized = false;
      if (this.initialTab) {
        this.tab = this.initialTab;
        this.printTarget = this.printTargetForTab(this.initialTab);
        this.tabInitialized = true;
      }
      void this.loadEvent();
    } else if (offlineToggled && this.eventId) {
      void this.loadEvent();
    }
    if (changed.has('tab') || changed.has('detail') || changed.has('isCompactMobile')) {
      const activeTab = this.renderRoot.querySelector<HTMLElement>(
        '.tabs [role="tab"][aria-selected="true"]',
      );
      activeTab?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
  }

  private emitBack(): void {
    this.dispatchEvent(new CustomEvent('sm-back-events', { bubbles: true, composed: true }));
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private printTargetForTab(t: 'plan' | 'patch' | 'stage-plot' | 'pack') {
    return t === 'patch' ? 'patch' : t === 'stage-plot' ? 'stage-plot' : 'pack';
  }

  private clearReadiness(): void {
    this.readiness = null;
    this.patchSummary = null;
    this.conflicts = [];
  }

  private applyOfflineBundle(bundle: OfflineEventBundle): void {
    this.offlineBundle = bundle;
    this.detail = {
      event: bundle.event,
      items: bundle.items,
      assignments: bundle.assignments,
      containerOverrides: bundle.containerOverrides,
      waivers: bundle.waivers,
    };
    this.applyDefaultTabIfNeeded(bundle.event.status);
    this.clearReadiness();
  }

  private async loadEvent(): Promise<void> {
    if (!this.eventId) return;
    const seq = ++this.loadSeq;
    this.loadError = '';
    if (this.state.offlineMode) {
      const bundle = await this.store.offline.loadEventBundle(this.eventId);
      if (seq !== this.loadSeq) return;
      if (bundle) {
        this.applyOfflineBundle(bundle);
      } else {
        this.offlineBundle = null;
        this.detail = null;
        this.clearReadiness();
        this.loadError = 'This event is not pinned for offline access. Reconnect to load it.';
      }
      return;
    }
    try {
      const [detail, r, c, sp] = await Promise.all([
        this.store.client.getEvent(this.eventId),
        this.store.client.getEventReadiness(this.eventId),
        this.store.client.getEventConflicts(this.eventId),
        this.store.client.getEventStagePlots(this.eventId).catch(() => null),
      ]);
      if (seq !== this.loadSeq) return;
      this.offlineBundle = null;
      this.detail = detail;
      this.applyDefaultTabIfNeeded(detail.event.status);
      this.readiness = r.readiness;
      this.patchSummary = r.patchSummary ?? null;
      this.conflicts = c.conflicts;
      this.stagePlotsData = sp;
      if (this.state.pinnedEventIds.includes(this.eventId)) {
        void this.store.refreshPinnedEvent(this.eventId, this.cacheManuals);
      }
    } catch (err) {
      if (seq !== this.loadSeq) return;
      // Lie-fi fallback: if network is unreachable while pinned locally, display cached venue bundle
      if (err instanceof TypeError) {
        const cached = await this.store.offline.loadEventBundle(this.eventId);
        if (seq !== this.loadSeq) return;
        if (cached) {
          this.applyOfflineBundle(cached);
          this.emitToast('Server unreachable — displaying pinned offline venue bundle', 'info');
          return;
        }
      }
      this.detail = null;
      this.clearReadiness();
      this.loadError = err instanceof Error ? err.message : 'Failed to load event.';
      this.emitToast(this.loadError, 'error');
    }
  }

  private readonly cacheManuals = async (u: readonly string[]) => void (await cacheManualUrls(u));

  private async handleRefreshPin(): Promise<void> {
    if (await this.store.pinEventOffline(this.eventId, this.cacheManuals)) {
      this.emitToast('Refreshed offline venue bundle', 'success');
    }
  }

  private applyDefaultTabIfNeeded(status: string): void {
    if (this.tabInitialized) return;
    this.tabInitialized = true;
    const preferPack =
      ['packing', 'packed', 'on_site'].includes(status) || this.state.user?.role === 'crew';
    this.tab = preferPack ? 'pack' : 'plan';
    this.printTarget = 'pack';
  }

  private async refreshPackOnly(): Promise<void> {
    if (!this.eventId || this.state.offlineMode) return;
    try {
      const detail = await this.store.client.getEvent(this.eventId);
      this.detail = detail;
    } catch {
      void this.loadEvent();
    }
  }

  private commitTabSwitch(nextTab: 'plan' | 'patch' | 'stage-plot' | 'pack'): void {
    this.tab = nextTab;
    this.printTarget = this.printTargetForTab(nextTab);
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/events/')) {
      const url = `/events/${encodeURIComponent(this.eventId)}?tab=${nextTab}`;
      if (window.location.pathname + window.location.search !== url) {
        window.history.replaceState({}, '', url);
      }
    }
    const effectiveOffline = Boolean(this.state?.offlineMode) || this.offlineBundle !== null;
    if (nextTab === 'stage-plot' && !this.patchSheet && !effectiveOffline) {
      void this.store.client
        .getEventPatchSheet(this.eventId)
        .then((sh) => {
          this.patchSheet = sh;
          if (!this.patchSelectedActId && sh.acts[0]) this.patchSelectedActId = sh.acts[0].id;
        })
        .catch(() => {});
    }
  }

  private getStagePlotTab() {
    return this.renderRoot.querySelector('sm-event-stage-plot-tab') as
      | (HTMLElement & { hasUnsavedChanges?: () => boolean; saveNow?: () => Promise<boolean> })
      | null;
  }

  private flushOrPromptLeave(
    target: 'plan' | 'patch' | 'stage-plot' | 'pack' | '__back__',
    onProceed: () => void,
  ): void {
    const sp = this.tab === 'stage-plot' ? this.getStagePlotTab() : null;
    if (!sp?.hasUnsavedChanges?.()) {
      onProceed();
      return;
    }
    void (async () => {
      if (sp.saveNow && (await sp.saveNow())) onProceed();
      else this.pendingTabSwitch = target;
    })();
  }

  private requestTabSwitch(nextTab: 'plan' | 'patch' | 'stage-plot' | 'pack'): void {
    if (nextTab === this.tab) return;
    this.flushOrPromptLeave(nextTab, () => this.commitTabSwitch(nextTab));
  }

  private handleWorkspaceTabKeydown(e: KeyboardEvent, idx: number): void {
    const order = ['plan', 'patch', 'stage-plot', 'pack'] as const;
    const next = nextWorkspaceTabIndex(e.key, idx);
    if (next === undefined) return;
    e.preventDefault();
    this.requestTabSwitch(order[next]!);
    if (this.pendingTabSwitch !== null) return;
    void this.updateComplete.then(() =>
      this.renderRoot.querySelectorAll<HTMLButtonElement>('.tabs [role="tab"]')[next]?.focus(),
    );
  }

  private async handleTogglePin(): Promise<void> {
    if (this.state.pinnedEventIds.includes(this.eventId)) {
      await this.store.unpinEventOffline(this.eventId);
      this.emitToast('Unpinned event from offline storage', 'info');
    } else {
      await requestPersistentStorage();
      await this.store.pinEventOffline(this.eventId, this.cacheManuals);
      this.emitToast('Pinned read-only venue bundle offline', 'success');
    }
  }

  private async handleExportWss(): Promise<void> {
    await exportEventWssFile(this.store, this.eventId, this.detail?.event.name ?? 'event')
      .then(() => this.emitToast('Exported WebSpeakerSim project', 'success'))
      .catch((err) =>
        this.emitToast(err instanceof Error ? err.message : 'WSS export failed', 'error'),
      );
  }

  private async handleImportWss(e: Event): Promise<void> {
    try {
      const name = await importEventWssFile(this.store, this.eventId, e);
      if (!name) return;
      await this.loadEvent();
      this.emitToast(`Imported speakers from ${name}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'WSS import failed', 'error');
    }
  }

  private async handlePrintAdvancing(d: {
    includePlot: boolean;
    includeBackbonePlot: boolean;
    includePower: boolean;
    includePatch: boolean;
    actId?: string;
  }): Promise<void> {
    this.showAdvancingModal = false;
    this.advOpts = {
      plot: d.includePlot,
      backbone: d.includeBackbonePlot,
      power: d.includePower,
      patch: d.includePatch,
    };
    const sp = this.getStagePlotTab();
    if (sp?.hasUnsavedChanges?.() && sp.saveNow && !(await sp.saveNow())) return;
    if (d.actId) this.patchSelectedActId = d.actId;
    if (d.includePatch && !this.state.offlineMode && !this.offlineBundle) {
      this.patchSheet = await this.store.client
        .getEventPatchSheet(this.eventId)
        .catch(() => this.patchSheet);
    }
    this.printTarget = 'advancing';
    await flushEventPrintSheets(this);
    window.print();
  }

  protected override render() {
    if (!this.detail) {
      return renderEventLoadFallback({
        loadError: this.loadError,
        offlineMode: this.state.offlineMode,
        onBack: () => this.emitBack(),
        onRetry: () => void this.loadEvent(),
      });
    }
    const { event } = this.detail;
    const s = this.state;
    const effectiveOffline = s.offlineMode || this.offlineBundle !== null;
    const isAdmin = s.user?.role === 'admin' && !effectiveOffline;
    const isClosed = event.status === 'returned' || event.status === 'cancelled';
    const canEditPlan = isAdmin && (event.status === 'planned' || event.status === 'packing');
    const isPinned = s.pinnedEventIds.includes(event.id);
    const printDisabled = this.tab === 'patch' && this.patchSheet === null;

    return html`
      <div class="screen-only">
        ${renderEventDetailHeader({
          event,
          instanceTimezone: s.instanceTimezone,
          tab: this.tab,
          isAdmin,
          isClosed,
          canEditPlan,
          offlineMode: effectiveOffline,
          isPinned,
          isCompactMobile: this.isCompactMobile,
          printDisabled,
          onBack: () => this.flushOrPromptLeave('__back__', () => this.emitBack()),
          onEdit: () => (this.showEditEvent = true),
          onImportWss: (e: Event) => void this.handleImportWss(e),
          onExportWss: () => void this.handleExportWss(),
          onTogglePin: () => void this.handleTogglePin(),
          onRefreshPin: () => void this.handleRefreshPin(),
          onPrint: async () => {
            const sp = this.tab === 'stage-plot' ? this.getStagePlotTab() : null;
            if (sp?.hasUnsavedChanges?.() && sp.saveNow && !(await sp.saveNow())) return;
            this.printTarget = this.printTargetForTab(this.tab);
            await flushEventPrintSheets(this);
            window.print();
          },
          onOpenAdvancing: () => (this.showAdvancingModal = true),
          onOpenShare: () => (this.showShareModal = true),
          onSelectTab: (nextTab) => this.requestTabSwitch(nextTab),
          onTabKeydown: (e, idx) => this.handleWorkspaceTabKeydown(e, idx),
        })}

        <div id="ev-tabpanel" role="tabpanel" aria-labelledby="ev-tab-${this.tab}">
          ${renderEventTabPanel({
            tab: this.tab,
            store: this.store,
            state: s,
            detail: this.detail,
            eventId: this.eventId,
            canEditPlan,
            canEditPlot: isAdmin && !isClosed,
            readiness: this.readiness,
            patchSummary: this.patchSummary,
            conflicts: this.conflicts,
            offlineBundle: this.offlineBundle,
            patchSheet: this.patchSheet,
            stagePlotsData: this.stagePlotsData,
            selectedActId: this.patchSelectedActId,
            onRefresh: (packOnly) => void (packOnly ? this.refreshPackOnly() : this.loadEvent()),
            onRemoveItem: (id) => (this.confirmRemoveItemId = id),
            onOpenPatchTab: () => this.requestTabSwitch('patch'),
            onPatchSheetLoaded: (sheet, actId) => {
              this.patchSheet = sheet;
              this.patchSelectedView = actId || '';
              if (actId && actId !== '__matrix__') this.patchSelectedActId = actId;
            },
            onSelectAct: (actId) => (this.patchSelectedActId = actId),
            onStagePlotSaved: (data) => {
              this.stagePlotsData = data;
              void this.loadEvent();
              if (!effectiveOffline) {
                void this.store.client
                  .getEventPatchSheet(this.eventId)
                  .then((ps) => (this.patchSheet = ps))
                  .catch(() => {});
              }
            },
            onOpenAdvancing: () => (this.showAdvancingModal = true),
          })}
        </div>
      </div>

      ${renderEventShareModal({
        open: this.showShareModal,
        store: this.store,
        event,
        acts: this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [],
        onClose: () => (this.showShareModal = false),
      })}
      ${renderEventPrintOverlays({
        printTarget: this.printTarget,
        state: s,
        detail: this.detail,
        event,
        models: this.offlineBundle?.models ?? s.allModels,
        patchSheet: this.patchSheet,
        stagePlotsData: this.stagePlotsData,
        selectedActId: this.patchSelectedActId,
        patchPrintView: this.patchSelectedView,
        advOpts: this.advOpts,
      })}
      ${renderEventDetailDialogs({
        store: this.store,
        event,
        showAdvancingModal: this.showAdvancingModal,
        advOpts: this.advOpts,
        acts: this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? [],
        selectedActId: this.patchSelectedActId,
        showEditEvent: this.showEditEvent,
        pendingTabSwitchOpen: this.pendingTabSwitch !== null,
        pendingLeave: this.pendingTabSwitch === '__back__',
        confirmRemoveOpen: this.confirmRemoveItemId !== null,
        onCloseAdvancing: () => (this.showAdvancingModal = false),
        onPrintAdvancing: (d) => void this.handlePrintAdvancing(d),
        onCloseEdit: () => (this.showEditEvent = false),
        onEventUpdated: () => void this.store.refreshAll().then(() => this.loadEvent()),
        onCancelTabSwitch: () => (this.pendingTabSwitch = null),
        onConfirmTabSwitch: () => {
          const next = this.pendingTabSwitch;
          this.pendingTabSwitch = null;
          if (next === '__back__') this.emitBack();
          else if (next) this.commitTabSwitch(next);
        },
        onCancelRemove: () => (this.confirmRemoveItemId = null),
        onConfirmRemove: () => {
          const id = this.confirmRemoveItemId;
          this.confirmRemoveItemId = null;
          if (!id) return;
          void removeEventLineItem(this.store, this.eventId, id).then((err) => {
            if (err) this.emitToast(err, 'error');
            else {
              void this.loadEvent();
              this.emitToast('Removed item from event', 'info');
            }
          });
        },
      })}
    `;
  }
}

if (!customElements.get('sm-event-detail-view')) {
  customElements.define('sm-event-detail-view', SmEventDetailView);
}
