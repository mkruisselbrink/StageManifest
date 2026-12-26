// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Standalone Printable Code128 Labels view (`/labels`) decoupled from Containers.
 * Accessible from Assets toolbar, Assets batch bar, Unit Detail, and Settings.
 */

import type { AppStateSnapshot } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { getBackTarget, navigateBack } from '../../routing/router.js';
import { labelsViewStyles } from './sm-labels-view.css.js';
import './sm-label-sheet-panel.js';

/** Standalone Printable Code128 Labels workspace (`<sm-labels-view>`). */
export class SmLabelsView extends LitElement {
  public static override styles = [baseControlStyles, labelsViewStyles];

  public static override properties = {
    state: { attribute: false },
    initialLabelUnitIds: { attribute: false },
  };

  public state!: AppStateSnapshot;
  public initialLabelUnitIds: readonly string[] = [];

  protected override render() {
    const back = getBackTarget('/assets', 'Assets');
    return html`
      <div class="no-print sm-page-head">
        <div>
          <h1 class="sm-page-title">Printable Code128 Labels</h1>
          <span class="sm-muted-sm">
            Generate Standard Grid, Avery 5160, or Thermal Roll asset tag sheets
          </span>
        </div>
        <button type="button" class="btn btn-sm" @click=${() => navigateBack('/assets')}>
          ← Back to ${back.label}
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
