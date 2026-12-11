// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Category-aware faceted specification filter bar (`<sm-spec-filter-bar>`)
 * driven by `CATEGORY_SPEC_SCHEMAS`.
 */

import { CATEGORY_SPEC_SCHEMAS, type ItemModel, type SpecSchemaKey } from '@stagemanifest/core';
import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const filterBarCss = css`
  :host {
    display: block;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    padding: 0.55rem 0.75rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-md);
    background: var(--sm-surface-raised);
  }
  .facet {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.8rem;
  }
  .facet label {
    color: var(--sm-text-muted);
    font-weight: 600;
    white-space: nowrap;
  }
  .facet select {
    min-width: 115px;
    padding: 0.25rem 0.45rem;
    font-size: 0.8rem;
  }
`;

/** Renders dynamic facet dropdowns for the active category's `facetable` spec fields (`<sm-spec-filter-bar>`). */
export class SmSpecFilterBar extends LitElement {
  public static override styles = [baseControlStyles, filterBarCss];

  public static override properties = {
    schemaKey: { type: String },
    models: { attribute: false },
    selectedFacets: { attribute: false },
  };

  public schemaKey: SpecSchemaKey | '' = '';
  public models: readonly ItemModel[] = [];
  public selectedFacets: Readonly<Record<string, string>> = {};

  private collectValues(key: string): string[] {
    const set = new Set<string>();
    for (const m of this.models) {
      const val = (m.specs as unknown as Record<string, unknown>)[key];
      if (val === undefined || val === null || val === '') continue;
      if (Array.isArray(val)) {
        for (const v of val) {
          if (String(v).trim()) set.add(String(v).trim());
        }
      } else if (typeof val === 'boolean') {
        set.add(val ? 'true' : 'false');
      } else {
        set.add(String(val));
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }

  private updateFacet(key: string, value: string): void {
    const next: Record<string, string> = { ...this.selectedFacets };
    if (!value) {
      delete next[key];
    } else {
      next[key] = value;
    }
    this.dispatchEvent(
      new CustomEvent('sm-facets-change', {
        detail: { facets: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected override render() {
    if (!this.schemaKey || !(this.schemaKey in CATEGORY_SPEC_SCHEMAS)) return html``;
    const schema = CATEGORY_SPEC_SCHEMAS[this.schemaKey as SpecSchemaKey];
    const facetFields = schema.fields
      .filter((f) => f.facetable)
      .map((f) => ({ field: f, values: this.collectValues(String(f.key)) }))
      .filter((x) => x.values.length > 0);

    if (facetFields.length === 0) return html``;
    const activeCount = Object.keys(this.selectedFacets).length;

    return html`
      <div class="bar">
        <span
          style="font-size:0.75rem;font-weight:700;text-transform:uppercase;color:var(--sm-text-muted)"
        >
          ${schema.label} Filters
        </span>
        ${facetFields.map(({ field, values }) => {
          const cur = this.selectedFacets[String(field.key)] ?? '';
          return html`
            <div class="facet">
              <label for="facet-${field.key}">${field.label}</label>
              <select
                id="facet-${field.key}"
                class="select"
                .value=${cur}
                @change=${(e: Event) =>
                  this.updateFacet(String(field.key), (e.target as HTMLSelectElement).value)}
              >
                <option value="" ?selected=${cur === ''}>Any</option>
                ${values.map(
                  (v) =>
                    html`<option value=${v} ?selected=${v === cur}>
                      ${field.valueType === 'boolean' ? (v === 'true' ? 'Yes' : 'No') : v}
                    </option>`,
                )}
              </select>
            </div>
          `;
        })}
        ${
          activeCount > 0
            ? html`<button
                type="button"
                class="btn btn-sm"
                @click=${() =>
                  this.dispatchEvent(
                    new CustomEvent('sm-facets-change', {
                      detail: { facets: {} },
                      bubbles: true,
                      composed: true,
                    }),
                  )}
              >
                Clear (${activeCount})
              </button>`
            : ''
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-spec-filter-bar')) {
  customElements.define('sm-spec-filter-bar', SmSpecFilterBar);
}
