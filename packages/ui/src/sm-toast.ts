// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Non-blocking, auto-dismissing status toast notification (`<sm-toast>`).
 * Positioned bottom-right on desktop and bottom-center on mobile, hidden in
 * `@media print`, pauses auto-dismiss on hover/focus, and uses `role="alert"`
 * for errors (`role="status"` for info/success).
 */

import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';
import { getTopOpenModal } from './sm-modal.js';

const toastStyles = css`
  .toast-popover {
    position: fixed;
    inset: auto;
    bottom: 1.25rem;
    right: 1.25rem;
    left: auto;
    transform: none;
    margin: 0;
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    overflow: visible;
    max-width: min(440px, calc(100vw - 2rem));
  }
  @media (max-width: 720px) {
    .toast-popover {
      top: auto;
      right: auto;
      left: 50%;
      bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
      transform: translateX(-50%);
    }
  }
  .toast {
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
    :host,
    .toast-popover {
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
    announcedMessage: { state: true },
  };

  public message = '';
  public variant: 'info' | 'success' | 'error' = 'info';
  public seq = 0;
  public durationMs = 0;

  private announcedMessage = '';
  private dismissTimer: ReturnType<typeof setTimeout> | null = null;
  private announceRaf: number | null = null;
  private modalDeferRaf: number | null = null;
  private paused = false;

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.clearTimer();
    this.clearAnnounceRaf();
    this.clearModalDeferRaf();
    this.paused = false;
  }

  private clearModalDeferRaf(): void {
    if (this.modalDeferRaf !== null) {
      cancelAnimationFrame(this.modalDeferRaf);
      this.modalDeferRaf = null;
    }
  }

  private supportsAriaNotify(): boolean {
    const doc = document as Document & {
      ariaNotify?: (text: string, opts?: { priority?: 'high' | 'normal' }) => void;
    };
    return typeof doc.ariaNotify === 'function';
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('message') || changed.has('seq') || changed.has('variant')) {
      this.clearTimer();
      this.clearAnnounceRaf();
      this.clearModalDeferRaf();
      if (!this.message) {
        this.announcedMessage = '';
        this.paused = false;
        this.syncTopLayer(false);
        return;
      }
      const openModal = getTopOpenModal();
      if (openModal) {
        // Defer one frame so modals closing in the same action still show the outer toast,
        // while modals that remain open display a non-inert inline toast inside <dialog>.
        const pendingMsg = this.message;
        const pendingVariant = this.variant;
        const pendingSeq = this.seq;
        this.syncTopLayer(false);
        this.modalDeferRaf = requestAnimationFrame(() => {
          this.modalDeferRaf = null;
          if (this.message !== pendingMsg || this.seq !== pendingSeq) return;
          const activeModal = getTopOpenModal();
          if (activeModal) {
            activeModal.showInlineToast(pendingMsg, pendingVariant);
            this.dismiss();
          } else {
            this.syncTopLayer(true);
            this.announceMessage();
            this.scheduleDismiss();
          }
        });
        return;
      }
      this.syncTopLayer(true);
      this.announceMessage();
      this.scheduleDismiss();
    }
  }

  private clearAnnounceRaf(): void {
    if (this.announceRaf !== null) {
      cancelAnimationFrame(this.announceRaf);
      this.announceRaf = null;
    }
  }

  private syncTopLayer(show: boolean): void {
    const pop = this.renderRoot.querySelector<HTMLElement>('.toast-popover');
    if (!pop) return;
    if (show && this.message) {
      if (typeof pop.showPopover === 'function') {
        try {
          if (pop.matches(':popover-open')) pop.hidePopover();
          pop.showPopover();
        } catch {
          // Fallback to fixed positioning
        }
      }
    } else if (typeof pop.hidePopover === 'function') {
      try {
        if (pop.matches(':popover-open')) pop.hidePopover();
      } catch {
        // ignore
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
      this.announcedMessage = this.message;
      doc.ariaNotify(this.message, { priority: this.variant === 'error' ? 'high' : 'normal' });
      return;
    }
    // Fallback for browsers without document.ariaNotify: populate the top-layer live region
    // on the next frame after showPopover() promotes it above any open <dialog>.
    const nextMsg = this.message;
    this.announcedMessage = '';
    this.announceRaf = requestAnimationFrame(() => {
      this.announceRaf = null;
      if (this.message === nextMsg) {
        this.announcedMessage = nextMsg;
      }
    });
  }

  private dismiss(): void {
    this.clearTimer();
    this.clearAnnounceRaf();
    this.clearModalDeferRaf();
    this.paused = false;
    this.message = '';
    this.announcedMessage = '';
    this.syncTopLayer(false);
    this.dispatchEvent(new CustomEvent('sm-dismiss', { bubbles: true, composed: true }));
  }

  protected override render() {
    const isError = this.variant === 'error';
    const useDomLive = !this.supportsAriaNotify();
    const visibleText = useDomLive ? this.announcedMessage : this.message;
    return html`
      <div class="toast-popover" popover="manual" role="region" aria-label="Notifications">
        ${
          this.message
            ? html`
                <div
                  class="toast ${this.variant}"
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
                  ${
                    useDomLive
                      ? html`<span
                          role=${isError ? 'alert' : 'status'}
                          aria-live=${isError ? 'assertive' : 'polite'}
                          aria-atomic="true"
                          >${visibleText}</span
                        >`
                      : html`<span>${visibleText}</span>`
                  }
                  <button
                    type="button"
                    class="btn btn-sm"
                    aria-label="Dismiss notification"
                    @click=${() => this.dismiss()}
                  >
                    ✕
                  </button>
                </div>
              `
            : ''
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-toast')) {
  customElements.define('sm-toast', SmToast);
}
