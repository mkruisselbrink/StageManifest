// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Card Grid renderer for `<sm-catalog-view>`. */

import {
  formatCents,
  formatWeight,
  type Category,
  type ConnectorTypeRecord,
  type ItemModel,
  type Manufacturer,
  type SignalTypeRecord,
  type UnitSystem,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { formatTrackingMode } from '../../lib/format/status.js';
import { navigateTo } from '../../routing/router.js';
import {
  formatModelSpecChips,
  type CatalogSortKey,
  type getCategorySpecColumns,
} from './catalog-columns.js';
import { renderCatalogEmptyActions } from './catalog-inventory.js';
import '@stagemanifest/ui/define/sm-thumbnail';

/** Renders the Equipment Catalog in responsive Card Grid mode. */
export function renderCatalogCardGrid(params: {
  readonly models: readonly ItemModel[];
  readonly catById: ReadonlyMap<string, Category>;
  readonly mfrById: ReadonlyMap<string, Manufacturer>;
  readonly stockOf: (m: ItemModel) => number;
  readonly unitSystem: UnitSystem;
}): TemplateResult {
  const { models, catById, mfrById, stockOf, unitSystem } = params;
  if (models.length === 0) {
    return html`<div class="card" style="text-align:center;color:var(--sm-text-muted)">
      No matching equipment models.
    </div>`;
  }
  return html`
    <div class="card-grid">
      ${models.map((m) => {
        const count = stockOf(m);
        const mfr = m.manufacturerId ? mfrById.get(m.manufacturerId)?.name : null;
        return html`
          <article
            class="card model-card"
            tabindex="0"
            role="link"
            @click=${() => navigateTo(`/models/${encodeURIComponent(m.id)}`)}
            @keydown=${(e: KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigateTo(`/models/${encodeURIComponent(m.id)}`);
              }
            }}
          >
            <div style="display:flex;gap:0.75rem;align-items:center">
              <sm-thumbnail
                attachment-id=${m.imageAttachmentId ?? ''}
                label=${m.name}
                size="md"
              ></sm-thumbnail>
              <div style="min-width:0">
                <strong style="display:block">${m.name}</strong>
                ${
                  mfr || m.modelNumber
                    ? html`<span style="font-size:0.82rem;color:var(--sm-text-muted)">
                        ${[mfr, m.modelNumber].filter(Boolean).join(' · ')}
                      </span>`
                    : ''
                }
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
                  ? html`<span class="badge">${formatWeight(m.weightGrams, unitSystem)}</span>`
                  : ''
              }
            </div>
          </article>
        `;
      })}
    </div>
  `;
}

