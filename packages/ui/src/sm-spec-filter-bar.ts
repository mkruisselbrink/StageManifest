// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Category-aware faceted specification filter bar (`<sm-spec-filter-bar>`)
 * driven by `CATEGORY_SPEC_SCHEMAS` and `InterconnectSpec` for cables.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  formatStandTypeLabel,
  type ConnectorTypeRecord,
  type ItemModel,
  type SignalTypeRecord,
  type SpecSchemaKey,
} from '@stagemanifest/core';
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
    border-radius: var(--sm-radius);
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
    padding: 0.25rem 2.1rem 0.25rem 0.5rem;
    font-size: 0.8rem;
  }
`;

interface FacetGroup {
  readonly key: string;
  readonly label: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
}

const FACET_ENUM_LABELS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  role: {
    main: 'Main / FOH',
    sub: 'Subwoofer',
    monitor: 'Monitor / Wedge',
    fill: 'Fill / Delay',
  },
  wirelessType: {
    'mic-tx': 'Mic Transmitter',
    'mic-rx': 'Mic Receiver',
    'iem-tx': 'IEM Transmitter',
    'iem-rx': 'IEM Receiver',
    antenna: 'Antenna',
    distro: 'RF Distro',
    capsule: 'Mic Capsule',
    other: 'Other',
  },
};

/** Renders dynamic facet dropdowns for the active category's spec or interconnect fields. */
export class SmSpecFilterBar extends LitElement {
  public static override styles = [baseControlStyles, filterBarCss];

  public static override properties = {
    schemaKey: { type: String },
    models: { attribute: false },
    selectedFacets: { attribute: false },
    signalTypes: { attribute: false },
    connectorTypes: { attribute: false },
  };

  public schemaKey: SpecSchemaKey | '' = '';
  public models: readonly ItemModel[] = [];
  public selectedFacets: Readonly<Record<string, string>> = {};
  public signalTypes: readonly SignalTypeRecord[] = [];
  public connectorTypes: readonly ConnectorTypeRecord[] = [];

  private collectCableFacets(): FacetGroup[] {
    const sigById = new Map(this.signalTypes.map((s) => [s.id, s.label]));
    const connById = new Map(this.connectorTypes.map((c) => [c.id, c.label]));
    const sigs = new Set<string>();
    const conns = new Set<string>();
    const lengths = new Set<string>();

    for (const m of this.models) {
      const ic = m.specs.interconnect;
      if (!ic) continue;
      for (const s of ic.signalTypes) sigs.add(s);
      for (const c of [...ic.endA.connectors, ...ic.endB.connectors]) conns.add(c.connectorType);
      if (ic.lengthFt != null) lengths.add(String(ic.lengthFt));
    }

    const groups: FacetGroup[] = [];
    if (sigs.size > 0) {
      groups.push({
        key: 'interconnect.signalType',
        label: 'Signal',
        options: [...sigs]
          .map((v) => ({ value: v, label: sigById.get(v) ?? v }))
          .sort((a, b) => a.label.localeCompare(b.label)),
      });
    }
    if (conns.size > 0) {
      groups.push({
        key: 'interconnect.connector',
        label: 'Connector',
        options: [...conns]
          .map((v) => ({ value: v, label: connById.get(v) ?? v }))
          .sort((a, b) => a.label.localeCompare(b.label)),
      });
    }
    if (lengths.size > 0) {
      groups.push({
        key: 'interconnect.lengthFt',
        label: 'Length',
        options: [...lengths]
          .sort((a, b) => Number(a) - Number(b))
          .map((v) => ({ value: v, label: v === '0' ? '0 ft (adapter/box)' : `${v} ft` })),
      });
    }
    return groups;
  }

  private collectSchemaFacets(schemaKey: SpecSchemaKey): FacetGroup[] {
    if (schemaKey === 'cable') return this.collectCableFacets();
    const schema = CATEGORY_SPEC_SCHEMAS[schemaKey];
    const groups: FacetGroup[] = [];

    for (const field of schema.fields) {
      if (!field.facetable) continue;
      const set = new Set<string>();
      for (const m of this.models) {
        const val = (m.specs as unknown as Record<string, unknown>)[field.key];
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
      if (set.size === 0) continue;
      groups.push({
        key: String(field.key),
        label: field.label,
        options: [...set]
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
          .map((v) => ({
            value: v,
            label:
              field.valueType === 'boolean'
                ? v === 'true'
                  ? 'Yes'
                  : 'No'
                : String(field.key) === 'standType'
                  ? formatStandTypeLabel(v)
                  : (FACET_ENUM_LABELS[String(field.key)]?.[v] ?? v),
          })),
      });
    }
    return groups;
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
    const key = this.schemaKey as SpecSchemaKey;
    const schema = CATEGORY_SPEC_SCHEMAS[key];
    const groups = this.collectSchemaFacets(key);
    if (groups.length === 0) return html``;
    const activeCount = Object.keys(this.selectedFacets).length;

    return html`
      <div class="bar">
        <span
          style="font-size:0.75rem;font-weight:700;text-transform:uppercase;color:var(--sm-text-muted)"
        >
          ${schema.label} Filters
        </span>
        ${groups.map((grp) => {
          const cur = this.selectedFacets[grp.key] ?? '';
          return html`
            <div class="facet">
              <label for="facet-${grp.key}">${grp.label}</label>
              <select
                id="facet-${grp.key}"
                class="select"
                .value=${cur}
                @change=${(e: Event) =>
                  this.updateFacet(grp.key, (e.target as HTMLSelectElement).value)}
              >
                <option value="" ?selected=${cur === ''}>Any</option>
                ${grp.options.map(
                  (opt) =>
                    html`<option value=${opt.value} ?selected=${opt.value === cur}>
                      ${opt.label}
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
