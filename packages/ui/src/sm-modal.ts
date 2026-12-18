// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Accessible native `<dialog>` modal wrapper (`<sm-modal>`) backed by `stagebus/ui`'s
 * `<sbus-modal>`, preserving StageManifest's `sm-close` / `sm-modal-open` events and
 * `--sm-modal-max-width` custom property.
 */

import { css, html, LitElement } from 'lit';
import 'stagebus/define/sbus-modal';
import type { SbusToastVariant } from 'stagebus/ui/announce';
import { getTopOpenModal, type SbusModal, type SbusModalClosedBy } from 'stagebus/ui/modal';

export { getTopOpenModal };

const wrapperStyles = css`
  sbus-modal {
    --sbus-modal-max-width: var(--sm-modal-max-width, 640px);
  }
`;

/** Native `<dialog>` modal container component (`<sm-modal>`). */
export class SmModal extends LitElement {
  public static override styles = [wrapperStyles];

  public static override properties = {
    open: { type: Boolean, reflect: true },
    heading: { type: String },
    lightDismiss: { type: Boolean, attribute: 'light-dismiss' },
    closedBy: { type: String, attribute: 'closed-by' },
    focusFirstField: { type: Boolean, attribute: 'focus-first-field' },
  };

  public open = false;
  public heading = '';
  public lightDismiss = true;
  public closedBy?: SbusModalClosedBy;
  public focusFirstField = false;

  /** Displays a non-inert notification inside this modal's `<dialog>` flat tree. */
  public showInlineToast(message: string, variant: SbusToastVariant = 'info'): void {
    const inner = this.renderRoot.querySelector<SbusModal>('sbus-modal');
    inner?.showInlineToast(message, variant);
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('open') && this.open && !changed.get('open')) {
      this.dispatchEvent(new CustomEvent('sm-modal-open', { bubbles: true, composed: true }));
    }
  }

  protected override render() {
    return html`
      <sbus-modal
        ?open=${this.open}
        .modalTitle=${this.heading}
        .lightDismiss=${this.lightDismiss}
        .closedBy=${this.closedBy}
        ?focus-first-field=${this.focusFirstField}
        @close-modal=${() => {
          this.open = false;
          this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
        }}
      >
        <slot></slot>
        <slot name="footer" slot="footer"></slot>
      </sbus-modal>
    `;
  }
}

if (!customElements.get('sm-modal')) {
  customElements.define('sm-modal', SmModal);
}
