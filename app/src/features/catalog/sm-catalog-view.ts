// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Photo-rich, table-first Equipment Catalog (`<sm-catalog-view>`) with sortable
 * columns, optional Card Grid view, category/manufacturer/spec filters, audit
 * quick-filter pills, and deep linking to `/models/:id`.
 */

import type { ItemModel } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { readStorageJson, writeStorageJson } from 'stagebus/state';
import { ariaSortValue } from '../../lib/formatters.js';
import {
  getCategorySpecColumns,
  matchesSpecFacets,
  matchesTaxonomyFilters,
  sortCatalogModels,
  type CatalogSortKey,
} from './catalog-columns.js';
import { renderCatalogBatchBar } from './sm-catalog-bulk-edit-modal.js';
import { renderCatalogCardGrid, renderCatalogTable } from './catalog-grid.js';
import '../../shared/sm-catalog-modals.js';
import '../../shared/sm-share-link-modal.js';
import { catalogStyles } from './sm-catalog-view.css.js';
import { indexInventoryByModel } from '../../shared/inventory-helpers.js';

/** Equipment Catalog (Models) view (`<sm-catalog-view>`). */
export class SmCatalogView extends LitElement {
  public static override styles = [baseControlStyles, catalogStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    initialCategoryId: { type: String },
    initialManufacturerId: { type: String },
    initialStandType: { type: String },
    initialSignalType: { type: String },
    initialConnectorType: { type: String },
    initialQuery: { type: String },
    initialMissingCost: { type: Boolean },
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
    sortKey: { state: true },
    sortDir: { state: true },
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
  public initialMissingCost = false;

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
  private sortKey: CatalogSortKey = 'name';
  private sortDir: 'asc' | 'desc' = 'asc';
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
    if (changed.has('initialMissingCost')) this.missingCostOnly = this.initialMissingCost;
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
  }

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private toggleSort(key: CatalogSortKey): void {
    this.sortDir =
      this.sortKey === key
        ? this.sortDir === 'asc'
          ? 'desc'
          : 'asc'
        : key === 'name' || key === 'category'
          ? 'asc'
          : 'desc';
    this.sortKey = key;
  }

