// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Bulk & Consumable Stock Manager (`/bulk`, `<sm-bulk-view>`) with inline
 * quantity +/- and direct number editing, smart Add/Adjust Pool modal, and
 * validated Transfer Stock modal.
 */

import type { BulkStock } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { formatLocationPath } from '../../lib/location-tree.js';
import { SortController } from '../../lib/sort-controller.js';
import { navigateTo, type RouteSortDir } from '../../routing/router.js';
import { UrlQuerySyncController } from '../../routing/url-query-sync.js';
import '../../shared/sm-bulk-pool-modal.js';
import { renderBulkTransferModal } from './bulk-transfer-modal.js';
import { filterAndSortBulkPools, renderBulkFilterBar } from './bulk-filter-bar.js';
import { bulkViewStyles } from './sm-bulk-view.css.js';
import { emitToast } from '../../lib/toast.js';
import '@stagemanifest/ui/define/sm-thumbnail';

/** Bulk and consumable stock pool management view (`<sm-bulk-view>`). */
export class SmBulkView extends LitElement {
  public static override styles = [baseControlStyles, bulkViewStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    initialLocationId: { type: String },
    initialHolder: { type: String },
    initialType: { type: String },
    initialQuery: { type: String },
    initialHideZero: { type: Boolean },
    initialSortKey: { type: String },
    initialSortDir: { type: String },
    searchQuery: { state: true },
    typeFilter: { state: true },
    holderFilter: { state: true },
    hideZero: { state: true },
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
  public initialLocationId = '';
  public initialHolder = '';
  public initialType = '';
  public initialQuery = '';
  public initialHideZero = false;
  public initialSortKey = '';
  public initialSortDir: RouteSortDir | '' = '';

  private searchQuery = '';
  private typeFilter = '';
  private holderFilter = '';
  private hideZero = false;
  private readonly urlSync = new UrlQuerySyncController(this, '/bulk', () => ({
    q: this.searchQuery.trim(),
    type: this.typeFilter,
    holder: this.holderFilter,
    hideZero: this.hideZero,
    sort: this.sort.key === 'model' && this.sort.dir === 'asc' ? undefined : this.sort.key,
    dir: this.sort.key === 'model' && this.sort.dir === 'asc' ? undefined : this.sort.dir,
  }));

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('initialHolder') || changed.has('initialLocationId')) {
      this.holderFilter =
        this.initialHolder || (this.initialLocationId ? `loc:${this.initialLocationId}` : '');
    }
    if (changed.has('initialType')) this.typeFilter = this.initialType;
    if (changed.has('initialQuery')) this.searchQuery = this.initialQuery;
    if (changed.has('initialHideZero')) this.hideZero = this.initialHideZero;
    if (changed.has('initialSortKey') || changed.has('initialSortDir')) {
      const validKeys = new Set<'model' | 'holder' | 'qty'>(['model', 'holder', 'qty']);
      const nextKey = validKeys.has(this.initialSortKey as 'model' | 'holder' | 'qty')
        ? (this.initialSortKey as 'model' | 'holder' | 'qty')
        : 'model';
      const nextDir =
        this.initialSortDir === 'asc' || this.initialSortDir === 'desc'
          ? this.initialSortDir
          : nextKey === 'qty'
            ? 'desc'
            : 'asc';
      this.sort.set(nextKey, nextDir);
    }
  }
  private readonly sort = new SortController<'model' | 'holder' | 'qty'>(this, 'model', 'asc', {
    defaultDirForKey: (k) => (k === 'qty' ? 'desc' : 'asc'),
    onChange: () => this.urlSync.syncNow(),
  });
  private showAdd = false;
  private transferSource: BulkStock | null = null;
  private transferMode: 'location' | 'container' = 'location';
  private transferLocId = '';
  private transferContainerId = '';
  private transferQty = 1;
  private transferring = false;

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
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
      await this.store.units.upsertBulkStock({
        modelId: pool.modelId,
        locationId: pool.locationId,
        containerUnitId: pool.containerUnitId,
        quantity: clean,
      });
    } catch (err) {
      if (inputEl) inputEl.value = String(pool.quantity);
      emitToast(this, err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  private async handleDeletePool(pool: BulkStock): Promise<void> {
    try {
      await this.store.units.deleteBulkStock(pool.id);
      emitToast(this, 'Removed empty bulk stock pool', 'info');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Remove failed', 'error');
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
      emitToast(this, 'Select a destination location or container.', 'error');
      return;
    }
    if (this.transferQty < 1 || this.transferQty > this.transferSource.quantity) {
      emitToast(this, `Enter a quantity between 1 and ${this.transferSource.quantity}.`, 'error');
      return;
    }
    this.transferring = true;
    try {
      await this.store.units.transferBulkStock({
        sourceBulkStockId: this.transferSource.id,
        targetLocationId: this.transferMode === 'location' ? this.transferLocId || null : null,
        targetContainerUnitId:
          this.transferMode === 'container' ? this.transferContainerId || null : null,
        quantity: this.transferQty,
      });
      this.transferSource = null;
      emitToast(this, 'Transferred stock', 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Transfer failed', 'error');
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
      sortKey: this.sort.key,
      sortDir: this.sort.dir,
    });
    const arrow = (k: 'model' | 'holder' | 'qty') => this.sort.arrow(k);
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
      <div class="sm-page-head">
        <div>
          <h1 class="sm-page-title">Bulk &amp; Consumable Stock</h1>
          <span class="sm-muted-sm tabular">
            ${sortedPools.length} of ${s.bulkStock.length} stock pools ·
            ${sortedPools.reduce((a, b) => a + b.quantity, 0)} items shown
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
        onSearch: (v) => {
          this.searchQuery = v;
          this.urlSync.syncDebounced();
        },
        onType: (v) => {
          this.typeFilter = v;
          this.urlSync.syncNow();
        },
        onHolder: (v) => {
          this.holderFilter = v;
          this.urlSync.syncNow();
        },
        onHideZero: (v) => {
          this.hideZero = v;
          this.urlSync.syncNow();
        },
      })}

      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col" aria-sort=${this.sort.ariaSort('model')}>
                <button type="button" class="sort-btn" @click=${() => this.sort.toggle('model')}>
                  Model${arrow('model')}
                </button>
              </th>
              <th scope="col">Type</th>
              <th scope="col" aria-sort=${this.sort.ariaSort('holder')}>
                <button type="button" class="sort-btn" @click=${() => this.sort.toggle('holder')}>
                  Location / Container${arrow('holder')}
                </button>
              </th>
              <th scope="col" class="qty-cell" aria-sort=${this.sort.ariaSort('qty')}>
                <button type="button" class="sort-btn" @click=${() => this.sort.toggle('qty')}>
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
                    <div class="pool-thumb-row">
                      <sm-thumbnail
                        attachment-id=${m?.imageAttachmentId ?? ''}
                        label=${m?.name ?? pool.modelId}
                        size="sm"
                        .interconnect=${m?.specs.interconnect}
                        .connectorTypes=${s.connectorTypes}
                        .unitSystem=${s.unitSystem}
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
                            ? html`<div class="tabular sm-muted-xs">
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
                          <div class="sm-row-sm sm-row-wrap">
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
                            ${
                              pool.quantity === 0
                                ? html`<button
                                    type="button"
                                    class="btn btn-sm btn-danger"
                                    @click=${() => void this.handleDeletePool(pool)}
                                  >
                                    Remove Pool
                                  </button>`
                                : ''
                            }
                          </div>
                        </td>`
                      : ''
                  }
                </tr>
              `;
            })}
            ${
              sortedPools.length === 0
                ? html`<tr>
                    <td colspan=${this.isAdmin ? 5 : 4} class="sm-text-center sm-muted">
                      ${
                        s.bulkStock.length === 0
                          ? 'No bulk or consumable stock pools yet.'
                          : html`No stock pools match the current filters.
                              <button
                                type="button"
                                class="btn btn-sm reset-filter-btn"
                                @click=${() => {
                                  this.searchQuery = '';
                                  this.typeFilter = '';
                                  this.holderFilter = '';
                                  this.hideZero = false;
                                }}
                              >
                                Reset filters
                              </button>`
                      }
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

      ${renderBulkTransferModal({
        source: this.transferSource,
        catalog: {
          modelById,
          unitById,
          locations: s.locations,
          models: s.allModels,
          targetContainers,
        },
        form: {
          mode: this.transferMode,
          targetLocId: this.transferLocId,
          targetContainerId: this.transferContainerId,
          qty: this.transferQty,
          destValid: transferDestValid,
          busy: this.transferring,
        },
        actions: {
          onClose: () => (this.transferSource = null),
          onSubmit: (e) => void this.handleTransfer(e),
          onQty: (q) => (this.transferQty = q),
          onMode: (m) => (this.transferMode = m),
          onLocation: (id) => (this.transferLocId = id),
          onContainer: (id) => (this.transferContainerId = id),
        },
      })}
    `;
  }
}

if (!customElements.get('sm-bulk-view')) {
  customElements.define('sm-bulk-view', SmBulkView);
}
