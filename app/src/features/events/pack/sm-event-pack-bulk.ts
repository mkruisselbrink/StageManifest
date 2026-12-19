// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Bulk & Consumable event pack/return checklist panel (`<sm-event-pack-bulk>`)
 * supporting container provenance disambiguation, source pool selection for
 * loose bulk items, `−1` / `+1` / `Pack All`, and `−1` / `+1` / `Return All`
 * check-offs during active event packing and return windows.
 */

import type { EventItem } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { formatLocationPath } from '../../../lib/location-tree.js';
import { emitToast } from '../../../lib/toast.js';
import { navigateTo } from '../../../routing/router.js';
import { eventPackBulkStyles } from './sm-event-pack-bulk.css.js';

/** Bulk & Consumable items checklist inside `<sm-event-pack-tab>`. */
export class SmEventPackBulk extends LitElement {
  public static override styles = [baseControlStyles, eventPackBulkStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    eventId: { type: String },
    bulkItems: { attribute: false },
    canPack: { type: Boolean },
    canReturn: { type: Boolean },
    isReturnPhase: { type: Boolean },
    isClosed: { type: Boolean },
    remainingOnly: { type: Boolean },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public eventId = '';
  public bulkItems: readonly EventItem[] = [];
  public canPack = false;
  public canReturn = false;
  public isReturnPhase = false;
  public isClosed = false;
  public remainingOnly = false;

  private async updateBulkItem(
    itemId: string,
    patch: {
      readonly packedQuantity?: number;
      readonly returnedQuantity?: number;
      readonly sourceBulkStockId?: string | null;
    },
  ): Promise<void> {
    try {
      await this.store.events.updateEventItem(this.eventId, itemId, patch);
      this.dispatchEvent(
        new CustomEvent('sm-event-refresh', {
          detail: { packOnly: true },
          bubbles: true,
          composed: true,
        }),
      );
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to update bulk item', 'error');
    }
  }

  protected override render() {
    if (this.bulkItems.length === 0) return '';
    const s = this.state;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const stockById = new Map(s.bulkStock.map((b) => [b.id, b]));

    const visibleBulkItems = this.remainingOnly
      ? this.bulkItems.filter((it) => {
          if (this.isReturnPhase)
            return it.packedQuantity > 0 && it.returnedQuantity < it.packedQuantity;
          return it.packedQuantity < it.quantity;
        })
      : this.bulkItems;

    return html`
      <div class="card">
        <h2 class="bulk-heading">Bulk &amp; Consumable Items (${this.bulkItems.length})</h2>
        ${
          visibleBulkItems.length === 0 && this.remainingOnly
            ? html`<p class="bulk-done-msg">
                All bulk &amp; consumable items in this phase are checked off.
              </p>`
            : ''
        }
        ${visibleBulkItems.map((it) => {
          const m = modelById.get(it.modelId);
          const isConsumable = m?.trackingMode === 'consumable';
          const pools = s.bulkStock.filter((b) => b.modelId === it.modelId && b.quantity > 0);
          const boundPool = it.sourceBulkStockId ? stockById.get(it.sourceBulkStockId) : null;
          const containerId = it.packContainerUnitId ?? boundPool?.containerUnitId ?? null;
          const containerUnit = containerId ? unitById.get(containerId) : null;
          const isContainerChild = it.source === 'container_child';
          const sourceBadge = containerUnit
            ? `In ${containerUnit.assetTag} · ${containerUnit.name ?? 'Container'}`
            : boundPool?.locationId
              ? `From ${formatLocationPath(boundPool.locationId, s.locations)}`
              : isContainerChild
                ? 'Container Contents'
                : 'Loose / Manual';
          const maxAvail = boundPool
            ? boundPool.quantity
            : pools.reduce((acc, p) => acc + p.quantity, 0);
          const overStock = maxAvail > 0 && it.packedQuantity > maxAvail;
          const showReturnStats = this.isReturnPhase;

          return html`
            <div class="item-row">
              <div class="bulk-info-col">
                <div class="sm-row-sm sm-row-wrap">
                  <button
                    type="button"
                    class="link-btn"
                    @click=${() => navigateTo(`/models/${encodeURIComponent(it.modelId)}`)}
                  >
                    ${m?.name ?? it.modelId}
                  </button>
                  <span class="badge">${isConsumable ? 'Consumable' : 'Bulk'}</span>
                  ${
                    !(!isContainerChild && pools.length > 1 && this.canPack)
                      ? html`<span
                          class="badge ${isContainerChild || containerUnit ? 'badge-info' : ''}"
                          >${sourceBadge}</span
                        >`
                      : ''
                  }
                  ${overStock ? html`<span class="badge badge-warn">Exceeds pool (${maxAvail})</span>` : ''}
                  <span class="tabular bulk-stats-text">
                    Packed: <strong>${it.packedQuantity}/${it.quantity}</strong>
                    ${
                      isConsumable
                        ? html` ·
                            <span class="sm-muted"
                              >${this.isClosed ? 'deducted from stock' : 'decremented on close'}</span
                            >`
                        : showReturnStats
                          ? html` · Returned:
                              <strong>${it.returnedQuantity}/${it.packedQuantity}</strong>`
                          : ''
                    }
                  </span>
                </div>
                ${
                  !isContainerChild && pools.length > 1 && this.canPack
                    ? html`
                        <select
                          class="select pool-select"
                          aria-label="Source stock pool for ${m?.name ?? it.modelId}"
                          .value=${it.sourceBulkStockId ?? ''}
                          @change=${(e: Event) =>
                            void this.updateBulkItem(it.id, {
                              sourceBulkStockId: (e.target as HTMLSelectElement).value || null,
                            })}
                        >
                          <option value="">Select source pool…</option>
                          ${pools.map((p) => {
                            const place = p.locationId
                              ? formatLocationPath(p.locationId, s.locations)
                              : p.containerUnitId
                                ? `Container: ${unitById.get(p.containerUnitId)?.name ?? p.containerUnitId}`
                                : 'Unassigned';
                            return html`<option
                              value=${p.id}
                              ?selected=${it.sourceBulkStockId === p.id}
                            >
                              ${place} (${p.quantity} avail)
                            </option>`;
                          })}
                        </select>
                      `
                    : ''
                }
              </div>

              <div class="no-print sm-row-sm">
                ${
                  this.canPack
                    ? html`
                        <button
                          type="button"
                          class="btn btn-sm"
                          aria-label="Decrease packed quantity"
                          ?disabled=${it.packedQuantity <= 0}
                          @click=${() =>
                            void this.updateBulkItem(it.id, {
                              packedQuantity: Math.max(0, it.packedQuantity - 1),
                            })}
                        >
                          −1
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm"
                          aria-label="Increase packed quantity"
                          ?disabled=${maxAvail > 0 && it.packedQuantity >= Math.max(it.quantity, maxAvail)}
                          @click=${() =>
                            void this.updateBulkItem(it.id, {
                              packedQuantity: it.packedQuantity + 1,
                            })}
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm bulk-pack-btn ${it.packedQuantity >= it.quantity ? 'btn-success' : ''}"
                          @click=${() =>
                            void this.updateBulkItem(it.id, { packedQuantity: it.quantity })}
                        >
                          ${it.packedQuantity >= it.quantity ? '✓ Packed' : 'Pack All'}
                        </button>
                      `
                    : ''
                }
                ${
                  this.canReturn && !isConsumable
                    ? html`
                        <button
                          type="button"
                          class="btn btn-sm"
                          aria-label="Decrease returned quantity"
                          ?disabled=${it.packedQuantity <= 0 || it.returnedQuantity <= 0}
                          @click=${() =>
                            void this.updateBulkItem(it.id, {
                              returnedQuantity: Math.max(0, it.returnedQuantity - 1),
                            })}
                        >
                          −1
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm"
                          aria-label="Increase returned quantity"
                          ?disabled=${it.packedQuantity <= 0 || it.returnedQuantity >= it.packedQuantity}
                          @click=${() =>
                            void this.updateBulkItem(it.id, {
                              returnedQuantity: Math.min(
                                it.packedQuantity,
                                it.returnedQuantity + 1,
                              ),
                            })}
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm bulk-return-btn ${it.returnedQuantity >= it.packedQuantity && it.packedQuantity > 0 ? 'btn-success' : ''}"
                          ?disabled=${it.packedQuantity <= 0}
                          @click=${() =>
                            void this.updateBulkItem(it.id, {
                              returnedQuantity: it.packedQuantity,
                            })}
                        >
                          ${
                            it.returnedQuantity >= it.packedQuantity && it.packedQuantity > 0
                              ? '✓ Returned'
                              : 'Return All'
                          }
                        </button>
                      `
                    : ''
                }
              </div>
            </div>
          `;
        })}
      </div>
    `;
  }
}

if (!customElements.get('sm-event-pack-bulk')) {
  customElements.define('sm-event-pack-bulk', SmEventPackBulk);
}
