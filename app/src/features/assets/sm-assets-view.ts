// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Snipe-IT-style All Assets (Serialized Units) power table (`/assets`,
 * `<sm-assets-view>`) with thumbnails, sortable columns, status/category/location/nesting
 * filters, and batch status/location actions.
 */

import { formatCents, type AssetUnit, type UnitStatus } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { formatUnitStatus, unitStatusBadgeClass } from '../../lib/format/status.js';
import { formatMountKind } from '../../lib/format/location.js';
import { formatLocationPath, resolveInheritedLocationId } from '../../lib/location-tree.js';
import { SortController } from '../../lib/sort-controller.js';
import { navigateTo, type RouteSortDir } from '../../routing/router.js';
import { UrlQuerySyncController } from '../../routing/url-query-sync.js';
import { assetsStyles } from './sm-assets-view.css.js';
import { renderAssetsFilterBar } from './sm-assets-bulk-edit-modal.js';
import { renderAssetsBatchBar } from './assets-batch-bar.js';
import type { AssetsModalKind } from './sm-assets-modals.js';
import './sm-assets-modals.js';
import { emitToast } from '../../lib/toast.js';
import '@stagemanifest/ui/define/sm-thumbnail';

type AssetSortKey = 'tag' | 'model' | 'status' | 'location' | 'cost';

