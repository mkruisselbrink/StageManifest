// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared filterable combobox base class (`SmComboboxBase`) and first-class domain
 * sibling pickers (`<sm-model-picker>`, `<sm-unit-picker>`, `<sm-location-picker>`).
 */

import type { AssetUnit, ItemModel, Location } from '@stagemanifest/core';
import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

/** Option item displayed by `SmComboboxBase` subclasses. */
export interface ComboboxOption {
  readonly id: string;
  readonly label: string;
  readonly sublabel?: string;
}

const comboboxCss = css`
  .combo-wrap {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .combo-filter {
    font-size: 0.85rem;
  }
`;

/** Reusable searchable selector base class extended by domain pickers. */
export abstract class SmComboboxBase extends LitElement {
  public static override styles = [baseControlStyles, comboboxCss];

  public static override properties = {
    label: { type: String },
    value: { type: String },
    placeholder: { type: String },
    allowEmpty: { type: Boolean, attribute: 'allow-empty' },
    emptyLabel: { type: String, attribute: 'empty-label' },
    disabled: { type: Boolean },
    filterText: { state: true },
  };

  public label = '';
  public value = '';
  public placeholder = 'Filter…';
  public allowEmpty = true;
  public emptyLabel = '— Select —';
  public disabled = false;
  protected filterText = '';

  protected abstract getOptions(): readonly ComboboxOption[];

  private handleSelect(e: Event): void {
    const next = (e.target as HTMLSelectElement).value;
    this.value = next;
    this.dispatchEvent(
      new CustomEvent('sm-change', {
        detail: { value: next || null },
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected override render() {
    const q = this.filterText.trim().toLowerCase();
    const all = this.getOptions();
    const filtered = q
      ? all.filter(
          (o) =>
            o.label.toLowerCase().includes(q) ||
            (o.sublabel?.toLowerCase().includes(q) ?? false) ||
            o.id === this.value,
        )
      : all;

    return html`
      <div class="field combo-wrap">
        ${this.label ? html`<label for="combo-select">${this.label}</label>` : ''}
        ${
          all.length > 8
            ? html`<input
                class="input combo-filter"
                type="search"
                placeholder=${this.placeholder}
                .value=${this.filterText}
                ?disabled=${this.disabled}
                @input=${(e: Event) => {
                  this.filterText = (e.target as HTMLInputElement).value;
                }}
              />`
            : ''
        }
        <select
          id="combo-select"
          class="select"
          .value=${this.value}
          ?disabled=${this.disabled}
          @change=${this.handleSelect}
        >
          ${this.allowEmpty ? html`<option value="">${this.emptyLabel}</option>` : ''}
          ${filtered.map(
            (o) => html`
              <option value=${o.id} ?selected=${o.id === this.value}>
                ${o.sublabel ? `${o.label} (${o.sublabel})` : o.label}
              </option>
            `,
          )}
        </select>
      </div>
    `;
  }
}

/** First-class searchable ItemModel picker (`<sm-model-picker>`). */
export class SmModelPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    models: { attribute: false },
  };

  public models: readonly ItemModel[] = [];

  protected override getOptions(): readonly ComboboxOption[] {
    return this.models.map((m) => ({
      id: m.id,
      label: m.name,
      sublabel: m.modelNumber ?? m.trackingMode,
    }));
  }
}

/** First-class searchable AssetUnit picker (`<sm-unit-picker>`). */
export class SmUnitPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    units: { attribute: false },
    modelNamesById: { attribute: false },
  };

  public units: readonly AssetUnit[] = [];
  public modelNamesById: ReadonlyMap<string, string> = new Map();

  protected override getOptions(): readonly ComboboxOption[] {
    return this.units.map((u) => ({
      id: u.id,
      label: `${u.assetTag}${u.name ? ` — ${u.name}` : ''}`,
      sublabel: this.modelNamesById.get(u.modelId) ?? u.status,
    }));
  }
}

/** First-class searchable Location picker (`<sm-location-picker>`). */
export class SmLocationPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    locations: { attribute: false },
  };

  public locations: readonly Location[] = [];

  protected override getOptions(): readonly ComboboxOption[] {
    return this.locations.map((l) => ({
      id: l.id,
      label: l.name,
    }));
  }
}

if (!customElements.get('sm-model-picker')) {
  customElements.define('sm-model-picker', SmModelPicker);
}
if (!customElements.get('sm-unit-picker')) {
  customElements.define('sm-unit-picker', SmUnitPicker);
}
if (!customElements.get('sm-location-picker')) {
  customElements.define('sm-location-picker', SmLocationPicker);
}
