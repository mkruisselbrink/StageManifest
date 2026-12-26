// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for the `<sm-catalog-view>` filter inputs, quick-filter
 * pills, active taxonomy filter chips, and category-specific `<sm-spec-filter-bar>`.
 */

import type { Category, ItemModel } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';

export interface CatalogFilterBarParams {
  readonly state: AppStateSnapshot;
  readonly showCosts: boolean;
  readonly activeCat: Category | null;
  readonly catModels: readonly ItemModel[];
  readonly searchQuery: string;
  readonly categoryFilter: string;
  readonly manufacturerFilter: string;
  readonly standTypeFilter: string;
  readonly signalTypeFilter: string;
  readonly connectorTypeFilter: string;
  readonly trackingFilter: string;
  readonly containersOnly: boolean;
  readonly missingWeightOnly: boolean;
  readonly missingCostOnly: boolean;
  readonly specFacets: Readonly<Record<string, string>>;
  readonly onSearch: (val: string) => void;
  readonly onCategory: (val: string) => void;
  readonly onManufacturer: (val: string) => void;
  readonly onTracking: (val: string) => void;
  readonly onToggleContainers: () => void;
  readonly onToggleMissingWeight: () => void;
  readonly onToggleMissingCost: () => void;
  readonly onClearStandType: () => void;
  readonly onClearSignalType: () => void;
  readonly onClearConnectorType: () => void;
  readonly onSpecFacets: (facets: Record<string, string>) => void;
  readonly onReset: () => void;
}

/** Renders the Catalog search, taxonomy pickers, quick-filter pills, and spec facets. */
export function renderCatalogFilterBar(p: CatalogFilterBarParams): TemplateResult {
  const s = p.state;
  const taxonomyChips = [
    p.standTypeFilter && [
      'Stand',
      s.standTypes.find((x) => x.id === p.standTypeFilter)?.label ?? p.standTypeFilter,
      p.onClearStandType,
    ],
    p.signalTypeFilter && [
      'Signal',
      s.signalTypes.find((x) => x.id === p.signalTypeFilter)?.label ?? p.signalTypeFilter,
      p.onClearSignalType,
    ],
    p.connectorTypeFilter && [
      'Connector',
      s.connectorTypes.find((x) => x.id === p.connectorTypeFilter)?.label ?? p.connectorTypeFilter,
      p.onClearConnectorType,
    ],
  ].filter(Boolean) as Array<[string, string, () => void]>;

  const hasAnyFilter = Boolean(
    p.categoryFilter ||
    p.manufacturerFilter ||
    p.standTypeFilter ||
    p.signalTypeFilter ||
    p.connectorTypeFilter ||
    p.trackingFilter ||
    p.searchQuery ||
    p.containersOnly ||
    p.missingWeightOnly ||
    p.missingCostOnly,
  );

  return html`
    <div class="filters">
      <input
        class="input"
        type="search"
        aria-label="Search models, manufacturers, or tags"
        placeholder="Search model, manufacturer, part #, or tag…"
        .value=${p.searchQuery}
        @input=${(e: Event) => p.onSearch((e.target as HTMLInputElement).value)}
      />
      <sm-category-picker
        accessible-label="Filter by category"
        allow-empty
        empty-label="All categories"
        placeholder="All categories"
        .categories=${s.categories}
        .value=${p.categoryFilter}
        @sm-change=${(e: CustomEvent<{ value: string | null }>) => p.onCategory(e.detail.value ?? '')}
      ></sm-category-picker>
      <sm-manufacturer-picker
        accessible-label="Filter by manufacturer"
        allow-empty
        empty-label="All manufacturers"
        placeholder="All manufacturers"
        .manufacturers=${s.manufacturers}
        .value=${p.manufacturerFilter}
        @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
          p.onManufacturer(e.detail.value ?? '')}
      ></sm-manufacturer-picker>
      <select
        class="select"
        aria-label="Filter by tracking mode"
        .value=${p.trackingFilter}
        @change=${(e: Event) => p.onTracking((e.target as HTMLSelectElement).value)}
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
        aria-pressed=${String(p.containersOnly)}
        @click=${p.onToggleContainers}
      >
        Containers only
      </button>
      <button
        type="button"
        class="pill"
        aria-pressed=${String(p.missingWeightOnly)}
        @click=${p.onToggleMissingWeight}
      >
        Missing weight
      </button>
      ${
        p.showCosts
          ? html`
              <button
                type="button"
                class="pill"
                aria-pressed=${String(p.missingCostOnly)}
                @click=${p.onToggleMissingCost}
              >
                Missing cost
              </button>
            `
          : ''
      }
      ${taxonomyChips.map(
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
        hasAnyFilter
          ? html`
              <button type="button" class="btn btn-sm" @click=${p.onReset}>Reset filters</button>
            `
          : ''
      }
    </div>

    ${
      p.activeCat?.specSchemaKey
        ? html`
            <sm-spec-filter-bar
              class="sm-mb-md"
              schemaKey=${p.activeCat.specSchemaKey}
              .models=${p.catModels}
              .signalTypes=${s.signalTypes}
              .connectorTypes=${s.connectorTypes}
              .selectedFacets=${p.specFacets}
              @sm-facets-change=${(e: CustomEvent<{ facets: Record<string, string> }>) =>
                p.onSpecFacets(e.detail.facets)}
            ></sm-spec-filter-bar>
          `
        : ''
    }
  `;
}
