// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for shared public Catalog (models) and Assets (units)
 * tables inside `<sm-share-view>`, with client-side filtering and clickable
 * column sorting.
 */

import { formatCents, formatWeight, type ShareLinkScope } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { ariaSortValue, formatTrackingMode, formatUnitStatus } from '../../lib/format/status.js';

/** Sortable columns for the shared catalog models table. */
export type SharedModelSortKey = 'model' | 'category' | 'stock' | 'weight' | 'cost';

/** Sortable columns for the shared serialized units table. */
export type SharedUnitSortKey =
  'tag' | 'model' | 'category' | 'status' | 'location' | 'serial' | 'cost';

/** Public shared inventory payload returned by `GET /api/share/:token`. */
export interface SharedInventoryPayload {
  readonly detailLevel: 'models' | 'units';
  readonly models: readonly {
    readonly id: string;
    readonly name: string;
    readonly modelNumber: string | null;
    readonly categoryName: string;
    readonly manufacturerName: string | null;
    readonly trackingMode: string;
    readonly weightGrams: number | null;
    readonly quantity: number;
    readonly defaultReplacementCostCents: number | null;
    readonly notes: string;
  }[];
  readonly units: readonly {
    readonly id: string;
    readonly assetTag: string;
    readonly name: string | null;
    readonly modelName: string;
    readonly categoryName: string;
    readonly status: string;
    readonly locationName: string;
    readonly serial: string | null;
    readonly purchaseCostCents: number | null;
    readonly notes: string;
  }[];
}