/** Renders the Equipment Catalog in sortable multi-select Table mode. */
export function renderCatalogTable(p: {
  readonly models: readonly ItemModel[];
  readonly catById: ReadonlyMap<string, Category>;
  readonly mfrById: ReadonlyMap<string, Manufacturer>;
  readonly stockOf: (m: ItemModel) => number;
  readonly specCols: ReturnType<typeof getCategorySpecColumns>;
  readonly signalTypes: readonly SignalTypeRecord[];
  readonly connectorTypes: readonly ConnectorTypeRecord[];
  readonly categoryFilter: string;
  readonly unitSystem: UnitSystem;
  readonly instanceCurrency: string;
  readonly showCosts: boolean;
  readonly isAdmin: boolean;
  readonly selectedModelIds: ReadonlySet<string>;
  readonly renderSortTh: (key: CatalogSortKey, label: string, right?: boolean) => TemplateResult;
  readonly onToggleAll: (checked: boolean) => void;
  readonly onToggleOne: (id: string, checked: boolean) => void;
  readonly onReset: () => void;
  readonly onAddModel: () => void;
}): TemplateResult {
  const { models, catById, mfrById, stockOf, specCols, showCosts, isAdmin } = p;
  return html`
    <div class="table-wrap" tabindex="0">
      <table>
        <thead>
          <tr>
            ${
              isAdmin
                ? html`<th scope="col" style="width:32px">
                    <input
                      type="checkbox"
                      aria-label="Select all visible models"
                      .checked=${
                        models.length > 0 && models.every((m) => p.selectedModelIds.has(m.id))
                      }
                      @change=${(e: Event) => p.onToggleAll((e.target as HTMLInputElement).checked)}
                    />
                  </th>`
                : ''
            }
            ${p.renderSortTh('name', 'Model')}
            ${!p.categoryFilter ? p.renderSortTh('category', 'Category') : ''}
            ${
              specCols
                ? specCols.map((col) => html`<th scope="col">${col.header}</th>`)
                : html`<th scope="col">Specs</th>`
            }
            ${p.renderSortTh('stock', 'Stock', true)} ${p.renderSortTh('weight', 'Weight', true)}
            ${showCosts ? p.renderSortTh('cost', 'Replacement', true) : ''}
          </tr>
        </thead>
        <tbody>
          ${models.map((m) => {
            const count = stockOf(m);
            const mfr = m.manufacturerId ? mfrById.get(m.manufacturerId)?.name : null;
            const chips = formatModelSpecChips(m);
            return html`
              <tr
                style="cursor:pointer"
                @click=${() => navigateTo(`/models/${encodeURIComponent(m.id)}`)}
              >
                ${
                  isAdmin
                    ? html`<td @click=${(e: Event) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label="Select ${m.name}"
                          .checked=${p.selectedModelIds.has(m.id)}
                          @change=${(e: Event) =>
                            p.onToggleOne(m.id, (e.target as HTMLInputElement).checked)}
                        />
                      </td>`
                    : ''
                }
                <td>
                  <div class="model-cell">
                    <sm-thumbnail
                      attachment-id=${m.imageAttachmentId ?? ''}
                      label=${m.name}
                      size="sm"
                    ></sm-thumbnail>
                    <div>
                      <button
                        type="button"
                        class="link-btn"
                        @click=${(e: Event) => {
                          e.stopPropagation();
                          navigateTo(`/models/${encodeURIComponent(m.id)}`);
                        }}
                      >
                        ${m.name}
                      </button>
                      ${m.isContainer ? html`<span class="badge">Container</span>` : ''}
                      <div style="font-size:0.8rem;color:var(--sm-text-muted)">
                        ${
                          [mfr, m.modelNumber].filter(Boolean).join(' · ') ||
                          formatTrackingMode(m.trackingMode)
                        }
                      </div>
                    </div>
                  </div>
                </td>
                ${!p.categoryFilter ? html`<td>${catById.get(m.categoryId)?.name ?? '—'}</td>` : ''}
                ${
                  specCols
                    ? specCols.map(
                        (col) => html`
                          <td class=${col.tabular ? 'tabular' : ''}>
                            ${col.renderValue(m, p.signalTypes, p.connectorTypes)}
                          </td>
                        `,
                      )
                    : html`<td>
                        ${
                          chips.length > 0
                            ? chips.map((c) => html`<span class="badge">${c}</span> `)
                            : html`<span class="badge">${formatTrackingMode(m.trackingMode)}</span>`
                        }
                      </td>`
                }
                <td class="tabular" style="text-align:right">
                  ${
                    m.trackingMode === 'serialized'
                      ? `${count} ${count === 1 ? 'unit' : 'units'}`
                      : `${count} qty`
                  }
                </td>
                <td class="tabular" style="text-align:right">
                  ${m.weightGrams !== null ? formatWeight(m.weightGrams, p.unitSystem) : '—'}
                </td>
                ${
                  showCosts
                    ? html`<td class="tabular" style="text-align:right">
                        ${
                          m.defaultReplacementCostCents !== null
                            ? formatCents(m.defaultReplacementCostCents, p.instanceCurrency)
                            : '—'
                        }
                      </td>`
                    : ''
                }
              </tr>
            `;
          })}
          ${
            models.length === 0
              ? html`<tr>
                  <td
                    colspan=${
                      3 +
                      (isAdmin ? 1 : 0) +
                      (!p.categoryFilter ? 1 : 0) +
                      (specCols ? specCols.length : 1) +
                      (showCosts ? 1 : 0)
                    }
                    style="text-align:center;color:var(--sm-text-muted)"
                  >
                    ${renderCatalogEmptyActions({
                      isAdmin,
                      onReset: p.onReset,
                      onAddModel: p.onAddModel,
                    })}
                  </td>
                </tr>`
              : ''
          }
        </tbody>
      </table>
    </div>
  `;
}
