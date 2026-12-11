// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Exact integer-gram weight input (`<sm-weight-input>`) supporting `lb`, `kg`,
 * and `g` entry with `tabular-nums`.
 */

import {
  gramsToKg,
  gramsToLb,
  parseWeightToGrams,
  type WeightInputUnit,
} from '@stagemanifest/core';
import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const rowCss = css`
  .row {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.45rem;
  }
`;

/** Weight input emitting `sm-change` with `{ weightGrams: number | null }`. */
export class SmWeightInput extends LitElement {
  public static override styles = [baseControlStyles, rowCss];

  public static override properties = {
    label: { type: String },
    placeholder: { type: String },
    weightGrams: { type: Number, attribute: 'weight-grams' },
    unit: { type: String },
    disabled: { type: Boolean },
  };

  public label = 'Weight';
  public placeholder = '0.00';
  public weightGrams: number | null = null;
  public unit: WeightInputUnit = 'lb';
  public disabled = false;

  private formatDisplay(): string {
    if (this.weightGrams === null || !Number.isFinite(this.weightGrams)) return '';
    if (this.unit === 'g') return String(this.weightGrams);
    if (this.unit === 'kg') return gramsToKg(this.weightGrams).toFixed(2);
    return gramsToLb(this.weightGrams).toFixed(2);
  }

  private handleValueChange(e: Event): void {
    const raw = (e.target as HTMLInputElement).value.trim();
    if (!raw) {
      this.weightGrams = null;
      this.dispatchEvent(
        new CustomEvent('sm-change', {
          detail: { weightGrams: null },
          bubbles: true,
          composed: true,
        }),
      );
      return;
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) return;
    const grams = parseWeightToGrams(num, this.unit);
    this.weightGrams = grams;
    this.dispatchEvent(
      new CustomEvent('sm-change', {
        detail: { weightGrams: grams },
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected override render() {
    return html`
      <div class="field">
        <label for="weight-val">${this.label}</label>
        <div class="row">
          <input
            id="weight-val"
            class="input tabular"
            type="text"
            inputmode="decimal"
            placeholder=${this.placeholder}
            .value=${this.formatDisplay()}
            ?disabled=${this.disabled}
            @change=${this.handleValueChange}
          />
          <select
            class="select"
            aria-label="Weight unit"
            .value=${this.unit}
            ?disabled=${this.disabled}
            @change=${(e: Event) => {
              this.unit = (e.target as HTMLSelectElement).value as WeightInputUnit;
            }}
          >
            <option value="lb">lb</option>
            <option value="kg">kg</option>
            <option value="g">g</option>
          </select>
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-weight-input')) {
  customElements.define('sm-weight-input', SmWeightInput);
}