const cmpNatural = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Renders the shared public catalog or assets table with search filter and clickable sorting. */
export function renderSharedInventorySection(p: {
  readonly inventory: SharedInventoryPayload;
  readonly scope: ShareLinkScope;
  readonly currency: string;
  readonly searchQuery: string;
  readonly modelSortKey: SharedModelSortKey;
  readonly modelSortDir: 'asc' | 'desc';
  readonly unitSortKey: SharedUnitSortKey;
  readonly unitSortDir: 'asc' | 'desc';
  readonly onSearch: (q: string) => void;
  readonly onToggleModelSort: (key: SharedModelSortKey) => void;
  readonly onToggleUnitSort: (key: SharedUnitSortKey) => void;
}): TemplateResult {
  const { inventory: inv, scope: sc } = p;
  const q = p.searchQuery.trim().toLowerCase();

  if (inv.detailLevel === 'units') {
    const uMul = p.unitSortDir === 'asc' ? 1 : -1;
    const uArrow = (k: SharedUnitSortKey) =>
      p.unitSortKey === k ? (p.unitSortDir === 'asc' ? ' ▲' : ' ▼') : '';
    const rows = inv.units
      .filter(
        (u) =>
          !q ||
          `${u.assetTag} ${u.name ?? ''} ${u.modelName} ${u.locationName}`
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) => {
        let d = 0;
        switch (p.unitSortKey) {
          case 'tag':
            d = cmpNatural(a.assetTag, b.assetTag);
            break;
          case 'model':
            d = cmpNatural(a.modelName, b.modelName);
            break;
          case 'category':
            d = cmpNatural(a.categoryName, b.categoryName);
            break;
          case 'status':
            d = cmpNatural(a.status, b.status);
            break;
          case 'location':
            d = cmpNatural(a.locationName, b.locationName);
            break;
          case 'serial':
            d = cmpNatural(a.serial ?? '', b.serial ?? '');
            break;
          case 'cost':
            d = (a.purchaseCostCents ?? -1) - (b.purchaseCostCents ?? -1);
            break;
        }
        return (d || cmpNatural(a.assetTag, b.assetTag)) * uMul;
      });

    return html`
      <div
        class="no-print"
        style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap"
      >
        <input
          type="search"
          class="input"
          style="max-width:300px"
          placeholder="Filter shared units…"
          .value=${p.searchQuery}
          @input=${(e: Event) => p.onSearch((e.target as HTMLInputElement).value)}
        />
        <span style="font-size:0.84rem;color:var(--sm-text-muted)">
          ${rows.length} of ${inv.units.length} units
        </span>
      </div>
      <div class="card" style="padding:0;overflow:hidden">
        <div class="table-wrap" tabindex="0" role="region" aria-label="Shared assets table">
          <table>
            <thead>
              <tr>
                <th scope="col" aria-sort=${ariaSortValue(p.unitSortKey, 'tag', p.unitSortDir)}>
                  <button type="button" class="sort-btn" @click=${() => p.onToggleUnitSort('tag')}>
                    Tag${uArrow('tag')}
                  </button>
                </th>
                <th scope="col" aria-sort=${ariaSortValue(p.unitSortKey, 'model', p.unitSortDir)}>
                  <button
                    type="button"
                    class="sort-btn"
                    @click=${() => p.onToggleUnitSort('model')}
                  >
                    Model${uArrow('model')}
                  </button>
                </th>
                <th
                  scope="col"
                  aria-sort=${ariaSortValue(p.unitSortKey, 'category', p.unitSortDir)}
                >
                  <button
                    type="button"
                    class="sort-btn"
                    @click=${() => p.onToggleUnitSort('category')}
                  >
                    Category${uArrow('category')}
                  </button>
                </th>
                <th scope="col" aria-sort=${ariaSortValue(p.unitSortKey, 'status', p.unitSortDir)}>
                  <button
                    type="button"
                    class="sort-btn"
                    @click=${() => p.onToggleUnitSort('status')}
                  >
                    Status${uArrow('status')}
                  </button>
                </th>
                <th
                  scope="col"
                  aria-sort=${ariaSortValue(p.unitSortKey, 'location', p.unitSortDir)}
                >
                  <button
                    type="button"
                    class="sort-btn"
                    @click=${() => p.onToggleUnitSort('location')}
                  >
                    Location${uArrow('location')}
                  </button>
                </th>
                ${
                  sc.includeSerials
                    ? html`<th
                        scope="col"
                        aria-sort=${ariaSortValue(p.unitSortKey, 'serial', p.unitSortDir)}
                      >
                        <button
                          type="button"
                          class="sort-btn"
                          @click=${() => p.onToggleUnitSort('serial')}
                        >
                          Serial${uArrow('serial')}
                        </button>
                      </th>`
                    : ''
                }
                ${
                  sc.includeCosts
                    ? html`<th
                        scope="col"
                        style="text-align:right"
                        aria-sort=${ariaSortValue(p.unitSortKey, 'cost', p.unitSortDir)}
                      >
                        <button
                          type="button"
                          class="sort-btn"
                          @click=${() => p.onToggleUnitSort('cost')}
                        >
                          Cost${uArrow('cost')}
                        </button>
                      </th>`
                    : ''
                }
                ${sc.includeNotes ? html`<th scope="col">Notes</th>` : ''}
              </tr>
            </thead>
            <tbody>
              ${
                rows.length === 0
                  ? html`<tr>
                      <td colspan="8" style="text-align:center;color:var(--sm-text-muted)">
                        No matching units in this shared view.
                      </td>
                    </tr>`
                  : rows.map(
                      (u) => html`
                        <tr>
                          <td class="tabular">
                            <strong>${u.assetTag}</strong>${u.name ? ` · ${u.name}` : ''}
                          </td>
                          <td>${u.modelName}</td>
                          <td>${u.categoryName}</td>
                          <td>
                            <span class="badge">
                              ${formatUnitStatus(u.status as 'available')}
                            </span>
                          </td>
                          <td>${u.locationName}</td>
                          ${sc.includeSerials ? html`<td class="mono">${u.serial || '—'}</td>` : ''}
                          ${
                            sc.includeCosts
                              ? html`<td class="tabular" style="text-align:right">
                                  ${
                                    u.purchaseCostCents !== null
                                      ? formatCents(u.purchaseCostCents, p.currency)
                                      : '—'
                                  }
                                </td>`
                              : ''
                          }
                          ${sc.includeNotes ? html`<td>${u.notes || '—'}</td>` : ''}
                        </tr>
                      `,
                    )
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  const mMul = p.modelSortDir === 'asc' ? 1 : -1;
  const mArrow = (k: SharedModelSortKey) =>
    p.modelSortKey === k ? (p.modelSortDir === 'asc' ? ' ▲' : ' ▼') : '';
  const rows = inv.models
    .filter(
      (m) =>
        !q ||
        `${m.name} ${m.modelNumber ?? ''} ${m.manufacturerName ?? ''} ${m.categoryName}`
          .toLowerCase()
          .includes(q),
    )
    .sort((a, b) => {
      let d = 0;
      switch (p.modelSortKey) {
        case 'model':
          d = cmpNatural(a.name, b.name);
          break;
        case 'category':
          d = cmpNatural(a.categoryName, b.categoryName) || cmpNatural(a.name, b.name);
          break;
        case 'stock':
          d = a.quantity - b.quantity;
          break;
        case 'weight':
          d = (a.weightGrams ?? -1) - (b.weightGrams ?? -1);
          break;
        case 'cost':
          d = (a.defaultReplacementCostCents ?? -1) - (b.defaultReplacementCostCents ?? -1);
          break;
      }
      return (d || cmpNatural(a.name, b.name)) * mMul;
    });

  return html`
    <div
      class="no-print"
      style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap"
    >
      <input
        type="search"
        class="input"
        style="max-width:300px"
        placeholder="Filter shared catalog…"
        .value=${p.searchQuery}
        @input=${(e: Event) => p.onSearch((e.target as HTMLInputElement).value)}
      />
      <span style="font-size:0.84rem;color:var(--sm-text-muted)">
        ${rows.length} of ${inv.models.length} models
      </span>
    </div>
    <div class="card" style="padding:0;overflow:hidden">
      <div class="table-wrap" tabindex="0" role="region" aria-label="Shared catalog table">
        <table>
          <thead>
            <tr>
              <th scope="col" aria-sort=${ariaSortValue(p.modelSortKey, 'model', p.modelSortDir)}>
                <button type="button" class="sort-btn" @click=${() => p.onToggleModelSort('model')}>
                  Model${mArrow('model')}
                </button>
              </th>
              <th
                scope="col"
                aria-sort=${ariaSortValue(p.modelSortKey, 'category', p.modelSortDir)}
              >
                <button
                  type="button"
                  class="sort-btn"
                  @click=${() => p.onToggleModelSort('category')}
                >
                  Category${mArrow('category')}
                </button>
              </th>
              <th
                scope="col"
                style="text-align:right"
                aria-sort=${ariaSortValue(p.modelSortKey, 'stock', p.modelSortDir)}
              >
                <button type="button" class="sort-btn" @click=${() => p.onToggleModelSort('stock')}>
                  Stock${mArrow('stock')}
                </button>
              </th>
              <th
                scope="col"
                style="text-align:right"
                aria-sort=${ariaSortValue(p.modelSortKey, 'weight', p.modelSortDir)}
              >
                <button
                  type="button"
                  class="sort-btn"
                  @click=${() => p.onToggleModelSort('weight')}
                >
                  Weight${mArrow('weight')}
                </button>
              </th>
              ${
                sc.includeCosts
                  ? html`<th
                      scope="col"
                      style="text-align:right"
                      aria-sort=${ariaSortValue(p.modelSortKey, 'cost', p.modelSortDir)}
                    >
                      <button
                        type="button"
                        class="sort-btn"
                        @click=${() => p.onToggleModelSort('cost')}
                      >
                        Replacement${mArrow('cost')}
                      </button>
                    </th>`
                  : ''
              }
              ${sc.includeNotes ? html`<th scope="col">Notes</th>` : ''}
            </tr>
          </thead>
          <tbody>
            ${
              rows.length === 0
                ? html`<tr>
                    <td colspan="6" style="text-align:center;color:var(--sm-text-muted)">
                      No matching catalog models in this shared view.
                    </td>
                  </tr>`
                : rows.map(
                    (m) => html`
                      <tr>
                        <td>
                          <strong>${m.name}</strong>
                          <div style="font-size:0.8rem;color:var(--sm-text-muted)">
                            ${
                              [m.manufacturerName, m.modelNumber].filter(Boolean).join(' · ') ||
                              formatTrackingMode(m.trackingMode as 'serialized')
                            }
                          </div>
                        </td>
                        <td>${m.categoryName}</td>
                        <td class="tabular" style="text-align:right">
                          ${
                            m.trackingMode === 'serialized'
                              ? `${m.quantity} units`
                              : `${m.quantity} qty`
                          }
                        </td>
                        <td class="tabular" style="text-align:right">
                          ${m.weightGrams !== null ? formatWeight(m.weightGrams, 'imperial') : '—'}
                        </td>
                        ${
                          sc.includeCosts
                            ? html`<td class="tabular" style="text-align:right">
                                ${
                                  m.defaultReplacementCostCents !== null
                                    ? formatCents(m.defaultReplacementCostCents, p.currency)
                                    : '—'
                                }
                              </td>`
                            : ''
                        }
                        ${sc.includeNotes ? html`<td>${m.notes || '—'}</td>` : ''}
                      </tr>
                    `,
                  )
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}
