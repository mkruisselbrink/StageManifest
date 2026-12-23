// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Modal dialog for choosing Advancing Packet print sections (`<sm-advancing-packet-modal>`). */

import type { EventAct } from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { stagePlotStyles } from './sm-stage-plot.css.js';
import '@stagemanifest/ui/define/sm-modal';

/** Section-selection modal for the printable Advancing Packet. */
export class SmAdvancingPacketModal extends LitElement {
  public static override styles = [baseControlStyles, stagePlotStyles];

  public static override properties = {
    open: { type: Boolean },
    includePlot: { type: Boolean },
    includeBackbonePlot: { type: Boolean },
    includePower: { type: Boolean },
    includePatch: { type: Boolean },
    hasEmbeddedPlots: { type: Boolean },
    acts: { attribute: false },
    selectedActId: { type: String },
  };

  public open = false;
  public includePlot = true;
  public includeBackbonePlot = true;
  public includePower = true;
  public includePatch = true;
  public hasEmbeddedPlots = false;
  public acts: readonly EventAct[] = [];
  public selectedActId = '';

  protected override render() {
    const resolvedActId = this.acts.some((a) => a.id === this.selectedActId)
      ? this.selectedActId
      : (this.acts[0]?.id ?? '');
    return html`
      <sm-modal
        heading="Print Advancing Packet"
        ?open=${this.open}
        @sm-close=${() =>
          this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }))}
      >
        <div class="sp-adv-stack">
          ${
            this.acts.length > 1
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
                      ${this.acts.map((a) => {
                        const label =
                          a.actKind === 'festival_base'
                            ? `★ ${a.name}${/\bbase\b/i.test(a.name) ? '' : ' (Base)'}`
                            : a.name;
                        return html`<option value=${a.id} ?selected=${a.id === resolvedActId}>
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
            ${this.hasEmbeddedPlots ? 'Stage Plot (vector SVG)' : 'Stage & Mic Setup Plot (vector SVG)'}
          </label>
          ${
            !this.hasEmbeddedPlots
              ? html`
                  <label class="sp-adv-check">
                    <input
                      type="checkbox"
                      .checked=${this.includeBackbonePlot}
                      @change=${(e: Event) =>
                        (this.includeBackbonePlot = (e.target as HTMLInputElement).checked)}
                    />
                    Signal Backbone Plot (vector SVG)
                  </label>
                `
              : ''
          }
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
            Input / Output Patch Sheet &amp; Stand Summary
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
          ?disabled=${
            !this.includePlot &&
            (!this.includeBackbonePlot || this.hasEmbeddedPlots) &&
            !this.includePower &&
            !this.includePatch
          }
          @click=${() =>
            this.dispatchEvent(
              new CustomEvent('sm-print-advancing', {
                detail: {
                  includePlot: this.includePlot,
                  includeBackbonePlot: this.hasEmbeddedPlots ? false : this.includeBackbonePlot,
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
