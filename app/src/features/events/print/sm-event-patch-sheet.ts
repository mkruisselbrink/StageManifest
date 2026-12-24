// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Dedicated `@media print` Event Patch Sheet (`<sm-event-patch-sheet>`) rendering
 * derived embedded `DerivedPatchSheetExport` tables (inputs, outputs, nodes, power circuits).
 */

import type { DerivedPatchSheetExport, StageEvent } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { html, LitElement } from 'lit';
import { formatDateRange } from '../../../lib/format/datetime.js';
import { formatEventStatus } from '../../../lib/format/status.js';
import { renderDerivedPatchActTables } from '../../../shared/embedded-preview.js';
import { patchSheetStyles } from './sm-event-patch-sheet.css.js';

/** Printable `@media print` Patch Sheet (`<sm-event-patch-sheet>`). */
export class SmEventPatchSheet extends LitElement {
  public static override styles = [patchSheetStyles];

  public static override properties = {
    active: { type: Boolean, reflect: true },
    state: { attribute: false },
    event: { attribute: false },
    sheet: { attribute: false },
    selectedActId: { type: String },
    footerLabel: { type: String },
  };

  public active = false;
  public state!: AppStateSnapshot;
  public event: StageEvent | null = null;
  public sheet: DerivedPatchSheetExport | null = null;
  public selectedActId = '';
  public footerLabel = 'Event Patch Sheet';

  protected override render() {
    if (!this.event || !this.sheet) return html``;
    const acts = this.selectedActId
      ? this.sheet.acts.filter((a) => a.actId === this.selectedActId)
      : this.sheet.acts;
    const targetActs = acts.length > 0 ? acts : this.sheet.acts;
    const dateLine = formatDateRange(
      this.event.startAt,
      this.event.endAt,
      this.state?.instanceTimezone ?? 'UTC',
    );
    const totalInputs = targetActs.reduce((sum, a) => sum + a.inputs.length, 0);
    const totalOutputs = targetActs.reduce((sum, a) => sum + a.outputs.length, 0);

    return html`
      <div class="sheet-header">
        <div class="sheet-header-main">
          <h1>${this.event.name} — Patch Sheet</h1>
          <div class="sheet-meta">
            ${dateLine} · ${formatEventStatus(this.event.status)}
            ${this.event.venue ? ` · ${this.event.venue}` : ''}
          </div>
        </div>
        <div class="sheet-header-stats">
          <div>${targetActs.length} act${targetActs.length === 1 ? '' : 's'}</div>
          <div>${totalInputs} inputs · ${totalOutputs} outputs</div>
        </div>
      </div>

      ${targetActs.map((act) =>
        renderDerivedPatchActTables(act, {
          includePower: true,
          includePatch: true,
          showActHeading: targetActs.length > 1,
        }),
      )}
    `;
  }
}

if (!customElements.get('sm-event-patch-sheet')) {
  customElements.define('sm-event-patch-sheet', SmEventPatchSheet);
}
