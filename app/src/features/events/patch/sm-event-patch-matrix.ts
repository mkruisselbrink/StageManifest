// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Side-by-side Festival Changeover Matrix (`<sm-event-patch-matrix>`) comparing
 * input channels and output buses across `Festival House Base` and every act.
 */

import {
  buildFestivalChangeoverMatrix,
  type ChangeoverMatrixRow,
  type EventAct,
  type EventInputPatch,
  type EventOutputPatch,
  type EventPatchDevice,
  type ItemModel,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { eventPatchMatrixStyles } from './sm-event-patch-matrix.css.js';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';
import { eventPatchTableStyles } from './sm-event-patch-table.css.js';

/** Side-by-side multi-act Festival Changeover Matrix (`<sm-event-patch-matrix>`). */
export class SmEventPatchMatrix extends LitElement {
  public static override styles = [
    baseControlStyles,
    eventPatchStyles,
    eventPatchTableStyles,
    eventPatchMatrixStyles,
  ];

  public static override properties = {
    acts: { attribute: false },
    devices: { attribute: false },
    inputPatches: { attribute: false },
    outputPatches: { attribute: false },
    models: { attribute: false },
    onlyChanged: { state: true },
  };

  public acts: readonly EventAct[] = [];
  public devices: readonly EventPatchDevice[] = [];
  public inputPatches: readonly EventInputPatch[] = [];
  public outputPatches: readonly EventOutputPatch[] = [];
  public models: readonly ItemModel[] = [];

  private onlyChanged = false;

  private renderRows(
    title: string,
    slotHeader: string,
    rows: readonly ChangeoverMatrixRow[],
    acts: readonly EventAct[],
  ) {
    const visible = this.onlyChanged ? rows.filter((r) => r.hasAnyChange) : rows;
    if (visible.length === 0) {
      return html`<p class="matrix-empty">
        No ${this.onlyChanged ? 'changed ' : ''}${title.toLowerCase()} slots.
      </p>`;
    }

    return html`
      <h3 class="matrix-section-title">${title}</h3>
      <div tabindex="0" role="region" aria-label="${title} Changeover Matrix" class="table-wrap">
        <table class="patch-table" style="min-width:${Math.max(560, 80 + acts.length * 185)}px">
          <thead>
            <tr>
              <th class="col-ch" scope="col">${slotHeader}</th>
              ${acts.map(
                (a) =>
                  html`<th scope="col" class="matrix-act-col">
                    ${a.name}
                    ${a.actKind === 'festival_base' ? html`<span class="badge matrix-base-badge">Base</span>` : ''}
                  </th>`,
              )}
            </tr>
          </thead>
          <tbody>
            ${visible.map(
              (row) => html`
                <tr>
                  <th scope="row" class="col-ch">${row.slotNumber}</th>
                  ${acts.map((act) => {
                    const cell = row.cellsByActId[act.id];
                    if (!cell || cell.status === 'empty') {
                      return html`<td class="sm-muted">—</td>`;
                    }
                    const cls = `matrix-cell-${cell.status}`;
                    const isUnused = cell.status === 'unused';
                    return html`
                      <td class=${cls}>
                        <div class=${isUnused ? 'unused-text' : ''}>
                          <strong>${cell.label}</strong>
                        </div>
                        ${
                          cell.detail
                            ? html`<div class="matrix-detail ${isUnused ? 'unused-text' : ''}">
                                ${cell.detail}
                              </div>`
                            : ''
                        }
                        ${
                          cell.route && !isUnused
                            ? html`<div class="matrix-route">${cell.route}</div>`
                            : ''
                        }
                        ${
                          cell.changes.length > 0
                            ? html`<div class="matrix-changes-wrap">
                                ${cell.changes.map(
                                  (ch) =>
                                    html`<span
                                      class="matrix-tag badge ${cell.status === 'changed' ? 'badge-warn' : cell.status === 'added' ? 'badge-accent' : ''}"
                                      >${ch}</span
                                    >`,
                                )}
                              </div>`
                            : cell.status === 'unchanged'
                              ? html`<div class="matrix-same-base">Same as base</div>`
                              : ''
                        }
                      </td>
                    `;
                  })}
                </tr>
              `,
            )}
          </tbody>
        </table>
      </div>
    `;
  }

  protected override render() {
    const modelsById = new Map(this.models.map((m) => [m.id, m]));
    const matrix = buildFestivalChangeoverMatrix(
      this.acts,
      this.devices,
      this.inputPatches,
      this.outputPatches,
      modelsById,
    );

    return html`
      <section class="card">
        <div class="section-head">
          <div>
            <h2>Festival Changeover Matrix</h2>
            <div class="matrix-sub">
              Compare every channel across acts — swaps, guest additions, and unused house slots are
              highlighted for fast stage turnovers.
            </div>
          </div>
          <label class="sm-check-label">
            <input
              type="checkbox"
              .checked=${this.onlyChanged}
              @change=${(e: Event) => {
                this.onlyChanged = (e.target as HTMLInputElement).checked;
              }}
            />
            Show changed slots only
          </label>
        </div>

        <div class="matrix-legend">
          <span class="badge badge-warn">Swap / Override</span>
          <span class="badge badge-accent">Guest Addition</span>
          <span class="badge">Unused Slot</span>
          <span class="matrix-legend-note">Muted = unchanged from base</span>
        </div>

        ${this.renderRows('Inputs', 'Ch', matrix.inputRows, matrix.acts)}
        ${
          matrix.outputRows.length > 0
            ? this.renderRows('Outputs / Mixes', 'Out', matrix.outputRows, matrix.acts)
            : ''
        }
      </section>
    `;
  }
}

if (!customElements.get('sm-event-patch-matrix')) {
  customElements.define('sm-event-patch-matrix', SmEventPatchMatrix);
}
