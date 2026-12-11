// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Keyboard-wedge HID barcode scanner and manual asset tag input (`<sm-tag-scanner-input>`)
 * powered by `@stagemanifest/core`'s `parseScannedCode`.
 */

import { parseScannedCode } from '@stagemanifest/core';
import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const scannerCss = css`
  .scan-form {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .scan-form input {
    flex: 1 1 auto;
    min-width: 0;
  }
  .scan-form button {
    white-space: nowrap;
    flex-shrink: 0;
  }
`;

/** Asset tag & barcode scanner input emitting `sm-scan` with `ParsedScannedCode`. */
export class SmTagScannerInput extends LitElement {
  public static override styles = [baseControlStyles, scannerCss];

  public static override properties = {
    placeholder: { type: String },
    buttonLabel: { type: String, attribute: 'button-label' },
    disabled: { type: Boolean },
  };

  public placeholder = 'Scan barcode or type asset tag (e.g. 00042) and press Enter…';
  public buttonLabel = 'Scan';
  public disabled = false;

  private rawValue = '';

  private handleSubmit(e: Event): void {
    e.preventDefault();
    const trimmed = this.rawValue.trim();
    if (!trimmed) return;
    const parsed = parseScannedCode(trimmed);
    this.rawValue = '';
    const input = this.renderRoot.querySelector('input');
    if (input) input.value = '';
    this.dispatchEvent(
      new CustomEvent('sm-scan', {
        detail: parsed,
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected override render() {
    return html`
      <form class="scan-form" @submit=${this.handleSubmit}>
        <input
          class="input mono"
          type="search"
          aria-label="Scan barcode or enter asset tag"
          placeholder=${this.placeholder}
          ?disabled=${this.disabled}
          @input=${(e: Event) => {
            this.rawValue = (e.target as HTMLInputElement).value;
          }}
        />
        <button type="submit" class="btn btn-primary" ?disabled=${this.disabled}>
          ${this.buttonLabel}
        </button>
      </form>
    `;
  }
}

if (!customElements.get('sm-tag-scanner-input')) {
  customElements.define('sm-tag-scanner-input', SmTagScannerInput);
}