/** All Serialized Assets table view (`<sm-assets-view>`). */
export class SmAssetsView extends LitElement {
  public static override styles = [baseControlStyles, assetsStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    initialCategoryId: { type: String },
    initialStatus: { type: String },
    initialLocationId: { type: String },
    initialSupplierId: { type: String },
    initialQuery: { type: String },
    initialNesting: { type: String },
    initialSortKey: { type: String },
    initialSortDir: { type: String },
    searchQuery: { state: true },
    categoryFilter: { state: true },
    statusFilter: { state: true },
    locationFilter: { state: true },
    supplierFilter: { state: true },
    nestingFilter: { state: true },
    selectedIds: { state: true },
    batchStatus: { state: true },
    activeModal: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public initialCategoryId = '';
  public initialStatus = '';
  public initialLocationId = '';
  public initialSupplierId = '';
  public initialQuery = '';
  public initialNesting: 'all' | 'top' | 'nested' = 'all';
  public initialSortKey = '';
  public initialSortDir: RouteSortDir | '' = '';

  private searchQuery = '';
  private categoryFilter = '';
  private statusFilter = '';
  private locationFilter = '';
  private supplierFilter = '';
  private nestingFilter: 'all' | 'top' | 'nested' = 'all';
  private readonly urlSync = new UrlQuerySyncController(this, '/assets', () => ({
    q: this.searchQuery.trim(),
    category: this.categoryFilter,
    status: this.statusFilter,
    location: this.locationFilter,
    supplier: this.supplierFilter,
    nesting: this.nestingFilter === 'all' ? undefined : this.nestingFilter,
    sort: this.sort.key === 'tag' && this.sort.dir === 'asc' ? undefined : this.sort.key,
    dir: this.sort.key === 'tag' && this.sort.dir === 'asc' ? undefined : this.sort.dir,
  }));
  private readonly sort = new SortController<AssetSortKey>(this, 'tag', 'asc', {
    defaultDirForKey: (k) => (k === 'cost' ? 'desc' : 'asc'),
    onChange: () => this.urlSync.syncNow(),
  });
  private selectedIds = new Set<string>();
  private batchStatus: UnitStatus | '' = '';
  private activeModal: AssetsModalKind = 'none';

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('initialCategoryId')) {
      this.categoryFilter = this.initialCategoryId;
    }
    if (changed.has('initialStatus')) {
      this.statusFilter = this.initialStatus;
    }
    if (changed.has('initialLocationId')) {
      this.locationFilter = this.initialLocationId;
    }
    if (changed.has('initialSupplierId')) {
      this.supplierFilter = this.initialSupplierId;
    }
    if (changed.has('initialQuery')) {
      this.searchQuery = this.initialQuery;
    }
    if (changed.has('initialNesting')) {
      this.nestingFilter =
        this.initialNesting === 'top' || this.initialNesting === 'nested'
          ? this.initialNesting
          : 'all';
    }
    if (changed.has('initialSortKey') || changed.has('initialSortDir')) {
      const validKeys = new Set<AssetSortKey>(['tag', 'model', 'status', 'location', 'cost']);
      const nextKey = validKeys.has(this.initialSortKey as AssetSortKey)
        ? (this.initialSortKey as AssetSortKey)
        : 'tag';
      const nextDir =
        this.initialSortDir === 'asc' || this.initialSortDir === 'desc'
          ? this.initialSortDir
          : nextKey === 'cost'
            ? 'desc'
            : 'asc';
      this.sort.set(nextKey, nextDir);
    }
  }

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private toggleRow(id: string): void {
    const next = new Set(this.selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.selectedIds = next;
  }

  private async handleBatchMove(mode: 'location' | 'container', targetId: string): Promise<void> {
    if (this.selectedIds.size === 0 || !targetId) return;
    try {
      const updated = await this.store.units.batchMoveUnits(this.selectedIds, mode, targetId);
      this.activeModal = 'none';
      this.selectedIds = new Set();
      emitToast(this, `Moved ${updated} unit(s)`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Batch move failed', 'error');
    }
  }

  private async handleBatchStatus(confirmed = false): Promise<void> {
    if (this.selectedIds.size === 0 || !this.batchStatus) return;
    if (this.batchStatus === 'retired' && !confirmed) {
      this.activeModal = 'retire';
      return;
    }
    try {
      const updated = await this.store.units.batchUpdateUnitsStatus(
        this.selectedIds,
        this.batchStatus,
      );
      this.selectedIds = new Set();
      emitToast(this, `Updated status on ${updated} unit(s)`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Batch update failed', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const showCosts = s.user?.role === 'admin' && !s.offlineMode;

    const locationLabel = (u: AssetUnit): string => {
      if (u.parentUnitId) {
        const parent = unitById.get(u.parentUnitId);
        const mountLabel = u.mountKind ? formatMountKind(u.mountKind) : 'In Container';
        return `↳ ${parent?.name ?? parent?.assetTag ?? 'Container'} (${mountLabel})`;
      }
      return u.homeLocationId ? formatLocationPath(u.homeLocationId, s.locations) : 'Unassigned';
    };

    const q = this.searchQuery.trim().toLowerCase();
    const filtered = s.units.filter((u) => {
      const m = modelById.get(u.modelId);
      if (this.categoryFilter && m?.categoryId !== this.categoryFilter) return false;
      if (this.statusFilter && u.status !== this.statusFilter) return false;
      if (this.locationFilter) {
        const effLoc = u.parentUnitId
          ? resolveInheritedLocationId(u.parentUnitId, unitById)
          : u.homeLocationId;
        if (effLoc !== this.locationFilter) return false;
      }
      if (this.supplierFilter && u.supplierId !== this.supplierFilter) return false;
      if (this.nestingFilter === 'top' && u.parentUnitId !== null) return false;
      if (this.nestingFilter === 'nested' && u.parentUnitId === null) return false;
      if (q) {
        const hit =
          u.assetTag.toLowerCase().includes(q) ||
          (u.name?.toLowerCase().includes(q) ?? false) ||
          (u.serial?.toLowerCase().includes(q) ?? false) ||
          (m?.name.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const mult = this.sort.factor();
      switch (this.sort.key) {
        case 'tag':
          return a.assetTag.localeCompare(b.assetTag) * mult;
        case 'model':
          return (
            (modelById.get(a.modelId)?.name ?? '').localeCompare(
              modelById.get(b.modelId)?.name ?? '',
            ) * mult
          );
        case 'status':
          return a.status.localeCompare(b.status) * mult;
        case 'location':
          return locationLabel(a).localeCompare(locationLabel(b)) * mult;
        case 'cost':
          return ((a.purchaseCostCents ?? -1) - (b.purchaseCostCents ?? -1)) * mult;
      }
    });

    const arrow = (k: AssetSortKey) => this.sort.arrow(k);

    return html`
      <div class="toolbar">
        <div>
          <h1 class="sm-page-title">All Assets (Serialized Units)</h1>
          <span class="sm-muted-sm tabular">
            ${filtered.length} of ${s.units.length} serialized units
          </span>
        </div>
        <div class="sm-row sm-row-wrap">
          <button type="button" class="btn btn-sm" @click=${() => navigateTo('/labels')}>
            Print Labels
          </button>
          ${
            this.isAdmin
              ? html`<button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => (this.activeModal = 'share')}
                  >
                    Share Link
                  </button>
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    @click=${() => (this.activeModal = 'add-unit')}
                  >
                    + Add Unit
                  </button>`
              : ''
          }
        </div>
      </div>

      ${renderAssetsFilterBar({
        categories: s.categories,
        locations: s.locations,
        suppliers: s.suppliers,
        searchQuery: this.searchQuery,
        categoryFilter: this.categoryFilter,
        statusFilter: this.statusFilter,
        locationFilter: this.locationFilter,
        supplierFilter: this.supplierFilter,
        nestingFilter: this.nestingFilter,
        onSearch: (v) => {
          this.searchQuery = v;
          this.urlSync.syncDebounced();
        },
        onCategory: (v) => {
          this.categoryFilter = v;
          this.urlSync.syncNow();
        },
        onStatus: (v) => {
          this.statusFilter = v;
          this.urlSync.syncNow();
        },
        onLocation: (v) => {
          this.locationFilter = v;
          this.urlSync.syncNow();
        },
        onSupplier: (v) => {
          this.supplierFilter = v;
          this.urlSync.syncNow();
        },
        onNesting: (v) => {
          this.nestingFilter = v;
          this.urlSync.syncNow();
        },
        onReset: () => {
          this.searchQuery = '';
          this.categoryFilter = '';
          this.statusFilter = '';
          this.locationFilter = '';
          this.supplierFilter = '';
          this.nestingFilter = 'all';
          this.urlSync.syncNow();
        },
      })}
      ${
        this.isAdmin && this.selectedIds.size > 0
          ? renderAssetsBatchBar({
              count: this.selectedIds.size,
              batchStatus: this.batchStatus,
              onBatchStatusChange: (v) => (this.batchStatus = v),
              onApplyStatus: () => void this.handleBatchStatus(),
              onOpenMove: () => (this.activeModal = 'batch-move'),
              onOpenBulkEdit: () => (this.activeModal = 'bulk-edit'),
              onPrintLabels: () =>
                navigateTo(`/labels?units=${encodeURIComponent([...this.selectedIds].join(','))}`),
              onClear: () => (this.selectedIds = new Set()),
            })
          : ''
      }

      <div class="table-wrap" tabindex="0" role="region" aria-label="Assets table">
        <table>
          <thead>
            <tr>
              ${
                this.isAdmin
                  ? html`<th scope="col" class="select-col">
                      <input
                        type="checkbox"
                        aria-label="Select all visible assets"
                        .checked=${
                          filtered.length > 0 && filtered.every((u) => this.selectedIds.has(u.id))
                        }
                        .indeterminate=${
                          filtered.some((u) => this.selectedIds.has(u.id)) &&
                          !filtered.every((u) => this.selectedIds.has(u.id))
                        }
                        @change=${(e: Event) => {
                          const checked = (e.target as HTMLInputElement).checked;
                          this.selectedIds = checked
                            ? new Set(filtered.map((u) => u.id))
                            : new Set();
                        }}
                      />
                    </th>`
                  : ''
              }
              <th scope="col" aria-sort=${this.sort.ariaSort('tag')}>
                <button type="button" class="sort-btn" @click=${() => this.sort.toggle('tag')}>
                  Tag${arrow('tag')}
                </button>
              </th>
              <th scope="col" aria-sort=${this.sort.ariaSort('model')}>
                <button type="button" class="sort-btn" @click=${() => this.sort.toggle('model')}>
                  Asset / Model${arrow('model')}
                </button>
              </th>
              <th scope="col">Serial</th>
              <th scope="col" aria-sort=${this.sort.ariaSort('status')}>
                <button type="button" class="sort-btn" @click=${() => this.sort.toggle('status')}>
                  Status${arrow('status')}
                </button>
              </th>
              <th scope="col" aria-sort=${this.sort.ariaSort('location')}>
                <button type="button" class="sort-btn" @click=${() => this.sort.toggle('location')}>
                  Location / Container${arrow('location')}
                </button>
              </th>
              ${
                showCosts
                  ? html`<th
                      scope="col"
                      class="sm-text-right"
                      aria-sort=${this.sort.ariaSort('cost')}
                    >
                      <button
                        type="button"
                        class="sort-btn"
                        @click=${() => this.sort.toggle('cost')}
                      >
                        Purchase Cost${arrow('cost')}
                      </button>
                    </th>`
                  : ''
              }
            </tr>
          </thead>
          <tbody>
            ${filtered.map((u) => {
              const m = modelById.get(u.modelId);
              return html`
                <tr
                  class="sm-clickable"
                  @click=${() => navigateTo(`/u/${encodeURIComponent(u.assetTag)}`)}
                >
                  ${
                    this.isAdmin
                      ? html`<td @click=${(e: Event) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label="Select ${u.assetTag}"
                            .checked=${this.selectedIds.has(u.id)}
                            @change=${() => this.toggleRow(u.id)}
                          />
                        </td>`
                      : ''
                  }
                  <td class="mono">
                    <button
                      type="button"
                      class="link-btn mono"
                      @click=${(e: Event) => {
                        e.stopPropagation();
                        navigateTo(`/u/${encodeURIComponent(u.assetTag)}`);
                      }}
                    >
                      ${u.assetTag}
                    </button>
                  </td>
                  <td>
                    <div class="unit-cell">
                      <sm-thumbnail
                        attachment-id=${m?.imageAttachmentId ?? ''}
                        label=${m?.name ?? u.assetTag}
                        size="sm"
                        .interconnect=${m?.specs.interconnect}
                        .connectorTypes=${s.connectorTypes}
                        .unitSystem=${s.unitSystem}
                      ></sm-thumbnail>
                      <div>
                        <strong>${m?.name ?? 'Unknown Model'}</strong>
                        ${u.name ? html`<div class="sm-muted-xs">${u.name}</div>` : ''}
                      </div>
                    </div>
                  </td>
                  <td class="mono sm-text-sm">${u.serial ?? '—'}</td>
                  <td>
                    <span class="badge ${unitStatusBadgeClass(u.status)}"
                      >${formatUnitStatus(u.status)}</span
                    >
                  </td>
                  <td class="loc-cell">
                    ${(() => {
                      const parent = u.parentUnitId ? unitById.get(u.parentUnitId) : undefined;
                      if (!parent) return locationLabel(u);
                      const mountLabel = u.mountKind
                        ? formatMountKind(u.mountKind)
                        : 'In Container';
                      return html`↳
                        <a
                          href=${`/u/${encodeURIComponent(parent.assetTag)}`}
                          class="link-btn loc-link"
                          @click=${(e: MouseEvent) => {
                            e.stopPropagation();
                            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                              e.preventDefault();
                              navigateTo(`/u/${encodeURIComponent(parent.assetTag)}`);
                            }
                          }}
                          >${parent.name ?? parent.assetTag}</a
                        >
                        (${mountLabel})`;
                    })()}
                  </td>
                  ${
                    showCosts
                      ? html`<td class="tabular sm-text-right">
                          ${
                            u.purchaseCostCents !== null
                              ? formatCents(u.purchaseCostCents, s.instanceCurrency)
                              : '—'
                          }
                        </td>`
                      : ''
                  }
                </tr>
              `;
            })}
            ${
              filtered.length === 0
                ? html`<tr>
                    <td
                      colspan=${5 + (this.isAdmin ? 1 : 0) + (showCosts ? 1 : 0)}
                      class="sm-text-center sm-muted"
                    >
                      No matching assets.
                    </td>
                  </tr>`
                : ''
            }
          </tbody>
        </table>
      </div>

      <sm-assets-modals
        .store=${this.store}
        .state=${s}
        .selectedIds=${this.selectedIds}
        .filters=${{
          categoryId: this.categoryFilter,
          status: this.statusFilter,
          locationId: this.locationFilter,
          q: this.searchQuery,
        }}
        .activeModal=${this.activeModal}
        @sm-close=${() => (this.activeModal = 'none')}
        @sm-clear-selection=${() => (this.selectedIds = new Set())}
        @sm-batch-move=${(e: CustomEvent<{ mode: 'location' | 'container'; targetId: string }>) =>
          void this.handleBatchMove(e.detail.mode, e.detail.targetId)}
        @sm-confirm-retire=${() => {
          this.activeModal = 'none';
          void this.handleBatchStatus(true);
        }}
      ></sm-assets-modals>
    `;
  }
}

if (!customElements.get('sm-assets-view')) {
  customElements.define('sm-assets-view', SmAssetsView);
}
