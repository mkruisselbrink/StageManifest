// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Non-blocking, auto-dismissing status toast notification (`<sm-toast>`).
 * Positioned top-right aligned with the header bar on desktop and bottom-center
 * on mobile, hidden in `@media print`, pauses auto-dismiss on hover/focus, and
 * uses `role="alert"` for errors (`role="status"` for info/success).
 */

import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const toastStyles = css`
  :host {
    position: fixed;
    top: 0.65rem;
    right: 1rem;
    z-index: 1000;
    pointer-events: none;
    max-width: min(440px, calc(100vw - 2rem));
  }
  @media (max-width: 720px) {
    :host {
      top: auto;
      right: auto;
      left: 50%;
      bottom: 1rem;
      transform: translateX(-50%);
    }
  }
  .toast {
    pointer-events: auto;
    padding: 0.65rem 0.95rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-border-strong);
    background: var(--sm-surface);
    color: var(--sm-text);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22);
    display: flex;
    align-items: center;
    gap: 0.75rem;
    font-size: 0.9rem;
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
  @media print {
    :host {
      display: none !important;
    }
  }
`;

/** Toast notification element (`<sm-toast>`). */
export class SmToast extends LitElement {
  public static override styles = [baseControlStyles, toastStyles];

  public static override properties = {
    message: { type: String },
    variant: { type: String },
    seq: { type: Number },
    durationMs: { type: Number, attribute: 'duration-ms' },
  };

  public message = '';
  public variant: 'info' | 'success' | 'error' = 'info';
  public seq = 0;
  public durationMs = 0;

  private dismissTimer: ReturnType<typeof setTimeout> | null = null;
  private paused = false;

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.clearTimer();
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('message') || changed.has('seq') || changed.has('variant')) {
      this.clearTimer();
      if (this.message) {
        this.announceMessage();
        this.scheduleDismiss();
      }
    }
  }

  private clearTimer(): void {
    if (this.dismissTimer !== null) {
      clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
  }

  private scheduleDismiss(): void {
    this.clearTimer();
    if (!this.message || this.paused) return;
    const ms = this.durationMs > 0 ? this.durationMs : this.variant === 'error' ? 8000 : 4500;
    this.dismissTimer = setTimeout(() => {
      this.dismiss();
    }, ms);
  }

  private announceMessage(): void {
    const doc = document as Document & {
      ariaNotify?: (text: string, opts?: { priority?: 'high' | 'normal' }) => void;
    };
    if (typeof doc.ariaNotify === 'function') {
      doc.ariaNotify(this.message, { priority: this.variant === 'error' ? 'high' : 'normal' });
    }
  }

  private dismiss(): void {
    this.clearTimer();
    this.message = '';
    this.dispatchEvent(new CustomEvent('sm-dismiss', { bubbles: true, composed: true }));
  }

  protected override render() {
    if (!this.message) return html``;
    const isError = this.variant === 'error';
    return html`
      <div role="region" aria-label="Notifications">
        <div
          class="toast ${this.variant}"
          role=${isError ? 'alert' : 'status'}
          aria-live=${isError ? 'assertive' : 'polite'}
          @mouseenter=${() => {
            this.paused = true;
            this.clearTimer();
          }}
          @mouseleave=${() => {
            this.paused = false;
            this.scheduleDismiss();
          }}
          @focusin=${() => {
            this.paused = true;
            this.clearTimer();
          }}
          @focusout=${() => {
            this.paused = false;
            this.scheduleDismiss();
          }}
        >
          <span>${this.message}</span>
          <button
            type="button"
            class="btn btn-sm"
            aria-label="Dismiss notification"
            @click=${() => this.dismiss()}
          >
            ✕
          </button>
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-toast')) {
  customElements.define('sm-toast', SmToast);
}
