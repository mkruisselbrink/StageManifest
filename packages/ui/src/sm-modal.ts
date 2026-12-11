// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Accessible native `<dialog>` modal wrapper (`<sm-modal>`) using `showModal()`,
 * `closedby="any"` with pointer-rect light-dismiss fallback, and scroll containment.
 */

import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const modalStyles = css`
  dialog {
    padding: 0;
    border: 1px solid var(--sm-border-strong);
    border-radius: var(--sm-radius-lg);
    background: var(--sm-surface);
    color: var(--sm-text);
    max-width: min(640px, calc(100vw - 2rem));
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
  };

  public open = false;
  public heading = '';
  public lightDismiss = true;

  private pressedOutside = false;

  protected override updated(changed: Map<string, unknown>): void {
    if (!changed.has('open')) return;
    const dialog = this.renderRoot.querySelector('dialog');
    if (!dialog) return;
    if (this.open && !dialog.open) {
      dialog.showModal();
      this.dispatchEvent(new CustomEvent('sm-modal-open', { bubbles: true, composed: true }));
    } else if (!this.open && dialog.open) {
      dialog.close();
    }
  }

  private handleClose(): void {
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
