// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Exact integer-cent currency input (`<sm-money-input>`) converting user decimal
 * entry into integer cents without floating-point drift, committing live on `@input`.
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
    draftText: { state: true },
  };

  public label = 'Amount';
  public valueCents: number | null = null;
  public currency = 'USD';
  public disabled = false;

  private draftText: string | null = null;

  private formatDisplay(): string {
    if (this.draftText !== null) return this.draftText;
    if (this.valueCents === null || !Number.isFinite(this.valueCents)) return '';
    return (this.valueCents / 100).toFixed(2);
  }

  private commitRaw(raw: string): void {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (this.valueCents !== null) {
        this.valueCents = null;
        this.dispatchEvent(
          new CustomEvent('sm-change', {
            detail: { valueCents: null },
            bubbles: true,
            composed: true,
          }),
        );
      }
      return;
    }
    try {
      const cents = parseDecimalToCents(trimmed);
      if (cents !== this.valueCents) {
        this.valueCents = cents;
        this.dispatchEvent(
          new CustomEvent('sm-change', {
            detail: { valueCents: cents },
            bubbles: true,
            composed: true,
          }),
        );
      }
    } catch {
      // Wait for complete decimal input while typing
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
          @input=${(e: Event) => {
            const raw = (e.target as HTMLInputElement).value;
            this.draftText = raw;
            this.commitRaw(raw);
          }}
          @blur=${() => {
            this.draftText = null;
          }}
        />
      </div>
    `;
  }
}

if (!customElements.get('sm-money-input')) {
  customElements.define('sm-money-input', SmMoneyInput);
}
