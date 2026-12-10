// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event detail workspace (`<sm-event-detail-view>`) combining Plan tab (items,
 * kits, exact max-flow Cable & RF Readiness, sweep-line conflicts, WSS export)
 * and `<sm-event-pack-tab>` for Pack/Return, offline pinning, and print.
 */

import type { EventConflict, EventReadinessReport } from '@stagemanifest/core';
import { cacheManualUrls, requestPersistentStorage } from '@stagemanifest/pwa/client';
import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import './sm-event-pack-tab.js';

const detailCss = css`
  .header-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }
  .tabs {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1rem;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0.5rem;
  }
  .split {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 1rem;
  }
  .item-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    padding: 0.5rem 0.7rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .item-row:last-child {
    border-bottom: none;
  }
  @media print {
    .no-print {
      display: none !important;
    }
  }
`;

/** Event Plan & Pack/Return detail workspace (`<sm-event-detail-view>`). */
export class SmEventDetailView extends LitElement {
  public static override styles = [baseControlStyles, detailCss];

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
      if (!this.pickModelId) this.pickModelId = this.state.models[0]?.id ?? '';
      if (!this.pickKitId) this.pickKitId = this.state.kits[0]?.id ?? '';
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to load event', 'error');
    }
  }

  private async handleAddItem(): Promise<void> {
    if (!this.pickModelId || !this.eventId) return;
    try {
      await this.store.client.addEventItem(this.eventId, {
        modelId: this.pickModelId,
        quantity: this.pickQty,
      });
      await this.loadEvent();
      this.emitToast('Added item to event', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to add item', 'error');
    }
  }

  private async handleApplyKit(): Promise<void> {
    if (!this.pickKitId || !this.eventId) return;
    try {
      await this.store.client.applyKitToEvent(this.eventId, this.pickKitId);
      await this.loadEvent();
      this.emitToast('Applied kit to event', 'success');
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

  protected override render() {
    if (!this.detail) return html`<div class="card">Loading event…</div>`;
    const { event, items } = this.detail;
    const s = this.state;
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const isPinned = s.pinnedEventIds.includes(event.id);

    return html`
      <div class="header-row">
        <div>
          <button
            type="button"
            class="btn btn-sm no-print"
            style="margin-bottom:0.4rem"
            @click=${() =>
              this.dispatchEvent(
                new CustomEvent('sm-back-events', { bubbles: true, composed: true }),
              )}
          >
            ← All Events
          </button>
          <h1 style="margin:0;font-size:1.35rem">${event.name}</h1>
          <div style="display:flex;gap:0.5rem;align-items:center;margin-top:0.25rem;flex-wrap:wrap">
            <span class="badge">${event.status}</span>
            <span class="badge">${event.eventKind}</span>
            ${event.venue ? html`<span style="color:var(--sm-text-muted)">${event.venue}</span>` : ''}
          </div>
        </div>
        <div class="no-print" style="display:flex;gap:0.5rem;flex-wrap:wrap">
          ${
            !s.offlineMode
              ? html`
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => void this.handleTogglePin()}
                  >
                    ${isPinned ? '✓ Pinned Offline' : 'Pin Offline'}
                  </button>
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
          <button type="button" class="btn btn-sm" @click=${() => window.print()}>
            Print Pack Sheet
          </button>
        </div>
      </div>

      <div class="tabs no-print">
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
                  <h2 style="margin:0 0 0.75rem;font-size:1.05rem">Gear List (${items.length})</h2>
                  ${
                    isAdmin
                      ? html`
                          <div
                            class="no-print"
                            style="display:grid;grid-template-columns:1fr 72px auto;gap:0.45rem;margin-bottom:0.75rem;align-items:end"
                          >
                            <sm-model-picker
                              .models=${s.models}
                              .value=${this.pickModelId}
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
                              @click=${() => void this.handleAddItem()}
                            >
                              Add
                            </button>
                          </div>
                          ${
                            s.kits.length > 0
                              ? html`
                                  <div
                                    class="no-print"
                                    style="display:flex;gap:0.45rem;margin-bottom:0.75rem"
                                  >
                                    <select
                                      class="select"
                                      aria-label="Apply kit"
                                      .value=${this.pickKitId}
                                      @change=${(e: Event) => {
                                        this.pickKitId = (e.target as HTMLSelectElement).value;
                                      }}
                                    >
                                      ${s.kits.map((k) => html`<option value=${k.id}>${k.name}</option>`)}
                                    </select>
                                    <button
                                      type="button"
                                      class="btn"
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
                  ${items.map(
                    (it) => html`
                      <div class="item-row">
                        <div>
                          <strong>${modelById.get(it.modelId)?.name ?? it.modelId}</strong>
                          <span class="badge">${it.source}</span>
                        </div>
                        <div style="display:flex;align-items:center;gap:0.5rem">
                          <span class="tabular">×${it.quantity}</span>
                          ${
                            isAdmin
                              ? html`<button
                                  type="button"
                                  class="btn btn-sm no-print"
                                  @click=${async () => {
                                    await this.store.client.deleteEventItem(this.eventId, it.id);
                                    await this.loadEvent();
                                  }}
                                >
                                  ✕
                                </button>`
                              : ''
                          }
                        </div>
                      </div>
                    `,
                  )}
                </div>

                <div style="display:flex;flex-direction:column;gap:1rem">
                  <div class="card">
                    <div
                      style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem"
                    >
                      <h2 style="margin:0;font-size:1.05rem">Cable &amp; RF Readiness</h2>
                      ${
                        this.readiness
                          ? html`<span
                              class="badge ${this.readiness.isReady ? 'badge-success' : 'badge-warning'}"
                            >
                              ${this.readiness.isReady ? 'Ready' : 'Shortfalls'}
                            </span>`
                          : ''
                      }
                    </div>
                    ${
                      this.readiness && this.readiness.items.length > 0
                        ? this.readiness.items.map(
                            (ri) => html`
                              <div class="item-row">
                                <div>
                                  <strong>${ri.label}</strong>
                                  <div
                                    class="tabular"
                                    style="font-size:0.8rem;color:var(--sm-text-muted)"
                                  >
                                    Covered ${ri.covered} / ${ri.netNeeded}
                                  </div>
                                </div>
                                <span
                                  class="badge ${ri.shortfall === 0 ? 'badge-success' : 'badge-danger'}"
                                >
                                  ${ri.shortfall === 0 ? 'OK' : `Short ${ri.shortfall}`}
                                </span>
                              </div>
                            `,
                          )
                        : html`<div style="color:var(--sm-text-muted);font-size:0.88rem">
                            No cable or wireless requirements on this event yet.
                          </div>`
                    }
                  </div>

                  <div class="card">
                    <h2 style="margin:0 0 0.6rem;font-size:1.05rem">
                      Availability &amp; Conflicts (${this.conflicts.length})
                    </h2>
                    ${
                      this.conflicts.length === 0
                        ? html`<div style="color:var(--sm-success);font-size:0.88rem">
                            No scheduling conflicts or blocking unit issues.
                          </div>`
                        : this.conflicts.map(
                            (c) => html`
                              <div class="item-row">
                                <span>${c.message}</span>
                                <span
                                  class="badge ${
                                    c.severity === 'error' ? 'badge-danger' : 'badge-warning'
                                  }"
                                >
                                  ${c.severity}
                                </span>
                              </div>
                            `,
                          )
                    }
                  </div>
                </div>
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
    `;
  }
}

if (!customElements.get('sm-event-detail-view')) {
  customElements.define('sm-event-detail-view', SmEventDetailView);
}
