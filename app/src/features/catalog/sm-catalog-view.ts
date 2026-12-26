// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Photo-rich, table-first Equipment Catalog (`<sm-catalog-view>`) with sortable
 * columns, optional Card Grid view, category/manufacturer/spec filters, audit
 * quick-filter pills, and deep linking to `/models/:id`.
 */

import type { ItemModel } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { sbusInterconnectDiagramCss } from 'stagebus/audio-ui/connector-icons';
import { readStorageJson, writeStorageJson } from 'stagebus/state';
import { SortController } from '../../lib/sort-controller.js';
import type { RouteSortDir } from '../../routing/router.js';
import { UrlQuerySyncController } from '../../routing/url-query-sync.js';
import {
  getCategorySpecColumns,
  matchesSpecFacets,
  matchesTaxonomyFilters,
  sortCatalogModels,
  type CatalogSortKey,
} from './catalog-columns.js';
import { renderCatalogBatchBar } from './sm-catalog-bulk-edit-modal.js';
import { renderCatalogFilterBar } from './catalog-filter-bar.js';
import { renderCatalogCardGrid, renderCatalogTable } from './catalog-grid.js';
import '../../shared/sm-catalog-modals.js';
import '../../shared/sm-share-link-modal.js';
import { catalogStyles } from './sm-catalog-view.css.js';
import { indexInventoryByModel } from './catalog-inventory.js';
import '@stagemanifest/ui/define/sm-category-picker';
import '@stagemanifest/ui/define/sm-manufacturer-picker';
import '@stagemanifest/ui/define/sm-spec-filter-bar';

