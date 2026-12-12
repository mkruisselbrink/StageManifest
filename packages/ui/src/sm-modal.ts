// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Accessible native `<dialog>` modal wrapper (`<sm-modal>`) using `showModal()`,
 * `closedby="any"` with pointer-rect light-dismiss fallback, and scroll containment.
 */

import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

/** Stack of currently open modal instances so toasts can render inside the active `<dialog>`. */
const openModalStack: SmModal[] = [];

/** Returns the topmost currently open `<sm-modal>` instance, if any. */
export function getTopOpenModal(): SmModal | null {
  for (let i = openModalStack.length - 1; i >= 0; i--) {
    const m = openModalStack[i];
    if (m?.isConnected && m.open) return m;
  }
  return null;
}

const modalStyles = css`
  dialog {
    padding: 0;
    border: 1px solid var(--sm-border-strong);
    border-radius: var(--sm-radius-lg);
    background: var(--sm-surface);
    color: var(--sm-text);
    max-width: min(var(--sm-modal-max-width, 640px), calc(100vw - 2rem));
    width: 100%;
    max-height: calc(100dvh - 2rem);
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
  }
  dialog:modal {
    overscroll-behavior: contain;
  }
  dialog::backdrop {
    background: rgba(9, 12, 20, 0.58);
    backdrop-filter: blur(2px);
    overflow: hidden;
    overscroll-behavior: contain;
  }
  .modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.9rem 1.1rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .modal-title {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 600;
  }
  .modal-toast-region {
    padding: 0 1.1rem;
  }
  .modal-toast {
    margin-top: 0.75rem;
    padding: 0.55rem 0.85rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-border-strong);
    background: var(--sm-surface-raised);
    color: var(--sm-text);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: 0.88rem;
  }
  .modal-toast.error {
    border-color: var(--sm-danger);
    background: var(--sm-danger-bg);
    color: var(--sm-danger);
  }
  .modal-toast.success {
    border-color: var(--sm-success);
    background: var(--sm-success-bg);
    color: var(--sm-success);
  }
  .modal-body {
    padding: 1.1rem;
    overflow-y: auto;
    flex: 1 1 auto;
  }
  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.6rem;
    padding: 0.8rem 1.1rem;
    border-top: 1px solid var(--sm-border);
    background: var(--sm-surface-raised);
  }
  ::slotted([slot='footer']) {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
`;

/** Native `<dialog>` modal container component (`<sm-modal>`). */
export class SmModal extends LitElement {
  public static override styles = [baseControlStyles, modalStyles];

  public static override properties = {
    open: { type: Boolean, reflect: true },
    heading: { type: String },
    lightDismiss: { type: Boolean, attribute: 'light-dismiss' },
    inlineToastMsg: { state: true },
    inlineToastVariant: { state: true },
    inlineAnnouncedMsg: { state: true },
  };

  public open = false;
  public heading = '';
  public lightDismiss = true;

