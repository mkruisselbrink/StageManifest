// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Non-blocking, auto-dismissing status toast notification (`<sm-toast>`) backed by
 * `stagebus/ui`'s `<sbus-toast>`, preserving StageManifest's `sm-dismiss` event.
 */

import { html, LitElement } from 'lit';
import 'stagebus/define/sbus-toast';
import type { SbusToastVariant } from 'stagebus/ui/announce';

/** Toast notification element (`<sm-toast>`). */
export class SmToast extends LitElement {
  public static override properties = {
    message: { type: String },
    variant: { type: String },
    seq: { type: Number },
    durationMs: { type: Number, attribute: 'duration-ms' },
  };

  public message = '';
  public variant: SbusToastVariant = 'info';
  public seq = 0;
  public durationMs = 0;

  protected override render() {
    return html`
      <sbus-toast
        .message=${this.message}
        .variant=${this.variant}
        .seq=${this.seq}
        .durationMs=${this.durationMs}
        @dismiss-toast=${() => {
          this.message = '';
          this.dispatchEvent(new CustomEvent('sm-dismiss', { bubbles: true, composed: true }));
        }}
      ></sbus-toast>
    `;
  }
}

if (!customElements.get('sm-toast')) {
  customElements.define('sm-toast', SmToast);
}
