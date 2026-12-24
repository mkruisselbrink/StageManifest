// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Modal dialog for choosing Advancing Packet print sections (`<sm-advancing-packet-modal>`). */

import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { advancingPacketModalStyles } from './sm-advancing-packet-modal.css.js';
import '@stagemanifest/ui/define/sm-modal';

/** Lightweight act summary option displayed in the Advancing Packet modal. */
export interface AdvancingActOption {
  readonly id: string;
  readonly docId?: string;
  readonly name: string;
  readonly actKind?: string;
}

function optionKey(opt: AdvancingActOption): string {
  return opt.docId ? `${opt.docId}::${opt.id}` : opt.id;
}

/** Section-selection modal for the printable Advancing Packet. */
export class SmAdvancingPacketModal extends LitElement {
  public static override styles = [baseControlStyles, advancingPacketModalStyles];

  public static override properties = {
    open: { type: Boolean },
    includePlot: { type: Boolean },
    includePower: { type: Boolean },
    includePatch: { type: Boolean },
    acts: { attribute: false },
    selectedActId: { type: String },
  };

  public open = false;
  public includePlot = true;
  public includePower = true;
  public includePatch = true;
  public acts: readonly AdvancingActOption[] = [];
  public selectedActId = '';

  protected override render() {
    const validKeys = new Set(this.acts.map(optionKey));
    const resolvedActId =
      this.selectedActId === '' || validKeys.has(this.selectedActId) ? this.selectedActId : '';
    return html`
      <sm-modal
        heading="Print Advancing Packet"
        ?open=${this.open}
        @sm-close=${() =>
          this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }))}
      >
        <div class="sp-adv-stack">
          ${
            this.acts.length > 0
              ? html`
                  <div class="field sp-adv-act-field">
                    <label for="adv-act-select">Act / Stage Plot Layer</label>
                    <select
                      id="adv-act-select"
                      class="select"
                      .value=${resolvedActId}
                      @change=${(e: Event) =>
                        (this.selectedActId = (e.target as HTMLSelectElement).value)}
                    >
                      <option value="" ?selected=${resolvedActId === ''}>
                        All Stages &amp; Acts
                      </option>
                      ${this.acts.map((a) => {
                        const key = optionKey(a);
                        const label =
                          a.actKind === 'festival_base'
                            ? `★ ${a.name}${/\bbase\b/i.test(a.name) ? '' : ' (Base)'}`
                            : a.name;
                        return html`<option value=${key} ?selected=${key === resolvedActId}>
                          ${label}
                        </option>`;
                      })}
                    </select>
                  </div>
                `
              : ''
          }
          <p class="sp-adv-intro">
            Choose which sections to include in the printable advancing packet:
          </p>
          <label class="sp-adv-check">
            <input
              type="checkbox"
              .checked=${this.includePlot}
              @change=${(e: Event) => (this.includePlot = (e.target as HTMLInputElement).checked)}
            />
            Stage Plot (vector SVG)
          </label>
          <label class="sp-adv-check">
            <input
              type="checkbox"
              .checked=${this.includePower}
              @change=${(e: Event) => (this.includePower = (e.target as HTMLInputElement).checked)}
            />
            AC Power Plot &amp; Circuit Schedule
          </label>
          <label class="sp-adv-check">
            <input
              type="checkbox"
              .checked=${this.includePatch}
              @change=${(e: Event) => (this.includePatch = (e.target as HTMLInputElement).checked)}
            />
            Input / Output Patch Sheet
          </label>
        </div>
        <button
          slot="footer"
          type="button"
          class="btn btn-sm"
          @click=${() =>
            this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }))}
        >
          Cancel
        </button>
        <button
          slot="footer"
          type="button"
          class="btn btn-primary btn-sm"
          ?disabled=${!this.includePlot && !this.includePower && !this.includePatch}
          @click=${() =>
            this.dispatchEvent(
              new CustomEvent('sm-print-advancing', {
                detail: {
                  includePlot: this.includePlot,
                  includePower: this.includePower,
                  includePatch: this.includePatch,
                  actId: resolvedActId,
                },
                bubbles: true,
                composed: true,
              }),
            )}
        >
          Print Packet
        </button>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-advancing-packet-modal')) {
  customElements.define('sm-advancing-packet-modal', SmAdvancingPacketModal);
}
