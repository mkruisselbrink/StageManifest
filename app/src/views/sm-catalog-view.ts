// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Photo-rich, table-first Equipment Catalog (`<sm-catalog-view>`) with sortable
 * columns, optional Card Grid view, category/manufacturer/spec filters, audit
 * quick-filter pills, and deep linking to `/models/:id`.
 */

import { formatCents, formatWeight, type AssetUnit, type ItemModel } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { navigateTo } from '../router.js';
import {
  formatModelSpecChips,
  getCategorySpecColumns,
  matchesSpecFacets,
  sortCatalogModels,
  type CatalogSortKey,
} from './catalog-columns.js';
import './sm-catalog-modals.js';
import { catalogStyles } from './sm-catalog-view.css.js';

/** Equipment Catalog (Models) view (`<sm-catalog-view>`). */
export class SmCatalogView extends LitElement {
  public static override styles = [baseControlStyles, catalogStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    initialCategoryId: { type: String },
    initialQuery: { type: String },
    viewMode: { state: true },
    searchQuery: { state: true },
    categoryFilter: { state: true },
    manufacturerFilter: { state: true },
    trackingFilter: { state: true },
    missingWeightOnly: { state: true },
    missingCostOnly: { state: true },
    containersOnly: { state: true },
    specFacets: { state: true },
    sortKey: { state: true },
    sortDir: { state: true },
    showAddModel: { state: true },
    showAddUnit: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public initialCategoryId = '';
  public initialQuery = '';

  private viewMode: 'table' | 'grid' = 'table';
  private searchQuery = '';
  private categoryFilter = '';
  private manufacturerFilter = '';
  private trackingFilter = '';
  private missingWeightOnly = false;
  private missingCostOnly = false;
  private containersOnly = false;
  private specFacets: Record<string, string> = {};
  private sortKey: CatalogSortKey = 'name';
  private sortDir: 'asc' | 'desc' = 'asc';
  private showAddModel = false;
  private showAddUnit = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('initialCategoryId') && this.initialCategoryId) {
      this.categoryFilter = this.initialCategoryId;
    }
    if (changed.has('initialQuery') && this.initialQuery) {
      this.searchQuery = this.initialQuery;
    }
  }

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private toggleSort(key: CatalogSortKey): void {
    if (this.sortKey === key) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortKey = key;
      this.sortDir = key === 'name' || key === 'category' ? 'asc' : 'desc';
    }
  }

  protected override render() {
    const s = this.state;
    const catById = new Map(s.categories.map((c) => [c.id, c]));
    const mfrById = new Map(s.manufacturers.map((m) => [m.id, m]));
    const unitsByModel = new Map<string, AssetUnit[]>();
    for (const u of s.units) {
      const list = unitsByModel.get(u.modelId) ?? [];
      list.push(u);
      unitsByModel.set(u.modelId, list);
    }
    const bulkByModel = new Map<string, number>();
    for (const b of s.bulkStock) {
      bulkByModel.set(b.modelId, (bulkByModel.get(b.modelId) ?? 0) + b.quantity);
    }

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
    const arrow = (k: CatalogSortKey) =>
      this.sortKey === k ? (this.sortDir === 'asc' ? ' ▲' : ' ▼') : '';

    return html`
      <div class="toolbar">
        <div>
          <h1 style="margin:0;font-size:1.35rem">Equipment Catalog</h1>
          <span style="color:var(--sm-text-muted);font-size:0.86rem" class="tabular">
            ${filtered.length} of ${s.models.length} models · ${s.units.length} serialized units
          </span>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap">
          <button
            type="button"
            class="btn btn-sm ${this.viewMode === 'table' ? 'btn-primary' : ''}"
            @click=${() => (this.viewMode = 'table')}
          >
            Table
          </button>
          <button
            type="button"
            class="btn btn-sm ${this.viewMode === 'grid' ? 'btn-primary' : ''}"
            @click=${() => (this.viewMode = 'grid')}
          >
            Grid
          </button>
          ${
            this.isAdmin
              ? html`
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
          <option value="">All manufacturers</option>
          ${s.manufacturers.map((m) => html`<option value=${m.id}>${m.name}</option>`)}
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
        ${
          this.categoryFilter ||
          this.manufacturerFilter ||
          this.trackingFilter ||
          this.searchQuery ||
          this.containersOnly ||
          this.missingWeightOnly ||
          this.missingCostOnly
            ? html`
                <button
                  type="button"
                  class="btn btn-sm"
                  @click=${() => {
                    this.categoryFilter = '';
                    this.manufacturerFilter = '';
                    this.trackingFilter = '';
                    this.searchQuery = '';
                    this.containersOnly = false;
                    this.missingWeightOnly = false;
                    this.missingCostOnly = false;
                    this.specFacets = {};
                  }}
                >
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
        this.viewMode === 'table'
          ? html`
              <div class="table-wrap" tabindex="0">
                <table>
                  <thead>
                    <tr>
                      <th scope="col" class="sortable" @click=${() => this.toggleSort('name')}>
                        Model${arrow('name')}
                      </th>
                      ${
                        !this.categoryFilter
                          ? html`<th
                              scope="col"
                              class="sortable"
                              @click=${() => this.toggleSort('category')}
                            >
                              Category${arrow('category')}
                            </th>`
                          : ''
                      }
                      ${
                        specCols
                          ? specCols.map((col) => html`<th scope="col">${col.header}</th>`)
                          : html`<th scope="col">Specs</th>`
                      }
                      <th scope="col" class="sortable" @click=${() => this.toggleSort('stock')}>
                        Stock${arrow('stock')}
                      </th>
                      <th scope="col" class="sortable" @click=${() => this.toggleSort('weight')}>
                        Weight${arrow('weight')}
                      </th>
                      ${
                        showCosts
                          ? html`<th
                              scope="col"
                              class="sortable"
                              @click=${() => this.toggleSort('cost')}
                            >
                              Replacement${arrow('cost')}
                            </th>`
                          : ''
                      }
                    </tr>
                  </thead>
                  <tbody>
                    ${filtered.map((m) => {
                      const count = stockOf(m);
                      const mfr = m.manufacturerId ? mfrById.get(m.manufacturerId)?.name : null;
                      const chips = formatModelSpecChips(m);
                      return html`
                        <tr
                          style="cursor:pointer"
                          @click=${() => navigateTo(`/models/${encodeURIComponent(m.id)}`)}
                        >
                          <td>
                            <div class="model-cell">
                              <sm-thumbnail
                                attachment-id=${m.imageAttachmentId ?? ''}
                                label=${m.name}
                                size="sm"
                              ></sm-thumbnail>
                              <div>
                                <strong>${m.name}</strong>
                                ${m.isContainer ? html`<span class="badge">Container</span>` : ''}
                                <div style="font-size:0.8rem;color:var(--sm-text-muted)">
                                  ${[mfr, m.modelNumber].filter(Boolean).join(' · ') || m.trackingMode}
                                </div>
                              </div>
                            </div>
                          </td>
                          ${
                            !this.categoryFilter
                              ? html`<td>${catById.get(m.categoryId)?.name ?? '—'}</td>`
                              : ''
                          }
                          ${
                            specCols
                              ? specCols.map(
                                  (col) => html`
                                    <td class=${col.tabular ? 'tabular' : ''}>
                                      ${col.renderValue(m, s.signalTypes, s.connectorTypes)}
                                    </td>
                                  `,
                                )
                              : html`<td>
                                  ${
                                    chips.length > 0
                                      ? chips.map((c) => html`<span class="badge">${c}</span> `)
                                      : html`<span class="badge">${m.trackingMode}</span>`
                                  }
                                </td>`
                          }
                          <td class="tabular">
                            ${
                              m.trackingMode === 'serialized'
                                ? `${count} ${count === 1 ? 'unit' : 'units'}`
                                : `${count} qty`
                            }
                          </td>
                          <td class="tabular">
                            ${m.weightGrams !== null ? formatWeight(m.weightGrams, s.unitSystem) : '—'}
                          </td>
                          ${
                            showCosts
                              ? html`<td class="tabular">
                                  ${
                                    m.defaultReplacementCostCents !== null
                                      ? formatCents(
                                          m.defaultReplacementCostCents,
                                          s.instanceCurrency,
                                        )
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
                              colspan=${showCosts ? 6 : 5}
                              style="text-align:center;color:var(--sm-text-muted)"
                            >
                              No matching equipment models.
                            </td>
                          </tr>`
                        : ''
                    }
                  </tbody>
                </table>
              </div>
            `
          : html`
              <div class="card-grid">
                ${filtered.map((m) => {
                  const count = stockOf(m);
                  const mfr = m.manufacturerId ? mfrById.get(m.manufacturerId)?.name : null;
                  return html`
                    <article
                      class="card model-card"
                      @click=${() => navigateTo(`/models/${encodeURIComponent(m.id)}`)}
                    >
                      <div style="display:flex;gap:0.75rem;align-items:center">
                        <sm-thumbnail
                          attachment-id=${m.imageAttachmentId ?? ''}
                          label=${m.name}
                          size="md"
                        ></sm-thumbnail>
                        <div style="min-width:0">
                          <strong style="display:block">${m.name}</strong>
                          <span style="font-size:0.82rem;color:var(--sm-text-muted)">
                            ${mfr ?? catById.get(m.categoryId)?.name ?? ''}
                          </span>
                        </div>
                      </div>
                      <div style="display:flex;gap:0.4rem;flex-wrap:wrap" class="tabular">
                        <span class="badge">${catById.get(m.categoryId)?.name ?? '—'}</span>
                        <span class="badge">
                          ${
                            m.trackingMode === 'serialized'
                              ? `${count} ${count === 1 ? 'unit' : 'units'}`
                              : `${count} qty`
                          }
                        </span>
                        ${
                          m.weightGrams !== null
                            ? html`<span class="badge"
                                >${formatWeight(m.weightGrams, s.unitSystem)}</span
                              >`
                            : ''
                        }
                      </div>
                    </article>
                  `;
                })}
              </div>
            `
      }

      <sm-catalog-modals
        .store=${this.store}
        .state=${s}
        ?openModel=${this.showAddModel}
        ?openUnit=${this.showAddUnit}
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
