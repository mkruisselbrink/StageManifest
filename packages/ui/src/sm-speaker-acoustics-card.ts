// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Interactive SVG acoustic profile visualizer (`<sm-speaker-acoustics-card>`)
 * wrapping `stagebus/audio-ui`'s `<sbus-speaker-acoustics-card>` with an optional
 * "Apply Specs to Model" action (`sm-apply-specs`).
 */

import type { AcousticProfileSummary } from '@stagemanifest/core';
import { html, LitElement } from 'lit';
import 'stagebus/define/sbus-speaker-acoustics-card';
import { baseControlStyles } from './base-styles.css.js';

/** Displays parsed `.wss-speaker.json` acoustic specs, FR plot, and H/V polar plots. */
export class SmSpeakerAcousticsCard extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    summary: { attribute: false },
    canApply: { type: Boolean, attribute: 'can-apply' },
  };

  public summary: AcousticProfileSummary | null = null;
  public canApply = false;

  protected override render() {
    const s = this.summary;
    if (!s) return html``;

    return html`
      <sbus-speaker-acoustics-card .summary=${s}>
        ${
          this.canApply
            ? html`
                <button
                  slot="actions"
                  type="button"
                  class="btn btn-primary btn-sm"
                  @click=${() =>
                    this.dispatchEvent(
                      new CustomEvent('sm-apply-specs', {
                        detail: s,
                        bubbles: true,
                        composed: true,
                      }),
                    )}
                >
                  Apply Specs to Model
                </button>
              `
            : ''
        }
      </sbus-speaker-acoustics-card>
    `;
  }
}

if (!customElements.get('sm-speaker-acoustics-card')) {
  customElements.define('sm-speaker-acoustics-card', SmSpeakerAcousticsCard);
}
