// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event detail workspace (`<sm-event-detail-view>`) combining event header with
 * date window & edit modal, Plan tab (Gear List, Kits, Readiness, Conflicts,
 * Container Overrides, WSS import/export), Pack/Return tab, and dedicated
 * printable Pack Sheet.
 */

import type { EventConflict, EventReadinessReport } from '@stagemanifest/core';
import { cacheManualUrls, requestPersistentStorage } from '@stagemanifest/pwa/client';
import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import {
  formatDateRange,
  formatEventKind,
  formatEventStatus,
  formatItemSource,
} from '../formatters.js';
import { navigateTo } from '../router.js';
import { eventDetailStyles } from './sm-event-detail-view.css.js';
import './sm-event-edit-modal.js';
import './sm-event-pack-sheet.js';
import './sm-event-pack-tab.js';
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
    readiness: { state: true },
    conflicts: { state: true },
    pickModelId: { state: true },
    pickQty: { state: true },
    pickKitId: { state: true },
    showEditEvent: { state: true },
    confirmRemoveItemId: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public eventId = '';

  private tab: 'plan' | 'pack' = 'plan';
  private detail: EventDetailResponse | null = null;
  private readiness: EventReadinessReport | null = null;
  private conflicts: readonly EventConflict[] = [];
  private pickModelId = '';
  private pickQty = 1;
  private pickKitId = '';
  private showEditEvent = false;
  private confirmRemoveItemId: string | null = null;

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('eventId') && this.eventId) {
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
    if (this.state.offlineMode) {
      const bundle = await this.store.offline.loadEventBundle(this.eventId);
      if (bundle) {
        this.detail = {
          event: bundle.event,
          items: bundle.items,
          assignments: bundle.assignments,
          containerOverrides: bundle.containerOverrides,
          waivers: bundle.waivers,
        };
      }
      return;
    }
    try {
      const [detail, r, c] = await Promise.all([
        this.store.client.getEvent(this.eventId),
        this.store.client.getEventReadiness(this.eventId),
        this.store.client.getEventConflicts(this.eventId),
      ]);
      this.detail = detail;
      this.readiness = r.readiness;
      this.conflicts = c.conflicts;
      if (!this.pickKitId) this.pickKitId = this.state.kits[0]?.id ?? '';
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to load event', 'error');
    }
  }

  private async handleAddItem(): Promise<void> {
    if (!this.pickModelId || !this.eventId) {
      this.emitToast('Select a model to add first', 'info');
      return;
    }
    try {
      await this.store.client.addEventItem(this.eventId, {
        modelId: this.pickModelId,
        quantity: this.pickQty,
      });
      this.pickModelId = '';
      this.pickQty = 1;
      await this.loadEvent();
      this.emitToast('Added item to event', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to add item', 'error');
    }
  }

  private async handleApplyKit(): Promise<void> {
    if (!this.pickKitId || !this.eventId) return;
    const kitName = this.state.kits.find((k) => k.id === this.pickKitId)?.name ?? 'kit';
    try {
      const res = await this.store.client.applyKitToEvent(this.eventId, this.pickKitId);
      this.pickKitId = '';
      await this.loadEvent();
      this.emitToast(
        `Applied "${kitName}" (${res.appliedCount} ${res.appliedCount === 1 ? 'item' : 'items'})`,
        'success',
      );
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to apply kit', 'error');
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
    if (!this.detail) return html`<div class="card">Loading event…</div>`;
    const { event, items } = this.detail;
    const s = this.state;
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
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
              <span class="badge">${formatEventStatus(event.status)}</span>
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
                      Edit Event
                    </button>
                    ${
                      event.eventKind === 'gig'
                        ? html`
                            <label class="btn btn-sm" style="cursor:pointer">
                              Import WSS
                              <input
                                type="file"
                                accept=".json"
                                style="display:none"
                                @change=${(e: Event) => void this.handleImportWss(e)}
                              />
                            </label>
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
            <button type="button" class="btn btn-sm" @click=${() => window.print()}>
              Print Pack Sheet
            </button>
          </div>
        </div>

        <div class="tabs">
          <button
            type="button"
            class="btn btn-sm ${this.tab === 'plan' ? 'btn-primary' : ''}"
            @click=${() => (this.tab = 'plan')}
          >
            Plan &amp; Readiness
          </button>
          <button
            type="button"
            class="btn btn-sm ${this.tab === 'pack' ? 'btn-primary' : ''}"
            @click=${() => (this.tab = 'pack')}
          >
            Pack &amp; Return
          </button>
        </div>

        ${
          this.tab === 'plan'
            ? html`
                <div class="split">
                  <div class="card">
                    <h2 style="margin:0 0 0.75rem;font-size:1.05rem">
                      Gear List (${items.length})
                    </h2>
                    ${
                      isAdmin
                        ? html`
                            <div
                              style="display:grid;grid-template-columns:1fr 72px auto;gap:0.45rem;margin-bottom:0.75rem;align-items:end"
                            >
                              <sm-model-picker
                                .models=${s.models}
                                .value=${this.pickModelId}
                                placeholder="Choose equipment model…"
                                @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                                  this.pickModelId = e.detail.value ?? '';
                                }}
                              ></sm-model-picker>
                              <input
                                class="input tabular"
                                type="number"
                                min="1"
                                aria-label="Quantity"
                                .value=${String(this.pickQty)}
                                @input=${(e: Event) => {
                                  this.pickQty = Math.max(
                                    1,
                                    Number((e.target as HTMLInputElement).value) || 1,
                                  );
                                }}
                              />
                              <button
                                type="button"
                                class="btn btn-primary"
                                ?disabled=${!this.pickModelId}
                                @click=${() => void this.handleAddItem()}
                              >
                                Add
                              </button>
                            </div>
                            ${
                              s.kits.length > 0
                                ? html`
                                    <div style="display:flex;gap:0.45rem;margin-bottom:0.75rem">
                                      <select
                                        class="select"
                                        aria-label="Apply kit"
                                        .value=${this.pickKitId}
                                        @change=${(e: Event) => {
                                          this.pickKitId = (e.target as HTMLSelectElement).value;
                                        }}
                                      >
                                        <option value="">— Apply a gear kit… —</option>
                                        ${s.kits.map(
                                          (k) =>
                                            html`<option
                                              value=${k.id}
                                              ?selected=${k.id === this.pickKitId}
                                            >
                                              ${k.name}
                                            </option>`,
                                        )}
                                      </select>
                                      <button
                                        type="button"
                                        class="btn"
                                        style="white-space:nowrap"
                                        ?disabled=${!this.pickKitId}
                                        @click=${() => void this.handleApplyKit()}
                                      >
                                        Apply Kit
                                      </button>
                                    </div>
                                  `
                                : ''
                            }
                          `
                        : ''
                    }
                    ${items.map((it) => {
                      const m = modelById.get(it.modelId);
                      return html`
                        <div class="item-row">
                          <div>
                            <button
                              type="button"
                              class="link-btn"
                              @click=${() => navigateTo(`/models/${encodeURIComponent(it.modelId)}`)}
                            >
                              ${m?.name ?? it.modelId}
                            </button>
                            <span class="badge">${formatItemSource(it.source)}</span>
                          </div>
                          <div style="display:flex;align-items:center;gap:0.35rem">
                            ${
                              isAdmin
                                ? html`
                                    <button
                                      type="button"
                                      class="btn btn-sm"
                                      aria-label="Decrease quantity of ${m?.name ?? it.modelId}"
                                      ?disabled=${it.quantity <= 1}
                                      @click=${async () => {
                                        await this.store.client.updateEventItem(
                                          this.eventId,
                                          it.id,
                                          { quantity: Math.max(1, it.quantity - 1) },
                                        );
                                        await this.loadEvent();
                                      }}
                                    >
                                      −
                                    </button>
                                    <span class="tabular" style="min-width:26px;text-align:center">
                                      ×${it.quantity}
                                    </span>
                                    <button
                                      type="button"
                                      class="btn btn-sm"
                                      aria-label="Increase quantity of ${m?.name ?? it.modelId}"
                                      @click=${async () => {
                                        await this.store.client.updateEventItem(
                                          this.eventId,
                                          it.id,
                                          { quantity: it.quantity + 1 },
                                        );
                                        await this.loadEvent();
                                      }}
                                    >
                                      +
                                    </button>
                                    <button
                                      type="button"
                                      class="btn btn-sm"
                                      aria-label="Remove ${m?.name ?? it.modelId} from event"
                                      @click=${() => (this.confirmRemoveItemId = it.id)}
                                    >
                                      ✕
                                    </button>
                                  `
                                : html`<span class="tabular">×${it.quantity}</span>`
                            }
                          </div>
                        </div>
                      `;
                    })}
                  </div>

                  <sm-event-readiness-panel
                    .store=${this.store}
                    .state=${s}
                    .detail=${this.detail}
                    .readiness=${this.readiness}
                    .conflicts=${this.conflicts}
                    ?isAdmin=${isAdmin}
                    @sm-event-refresh=${() => void this.loadEvent()}
                  ></sm-event-readiness-panel>
                </div>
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

      <sm-event-pack-sheet .state=${s} .detail=${this.detail}></sm-event-pack-sheet>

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
          await this.store.client.deleteEventItem(this.eventId, id);
          await this.loadEvent();
          this.emitToast('Removed item from event', 'info');
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-event-detail-view')) {
  customElements.define('sm-event-detail-view', SmEventDetailView);
}
