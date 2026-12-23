// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event detail workspace (`<sm-event-detail-view>`) combining event header with
 * date window & edit modal, Plan tab (Gear List, Kits, Readiness, Conflicts,
 * Container Overrides, WSS import/export), Pack/Return tab, and dedicated
 * printable Pack Sheet.
 */

import type { EventAct } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { LazyElementController, resolveLazyFallbackMessage } from 'stagebus/ui/lazy-load';
import { emitToast } from '../../../lib/toast.js';
import { replaceRoute } from '../../../routing/router.js';
import { renderEventShareModal } from '../../../shared/sm-share-link-modal.js';
import '../gear/sm-event-gear-list.js';
import '../gear/sm-event-readiness-panel.js';
import '../sm-event-edit-modal.js';
import { EventDetailController } from './event-detail-controller.js';
import {
  exportEventWssFile,
  importEventWssFile,
  removeEventLineItem,
  toggleEventOfflinePin,
} from './event-detail.actions.js';
import { renderEventLoadFallback } from './event-header.js';
import './sm-event-detail-header.js';
import {
  EVENT_LAZY_LOADERS,
  getEventPrintLazyKey,
  getEventPrintTargetForTab,
  getEventTabLazyKey,
  printEventTarget,
  type EventLazyKey,
  type EventWorkspaceTab,
} from './event-lazy.js';
import {
  renderEventDetailDialogs,
  renderEventPrintOverlays,
  renderEventTabPanel,
} from './event-tab-panel.js';
import { eventDetailStyles } from './sm-event-detail-view.css.js';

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
  private wasOffline = false;

  private readonly lazy = new LazyElementController<EventLazyKey>(this, {
    loaders: {
      'tab:patch': () => EVENT_LAZY_LOADERS['tab:patch'](),
      'tab:stage-plot': () => EVENT_LAZY_LOADERS['tab:stage-plot'](),
      'tab:pack': () => EVENT_LAZY_LOADERS['tab:pack'](),
      'modal:advancing': () => EVENT_LAZY_LOADERS['modal:advancing'](),
      'print:pack': () => EVENT_LAZY_LOADERS['print:pack'](),
      'print:patch': () => EVENT_LAZY_LOADERS['print:patch'](),
      'print:advancing': () => EVENT_LAZY_LOADERS['print:advancing'](),
    },
    tags: {
      'tab:patch': 'sm-event-patch-tab',
      'tab:stage-plot': 'sm-event-stage-plot-host',
      'tab:pack': 'sm-event-pack-tab',
      'modal:advancing': 'sm-advancing-packet-modal',
      'print:pack': 'sm-event-pack-sheet',
      'print:patch': 'sm-event-patch-sheet',
      'print:advancing': 'sm-event-advancing-packet',
    },
    onError: (key) => {
      if (key === 'modal:advancing') this.showAdvancingModal = false;
      emitToast(this, resolveLazyFallbackMessage(), 'error');
    },
  });

  private readonly data = new EventDetailController(
    this,
    () => ({ store: this.store, state: this.state, eventId: this.eventId }),
    {
      onEventLoaded: (status) => this.applyDefaultTabIfNeeded(status),
      onPatchSheetLoaded: (sh) => {
        if (!this.patchSelectedActId && sh.acts[0]) this.patchSelectedActId = sh.acts[0].id;
      },
      onToast: (msg, variant) => emitToast(this, msg, variant),
    },
  );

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
      this.data.reset();
      this.patchSelectedActId = '';
      this.patchSelectedView = '';
      this.showEditEvent = false;
      this.confirmRemoveItemId = null;
      this.pendingTabSwitch = null;
      this.tabInitialized = false;
      if (this.initialTab) {
        this.tab = this.initialTab;
        this.printTarget = getEventPrintTargetForTab(this.initialTab);
        this.tabInitialized = true;
        this.ensureTabLoaded(this.initialTab);
      }
      void this.data.reload('all');
    } else if (offlineToggled && this.eventId) {
      void this.data.reload('all');
    }
  }

  private ensureTabLoaded(tab: EventWorkspaceTab): void {
    const tabKey = getEventTabLazyKey(tab);
    if (tabKey) void this.lazy.ensure(tabKey);
    this.lazy.prefetchHover(getEventPrintLazyKey(getEventPrintTargetForTab(tab)));
  }

  private async openAdvancing(): Promise<void> {
    this.showAdvancingModal = true;
    const wasLoading = this.lazy.isLoading('modal:advancing');
    if (this.lazy.hasError('modal:advancing')) {
      await this.lazy.retry('modal:advancing');
    } else {
      await this.lazy.ensure('modal:advancing');
    }
    if (!this.lazy.isReady('modal:advancing')) {
      this.showAdvancingModal = false;
      if (wasLoading && this.lazy.hasError('modal:advancing')) {
        emitToast(this, resolveLazyFallbackMessage(), 'error');
      }
    }
  }

  private emitBack(): void {
    this.dispatchEvent(new CustomEvent('sm-back-events', { bubbles: true, composed: true }));
  }

  private applyDefaultTabIfNeeded(status: string): void {
    if (this.tabInitialized) return;
    this.tabInitialized = true;
    const preferPack =
      ['packing', 'packed', 'on_site'].includes(status) || this.state.user?.role === 'crew';
    this.tab = preferPack ? 'pack' : 'plan';
    this.printTarget = 'pack';
    this.ensureTabLoaded(this.tab);
  }

  private commitTabSwitch(nextTab: 'plan' | 'patch' | 'stage-plot' | 'pack'): void {
    this.tab = nextTab;
    this.printTarget = getEventPrintTargetForTab(nextTab);
    this.ensureTabLoaded(nextTab);
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/events/')) {
      replaceRoute(`/events/${encodeURIComponent(this.eventId)}?tab=${nextTab}`);
    }
    if (nextTab === 'stage-plot' && !this.data.patchSheet) {
      void this.data.reload('patch');
    }
  }

  private getStagePlotTab() {
    return this.renderRoot.querySelector('sm-event-stage-plot-host') as
      | (HTMLElement & { hasUnsavedChanges?: () => boolean; saveNow?: () => Promise<boolean> })
      | null;
  }

  private getAdvancingActs(): readonly EventAct[] {
    const out: EventAct[] = [];
    const seen = new Set<string>();
    for (const doc of this.data.embeddedDocs) {
      for (const act of doc.derivedExports?.patchSheet?.acts ?? []) {
        if (seen.has(act.actId)) continue;
        seen.add(act.actId);
        out.push({
          id: act.actId,
          eventId: this.eventId,
          name:
            this.data.embeddedDocs.length > 1 && doc.label !== act.actName
              ? `${doc.label}: ${act.actName}`
              : act.actName,
          actKind: act.actKind === 'festival_base' ? 'festival_base' : 'act',
          sortOrder: out.length,
          setStartAt: null,
          setEndAt: null,
          notes: '',
          createdAt: doc.updatedAt,
        });
      }
      for (const svg of doc.derivedExports?.plotSvgs ?? []) {
        if (seen.has(svg.actId)) continue;
        seen.add(svg.actId);
        out.push({
          id: svg.actId,
          eventId: this.eventId,
          name: svg.actName,
          actKind: 'act',
          sortOrder: out.length,
          setStartAt: null,
          setEndAt: null,
          notes: '',
          createdAt: doc.updatedAt,
        });
      }
    }
    if (out.length > 0) return out;
    return this.data.stagePlotsData?.acts ?? this.data.patchSheet?.acts ?? [];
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

  private async handleTogglePin(): Promise<void> {
    const pinned = this.state.pinnedEventIds.includes(this.eventId);
    const res = await toggleEventOfflinePin(
      this.store,
      this.eventId,
      pinned,
      this.data.cacheManuals,
    );
    emitToast(this, res.message, res.variant);
  }

  private async handleExportWss(): Promise<void> {
    await exportEventWssFile(this.store, this.eventId, this.data.detail?.event.name ?? 'event')
      .then(() => emitToast(this, 'Exported WebSpeakerSim project', 'success'))
      .catch((err) =>
        emitToast(this, err instanceof Error ? err.message : 'WSS export failed', 'error'),
      );
  }

  private async handleImportWss(e: Event): Promise<void> {
    try {
      const name = await importEventWssFile(this.store, this.eventId, e);
      if (!name) return;
      await this.data.reload('all');
      emitToast(this, `Imported speakers from ${name}`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'WSS import failed', 'error');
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
    if (d.includePatch) {
      await this.data.reload('patch');
    }
    this.printTarget = 'advancing';
    await printEventTarget(this, 'advancing');
  }

  protected override render() {
    if (!this.data.detail) {
      return renderEventLoadFallback({
        loadError: this.data.loadError,
        offlineMode: this.state.offlineMode,
        onBack: () => this.emitBack(),
        onRetry: () => void this.data.reload('all'),
      });
    }
    const { event } = this.data.detail;
    const s = this.state;
    const effectiveOffline = this.data.isEffectiveOffline;
    const isAdmin = s.user?.role === 'admin' && !effectiveOffline;
    const isClosed = event.status === 'returned' || event.status === 'cancelled';
    const canEditPlan = isAdmin && (event.status === 'planned' || event.status === 'packing');
    const isPinned = s.pinnedEventIds.includes(event.id);
    const printDisabled = this.tab === 'patch' && this.data.patchSheet === null;

    const hasEmbeddedPlots = this.data.embeddedDocs.length > 0;
    const advancingActs = this.getAdvancingActs();

    return html`
      <div class="screen-only">
        <sm-event-detail-header
          .event=${event}
          .instanceTimezone=${s.instanceTimezone}
          .tab=${this.tab}
          .flags=${{
            isAdmin,
            isClosed,
            canEditPlan,
            offlineMode: effectiveOffline,
            isPinned,
            isCompactMobile: this.isCompactMobile,
            printDisabled,
          }}
          @sm-back=${() => this.flushOrPromptLeave('__back__', () => this.emitBack())}
          @sm-edit=${() => (this.showEditEvent = true)}
          @sm-import-wss=${(e: CustomEvent<{ event: Event }>) =>
            void this.handleImportWss(e.detail.event)}
          @sm-export-wss=${() => void this.handleExportWss()}
          @sm-toggle-pin=${() => void this.handleTogglePin()}
          @sm-refresh-pin=${() => void this.data.refreshPin()}
          @sm-print=${async () => {
            const sp = this.tab === 'stage-plot' ? this.getStagePlotTab() : null;
            if (sp?.hasUnsavedChanges?.() && sp.saveNow && !(await sp.saveNow())) return;
            this.printTarget = getEventPrintTargetForTab(this.tab);
            await printEventTarget(this, this.printTarget);
          }}
          @sm-open-advancing=${() => void this.openAdvancing()}
          @sm-open-share=${() => (this.showShareModal = true)}
          @sm-tab-change=${(e: CustomEvent<{ tab: 'plan' | 'patch' | 'stage-plot' | 'pack' }>) =>
            this.requestTabSwitch(e.detail.tab)}
        ></sm-event-detail-header>

        <div id="ev-tabpanel" role="tabpanel" aria-labelledby="ev-tab-${this.tab}">
          ${(() => {
            const tabKey = getEventTabLazyKey(this.tab);
            if (tabKey && this.lazy.hasError(tabKey)) {
              return this.lazy.renderFallback(tabKey, {
                testId: `event-tab-fallback-${this.tab}`,
              });
            }
            return renderEventTabPanel({
              tab: this.tab,
              store: this.store,
              state: s,
              detail: this.data.detail,
              eventId: this.eventId,
              canEditPlan,
              canEditPlot: isAdmin && !isClosed,
              readiness: this.data.readiness,
              patchSummary: this.data.patchSummary,
              conflicts: this.data.conflicts,
              offlineBundle: this.data.offlineBundle,
              patchSheet: this.data.patchSheet,
              onRefresh: (packOnly) => void this.data.reload(packOnly ? 'pack' : 'all'),
              onRemoveItem: (id) => (this.confirmRemoveItemId = id),
              onOpenPatchTab: () => this.requestTabSwitch('patch'),
              onOpenStagePlotTab: () => this.requestTabSwitch('stage-plot'),
              onPatchSheetLoaded: (sheet, actId) => {
                this.data.patchSheet = sheet;
                this.patchSelectedView = actId || '';
                if (actId && actId !== '__matrix__') this.patchSelectedActId = actId;
              },
              onStagePlotSaved: () => {
                void this.data.reload('readiness');
              },
            });
          })()}
        </div>
      </div>

      ${renderEventShareModal({
        open: this.showShareModal,
        store: this.store,
        event,
        acts: advancingActs,
        onClose: () => (this.showShareModal = false),
      })}
      ${renderEventPrintOverlays({
        printTarget: this.printTarget,
        state: s,
        detail: this.data.detail,
        event,
        models: this.data.offlineBundle?.models ?? s.allModels,
        patchSheet: this.data.patchSheet,
        stagePlotsData: this.data.stagePlotsData,
        embeddedDocs: this.data.embeddedDocs,
        selectedActId: this.patchSelectedActId,
        patchPrintView: this.patchSelectedView,
        advOpts: this.advOpts,
      })}
      ${renderEventDetailDialogs({
        store: this.store,
        event,
        showAdvancingModal: this.showAdvancingModal,
        advOpts: this.advOpts,
        acts: advancingActs,
        hasEmbeddedPlots,
        selectedActId: this.patchSelectedActId,
        showEditEvent: this.showEditEvent,
        pendingTabSwitchOpen: this.pendingTabSwitch !== null,
        pendingLeave: this.pendingTabSwitch === '__back__',
        confirmRemoveOpen: this.confirmRemoveItemId !== null,
        onCloseAdvancing: () => (this.showAdvancingModal = false),
        onPrintAdvancing: (d) => void this.handlePrintAdvancing(d),
        onCloseEdit: () => (this.showEditEvent = false),
        onEventUpdated: () => void this.data.reload('all'),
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
            if (err) emitToast(this, err, 'error');
            else {
              void this.data.reload('all');
              emitToast(this, 'Removed item from event', 'info');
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
