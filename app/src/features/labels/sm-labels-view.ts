// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Standalone Printable Code128 Labels view (`/labels`) decoupled from Containers.
 * Accessible from Assets toolbar, Assets batch bar, Unit Detail, and Settings.
 */

import type { AppStateSnapshot } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import { navigateTo } from '../../routing/router.js';
import './sm-label-sheet-panel.js';

const viewCss = css`
  @media print {
    .no-print {
      display: none !important;
    }
  }
`;

/** Standalone Printable Code128 Labels workspace (`<sm-labels-view>`). */
export class SmLabelsView extends LitElement {
  public static override styles = [baseControlStyles, viewCss];

  public static override properties = {
    state: { attribute: false },
    initialLabelUnitIds: { attribute: false },
  };

  public state!: AppStateSnapshot;
  public initialLabelUnitIds: readonly string[] = [];

  protected override render() {
    return html`
      <div
        class="no-print"
        style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;margin-bottom:1rem;flex-wrap:wrap"
      >
        <div>
          <h1 style="margin:0;font-size:1.35rem">Printable Code128 Labels</h1>
          <span style="color:var(--sm-text-muted);font-size:0.86rem">
            Generate Standard Grid, Avery 5160, or Thermal Roll asset tag sheets
          </span>
        </div>
        <button type="button" class="btn btn-sm" @click=${() => navigateTo('/assets')}>
          ← Back to Assets
        </button>
      </div>
      <sm-label-sheet-panel
        .state=${this.state}
        .initialSelectedUnitIds=${this.initialLabelUnitIds}
      ></sm-label-sheet-panel>
    `;
  }
}

if (!customElements.get('sm-labels-view')) {
  customElements.define('sm-labels-view', SmLabelsView);
}
