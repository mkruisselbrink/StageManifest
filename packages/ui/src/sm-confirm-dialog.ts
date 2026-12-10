// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Reusable confirmation dialog (`<sm-confirm-dialog>`) built on `<sm-modal>`. */

import { html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

/** Modal confirmation dialog emitting `sm-confirm` or `sm-cancel`. */
export class SmConfirmDialog extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    open: { type: Boolean },
    heading: { type: String },
    message: { type: String },
    confirmLabel: { type: String, attribute: 'confirm-label' },
    danger: { type: Boolean },
  };

  public open = false;
  public heading = 'Confirm Action';
  public message = 'Are you sure?';
  public confirmLabel = 'Confirm';
  public danger = false;

  private close(confirmed: boolean): void {
    this.open = false;
    this.dispatchEvent(
      new CustomEvent(confirmed ? 'sm-confirm' : 'sm-cancel', {
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected override render() {
    return html`
      <sm-modal heading=${this.heading} ?open=${this.open} @sm-close=${() => this.close(false)}>
        <p style="margin:0;line-height:1.5">${this.message}</p>
        <div slot="footer">
          <button type="button" class="btn" autofocus @click=${() => this.close(false)}>
            Cancel
          </button>
          <button
            type="button"
            class="btn ${this.danger ? 'btn-danger' : 'btn-primary'}"
            @click=${() => this.close(true)}
          >
            ${this.confirmLabel}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-confirm-dialog')) {
  customElements.define('sm-confirm-dialog', SmConfirmDialog);
}
