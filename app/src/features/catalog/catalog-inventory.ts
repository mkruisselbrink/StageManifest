// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Model-keyed inventory indexing and empty-state render helper for `/catalog`. */

import type { AssetUnit, BulkStock } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';

/** Renders the empty-state actions row for Equipment Catalog table. */
export function renderCatalogEmptyActions(p: {
  readonly isAdmin: boolean;
  readonly onReset: () => void;
  readonly onAddModel: () => void;
}): TemplateResult {
  return html`
    No matching equipment models.
    <div style="margin-top:0.5rem;display:flex;gap:0.5rem;justify-content:center">
      <button type="button" class="btn btn-sm" @click=${p.onReset}>Reset filters</button>
      ${
        p.isAdmin
          ? html`<button type="button" class="btn btn-primary btn-sm" @click=${p.onAddModel}>
              + Add Model
            </button>`
          : ''
      }
    </div>
  `;
}

/** Builds unit-list and bulk-qty lookup maps keyed by `modelId`. */
export function indexInventoryByModel(
  units: readonly AssetUnit[],
  bulkStock: readonly BulkStock[],
): {
  readonly unitsByModel: Map<string, AssetUnit[]>;
  readonly bulkByModel: Map<string, number>;
} {
  const unitsByModel = new Map<string, AssetUnit[]>();
  for (const u of units) {
    const list = unitsByModel.get(u.modelId) ?? [];
    list.push(u);
    unitsByModel.set(u.modelId, list);
  }
  const bulkByModel = new Map<string, number>();
  for (const b of bulkStock) {
    bulkByModel.set(b.modelId, (bulkByModel.get(b.modelId) ?? 0) + b.quantity);
  }
  return { unitsByModel, bulkByModel };
}
