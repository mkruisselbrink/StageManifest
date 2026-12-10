// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Exact integer-cent currency input (`<sm-money-input>`) converting user decimal
 * entry into integer cents without floating-point drift.
 */

import { parseDecimalToCents } from '@stagemanifest/core';
import { html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

/** Currency input emitting `sm-change` with `{ valueCents: number | null }`. */
export class SmMoneyInput extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    label: { type: String },
    valueCents: { type: Number, attribute: 'value-cents' },
    currency: { type: String },
    disabled: { type: Boolean },
  };

  public label = 'Amount';
  public valueCents: number | null = null;
  public currency = 'USD';
  public disabled = false;

  private formatDisplay(): string {
    if (this.valueCents === null || !Number.isFinite(this.valueCents)) return '';
    return (this.valueCents / 100).toFixed(2);
  }

  private handleChange(e: Event): void {
    const raw = (e.target as HTMLInputElement).value.trim();
    if (!raw) {
      this.valueCents = null;
      this.dispatchEvent(
        new CustomEvent('sm-change', {
          detail: { valueCents: null },
          bubbles: true,
          composed: true,
        }),
      );
      return;
    }
    try {
      const cents = parseDecimalToCents(raw);
      this.valueCents = cents;
      this.dispatchEvent(
        new CustomEvent('sm-change', {
          detail: { valueCents: cents },
          bubbles: true,
          composed: true,
        }),
      );
    } catch {
      // Leave previous valid value on invalid decimal string
    }
  }

  protected override render() {
    return html`
      <div class="field">
        <label for="money-input">${this.label} (${this.currency})</label>
        <input
          id="money-input"
          class="input tabular"
          type="text"
          inputmode="decimal"
          placeholder="0.00"
          .value=${this.formatDisplay()}
          ?disabled=${this.disabled}
          @change=${this.handleChange}
        />
      </div>
    `;
  }
}

if (!customElements.get('sm-money-input')) {
  customElements.define('sm-money-input', SmMoneyInput);
}
