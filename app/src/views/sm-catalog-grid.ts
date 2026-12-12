// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Card Grid renderer for `<sm-catalog-view>`. */

import {
  formatWeight,
  type Category,
  type ItemModel,
  type Manufacturer,
  type UnitSystem,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { navigateTo } from '../router.js';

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
