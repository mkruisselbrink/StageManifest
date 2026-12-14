// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Modal dialog for choosing Advancing Packet print sections (`<sm-advancing-packet-modal>`). */

import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';

/** Section-selection modal for the printable Advancing Packet. */
export class SmAdvancingPacketModal extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    open: { type: Boolean },
    includePlot: { type: Boolean },
    includePower: { type: Boolean },
    includePatch: { type: Boolean },
  };

  public open = false;
  public includePlot = true;
  public includePower = true;
  public includePatch = true;

  protected override render() {
    return html`
      <sm-modal
        heading="Print Advancing Packet"
        ?open=${this.open}
        @sm-close=${() =>
          this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }))}
      >
        <div style="display:flex;flex-direction:column;gap:0.55rem">
          <p style="margin:0;font-size:0.86rem;color:var(--sm-text-muted)">
            Choose which sections to include in the printable advancing packet:
          </p>
          <label style="display:flex;align-items:center;gap:0.45rem;font-size:0.9rem">
            <input
              type="checkbox"
              .checked=${this.includePlot}
              @change=${(e: Event) => (this.includePlot = (e.target as HTMLInputElement).checked)}
            />
            2D Stage Plot (vector SVG)
          </label>
          <label style="display:flex;align-items:center;gap:0.45rem;font-size:0.9rem">
            <input
              type="checkbox"
              .checked=${this.includePower}
              @change=${(e: Event) => (this.includePower = (e.target as HTMLInputElement).checked)}
            />
            AC Power Circuit Schedule
          </label>
          <label style="display:flex;align-items:center;gap:0.45rem;font-size:0.9rem">
            <input
              type="checkbox"
              .checked=${this.includePatch}
              @change=${(e: Event) => (this.includePatch = (e.target as HTMLInputElement).checked)}
            />
            Input / Output Patch Sheet &amp; Stand Summary
          </label>
          <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:0.5rem">
            <button
              type="button"
              class="btn btn-sm"
              @click=${() =>
                this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }))}
            >
              Cancel
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              @click=${() =>
                this.dispatchEvent(
                  new CustomEvent('sm-print-advancing', {
                    detail: {
                      includePlot: this.includePlot,
                      includePower: this.includePower,
                      includePatch: this.includePatch,
                    },
                    bubbles: true,
                    composed: true,
                  }),
                )}
            >
              Print Packet
            </button>
          </div>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-advancing-packet-modal')) {
  customElements.define('sm-advancing-packet-modal', SmAdvancingPacketModal);
}