/** Equipment Catalog (Models) view (`<sm-catalog-view>`). */
export class SmCatalogView extends LitElement {
  public static override styles = [baseControlStyles, sbusInterconnectDiagramCss, catalogStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    initialCategoryId: { type: String },
    initialManufacturerId: { type: String },
    initialStandType: { type: String },
    initialSignalType: { type: String },
    initialConnectorType: { type: String },
    initialQuery: { type: String },
    initialTracking: { type: String },
    initialMissingWeight: { type: Boolean },
    initialMissingCost: { type: Boolean },
    initialContainers: { type: Boolean },
    initialSpecFacets: { attribute: false },
    initialSortKey: { type: String },
    initialSortDir: { type: String },
    viewMode: { state: true },
    searchQuery: { state: true },
    categoryFilter: { state: true },
    manufacturerFilter: { state: true },
    standTypeFilter: { state: true },
    signalTypeFilter: { state: true },
    connectorTypeFilter: { state: true },
    trackingFilter: { state: true },
    missingWeightOnly: { state: true },
    missingCostOnly: { state: true },
    containersOnly: { state: true },
    specFacets: { state: true },
    showAddModel: { state: true },
    showAddUnit: { state: true },
    selectedModelIds: { state: true },
    batchEditOpen: { state: true },
    showShareModal: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public initialCategoryId = '';
  public initialManufacturerId = '';
  public initialStandType = '';
  public initialSignalType = '';
  public initialConnectorType = '';
  public initialQuery = '';
  public initialTracking = '';
  public initialMissingWeight = false;
  public initialMissingCost = false;
  public initialContainers = false;
  public initialSpecFacets: Readonly<Record<string, string>> = {};
  public initialSortKey = '';
  public initialSortDir: RouteSortDir | '' = '';

  private viewMode: 'table' | 'grid' =
    readStorageJson<string>('sm-catalog-view') === 'grid' ? 'grid' : 'table';
  private readonly handleSlashKey = (e: KeyboardEvent) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.composedPath()[0] as HTMLElement | undefined)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    e.preventDefault();
    this.renderRoot.querySelector<HTMLInputElement>('.filters input[type="search"]')?.focus();
  };

  public override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.handleSlashKey);
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this.handleSlashKey);
  }
  private searchQuery = '';
  private categoryFilter = '';
  private manufacturerFilter = '';
  private standTypeFilter = '';
  private signalTypeFilter = '';
  private connectorTypeFilter = '';
  private trackingFilter = '';
  private missingWeightOnly = false;
  private missingCostOnly = false;
  private containersOnly = false;
  private specFacets: Record<string, string> = {};
  private readonly urlSync = new UrlQuerySyncController(this, '/catalog', () => {
    const entries: Record<string, string | boolean | undefined> = {
      category: this.categoryFilter,
      manufacturer: this.manufacturerFilter,
      standType: this.standTypeFilter,
      signal: this.signalTypeFilter,
      connector: this.connectorTypeFilter,
      q: this.searchQuery.trim(),
      tracking: this.trackingFilter,
      missingWeight: this.missingWeightOnly,
      missingCost: this.missingCostOnly,
      containers: this.containersOnly,
      sort: this.sort.key === 'name' && this.sort.dir === 'asc' ? undefined : this.sort.key,
      dir: this.sort.key === 'name' && this.sort.dir === 'asc' ? undefined : this.sort.dir,
    };
    for (const [k, v] of Object.entries(this.specFacets)) {
      if (v) entries[`spec.${k}`] = v;
    }
    return entries;
  });
  private readonly sort = new SortController<CatalogSortKey>(this, 'name', 'asc', {
    defaultDirForKey: (k) => (k === 'name' || k === 'category' ? 'asc' : 'desc'),
    onChange: () => this.urlSync.syncNow(),
  });
  private showAddModel = false;
  private showAddUnit = false;
  private selectedModelIds = new Set<string>();
  private batchEditOpen = false;
  private showShareModal = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('initialCategoryId')) {
      this.categoryFilter = this.initialCategoryId;
      this.specFacets = {};
    }
    if (changed.has('initialManufacturerId')) this.manufacturerFilter = this.initialManufacturerId;
    if (changed.has('initialStandType')) this.standTypeFilter = this.initialStandType;
    if (changed.has('initialSignalType')) this.signalTypeFilter = this.initialSignalType;
    if (changed.has('initialConnectorType')) this.connectorTypeFilter = this.initialConnectorType;
    if (changed.has('initialQuery')) this.searchQuery = this.initialQuery;
    if (changed.has('initialTracking')) this.trackingFilter = this.initialTracking;
    if (changed.has('initialMissingWeight')) this.missingWeightOnly = this.initialMissingWeight;
    if (changed.has('initialMissingCost')) this.missingCostOnly = this.initialMissingCost;
    if (changed.has('initialContainers')) this.containersOnly = this.initialContainers;
    if (changed.has('initialSpecFacets')) {
      this.specFacets = { ...(this.initialSpecFacets ?? {}) };
    }
    if (changed.has('initialSortKey') || changed.has('initialSortDir')) {
      const validKeys = new Set<CatalogSortKey>(['name', 'category', 'stock', 'weight', 'cost']);
      const nextKey = validKeys.has(this.initialSortKey as CatalogSortKey)
        ? (this.initialSortKey as CatalogSortKey)
        : 'name';
      const nextDir =
        this.initialSortDir === 'asc' || this.initialSortDir === 'desc'
          ? this.initialSortDir
          : nextKey === 'name' || nextKey === 'category'
            ? 'asc'
            : 'desc';
      this.sort.set(nextKey, nextDir);
    }
  }

  private setViewMode(mode: 'table' | 'grid'): void {
    this.viewMode = mode;
    writeStorageJson('sm-catalog-view', mode);
  }

  private resetFilters(): void {
    this.searchQuery = this.categoryFilter = this.manufacturerFilter = this.trackingFilter = '';
    this.standTypeFilter = this.signalTypeFilter = this.connectorTypeFilter = '';
    this.missingWeightOnly = this.missingCostOnly = this.containersOnly = false;
    this.specFacets = {};
    this.urlSync.syncNow();
  }

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private renderSortTh(key: CatalogSortKey, label: string, rightAlign = false) {
    return html`<th
      scope="col"
      class=${rightAlign ? 'sm-text-right' : ''}
      aria-sort=${this.sort.ariaSort(key)}
    >
      <button type="button" class="sort-btn" @click=${() => this.sort.toggle(key)}>
        ${label}${this.sort.arrow(key)}
      </button>
    </th>`;
  }

  protected override render() {
    const s = this.state;
    const catById = new Map(s.categories.map((c) => [c.id, c]));
    const mfrById = new Map(s.manufacturers.map((m) => [m.id, m]));
    const { unitsByModel, bulkByModel } = indexInventoryByModel(s.units, s.bulkStock);

    const stockOf = (m: ItemModel) =>
      m.trackingMode === 'serialized'
        ? (unitsByModel.get(m.id)?.length ?? 0)
        : (bulkByModel.get(m.id) ?? 0);

    const q = this.searchQuery.trim().toLowerCase();
    const activeCat = this.categoryFilter ? (catById.get(this.categoryFilter) ?? null) : null;
    const catModels = this.categoryFilter
      ? s.models.filter((m) => m.categoryId === this.categoryFilter)
      : s.models;
    const specCols = getCategorySpecColumns(activeCat?.specSchemaKey);

    const filtered = s.models.filter((m) => {
      if (this.categoryFilter && m.categoryId !== this.categoryFilter) return false;
      if (this.manufacturerFilter && m.manufacturerId !== this.manufacturerFilter) return false;
      if (this.trackingFilter && m.trackingMode !== this.trackingFilter) return false;
      if (this.missingWeightOnly && m.weightGrams !== null) return false;
      if (this.missingCostOnly && m.defaultReplacementCostCents !== null) return false;
      if (this.containersOnly && !m.isContainer) return false;
      if (
        !matchesTaxonomyFilters(
          m,
          this.standTypeFilter,
          this.signalTypeFilter,
          this.connectorTypeFilter,
        )
      ) {
        return false;
      }
      if (!matchesSpecFacets(m, this.specFacets)) return false;
      if (q) {
        const mfrName = m.manufacturerId ? (mfrById.get(m.manufacturerId)?.name ?? '') : '';
        const hit =
          m.name.toLowerCase().includes(q) ||
          mfrName.toLowerCase().includes(q) ||
          (m.modelNumber?.toLowerCase().includes(q) ?? false) ||
          (unitsByModel.get(m.id)?.some((u) => u.assetTag.toLowerCase().includes(q)) ?? false);
        if (!hit) return false;
      }
      return true;
    });

    sortCatalogModels(filtered, this.sort.key, this.sort.dir, catById, stockOf);

    const showCosts = s.user?.role === 'admin' && !s.offlineMode;
    const filteredUnitCount = filtered.reduce(
      (sum, m) => sum + (unitsByModel.get(m.id)?.length ?? 0),
      0,
    );
    const filteredBulkCount = filtered.reduce((sum, m) => sum + (bulkByModel.get(m.id) ?? 0), 0);

    return html`
      <div class="toolbar">
        <div>
          <h1 class="sm-page-title">Equipment Catalog</h1>
          <span class="sm-muted-sm tabular">
            ${filtered.length} of ${s.models.length} models · ${filteredUnitCount} serialized
            ${filteredUnitCount === 1 ? 'unit' : 'units'}${
              filteredBulkCount > 0 ? ` · ${filteredBulkCount} bulk qty` : ''
            }
          </span>
        </div>
        <div class="sm-row sm-row-wrap">
          <div class="seg-group" role="group" aria-label="Catalog view mode">
            <button
              type="button"
              class="btn btn-sm seg-btn ${this.viewMode === 'table' ? 'active' : ''}"
              aria-pressed=${String(this.viewMode === 'table')}
              @click=${() => this.setViewMode('table')}
            >
              Table
            </button>
            <button
              type="button"
              class="btn btn-sm seg-btn ${this.viewMode === 'grid' ? 'active' : ''}"
              aria-pressed=${String(this.viewMode === 'grid')}
              @click=${() => this.setViewMode('grid')}
            >
              Grid
            </button>
          </div>
          ${
            this.isAdmin
              ? html`
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => (this.showShareModal = true)}
                  >
                    Share Link
                  </button>
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    @click=${() => (this.showAddModel = true)}
                  >
                    + Add Model
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => (this.showAddUnit = true)}
                  >
                    + Add Unit
                  </button>
                `
              : ''
          }
        </div>
      </div>

      ${renderCatalogFilterBar({
        state: s,
        showCosts,
        activeCat,
        catModels,
        searchQuery: this.searchQuery,
        categoryFilter: this.categoryFilter,
        manufacturerFilter: this.manufacturerFilter,
        standTypeFilter: this.standTypeFilter,
        signalTypeFilter: this.signalTypeFilter,
        connectorTypeFilter: this.connectorTypeFilter,
        trackingFilter: this.trackingFilter,
        containersOnly: this.containersOnly,
        missingWeightOnly: this.missingWeightOnly,
        missingCostOnly: this.missingCostOnly,
        specFacets: this.specFacets,
        onSearch: (val) => {
          this.searchQuery = val;
          this.urlSync.syncDebounced();
        },
        onCategory: (val) => {
          this.categoryFilter = val;
          this.specFacets = {};
          this.urlSync.syncNow();
        },
        onManufacturer: (val) => {
          this.manufacturerFilter = val;
          this.urlSync.syncNow();
        },
        onTracking: (val) => {
          this.trackingFilter = val;
          this.urlSync.syncNow();
        },
        onToggleContainers: () => {
          this.containersOnly = !this.containersOnly;
          this.urlSync.syncNow();
        },
        onToggleMissingWeight: () => {
          this.missingWeightOnly = !this.missingWeightOnly;
          this.urlSync.syncNow();
        },
        onToggleMissingCost: () => {
          this.missingCostOnly = !this.missingCostOnly;
          this.urlSync.syncNow();
        },
        onClearStandType: () => {
          this.standTypeFilter = '';
          this.urlSync.syncNow();
        },
        onClearSignalType: () => {
          this.signalTypeFilter = '';
          this.urlSync.syncNow();
        },
        onClearConnectorType: () => {
          this.connectorTypeFilter = '';
          this.urlSync.syncNow();
        },
        onSpecFacets: (facets) => {
          this.specFacets = facets;
          this.urlSync.syncNow();
        },
        onReset: () => this.resetFilters(),
      })}
      ${
        this.isAdmin && this.selectedModelIds.size > 0
          ? renderCatalogBatchBar({
              count: this.selectedModelIds.size,
              onOpenBulkEdit: () => (this.batchEditOpen = true),
              onClear: () => (this.selectedModelIds = new Set()),
            })
          : ''
      }
      ${
        this.viewMode === 'table'
          ? renderCatalogTable({
              models: filtered,
              catById,
              mfrById,
              stockOf,
              specCols,
              signalTypes: s.signalTypes,
              connectorTypes: s.connectorTypes,
              categoryFilter: this.categoryFilter,
              unitSystem: s.unitSystem,
              instanceCurrency: s.instanceCurrency,
              showCosts,
              isAdmin: this.isAdmin,
              selectedModelIds: this.selectedModelIds,
              renderSortTh: (k, l, r) => this.renderSortTh(k, l, r),
              onToggleAll: (checked) => {
                this.selectedModelIds = checked ? new Set(filtered.map((m) => m.id)) : new Set();
              },
              onToggleOne: (id, checked) => {
                const next = new Set(this.selectedModelIds);
                if (checked) next.add(id);
                else next.delete(id);
                this.selectedModelIds = next;
              },
              onReset: () => this.resetFilters(),
              onAddModel: () => (this.showAddModel = true),
            })
          : renderCatalogCardGrid({
              models: filtered,
              catById,
              mfrById,
              stockOf,
              connectorTypes: s.connectorTypes,
              unitSystem: s.unitSystem,
            })
      }

      <sm-share-link-modal
        ?open=${this.showShareModal}
        .store=${this.store}
        targetKind="filtered_catalog"
        defaultLabel=${activeCat ? `${activeCat.name} Catalog` : 'Equipment Catalog'}
        .initialScope=${{
          categoryId: this.categoryFilter || null,
          manufacturerId: this.manufacturerFilter || null,
          trackingMode: this.trackingFilter || null,
          q: this.searchQuery || null,
        }}
        @sm-close=${() => (this.showShareModal = false)}
      ></sm-share-link-modal>

      <sm-catalog-bulk-edit-modal
        ?open=${this.batchEditOpen}
        .store=${this.store}
        .state=${s}
        .modelIds=${[...this.selectedModelIds]}
        @sm-applied=${() => (this.selectedModelIds = new Set())}
        @sm-close=${() => (this.batchEditOpen = false)}
      ></sm-catalog-bulk-edit-modal>

      <sm-catalog-modals
        .store=${this.store}
        .state=${s}
        ?openModel=${this.showAddModel}
        ?openUnit=${this.showAddUnit}
        defaultCategoryId=${this.categoryFilter}
        @sm-modals-close=${() => {
          this.showAddModel = false;
          this.showAddUnit = false;
        }}
      ></sm-catalog-modals>
    `;
  }
}

if (!customElements.get('sm-catalog-view')) {
  customElements.define('sm-catalog-view', SmCatalogView);
}
