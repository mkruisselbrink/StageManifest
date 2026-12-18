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
      return html`<p style="color:var(--sm-text-muted);font-size:0.86rem;margin:0.4rem 0">
        No ${this.onlyChanged ? 'changed ' : ''}${title.toLowerCase()} slots.
      </p>`;
    }

    return html`
      <h3 style="margin:0.85rem 0 0.45rem;font-size:0.95rem">${title}</h3>
      <div tabindex="0" role="region" aria-label="${title} Changeover Matrix" class="table-wrap">
        <table class="patch-table" style="min-width:${Math.max(560, 80 + acts.length * 185)}px">
          <thead>
            <tr>
              <th class="col-ch" scope="col">${slotHeader}</th>
              ${acts.map(
                (a) =>
                  html`<th scope="col" style="min-width:175px">
                    ${a.name}
                    ${a.actKind === 'festival_base' ? html`<span class="badge" style="margin-left:0.25rem">Base</span>` : ''}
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
                      return html`<td style="color:var(--sm-text-muted)">—</td>`;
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
                            ? html`<div
                                class=${isUnused ? 'unused-text' : ''}
                                style="font-size:0.76rem;margin-top:0.15rem"
                              >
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
                            ? html`<div style="margin-top:0.2rem">
                                ${cell.changes.map(
                                  (ch) =>
                                    html`<span
                                      class="matrix-tag badge ${cell.status === 'changed' ? 'badge-warn' : cell.status === 'added' ? 'badge-accent' : ''}"
                                      >${ch}</span
                                    >`,
                                )}
                              </div>`
                            : cell.status === 'unchanged'
                              ? html`<div style="font-size:0.72rem;margin-top:0.15rem">
                                  Same as base
                                </div>`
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
            <div style="font-size:0.8rem;color:var(--sm-text-muted);margin-top:0.2rem">
              Compare every channel across acts — swaps, guest additions, and unused house slots are
              highlighted for fast stage turnovers.
            </div>
          </div>
          <label
            style="display:inline-flex;align-items:center;gap:0.4rem;font-size:0.84rem;cursor:pointer"
          >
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

        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-bottom:0.5rem;font-size:0.78rem">
          <span class="badge badge-warn">Swap / Override</span>
          <span class="badge badge-accent">Guest Addition</span>
          <span class="badge">Unused Slot</span>
          <span style="color:var(--sm-text-muted);align-self:center"
            >Muted = unchanged from base</span
          >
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
