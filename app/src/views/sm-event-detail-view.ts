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
  OfflineEventBundle,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import {
  eventStatusBadgeClass,
  formatDateRange,
  formatEventKind,
  formatEventStatus,
} from '../formatters.js';
import { eventDetailStyles } from './sm-event-detail-view.css.js';
import './sm-event-edit-modal.js';
import './sm-event-gear-list.js';
import './sm-event-pack-sheet.js';
import './sm-event-pack-tab.js';
import './sm-event-patch-sheet.js';
import './sm-event-patch-tab.js';
import './sm-event-readiness-panel.js';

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
    patchSelectedActId: { state: true },
    printTarget: { state: true },
    showEditEvent: { state: true },
    confirmRemoveItemId: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public eventId = '';

  private tab: 'plan' | 'patch' | 'pack' = 'plan';
  private detail: EventDetailResponse | null = null;
  private loadError = '';
  private readiness: EventReadinessReport | null = null;
  private patchSummary: EventReadinessPatchSummary | null = null;
  private conflicts: readonly EventConflict[] = [];
  private offlineBundle: OfflineEventBundle | null = null;
  private patchSheet: EventPatchSheetPayload | null = null;
  private patchSelectedActId = '';
  private printTarget: 'pack' | 'patch' = 'pack';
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
      const [detail, r, c] = await Promise.all([
        this.store.client.getEvent(this.eventId),
        this.store.client.getEventReadiness(this.eventId),
        this.store.client.getEventConflicts(this.eventId),
      ]);
      if (seq !== this.loadSeq) return;
      this.offlineBundle = null;
      this.detail = detail;
      this.readiness = r.readiness;
      this.patchSummary = r.patchSummary ?? null;
      this.conflicts = c.conflicts;
    } catch (err) {
      if (seq !== this.loadSeq) return;
      this.detail = null;
      this.readiness = null;
      this.patchSummary = null;
      this.conflicts = [];
      this.loadError = err instanceof Error ? err.message : 'Failed to load event.';
      this.emitToast(this.loadError, 'error');
    }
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
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const isClosed = event.status === 'returned' || event.status === 'cancelled';
    const canEditPlan = isAdmin && (event.status === 'planned' || event.status === 'packing');
    const isPinned = s.pinnedEventIds.includes(event.id);

    return html`
      <div class="screen-only">
        <div class="header-row">
          <div>
            <button
              type="button"
              class="btn btn-sm"
              style="margin-bottom:0.4rem"
              @click=${() =>
                this.dispatchEvent(
                  new CustomEvent('sm-back-events', { bubbles: true, composed: true }),
                )}
            >
              ← All Events
            </button>
            <h1 style="margin:0;font-size:1.35rem">${event.name}</h1>
            <div
              style="display:flex;gap:0.5rem;align-items:center;margin-top:0.3rem;flex-wrap:wrap;font-size:0.88rem"
            >
              <span class="badge ${eventStatusBadgeClass(event.status)}"
                >${formatEventStatus(event.status)}</span
              >
              <span class="badge">${formatEventKind(event.eventKind)}</span>
              <span class="tabular" style="color:var(--sm-text-muted)">
                ${formatDateRange(event.startAt, event.endAt, s.instanceTimezone)}
              </span>
            </div>
            <div style="font-size:0.86rem;color:var(--sm-text-muted);margin-top:0.2rem">
              ${[
                event.venue,
                event.address,
                event.client ? `Client: ${event.client}` : '',
                event.contactName
                  ? `Contact: ${event.contactName}${event.contactPhone ? ` (${event.contactPhone})` : ''}`
                  : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
            ${
              event.crewNotes
                ? html`<div style="font-size:0.84rem;margin-top:0.3rem">
                    <strong>Crew notes:</strong> ${event.crewNotes}
                  </div>`
                : ''
            }
          </div>

          <div style="display:flex;gap:0.45rem;flex-wrap:wrap">
            ${
              isAdmin
                ? html`
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      @click=${() => (this.showEditEvent = true)}
                    >
                      ${isClosed ? 'Edit Notes' : 'Edit Event'}
                    </button>
                    ${
                      event.eventKind === 'gig'
                        ? html`
                            ${
                              canEditPlan
                                ? html`<label class="btn btn-sm file-trigger">
                                    Import WSS
                                    <input
                                      type="file"
                                      accept=".json"
                                      class="sr-only"
                                      @change=${(e: Event) => void this.handleImportWss(e)}
                                    />
                                  </label>`
                                : ''
                            }
                            <button
                              type="button"
                              class="btn btn-sm"
                              @click=${() => void this.handleExportWss()}
                            >
                              Export WSS
                            </button>
                          `
                        : ''
                    }
                  `
                : ''
            }
            ${
              !s.offlineMode
                ? html`<button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => void this.handleTogglePin()}
                  >
                    ${isPinned ? '✓ Pinned Offline' : 'Pin Offline'}
                  </button>`
                : ''
            }
            <button
              type="button"
              class="btn btn-sm"
              @click=${async () => {
                this.printTarget = this.tab === 'patch' ? 'patch' : 'pack';
                await this.updateComplete;
                window.print();
              }}
            >
              ${this.tab === 'patch' ? 'Print Patch Sheet' : 'Print Pack Sheet'}
            </button>
          </div>
        </div>

        <div class="tabs" role="tablist" aria-label="Event workspace tabs">
          <button
            type="button"
            role="tab"
            aria-selected=${String(this.tab === 'plan')}
            class="btn btn-sm ${this.tab === 'plan' ? 'btn-primary' : ''}"
            @click=${() => {
              this.tab = 'plan';
              this.printTarget = 'pack';
            }}
          >
            Plan &amp; Readiness
          </button>
          <button
            type="button"
            role="tab"
            aria-selected=${String(this.tab === 'patch')}
            class="btn btn-sm ${this.tab === 'patch' ? 'btn-primary' : ''}"
            @click=${() => {
              this.tab = 'patch';
              this.printTarget = 'patch';
            }}
          >
            Patch List
          </button>
          <button
            type="button"
            role="tab"
            aria-selected=${String(this.tab === 'pack')}
            class="btn btn-sm ${this.tab === 'pack' ? 'btn-primary' : ''}"
            @click=${() => {
              this.tab = 'pack';
              this.printTarget = 'pack';
            }}
          >
            Pack &amp; Return
          </button>
        </div>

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
                    @sm-print-patch-sheet=${async () => {
                      this.printTarget = 'patch';
                      await this.updateComplete;
                      window.print();
                    }}
                  ></sm-event-patch-tab>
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

      <sm-event-pack-sheet
        ?hidden=${this.printTarget === 'patch'}
        .state=${s}
        .detail=${this.detail}
      ></sm-event-pack-sheet>
      <sm-event-patch-sheet
        ?active=${this.printTarget === 'patch'}
        .state=${s}
        .event=${event}
        .sheet=${this.patchSheet}
        .selectedActId=${this.patchSelectedActId}
      ></sm-event-patch-sheet>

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
