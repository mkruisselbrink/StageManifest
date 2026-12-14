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
import { renderEventDetailHeader, renderEventPrintOverlays } from './sm-event-detail-helpers.js';
import { eventDetailStyles } from './sm-event-detail-view.css.js';
import './sm-event-edit-modal.js';
import './sm-event-gear-list.js';
import './sm-event-pack-sheet.js';
import './sm-event-pack-tab.js';
import './sm-event-patch-sheet.js';
import './sm-event-patch-tab.js';
import './sm-event-readiness-panel.js';
import './stage-plot/sm-advancing-packet-modal.js';
import './stage-plot/sm-event-advancing-packet.js';
import './stage-plot/sm-event-stage-plot-tab.js';

/** Event Plan & Pack/Return detail workspace (`<sm-event-detail-view>`). */
export class SmEventDetailView extends LitElement {
  public static override styles = [baseControlStyles, eventDetailStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    eventId: { type: String },
    tab: { state: true },
    detail: { state: true },
    loadError: { state: true },
    readiness: { state: true },
    patchSummary: { state: true },
    conflicts: { state: true },
    offlineBundle: { state: true },
    patchSheet: { state: true },
    stagePlotsData: { state: true },
    patchSelectedActId: { state: true },
    printTarget: { state: true },
    showAdvancingModal: { state: true },
    advIncludePlot: { state: true },
    advIncludePower: { state: true },
    advIncludePatch: { state: true },
    showEditEvent: { state: true },
    confirmRemoveItemId: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public eventId = '';

  private tab: 'plan' | 'patch' | 'stage-plot' | 'pack' = 'plan';
  private detail: EventDetailResponse | null = null;
  private loadError = '';
  private readiness: EventReadinessReport | null = null;
  private patchSummary: EventReadinessPatchSummary | null = null;
  private conflicts: readonly EventConflict[] = [];
  private offlineBundle: OfflineEventBundle | null = null;
  private patchSheet: EventPatchSheetPayload | null = null;
  private stagePlotsData: EventStagePlotsResponse | null = null;
  private patchSelectedActId = '';
  private printTarget: 'pack' | 'patch' | 'stage-plot' | 'advancing' = 'pack';
  private showAdvancingModal = false;
  private advIncludePlot = true;
  private advIncludePower = true;
  private advIncludePatch = true;
  private showEditEvent = false;
  private confirmRemoveItemId: string | null = null;
  private loadSeq = 0;
  private wasOffline = false;

  protected override updated(changed: Map<string, unknown>): void {
    const nowOffline = Boolean(this.state?.offlineMode);
    const offlineToggled = this.wasOffline !== nowOffline;
    this.wasOffline = nowOffline;
    if (changed.has('eventId') && this.eventId) {
      this.detail = null;
      this.readiness = null;
      this.patchSummary = null;
      this.conflicts = [];
      this.offlineBundle = null;
      this.patchSheet = null;
      this.stagePlotsData = null;
      this.patchSelectedActId = '';
      this.loadError = '';
      this.showEditEvent = false;
      this.confirmRemoveItemId = null;
      void this.loadEvent();
    } else if (offlineToggled && this.eventId) {
      void this.loadEvent();
    }
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async loadEvent(): Promise<void> {
    if (!this.eventId) return;
    const seq = ++this.loadSeq;
    this.loadError = '';
    if (this.state.offlineMode) {
      this.readiness = null;
      this.patchSummary = null;
      this.conflicts = [];
      const bundle = await this.store.offline.loadEventBundle(this.eventId);
      if (seq !== this.loadSeq) return;
      this.offlineBundle = bundle;
      if (bundle) {
        this.detail = {
          event: bundle.event,
          items: bundle.items,
          assignments: bundle.assignments,
          containerOverrides: bundle.containerOverrides,
          waivers: bundle.waivers,
        };
      } else {
        this.detail = null;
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
      this.readiness = r.readiness;
      this.patchSummary = r.patchSummary ?? null;
      this.conflicts = c.conflicts;
      this.stagePlotsData = sp;
      if (this.state.pinnedEventIds.includes(this.eventId)) {
        void this.store.refreshPinnedEvent(this.eventId, async (urls) => {
          await cacheManualUrls(urls);
        });
      }
    } catch (err) {
      if (seq !== this.loadSeq) return;
      // Lie-fi fallback: if network is unreachable while pinned locally, display cached venue bundle
      if (err instanceof TypeError) {
        const cached = await this.store.offline.loadEventBundle(this.eventId);
        if (seq !== this.loadSeq) return;
        if (cached) {
          this.offlineBundle = cached;
          this.detail = {
            event: cached.event,
            items: cached.items,
            assignments: cached.assignments,
            containerOverrides: cached.containerOverrides,
            waivers: cached.waivers,
          };
          this.readiness = null;
          this.patchSummary = null;
          this.conflicts = [];
          this.emitToast('Server unreachable — displaying pinned offline venue bundle', 'info');
          return;
        }
      }
      this.detail = null;
      this.readiness = null;
      this.patchSummary = null;
      this.conflicts = [];
      this.loadError = err instanceof Error ? err.message : 'Failed to load event.';
      this.emitToast(this.loadError, 'error');
    }
  }

  private async handleRefreshPin(): Promise<void> {
    const bundle = await this.store.pinEventOffline(this.eventId, async (urls) => {
      await cacheManualUrls(urls);
    });
    if (bundle) {
      this.emitToast('Refreshed offline venue bundle', 'success');
    }
  }

  private handleWorkspaceTabKeydown(e: KeyboardEvent, idx: number): void {
    const order = ['plan', 'patch', 'stage-plot', 'pack'] as const;
    let next = -1;
    if (e.key === 'ArrowRight') next = (idx + 1) % order.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + order.length) % order.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = order.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const target = order[next]!;
    this.tab = target;
    this.printTarget =
      target === 'patch' ? 'patch' : target === 'stage-plot' ? 'stage-plot' : 'pack';
    void this.updateComplete.then(() => {
      const tabs = this.renderRoot.querySelectorAll<HTMLButtonElement>('.tabs [role="tab"]');
      tabs[next]?.focus();
    });
  }

  private async handleTogglePin(): Promise<void> {
    const isPinned = this.state.pinnedEventIds.includes(this.eventId);
    if (isPinned) {
      await this.store.unpinEventOffline(this.eventId);
      this.emitToast('Unpinned event from offline storage', 'info');
    } else {
      await requestPersistentStorage();
      await this.store.pinEventOffline(this.eventId, async (urls) => {
        await cacheManualUrls(urls);
      });
      this.emitToast('Pinned read-only venue bundle offline', 'success');
    }
  }

  private async handleExportWss(): Promise<void> {
    try {
      const res = await this.store.client.exportWssProject(this.eventId);
      const blob = new Blob([res.json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${this.detail?.event.name.replace(/\s+/g, '-') ?? 'event'}.wss-project.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.emitToast('Exported WebSpeakerSim project', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'WSS export failed', 'error');
    }
  }

  private async handleImportWss(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      await this.store.client.importWssProject(this.eventId, text);
      await this.loadEvent();
      this.emitToast(`Imported speakers from ${file.name}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'WSS import failed', 'error');
    }
  }

  private async handlePrintAdvancing(d: {
    includePlot: boolean;
    includePower: boolean;
    includePatch: boolean;
    actId?: string;
  }): Promise<void> {
    this.showAdvancingModal = false;
    this.advIncludePlot = d.includePlot;
    this.advIncludePower = d.includePower;
    this.advIncludePatch = d.includePatch;
    if (d.actId) this.patchSelectedActId = d.actId;
    const sp = this.renderRoot.querySelector('sm-event-stage-plot-tab') as
      | (HTMLElement & { hasUnsavedChanges?: () => boolean; saveNow?: () => Promise<boolean> })
      | null;
    if (sp?.hasUnsavedChanges?.() && sp.saveNow) await sp.saveNow();
    if (this.advIncludePatch && !this.state.offlineMode && !this.offlineBundle) {
      this.patchSheet = await this.store.client
        .getEventPatchSheet(this.eventId)
        .catch(() => this.patchSheet);
    }
    this.printTarget = 'advancing';
    await this.updateComplete;
    window.print();
  }

  protected override render() {
    if (!this.detail) {
      return this.loadError
        ? html`<div class="card">
            <p style="margin:0 0 0.75rem">${this.loadError}</p>
            <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
              <button
                type="button"
                class="btn btn-sm"
                @click=${() =>
                  this.dispatchEvent(
                    new CustomEvent('sm-back-events', { bubbles: true, composed: true }),
                  )}
              >
                ← All Events
              </button>
              ${
                !this.state.offlineMode
                  ? html`<button
                      type="button"
                      class="btn btn-primary btn-sm"
                      @click=${() => void this.loadEvent()}
                    >
                      Retry
                    </button>`
                  : ''
              }
            </div>
          </div>`
        : html`<div class="card">Loading event…</div>`;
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
          printDisabled,
          onBack: () =>
            this.dispatchEvent(
              new CustomEvent('sm-back-events', { bubbles: true, composed: true }),
            ),
          onEdit: () => (this.showEditEvent = true),
          onImportWss: (e: Event) => void this.handleImportWss(e),
          onExportWss: () => void this.handleExportWss(),
          onTogglePin: () => void this.handleTogglePin(),
          onRefreshPin: () => void this.handleRefreshPin(),
          onPrint: async () => {
            this.printTarget =
              this.tab === 'patch' ? 'patch' : this.tab === 'stage-plot' ? 'stage-plot' : 'pack';
            await this.updateComplete;
            window.print();
          },
          onOpenAdvancing: () => {
            this.showAdvancingModal = true;
          },
          onSelectTab: (nextTab) => {
            this.tab = nextTab;
            this.printTarget =
              nextTab === 'patch' ? 'patch' : nextTab === 'stage-plot' ? 'stage-plot' : 'pack';
            if (nextTab === 'stage-plot' && !this.patchSheet && !effectiveOffline) {
              void this.store.client
                .getEventPatchSheet(this.eventId)
                .then((sh) => {
                  this.patchSheet = sh;
                  if (!this.patchSelectedActId && sh.acts[0]) {
                    this.patchSelectedActId = sh.acts[0].id;
                  }
                })
                .catch(() => {});
            }
          },
          onTabKeydown: (e, idx) => this.handleWorkspaceTabKeydown(e, idx),
        })}

        <div id="ev-tabpanel" role="tabpanel" aria-labelledby="ev-tab-${this.tab}">
          ${
            this.tab === 'plan'
              ? html`
                  <div class="split">
                    <sm-event-gear-list
                      .store=${this.store}
                      .state=${s}
                      .detail=${this.detail}
                      ?isAdmin=${canEditPlan}
                      @sm-event-refresh=${() => void this.loadEvent()}
                      @sm-request-remove-item=${(e: CustomEvent<{ itemId: string }>) => {
                        this.confirmRemoveItemId = e.detail.itemId;
                      }}
                    ></sm-event-gear-list>

                    <sm-event-readiness-panel
                      .store=${this.store}
                      .state=${s}
                      .detail=${this.detail}
                      .readiness=${this.readiness}
                      .patchSummary=${this.patchSummary}
                      .conflicts=${this.conflicts}
                      ?isAdmin=${canEditPlan}
                      @sm-event-refresh=${() => void this.loadEvent()}
                      @sm-open-patch-tab=${() => {
                        this.tab = 'patch';
                        this.printTarget = 'patch';
                      }}
                    ></sm-event-readiness-panel>
                  </div>
                `
              : this.tab === 'patch'
                ? html`
                    <sm-event-patch-tab
                      .store=${this.store}
                      .state=${s}
                      .detail=${this.detail}
                      .offlineBundle=${this.offlineBundle}
                      @sm-event-refresh=${() => void this.loadEvent()}
                      @sm-patch-sheet-loaded=${(
                        e: CustomEvent<{ sheet: EventPatchSheetPayload; selectedActId: string }>,
                      ) => {
                        this.patchSheet = e.detail.sheet;
                        this.patchSelectedActId = e.detail.selectedActId;
                      }}
                    ></sm-event-patch-tab>
                  `
                : this.tab === 'stage-plot'
                  ? html`
                      <sm-event-stage-plot-tab
                        .store=${this.store}
                        .state=${s}
                        .eventId=${this.eventId}
                        ?canEdit=${isAdmin && !isClosed}
                        .eventItems=${this.detail.items}
                        .patchSheet=${this.patchSheet}
                        .stagePlotsData=${this.stagePlotsData}
                        .selectedActId=${this.patchSelectedActId}
                        @sm-select-act=${(e: CustomEvent<{ actId: string }>) => {
                          this.patchSelectedActId = e.detail.actId;
                        }}
                        @sm-stage-plot-saved=${(e: CustomEvent<EventStagePlotsResponse>) => {
                          this.stagePlotsData = e.detail;
                          void this.loadEvent();
                          if (!effectiveOffline) {
                            void this.store.client
                              .getEventPatchSheet(this.eventId)
                              .then((ps) => (this.patchSheet = ps))
                              .catch(() => {});
                          }
                        }}
                        @sm-stage-plot-reload=${() => void this.loadEvent()}
                        @sm-open-advancing-print=${() => {
                          this.showAdvancingModal = true;
                        }}
                      ></sm-event-stage-plot-tab>
                    `
                  : html`
                      <sm-event-pack-tab
                        .store=${this.store}
                        .state=${s}
                        .detail=${this.detail}
                        @sm-event-refresh=${() => void this.loadEvent()}
                      ></sm-event-pack-tab>
                    `
          }
        </div>
      </div>

      ${renderEventPrintOverlays({
        printTarget: this.printTarget,
        state: s,
        detail: this.detail,
        event,
        models: this.offlineBundle?.models ?? s.allModels,
        patchSheet: this.patchSheet,
        stagePlotsData: this.stagePlotsData,
        selectedActId: this.patchSelectedActId,
        advIncludePlot: this.advIncludePlot,
        advIncludePower: this.advIncludePower,
        advIncludePatch: this.advIncludePatch,
      })}

      <sm-advancing-packet-modal
        ?open=${this.showAdvancingModal}
        ?includePlot=${this.advIncludePlot}
        ?includePower=${this.advIncludePower}
        ?includePatch=${this.advIncludePatch}
        .acts=${this.stagePlotsData?.acts ?? this.patchSheet?.acts ?? []}
        .selectedActId=${this.patchSelectedActId}
        @sm-close=${() => (this.showAdvancingModal = false)}
        @sm-print-advancing=${(e: CustomEvent) => void this.handlePrintAdvancing(e.detail)}
      ></sm-advancing-packet-modal>

      <sm-event-edit-modal
        .store=${this.store}
        .event=${event}
        ?open=${this.showEditEvent}
        @sm-close=${() => (this.showEditEvent = false)}
        @sm-event-updated=${async () => {
          await this.store.refreshAll();
          await this.loadEvent();
        }}
      ></sm-event-edit-modal>

      <sm-confirm-dialog
        heading="Remove Item from Event?"
        message="Remove this gear line and any linked assignments from the event?"
        confirm-label="Remove"
        danger
        ?open=${this.confirmRemoveItemId !== null}
        @sm-cancel=${() => (this.confirmRemoveItemId = null)}
        @sm-confirm=${async () => {
          const id = this.confirmRemoveItemId;
          this.confirmRemoveItemId = null;
          if (!id) return;
          try {
            await this.store.client.deleteEventItem(this.eventId, id);
            await this.loadEvent();
            this.emitToast('Removed item from event', 'info');
          } catch (err) {
            this.emitToast(err instanceof Error ? err.message : 'Failed to remove item', 'error');
          }
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-event-detail-view')) {
  customElements.define('sm-event-detail-view', SmEventDetailView);
}
