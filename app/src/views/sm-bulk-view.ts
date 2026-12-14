// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Bulk & Consumable Stock Manager (`/bulk`, `<sm-bulk-view>`) with inline
 * quantity +/- and direct number editing, smart Add/Adjust Pool modal, and
 * validated Transfer Stock modal.
 */

import type { BulkStock } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { formatLocationPath } from '../location-helpers.js';
import { navigateTo } from '../router.js';
import './sm-bulk-pool-modal.js';
import { filterAndSortBulkPools, renderBulkFilterBar } from './sm-inventory-helpers.js';

const bulkCss = css`
  .qty-cell {
    text-align: right;
  }
  .qty-inline {
    width: 72px;
    text-align: right;
    padding: 0.25rem 0.45rem;
  }
  .inline-error {
    color: var(--sm-danger);
    font-size: 0.82rem;
  }
`;

/** Bulk and consumable stock pool management view (`<sm-bulk-view>`). */
export class SmBulkView extends LitElement {
  public static override styles = [baseControlStyles, bulkCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    searchQuery: { state: true },
    typeFilter: { state: true },
    holderFilter: { state: true },
    hideZero: { state: true },
    sortKey: { state: true },
    sortDir: { state: true },
    showAdd: { state: true },
    transferSource: { state: true },
    transferMode: { state: true },
    transferLocId: { state: true },
    transferContainerId: { state: true },
    transferQty: { state: true },
    transferring: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;

  private searchQuery = '';
  private typeFilter = '';
  private holderFilter = '';
  private hideZero = false;
  private sortKey: 'model' | 'holder' | 'qty' = 'model';
  private sortDir: 'asc' | 'desc' = 'asc';
  private showAdd = false;
  private transferSource: BulkStock | null = null;
  private transferMode: 'location' | 'container' = 'location';
  private transferLocId = '';
  private transferContainerId = '';
  private transferQty = 1;
  private transferring = false;

  private toggleSort(key: 'model' | 'holder' | 'qty'): void {
    if (this.sortKey === key) this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    else {
      this.sortKey = key;
      this.sortDir = key === 'qty' ? 'desc' : 'asc';
    }
  }

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async setPoolQty(
    pool: BulkStock,
    nextQty: number,
    inputEl?: HTMLInputElement,
  ): Promise<void> {
    const clean = Math.max(0, Math.trunc(nextQty));
    if (clean === pool.quantity) {
      if (inputEl) inputEl.value = String(pool.quantity);
      return;
    }
    try {
      await this.store.client.upsertBulkStock({
        modelId: pool.modelId,
        locationId: pool.locationId,
        containerUnitId: pool.containerUnitId,
        quantity: clean,
      });
      await this.store.refreshAll();
    } catch (err) {
      if (inputEl) inputEl.value = String(pool.quantity);
      this.emitToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  private async handleTransfer(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.transferSource || this.transferring) return;
    const hasDest =
      this.transferMode === 'location'
        ? Boolean(this.transferLocId)
        : Boolean(this.transferContainerId);
    if (!hasDest) {
      this.emitToast('Select a destination location or container.', 'error');
      return;
    }
    if (this.transferQty < 1 || this.transferQty > this.transferSource.quantity) {
      this.emitToast(`Enter a quantity between 1 and ${this.transferSource.quantity}.`, 'error');
      return;
    }
    this.transferring = true;
    try {
      await this.store.client.transferBulkStock({
        sourceBulkStockId: this.transferSource.id,
        targetLocationId: this.transferMode === 'location' ? this.transferLocId || null : null,
        targetContainerUnitId:
          this.transferMode === 'container' ? this.transferContainerId || null : null,
        quantity: this.transferQty,
      });
      this.transferSource = null;
      await this.store.refreshAll();
      this.emitToast('Transferred stock', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Transfer failed', 'error');
    } finally {
      this.transferring = false;
    }
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const containerModelIds = new Set(s.allModels.filter((m) => m.isContainer).map((m) => m.id));
    const totalsByModel = new Map<string, { qty: number; pools: number }>();
    for (const pool of s.bulkStock) {
      const cur = totalsByModel.get(pool.modelId) ?? { qty: 0, pools: 0 };
      cur.qty += pool.quantity;
      cur.pools += 1;
      totalsByModel.set(pool.modelId, cur);
    }
    const holderText = (pool: BulkStock): string =>
      pool.locationId
        ? formatLocationPath(pool.locationId, s.locations)
        : pool.containerUnitId
          ? `Container: ${unitById.get(pool.containerUnitId)?.name ?? unitById.get(pool.containerUnitId)?.assetTag ?? pool.containerUnitId}`
          : 'Unassigned';
    const sortedPools = filterAndSortBulkPools({
      pools: s.bulkStock,
      modelById,
      holderText,
      searchQuery: this.searchQuery,
      typeFilter: this.typeFilter,
      holderFilter: this.holderFilter,
      hideZero: this.hideZero,
      sortKey: this.sortKey,
      sortDir: this.sortDir,
    });
    const arrow = (k: 'model' | 'holder' | 'qty') =>
      this.sortKey === k ? (this.sortDir === 'asc' ? ' ▲' : ' ▼') : '';
    const transferDestValid =
      this.transferSource !== null &&
      this.transferQty >= 1 &&
      this.transferQty <= this.transferSource.quantity &&
      (this.transferMode === 'location'
        ? Boolean(this.transferLocId)
        : Boolean(this.transferContainerId));

    const containerUnits = s.units.filter(
      (u) =>
        u.id !== this.transferSource?.containerUnitId &&
        u.status !== 'retired' &&
        containerModelIds.has(u.modelId),
    );
    const targetContainers =
      containerUnits.length > 0
        ? containerUnits
        : s.units.filter(
            (u) => u.id !== this.transferSource?.containerUnitId && u.status !== 'retired',
          );

    return html`
      <div
        style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;flex-wrap:wrap;gap:0.5rem"
      >
        <div>
          <h1 style="margin:0;font-size:1.35rem">Bulk &amp; Consumable Stock</h1>
          <span style="color:var(--sm-text-muted);font-size:0.86rem" class="tabular">
            ${s.bulkStock.length} stock pools · ${s.bulkStock.reduce((a, b) => a + b.quantity, 0)}
            total items
          </span>
        </div>
        ${
          this.isAdmin
            ? html`<button
                type="button"
                class="btn btn-primary btn-sm"
                @click=${() => (this.showAdd = true)}
              >
                + Add / Adjust Stock Pool
              </button>`
            : ''
        }
      </div>

      ${renderBulkFilterBar({
        state: s,
        containerModelIds,
        searchQuery: this.searchQuery,
        typeFilter: this.typeFilter,
        holderFilter: this.holderFilter,
        hideZero: this.hideZero,
        onSearch: (v) => (this.searchQuery = v),
        onType: (v) => (this.typeFilter = v),
        onHolder: (v) => (this.holderFilter = v),
        onHideZero: (v) => (this.hideZero = v),
      })}

      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <button type="button" class="link-btn" @click=${() => this.toggleSort('model')}>
                  Model${arrow('model')}
                </button>
              </th>
              <th scope="col">Type</th>
              <th scope="col">
                <button type="button" class="link-btn" @click=${() => this.toggleSort('holder')}>
                  Location / Container${arrow('holder')}
                </button>
              </th>
              <th scope="col" class="qty-cell">
                <button type="button" class="link-btn" @click=${() => this.toggleSort('qty')}>
                  Quantity${arrow('qty')}
                </button>
              </th>
              ${this.isAdmin ? html`<th scope="col">Actions</th>` : ''}
            </tr>
          </thead>
          <tbody>
            ${sortedPools.map((pool) => {
              const m = modelById.get(pool.modelId);
              const totals = totalsByModel.get(pool.modelId);
              const holder = pool.locationId
                ? formatLocationPath(pool.locationId, s.locations)
                : pool.containerUnitId
                  ? `Container: ${unitById.get(pool.containerUnitId)?.name ?? unitById.get(pool.containerUnitId)?.assetTag ?? pool.containerUnitId}`
                  : 'Unassigned';
              return html`
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:0.6rem">
                      <sm-thumbnail
                        attachment-id=${m?.imageAttachmentId ?? ''}
                        label=${m?.name ?? pool.modelId}
                        size="sm"
                      ></sm-thumbnail>
                      <div>
                        <button
                          type="button"
                          class="link-btn"
                          @click=${() => m && navigateTo(`/models/${encodeURIComponent(m.id)}`)}
                        >
                          ${m?.name ?? pool.modelId}
                        </button>
                        ${
                          totals && totals.pools > 1
                            ? html`<div
                                class="tabular"
                                style="font-size:0.78rem;color:var(--sm-text-muted)"
                              >
                                Model total: ${totals.qty} across ${totals.pools} pools
                              </div>`
                            : ''
                        }
                      </div>
                    </div>
                  </td>
                  <td>
                    <span class="badge">
                      ${m?.trackingMode === 'consumable' ? 'Consumable' : 'Bulk'}
                    </span>
                  </td>
                  <td>${holder}</td>
                  <td class="tabular qty-cell">
                    ${
                      this.isAdmin
                        ? html`<input
                            class="input tabular qty-inline"
                            type="number"
                            min="0"
                            aria-label="Quantity for ${m?.name ?? pool.modelId}"
                            .value=${String(pool.quantity)}
                            @change=${(e: Event) => {
                              const input = e.target as HTMLInputElement;
                              const raw = input.value.trim();
                              const val = Number(raw);
                              if (!raw || Number.isNaN(val) || val < 0) {
                                input.value = String(pool.quantity);
                                return;
                              }
                              void this.setPoolQty(pool, val, input);
                            }}
                          />`
                        : html`<strong>${pool.quantity}</strong>`
                    }
                  </td>
                  ${
                    this.isAdmin
                      ? html`<td>
                          <div style="display:flex;gap:0.35rem;flex-wrap:wrap">
                            <button
                              type="button"
                              class="btn btn-sm"
                              aria-label="Decrease quantity"
                              ?disabled=${pool.quantity <= 0}
                              @click=${() => void this.setPoolQty(pool, pool.quantity - 1)}
                            >
                              −1
                            </button>
                            <button
                              type="button"
                              class="btn btn-sm"
                              aria-label="Increase quantity"
                              @click=${() => void this.setPoolQty(pool, pool.quantity + 1)}
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              class="btn btn-sm"
                              ?disabled=${pool.quantity <= 0}
                              @click=${() => {
                                this.transferSource = pool;
                                this.transferQty = Math.min(1, pool.quantity);
                                this.transferMode = pool.containerUnitId ? 'location' : 'container';
                                this.transferLocId = '';
                                this.transferContainerId = '';
                              }}
                            >
                              Transfer
                            </button>
                          </div>
                        </td>`
                      : ''
                  }
                </tr>
              `;
            })}
            ${
              s.bulkStock.length === 0
                ? html`<tr>
                    <td
                      colspan=${this.isAdmin ? 5 : 4}
                      style="text-align:center;color:var(--sm-text-muted)"
                    >
                      No bulk or consumable stock pools yet.
                    </td>
                  </tr>`
                : ''
            }
          </tbody>
        </table>
      </div>

      <sm-bulk-pool-modal
        .store=${this.store}
        .state=${s}
        ?open=${this.showAdd}
        @sm-close=${() => (this.showAdd = false)}
      ></sm-bulk-pool-modal>

      <sm-modal
        heading="Transfer Stock"
        ?open=${this.transferSource !== null}
        @sm-close=${() => (this.transferSource = null)}
      >
        ${
          this.transferSource
            ? html`<div
                style="padding:0.55rem 0.75rem;margin-bottom:0.75rem;border-radius:var(--sm-radius-sm);background:var(--sm-surface-raised);border:1px solid var(--sm-border);font-size:0.86rem"
              >
                <strong
                  >${modelById.get(this.transferSource.modelId)?.name ?? this.transferSource.modelId}</strong
                >
                · From:
                <strong>
                  ${
                    this.transferSource.locationId
                      ? formatLocationPath(this.transferSource.locationId, s.locations)
                      : this.transferSource.containerUnitId
                        ? `Container: ${unitById.get(this.transferSource.containerUnitId)?.name ?? unitById.get(this.transferSource.containerUnitId)?.assetTag ?? 'Container'}`
                        : 'Unassigned'
                  }
                </strong>
                (${this.transferSource.quantity} available)
              </div>`
            : ''
        }
        <form
          id="bulk-tx-form"
          style="display:flex;flex-direction:column;gap:0.75rem"
          @submit=${this.handleTransfer}
        >
          <div class="field">
            <label for="tx-qty"
              >Quantity to transfer (max ${this.transferSource?.quantity ?? 0})</label
            >
            <input
              id="tx-qty"
              class="input tabular"
              type="number"
              min="1"
              max=${this.transferSource?.quantity ?? 1}
              required
              .value=${String(this.transferQty)}
              @input=${(e: Event) => {
                this.transferQty = Math.max(
                  1,
                  Math.trunc(Number((e.target as HTMLInputElement).value) || 1),
                );
              }}
            />
          </div>
          <div style="display:flex;gap:1rem;font-size:0.88rem">
            <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
              <input
                type="radio"
                name="tx-dest-mode"
                .checked=${this.transferMode === 'location'}
                @change=${() => (this.transferMode = 'location')}
              />
              Storage Location
            </label>
            <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
              <input
                type="radio"
                name="tx-dest-mode"
                .checked=${this.transferMode === 'container'}
                @change=${() => (this.transferMode = 'container')}
              />
              Inside Container
            </label>
          </div>
          ${
            this.transferMode === 'location'
              ? html`
                  <sm-location-picker
                    label="Target Location"
                    .locations=${s.locations}
                    .excludeIds=${this.transferSource?.locationId ? [this.transferSource.locationId] : []}
                    .value=${this.transferLocId}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      this.transferLocId = e.detail.value ?? '';
                    }}
                  ></sm-location-picker>
                `
              : html`
                  <sm-unit-picker
                    label="Target Container"
                    .units=${targetContainers}
                    .models=${s.allModels}
                    containers-first
                    .value=${this.transferContainerId}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      this.transferContainerId = e.detail.value ?? '';
                    }}
                  ></sm-unit-picker>
                `
          }
          ${
            !transferDestValid
              ? html`<div class="inline-error">
                  Select a target ${this.transferMode === 'location' ? 'location' : 'container'} and
                  valid quantity to transfer.
                </div>`
              : ''
          }
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${() => (this.transferSource = null)}>
            Cancel
          </button>
          <button
            type="submit"
            form="bulk-tx-form"
            class="btn btn-primary"
            ?disabled=${!transferDestValid || this.transferring}
          >
            ${this.transferring ? 'Transferring…' : 'Transfer'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-bulk-view')) {
  customElements.define('sm-bulk-view', SmBulkView);
}
