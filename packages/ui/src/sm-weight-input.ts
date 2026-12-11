// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Exact integer-gram weight input (`<sm-weight-input>`) supporting `lb`, `oz`,
 * `kg`, and `g` entry with `tabular-nums`, `unit-system` sync, and live `@input` commits.
 */

import {
  gramsToKg,
  gramsToLb,
  parseWeightToGrams,
  type UnitSystem,
  type WeightInputUnit,
} from '@stagemanifest/core';
import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const GRAMS_PER_OZ = 28.349523125;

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
    unitSystem: { type: String, attribute: 'unit-system' },
    disabled: { type: Boolean },
    draftText: { state: true },
  };

  public label = 'Weight';
  public placeholder = '0.00';
  public weightGrams: number | null = null;
  public unit: WeightInputUnit = 'lb';
  public unitSystem: UnitSystem | '' = '';
  public disabled = false;

  private draftText: string | null = null;
  private unitManuallyChosen = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('unitSystem') && this.unitSystem && !this.unitManuallyChosen) {
      this.unit = this.unitSystem === 'metric' ? 'kg' : 'lb';
    }
    if (changed.has('weightGrams') && this.draftText === null) {
      // External prop update; display recomputed from weightGrams
    }
  }

  private formatDisplay(): string {
    if (this.draftText !== null) return this.draftText;
    if (this.weightGrams === null || !Number.isFinite(this.weightGrams)) return '';
    if (this.unit === 'g') return String(this.weightGrams);
    if (this.unit === 'oz') return (this.weightGrams / GRAMS_PER_OZ).toFixed(2);
    if (this.unit === 'kg') return gramsToKg(this.weightGrams).toFixed(2);
    return gramsToLb(this.weightGrams).toFixed(2);
  }

  private commitRaw(raw: string): void {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (this.weightGrams !== null) {
        this.weightGrams = null;
        this.dispatchEvent(
          new CustomEvent('sm-change', {
            detail: { weightGrams: null },
            bubbles: true,
            composed: true,
          }),
        );
      }
      return;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0) return;
    const grams = parseWeightToGrams(num, this.unit);
    if (grams !== this.weightGrams) {
      this.weightGrams = grams;
      this.dispatchEvent(
        new CustomEvent('sm-change', {
          detail: { weightGrams: grams },
          bubbles: true,
          composed: true,
        }),
      );
    }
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
            @input=${(e: Event) => {
              const raw = (e.target as HTMLInputElement).value;
              this.draftText = raw;
              this.commitRaw(raw);
            }}
            @blur=${() => {
              this.draftText = null;
            }}
          />
          <select
            class="select"
            aria-label="Weight unit"
            .value=${this.unit}
            ?disabled=${this.disabled}
            @change=${(e: Event) => {
              this.unit = (e.target as HTMLSelectElement).value as WeightInputUnit;
              this.unitManuallyChosen = true;
              this.draftText = null;
            }}
          >
            <option value="lb" ?selected=${this.unit === 'lb'}>lb</option>
            <option value="oz" ?selected=${this.unit === 'oz'}>oz</option>
            <option value="kg" ?selected=${this.unit === 'kg'}>kg</option>
            <option value="g" ?selected=${this.unit === 'g'}>g</option>
          </select>
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-weight-input')) {
  customElements.define('sm-weight-input', SmWeightInput);
}
