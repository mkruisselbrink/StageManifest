// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Non-blocking status toast notification banner (`<sm-toast>`). */

import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const toastStyles = css`
  .toast {
    position: fixed;
    right: 1rem;
    bottom: 1rem;
    z-index: 1000;
    padding: 0.7rem 1rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-border-strong);
    background: var(--sm-surface);
    color: var(--sm-text);
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.25);
    display: flex;
    align-items: center;
    gap: 0.75rem;
    max-width: min(420px, calc(100vw - 2rem));
  }
  .toast.error {
    border-color: var(--sm-danger);
    background: var(--sm-danger-bg);
    color: var(--sm-danger);
  }
  .toast.success {
    border-color: var(--sm-success);
    background: var(--sm-success-bg);
    color: var(--sm-success);
  }
`;

/** Toast notification element (`<sm-toast>`). */
export class SmToast extends LitElement {
  public static override styles = [baseControlStyles, toastStyles];

  public static override properties = {
    message: { type: String },
    variant: { type: String },
  };

  public message = '';
  public variant: 'info' | 'success' | 'error' = 'info';

  protected override render() {
    if (!this.message) return html``;
    return html`
      <div class="toast ${this.variant}" role="status" aria-live="polite">
        <span>${this.message}</span>
        <button
          type="button"
          class="btn btn-sm"
          aria-label="Dismiss notification"
          @click=${() => {
            this.message = '';
            this.dispatchEvent(new CustomEvent('sm-dismiss', { bubbles: true, composed: true }));
          }}
        >
          ✕
        </button>
      </div>
    `;
  }
}

if (!customElements.get('sm-toast')) {
  customElements.define('sm-toast', SmToast);
}
