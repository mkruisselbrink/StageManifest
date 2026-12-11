// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event Pack & Return tab (`<sm-event-pack-tab>`) providing human-labeled lifecycle
 * transitions with real `409` incomplete/unreturned confirmation gates, serialized
 * unit assignment & barcode check-off, and bulk/consumable quantity & pool packing.
 */

import {
  ALLOWED_EVENT_TRANSITIONS,
  canWritePackedCheckoffs,
  canWriteReturnCheckoffs,
  type EventStatus,
  type IncompleteCheckoffItem,
  type ParsedScannedCode,
} from '@stagemanifest/core';
import {
  ApiError,
  type AppStateSnapshot,
  type AppStateStore,
  type EventDetailResponse,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { formatTrackingMode } from '../formatters.js';
import { navigateTo } from '../router.js';
import './sm-event-pack-bulk.js';

const packCss = css`
  .item-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    padding: 0.55rem 0.7rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .item-row:last-child {
    border-bottom: none;
  }
  .callout {
    padding: 0.85rem 1rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    margin-bottom: 0.9rem;
    font-size: 0.9rem;
  }
  .link-btn {
    background: none;
    border: none;
    padding: 0;
    color: var(--sm-accent);
    cursor: pointer;
    font: inherit;
    font-weight: 600;
    text-decoration: underline;
  }
  .inc-list {
    margin: 0.6rem 0;
    padding-left: 1.2rem;
    font-size: 0.88rem;
  }
  @media print {
    .no-print {
      display: none !important;
    }
  }
`;

function transitionLabel(from: EventStatus, to: EventStatus): string {
  if (to === 'planned') return 'Back to Planned';
  if (to === 'packing') return from === 'planned' ? 'Start Packing' : 'Reopen Packing';
  if (to === 'packed') return 'Mark Packed';
  if (to === 'on_site') return 'Load Out (On Site)';
  if (to === 'returned') return 'Mark Returned';
  if (to === 'cancelled') return 'Cancel Event';
  return to;
}

/** Pack & Return checklist tab for an active event (`<sm-event-pack-tab>`). */
export class SmEventPackTab extends LitElement {
  public static override styles = [baseControlStyles, packCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    detail: { attribute: false },
    pendingTransition: { state: true },
    incompleteItems: { state: true },
    confirmReason: { state: true },
    markMissing: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public detail!: EventDetailResponse;

  private pendingTransition: EventStatus | null = null;
  private incompleteItems: readonly IncompleteCheckoffItem[] = [];
  private confirmReason = '';
  private markMissing = false;

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private emitRefresh(): void {
    this.dispatchEvent(new CustomEvent('sm-event-refresh', { bubbles: true, composed: true }));
  }

  private async handleTransition(
    targetStatus: EventStatus,
    confirmIncomplete = false,
    markUnreturnedMissing = false,
  ): Promise<void> {
    try {
      await this.store.client.transitionEvent(this.detail.event.id, {
        targetStatus,
        confirmIncomplete,
        markUnreturnedMissing,
      });
      this.pendingTransition = null;
      this.incompleteItems = [];
      this.markMissing = false;
      await this.store.refreshAll();
      this.emitRefresh();
      this.emitToast(`Event moved to ${targetStatus.replace('_', ' ')}`, 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.code === 'confirmation_required') {
        const details = err.details as { incompleteItems?: IncompleteCheckoffItem[] } | undefined;
        this.pendingTransition = targetStatus;
        this.incompleteItems = details?.incompleteItems ?? [];
        this.confirmReason = err.message;
        this.markMissing = false;
        return;
      }
      this.emitToast(err instanceof Error ? err.message : 'Transition failed', 'error');
    }
  }

  private async handleScan(e: CustomEvent<ParsedScannedCode>): Promise<void> {
    if (e.detail.kind !== 'asset_tag') return;
    const tag = e.detail.assetTag;
    const unit = this.state.units.find((u) => u.assetTag.toLowerCase() === tag.toLowerCase());
    if (!unit) {
      this.emitToast(`Unknown asset tag "${tag}"`, 'error');
      return;
    }
    const eventId = this.detail.event.id;
    const existing = this.detail.assignments.find((a) => a.unitId === unit.id);
    const status = this.detail.event.status;
    try {
      if (canWritePackedCheckoffs(status)) {
        if (existing) {
          await this.store.client.updateEventAssignment(eventId, existing.id, { packed: true });
        } else {
          await this.store.client.addEventAssignment(eventId, { unitId: unit.id, packed: true });
        }
        this.emitToast(`Packed ${unit.assetTag}`, 'success');
      } else if (canWriteReturnCheckoffs(status) && existing) {
        await this.store.client.updateEventAssignment(eventId, existing.id, { returned: true });
        this.emitToast(`Returned ${unit.assetTag}`, 'success');
      } else {
        this.emitToast(`Cannot check off in "${status}" status`, 'error');
        return;
      }
      this.emitRefresh();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Scan check-off failed', 'error');
    }
  }

  protected override render() {
    const { event, items, assignments } = this.detail;
    const s = this.state;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const canPack = !s.offlineMode && canWritePackedCheckoffs(event.status);
    const canReturn = !s.offlineMode && canWriteReturnCheckoffs(event.status);

    // Filter out admin-only Cancel transition for crew so crew never hits 403
    const nextTransitions = ALLOWED_EVENT_TRANSITIONS[event.status].filter(
      (t) => t !== 'cancelled' || isAdmin,
    );

    const assignedUnitIds = new Set(assignments.map((a) => a.unitId));
    const bulkItems = items.filter((it) => {
      const m = modelById.get(it.modelId);
      return m && m.trackingMode !== 'serialized';
    });
    const serializedItems = items.filter((it) => {
      const m = modelById.get(it.modelId);
      return !m || m.trackingMode === 'serialized';
    });

    return html`
      <div style="display:flex;flex-direction:column;gap:1rem">
        <div class="card">
          <div
            class="no-print"
            style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.85rem"
          >
            ${
              !s.offlineMode
                ? nextTransitions.map(
                    (next) => html`
                      <button
                        type="button"
                        class="btn ${
                          next === 'cancelled'
                            ? 'btn-danger'
                            : next === 'planned' ||
                                (next === 'packing' && event.status !== 'planned')
                              ? ''
                              : 'btn-primary'
                        } btn-sm"
                        @click=${() => void this.handleTransition(next, false)}
                      >
                        ${transitionLabel(event.status, next)}
                      </button>
                    `,
                  )
                : ''
            }
          </div>

          ${
            event.status === 'planned'
              ? html`
                  <div class="callout">
                    <strong>Event is still in Planned status.</strong> Click
                    <strong>Start Packing</strong> above to lock in a pack snapshot and expand
                    racked/contained gear for barcode and bulk check-off.
                  </div>
                  <h2 style="margin:0 0 0.5rem;font-size:1rem">
                    Planned Gear Preview (${items.length})
                  </h2>
                  ${items.map((it) => {
                    const m = modelById.get(it.modelId);
                    return html`
                      <div class="item-row">
                        <div>
                          <strong>${m?.name ?? it.modelId}</strong>
                          <span class="badge">
                            ${formatTrackingMode(m?.trackingMode ?? 'serialized')}
                          </span>
                        </div>
                        <span class="tabular">×${it.quantity}</span>
                      </div>
                    `;
                  })}
                  ${
                    items.length === 0
                      ? html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.86rem">
                          Add gear on the Plan &amp; Readiness tab first.
                        </p>`
                      : ''
                  }
                `
              : html`
                  ${
                    canPack || canReturn
                      ? html`
                          <div class="no-print" style="margin-bottom:0.85rem">
                            <sm-tag-scanner-input
                              placeholder="Scan barcode or enter asset tag to check off…"
                              @sm-scan=${this.handleScan}
                            ></sm-tag-scanner-input>
                          </div>
                        `
                      : ''
                  }

                  <h2 style="margin:0 0 0.6rem;font-size:1.05rem">
                    Serialized Units
                    (${assignments.filter((a) => a.packedAt).length}/${assignments.length} packed)
                  </h2>

                  ${serializedItems.map((it) => {
                    const m = modelById.get(it.modelId);
                    const lineAssigned = assignments.filter((a) => a.eventItemId === it.id);
                    const remainingNeed = Math.max(0, it.quantity - lineAssigned.length);
                    const candidates = s.units.filter(
                      (u) =>
                        u.modelId === it.modelId &&
                        u.status !== 'retired' &&
                        !assignedUnitIds.has(u.id),
                    );
                    if (remainingNeed === 0 || !canPack) return '';
                    return html`
                      <div class="item-row" style="background:var(--sm-surface-raised)">
                        <div>
                          <strong>${m?.name ?? it.modelId}</strong>
                          <span class="badge badge-warning">
                            Needs ${remainingNeed} more unit${remainingNeed === 1 ? '' : 's'}
                          </span>
                        </div>
                        ${
                          candidates.length > 0
                            ? html`
                                <select
                                  class="select"
                                  aria-label="Assign unit for ${m?.name ?? it.modelId}"
                                  style="width:auto;min-width:200px"
                                  @change=${async (e: Event) => {
                                    const uid = (e.target as HTMLSelectElement).value;
                                    if (!uid) return;
                                    await this.store.client.addEventAssignment(event.id, {
                                      eventItemId: it.id,
                                      unitId: uid,
                                      packed: true,
                                    });
                                    (e.target as HTMLSelectElement).value = '';
                                    this.emitRefresh();
                                  }}
                                >
                                  <option value="">+ Assign &amp; pack unit…</option>
                                  ${candidates.map(
                                    (u) =>
                                      html`<option value=${u.id}>
                                        ${u.assetTag}${u.name ? ` — ${u.name}` : ''}
                                      </option>`,
                                  )}
                                </select>
                              `
                            : html`<span style="font-size:0.82rem;color:var(--sm-text-muted)"
                                >No unassigned units available</span
                              >`
                        }
                      </div>
                    `;
                  })}
                  ${assignments.map((a) => {
                    const u = unitById.get(a.unitId);
                    const m = u ? modelById.get(u.modelId) : null;
                    return html`
                      <div class="item-row">
                        <div>
                          <button
                            type="button"
                            class="link-btn mono"
                            @click=${() =>
                              navigateTo(`/u/${encodeURIComponent(u?.assetTag ?? a.unitId)}`)}
                          >
                            ${u?.assetTag ?? a.unitId}
                          </button>
                          <span> ${m?.name ?? ''}${u?.name ? ` · ${u.name}` : ''}</span>
                          <span class="badge">${a.bindingMode.replace('_', ' ')}</span>
                        </div>
                        <div class="no-print" style="display:flex;gap:0.4rem">
                          <button
                            type="button"
                            class="btn btn-sm ${a.packedAt ? 'btn-primary' : ''}"
                            ?disabled=${!canPack}
                            @click=${async () => {
                              await this.store.client.updateEventAssignment(event.id, a.id, {
                                packed: !a.packedAt,
                              });
                              this.emitRefresh();
                            }}
                          >
                            ${a.packedAt ? '✓ Packed' : 'Pack'}
                          </button>
                          <button
                            type="button"
                            class="btn btn-sm ${a.returnedAt ? 'btn-primary' : ''}"
                            ?disabled=${!canReturn}
                            @click=${async () => {
                              await this.store.client.updateEventAssignment(event.id, a.id, {
                                returned: !a.returnedAt,
                              });
                              this.emitRefresh();
                            }}
                          >
                            ${a.returnedAt ? '✓ Returned' : 'Return'}
                          </button>
                        </div>
                      </div>
                    `;
                  })}
                  ${
                    assignments.length === 0 && serializedItems.length === 0
                      ? html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.86rem">
                          No serialized units on this event.
                        </p>`
                      : ''
                  }
                `
          }
        </div>

        ${
          event.status !== 'planned' && bulkItems.length > 0
            ? html`
                <sm-event-pack-bulk
                  .store=${this.store}
                  .state=${s}
                  eventId=${event.id}
                  .bulkItems=${bulkItems}
                  ?canPack=${canPack}
                  ?canReturn=${canReturn}
                ></sm-event-pack-bulk>
              `
            : ''
        }
      </div>

      <sm-modal
        heading=${
          this.pendingTransition === 'returned'
            ? 'Unreturned Items — Confirm Return'
            : 'Incomplete Pack — Confirm Transition'
        }
        ?open=${this.pendingTransition !== null}
        @sm-close=${() => {
          this.pendingTransition = null;
          this.incompleteItems = [];
        }}
      >
        <p style="margin:0 0 0.5rem;font-size:0.9rem">${this.confirmReason}</p>
        ${
          this.incompleteItems.length > 0
            ? html`
                <ul class="inc-list">
                  ${this.incompleteItems.map((inc) => {
                    const m = modelById.get(inc.modelId);
                    const u = inc.unitId ? unitById.get(inc.unitId) : null;
                    return html`<li>
                      <strong
                        >${u ? `${u.assetTag} (${m?.name ?? ''})` : (m?.name ?? inc.modelId)}</strong
                      >: ${inc.kind === 'unit' ? 'Unit' : 'Bulk'}
                      (${inc.actualQuantity}/${inc.expectedQuantity})
                    </li>`;
                  })}
                </ul>
              `
            : ''
        }
        ${
          this.pendingTransition === 'returned' &&
          this.incompleteItems.some((i) => i.kind === 'unit')
            ? html`
                <label
                  style="display:flex;align-items:center;gap:0.5rem;margin-top:0.75rem;font-size:0.88rem"
                >
                  <input
                    type="checkbox"
                    .checked=${this.markMissing}
                    @change=${(e: Event) =>
                      (this.markMissing = (e.target as HTMLInputElement).checked)}
                  />
                  Mark unreturned serialized units as Missing
                </label>
              `
            : ''
        }
        <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem">
          <button
            type="button"
            class="btn"
            @click=${() => {
              this.pendingTransition = null;
              this.incompleteItems = [];
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            class="btn btn-danger"
            @click=${() => {
              if (this.pendingTransition) {
                void this.handleTransition(this.pendingTransition, true, this.markMissing);
              }
            }}
          >
            Confirm Anyway
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-event-pack-tab')) {
  customElements.define('sm-event-pack-tab', SmEventPackTab);
}