  private pressedOutside = false;
  private inlineToastMsg = '';
  private inlineToastVariant: 'info' | 'success' | 'error' = 'info';
  private inlineAnnouncedMsg = '';
  private inlineTimer: ReturnType<typeof setTimeout> | null = null;
  private inlineAnnounceRaf: number | null = null;
  private inlinePaused = false;

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeFromOpenStack();
    this.clearInlineToast();
  }

  private pushToOpenStack(): void {
    this.removeFromOpenStack();
    openModalStack.push(this);
  }

  private removeFromOpenStack(): void {
    const idx = openModalStack.indexOf(this);
    if (idx !== -1) openModalStack.splice(idx, 1);
  }

  private supportsAriaNotify(): boolean {
    const doc = document as Document & {
      ariaNotify?: (text: string, opts?: { priority?: 'high' | 'normal' }) => void;
    };
    return typeof doc.ariaNotify === 'function';
  }

  /** Displays a non-inert notification inside this modal's `<dialog>` flat tree. */
  public showInlineToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.clearInlineTimers();
    this.inlineToastMsg = message;
    this.inlineToastVariant = variant;
    if (!message) {
      this.inlineAnnouncedMsg = '';
      return;
    }
    const doc = document as Document & {
      ariaNotify?: (text: string, opts?: { priority?: 'high' | 'normal' }) => void;
    };
    if (typeof doc.ariaNotify === 'function') {
      this.inlineAnnouncedMsg = message;
      doc.ariaNotify(message, { priority: variant === 'error' ? 'high' : 'normal' });
    } else {
      this.inlineAnnouncedMsg = '';
      this.inlineAnnounceRaf = requestAnimationFrame(() => {
        this.inlineAnnounceRaf = null;
        if (this.inlineToastMsg === message) {
          this.inlineAnnouncedMsg = message;
        }
      });
    }
    this.scheduleInlineDismiss();
  }

  private clearInlineTimers(): void {
    if (this.inlineTimer !== null) {
      clearTimeout(this.inlineTimer);
      this.inlineTimer = null;
    }
    if (this.inlineAnnounceRaf !== null) {
      cancelAnimationFrame(this.inlineAnnounceRaf);
      this.inlineAnnounceRaf = null;
    }
  }

  private clearInlineToast(): void {
    this.clearInlineTimers();
    this.inlineToastMsg = '';
    this.inlineAnnouncedMsg = '';
    this.inlinePaused = false;
  }

  private scheduleInlineDismiss(): void {
    if (this.inlineTimer !== null) {
      clearTimeout(this.inlineTimer);
      this.inlineTimer = null;
    }
    if (!this.inlineToastMsg || this.inlinePaused) return;
    const ms = this.inlineToastVariant === 'error' ? 8000 : 4500;
    this.inlineTimer = setTimeout(() => {
      this.clearInlineToast();
    }, ms);
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (!changed.has('open')) return;
    const dialog = this.renderRoot.querySelector('dialog');
    if (!dialog) return;
    if (this.open && !dialog.open) {
      this.clearInlineToast();
      dialog.showModal();
      this.pushToOpenStack();
      this.dispatchEvent(new CustomEvent('sm-modal-open', { bubbles: true, composed: true }));
    } else if (!this.open && dialog.open) {
      this.removeFromOpenStack();
      this.clearInlineToast();
      dialog.close();
    }
  }

  private handleClose(): void {
    this.removeFromOpenStack();
    this.clearInlineToast();
    if (this.open) {
      this.open = false;
      this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
    }
  }

  private isOutsideDialog(e: PointerEvent, dialog: HTMLDialogElement): boolean {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.lightDismiss || 'closedBy' in HTMLDialogElement.prototype) return;
    const dialog = e.currentTarget as HTMLDialogElement;
    if (e.target !== dialog) {
      this.pressedOutside = false;
      return;
    }
    this.pressedOutside = this.isOutsideDialog(e, dialog);
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.lightDismiss || 'closedBy' in HTMLDialogElement.prototype) return;
    const dialog = e.currentTarget as HTMLDialogElement;
    if (e.target === dialog && this.pressedOutside && this.isOutsideDialog(e, dialog)) {
      dialog.close();
    }
    this.pressedOutside = false;
  }

  protected override render() {
    const isErr = this.inlineToastVariant === 'error';
    const useDomLive = !this.supportsAriaNotify();
    const visibleToastText = useDomLive ? this.inlineAnnouncedMsg : this.inlineToastMsg;
    return html`
      <dialog
        aria-labelledby="sm-modal-heading"
        closedby=${this.lightDismiss ? 'any' : 'closerequest'}
        @close=${this.handleClose}
        @pointerdown=${this.handlePointerDown}
        @pointerup=${this.handlePointerUp}
      >
        <div class="modal-header">
          <h2 id="sm-modal-heading" class="modal-title">${this.heading}</h2>
          <button
            type="button"
            class="btn btn-sm"
            aria-label="Close dialog"
            @click=${() => this.renderRoot.querySelector('dialog')?.close()}
          >
            ✕
          </button>
        </div>
        ${
          this.inlineToastMsg
            ? html`
                <div class="modal-toast-region" role="region" aria-label="Notifications">
                  <div
                    class="modal-toast ${this.inlineToastVariant}"
                    @mouseenter=${() => {
                      this.inlinePaused = true;
                      if (this.inlineTimer !== null) {
                        clearTimeout(this.inlineTimer);
                        this.inlineTimer = null;
                      }
                    }}
                    @mouseleave=${() => {
                      this.inlinePaused = false;
                      this.scheduleInlineDismiss();
                    }}
                    @focusin=${() => {
                      this.inlinePaused = true;
                      if (this.inlineTimer !== null) {
                        clearTimeout(this.inlineTimer);
                        this.inlineTimer = null;
                      }
                    }}
                    @focusout=${() => {
                      this.inlinePaused = false;
                      this.scheduleInlineDismiss();
                    }}
                  >
                    ${
                      useDomLive
                        ? html`<span
                            role=${isErr ? 'alert' : 'status'}
                            aria-live=${isErr ? 'assertive' : 'polite'}
                            aria-atomic="true"
                            >${visibleToastText}</span
                          >`
                        : html`<span>${visibleToastText}</span>`
                    }
                    <button
                      type="button"
                      class="btn btn-sm"
                      aria-label="Dismiss notification"
                      @click=${() => this.clearInlineToast()}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              `
            : ''
        }
        <div class="modal-body">
          <slot></slot>
        </div>
        <div class="modal-footer">
          <slot name="footer"></slot>
        </div>
      </dialog>
    `;
  }
}

if (!customElements.get('sm-modal')) {
  customElements.define('sm-modal', SmModal);
}
