// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Filter bar and pure sorting/filtering logic for `/bulk` stock pools. */

import type { BulkStock, ItemModel } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import { formatLocationPath } from '../../lib/location-helpers.js';

/** Renders the filter bar for `/bulk` (search, type, location/container, Hide 0 qty). */
export function renderBulkFilterBar(p: {
  readonly state: AppStateSnapshot;
  readonly containerModelIds: ReadonlySet<string>;
  readonly searchQuery: string;
  readonly typeFilter: string;
  readonly holderFilter: string;
  readonly hideZero: boolean;
  readonly onSearch: (v: string) => void;
  readonly onType: (v: string) => void;
  readonly onHolder: (v: string) => void;
  readonly onHideZero: (v: boolean) => void;
}): TemplateResult {
  const s = p.state;
  return html`
    <div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;margin-bottom:0.85rem">
      <input
        type="search"
        class="input"
        style="max-width:240px"
        aria-label="Search bulk stock"
        placeholder="Search model or location…"
        .value=${p.searchQuery}
        @input=${(e: Event) => p.onSearch((e.target as HTMLInputElement).value)}
      />
      <select
        class="select"
        style="width:auto"
        aria-label="Filter by tracking type"
        .value=${p.typeFilter}
        @change=${(e: Event) => p.onType((e.target as HTMLSelectElement).value)}
      >
        <option value="">All types</option>
        <option value="bulk">Bulk</option>
        <option value="consumable">Consumable</option>
      </select>
      <select
        class="select"
        style="width:auto;max-width:240px"
        aria-label="Filter by location or container"
        .value=${p.holderFilter}
        @change=${(e: Event) => p.onHolder((e.target as HTMLSelectElement).value)}
      >
        <option value="">All locations &amp; containers</option>
        ${s.locations.map(
          (l) =>
            html`<option value=${`loc:${l.id}`}>${formatLocationPath(l.id, s.locations)}</option>`,
        )}
        ${s.units
          .filter((u) => p.containerModelIds.has(u.modelId) && u.status !== 'retired')
          .map(
            (u) =>
              html`<option value=${`cont:${u.id}`}>
                Container: ${u.assetTag}${u.name ? ` · ${u.name}` : ''}
              </option>`,
          )}
      </select>
      <label style="display:inline-flex;align-items:center;gap:0.35rem;font-size:0.84rem">
        <input
          type="checkbox"
          .checked=${p.hideZero}
          @change=${(e: Event) => p.onHideZero((e.target as HTMLInputElement).checked)}
        />
        Hide 0 qty
      </label>
    </div>
  `;
}

/** Filters and sorts `/bulk` stock pools by search, type, holder, and sort column. */
export function filterAndSortBulkPools(opts: {
  readonly pools: readonly BulkStock[];
  readonly modelById: ReadonlyMap<string, ItemModel>;
  readonly holderText: (pool: BulkStock) => string;
  readonly searchQuery: string;
  readonly typeFilter: string;
  readonly holderFilter: string;
  readonly hideZero: boolean;
  readonly sortKey: 'model' | 'holder' | 'qty';
  readonly sortDir: 'asc' | 'desc';
}): BulkStock[] {
  const q = opts.searchQuery.trim().toLowerCase();
  return opts.pools
    .filter((pool) => {
      const m = opts.modelById.get(pool.modelId);
      if (opts.hideZero && pool.quantity <= 0) return false;
      if (opts.typeFilter && (m?.trackingMode ?? 'bulk') !== opts.typeFilter) return false;
      if (opts.holderFilter.startsWith('loc:') && pool.locationId !== opts.holderFilter.slice(4)) {
        return false;
      }
      if (
        opts.holderFilter.startsWith('cont:') &&
        pool.containerUnitId !== opts.holderFilter.slice(5)
      ) {
        return false;
      }
      if (q) {
        const hay = `${m?.name ?? pool.modelId} ${opts.holderText(pool)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const mult = opts.sortDir === 'asc' ? 1 : -1;
      if (opts.sortKey === 'qty') return (a.quantity - b.quantity) * mult;
      if (opts.sortKey === 'holder') {
        return opts.holderText(a).localeCompare(opts.holderText(b)) * mult;
      }
      return (
        (opts.modelById.get(a.modelId)?.name ?? a.modelId).localeCompare(
          opts.modelById.get(b.modelId)?.name ?? b.modelId,
        ) * mult
      );
    });
}