  private renderSortTh(key: CatalogSortKey, label: string, rightAlign = false) {
    const arrow = this.sortKey === key ? (this.sortDir === 'asc' ? ' ▲' : ' ▼') : '';
    return html`<th
      scope="col"
      style=${rightAlign ? 'text-align:right' : ''}
      aria-sort=${ariaSortValue(this.sortKey, key, this.sortDir)}
    >
      <button type="button" class="sort-btn" @click=${() => this.toggleSort(key)}>
        ${label}${arrow}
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

    sortCatalogModels(filtered, this.sortKey, this.sortDir, catById, stockOf);

    const showCosts = s.user?.role === 'admin' && !s.offlineMode;
    const filteredUnitCount = filtered.reduce(
      (sum, m) => sum + (unitsByModel.get(m.id)?.length ?? 0),
      0,
    );
    const filteredBulkCount = filtered.reduce((sum, m) => sum + (bulkByModel.get(m.id) ?? 0), 0);

    return html`
      <div class="toolbar">
        <div>
          <h1 style="margin:0;font-size:1.35rem">Equipment Catalog</h1>
          <span style="color:var(--sm-text-muted);font-size:0.86rem" class="tabular">
            ${filtered.length} of ${s.models.length} models · ${filteredUnitCount} serialized
            ${filteredUnitCount === 1 ? 'unit' : 'units'}${
              filteredBulkCount > 0 ? ` · ${filteredBulkCount} bulk qty` : ''
            }
          </span>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center">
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

      <div class="filters">
        <input
          class="input"
          type="search"
          aria-label="Search models, manufacturers, or tags"
          placeholder="Search model, manufacturer, part #, or tag…"
          .value=${this.searchQuery}
          @input=${(e: Event) => {
            this.searchQuery = (e.target as HTMLInputElement).value;
          }}
        />
        <select
          class="select"
          aria-label="Filter by category"
          .value=${this.categoryFilter}
          @change=${(e: Event) => {
            this.categoryFilter = (e.target as HTMLSelectElement).value;
            this.specFacets = {};
          }}
        >
          <option value="" ?selected=${this.categoryFilter === ''}>All categories</option>
          ${s.categories.map(
            (c) =>
              html`<option value=${c.id} ?selected=${c.id === this.categoryFilter}>
                ${c.name}
              </option>`,
          )}
        </select>
        <select
          class="select"
          aria-label="Filter by manufacturer"
          .value=${this.manufacturerFilter}
          @change=${(e: Event) => {
            this.manufacturerFilter = (e.target as HTMLSelectElement).value;
          }}
        >
          <option value="" ?selected=${this.manufacturerFilter === ''}>All manufacturers</option>
          ${s.manufacturers.map(
            (m) =>
              html`<option value=${m.id} ?selected=${m.id === this.manufacturerFilter}>
                ${m.name}
              </option>`,
          )}
        </select>
        <select
          class="select"
          aria-label="Filter by tracking mode"
          .value=${this.trackingFilter}
          @change=${(e: Event) => {
            this.trackingFilter = (e.target as HTMLSelectElement).value;
          }}
        >
          <option value="">All tracking modes</option>
          <option value="serialized">Serialized</option>
          <option value="bulk">Bulk</option>
          <option value="consumable">Consumable</option>
        </select>
      </div>

      <div class="pill-bar">
        <button
          type="button"
          class="pill"
          aria-pressed=${String(this.containersOnly)}
          @click=${() => (this.containersOnly = !this.containersOnly)}
        >
          Containers only
        </button>
        <button
          type="button"
          class="pill"
          aria-pressed=${String(this.missingWeightOnly)}
          @click=${() => (this.missingWeightOnly = !this.missingWeightOnly)}
        >
          Missing weight
        </button>
        ${
          showCosts
            ? html`
                <button
                  type="button"
                  class="pill"
                  aria-pressed=${String(this.missingCostOnly)}
                  @click=${() => (this.missingCostOnly = !this.missingCostOnly)}
                >
                  Missing cost
                </button>
              `
            : ''
        }
        ${(
          [
            this.standTypeFilter && [
              'Stand',
              s.standTypes.find((x) => x.id === this.standTypeFilter)?.label ??
                this.standTypeFilter,
              () => (this.standTypeFilter = ''),
            ],
            this.signalTypeFilter && [
              'Signal',
              s.signalTypes.find((x) => x.id === this.signalTypeFilter)?.label ??
                this.signalTypeFilter,
              () => (this.signalTypeFilter = ''),
            ],
            this.connectorTypeFilter && [
              'Connector',
              s.connectorTypes.find((x) => x.id === this.connectorTypeFilter)?.label ??
                this.connectorTypeFilter,
              () => (this.connectorTypeFilter = ''),
            ],
          ].filter(Boolean) as Array<[string, string, () => void]>
        ).map(
          ([kind, label, clear]) =>
            html`<button
              type="button"
              class="pill"
              aria-pressed="true"
              title="Clear ${kind.toLowerCase()} filter"
              @click=${clear}
            >
              ${kind}: ${label} ×
            </button>`,
        )}
        ${
          this.categoryFilter ||
          this.manufacturerFilter ||
          this.standTypeFilter ||
          this.signalTypeFilter ||
          this.connectorTypeFilter ||
          this.trackingFilter ||
          this.searchQuery ||
          this.containersOnly ||
          this.missingWeightOnly ||
          this.missingCostOnly
            ? html`
                <button type="button" class="btn btn-sm" @click=${() => this.resetFilters()}>
                  Reset filters
                </button>
              `
            : ''
        }
      </div>

      ${
        activeCat?.specSchemaKey
          ? html`
              <sm-spec-filter-bar
                style="margin-bottom:0.85rem"
                schemaKey=${activeCat.specSchemaKey}
                .models=${catModels}
                .signalTypes=${s.signalTypes}
                .connectorTypes=${s.connectorTypes}
                .selectedFacets=${this.specFacets}
                @sm-facets-change=${(e: CustomEvent<{ facets: Record<string, string> }>) => {
                  this.specFacets = e.detail.facets;
                }}
              ></sm-spec-filter-bar>
            `
          : ''
      }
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
