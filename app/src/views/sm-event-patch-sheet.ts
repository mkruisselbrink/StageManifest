// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Dedicated `@media print` Event Patch Sheet (`<sm-event-patch-sheet>`) rendering
 * Named Multi-Hop Patch Devices, Input Patch Table, Output/Mix Table, Stand Summary,
 * and (for multi-act events) the side-by-side Festival Changeover Matrix.
 */

import {
  buildFestivalChangeoverMatrix,
  formatPatchStandDisplay,
  resolveEffectiveActPatches,
  type EventPatchSheetPayload,
  type StageEvent,
} from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { html, LitElement } from 'lit';
import { formatDateRange, formatEventStatus } from '../formatters.js';
import { patchSheetStyles } from './sm-event-patch-sheet.css.js';

/** Printable `@media print` Patch Sheet & Changeover Matrix (`<sm-event-patch-sheet>`). */
export class SmEventPatchSheet extends LitElement {
  public static override styles = [patchSheetStyles];

  public static override properties = {
    active: { type: Boolean, reflect: true },
    state: { attribute: false },
    event: { attribute: false },
    sheet: { attribute: false },
    selectedActId: { type: String },
  };

  public active = false;
  public state!: AppStateSnapshot;
  public event: StageEvent | null = null;
  public sheet: EventPatchSheetPayload | null = null;
  public selectedActId = '';

  protected override render() {
    if (!this.event || !this.sheet) return '';
    const modelsById = new Map(this.state.allModels.map((m) => [m.id, m]));
    const devicesById = new Map(this.sheet.devices.map((d) => [d.id, d]));
    const resolvedAll = resolveEffectiveActPatches(
      this.sheet.acts,
      this.sheet.devices,
      this.sheet.inputPatches,
      this.sheet.outputPatches,
    );
    const activeResolved =
      resolvedAll.find((r) => r.act.id === this.selectedActId) ?? resolvedAll[0] ?? null;
    const isMultiAct = resolvedAll.length > 1;
    const matrix = isMultiAct
      ? buildFestivalChangeoverMatrix(
          this.sheet.acts,
          this.sheet.devices,
          this.sheet.inputPatches,
          this.sheet.outputPatches,
          modelsById,
        )
      : null;

    return html`
      <div class="sheet-header">
        <div>
          <h1>${this.event.name} — Patch Sheet</h1>
          <div class="sheet-meta">
            ${[
              this.event.venue,
              formatDateRange(this.event.startAt, this.event.endAt, this.state.instanceTimezone),
              formatEventStatus(this.event.status),
              activeResolved ? `Act: ${activeResolved.act.name}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        </div>
        <div style="text-align:right;font-size:0.78rem">
          <div>
            <strong>${this.sheet.rollup.totalActiveInputsPeak}</strong> Peak Inputs ·
            <strong>${this.sheet.rollup.totalActiveOutputsPeak}</strong> Peak Outputs
          </div>
          ${this.event.crewNotes ? html`<div class="sub">${this.event.crewNotes}</div>` : ''}
        </div>
      </div>

      ${
        this.sheet.devices.length > 0
          ? html`
              <h2>Patch Devices &amp; Multi-Hop Topology</h2>
              <div class="topo-strip">
                ${this.sheet.devices.map((d) => {
                  const mod = modelsById.get(d.modelId);
                  const up = d.upstreamDeviceId ? devicesById.get(d.upstreamDeviceId) : null;
                  return html`<div class="topo-item">
                    <strong>${d.label}</strong> (${mod?.name ?? d.role})${
                      up
                        ? ` → ${up.label}${d.upstreamStartChannel ? ` Ch ${d.upstreamStartChannel}+` : ''}${d.trunkLengthFt ? ` [${d.trunkLengthFt} ft]` : ''}`
                        : ''
                    }
                  </div>`;
                })}
              </div>
            `
          : ''
      }
      ${
        activeResolved
          ? html`
              <h2>
                Input Patch — ${activeResolved.act.name}
                (${activeResolved.inputs.filter((i) => i.isActive).length} active)
              </h2>
              ${
                activeResolved.inputs.length === 0
                  ? html`<p class="sub">No input channels defined.</p>`
                  : html`<table>
                      <thead>
                        <tr>
                          <th class="col-num">Ch</th>
                          <th>Source</th>
                          <th>Mic / DI</th>
                          <th class="col-48v">48V</th>
                          <th>Stand / Mount</th>
                          <th>Signal Chain</th>
                          <th class="col-len">Cable</th>
                          <th>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${activeResolved.inputs.map((eff) => {
                          const p = eff.patch;
                          const mod = p.gearModelId ? modelsById.get(p.gearModelId) : null;
                          const ownerTag = p.gearOwner !== 'ours' ? ` (${p.gearOwner})` : '';
                          return html`
                            <tr class=${eff.isActive ? '' : 'row-unused'}>
                              <td class="col-num">${p.channelNumber}</td>
                              <td>
                                <strong>${p.sourceName || `Ch ${p.channelNumber}`}</strong>
                                ${
                                  eff.origin === 'overridden_base'
                                    ? html`<div class="sub">Override</div>`
                                    : eff.origin === 'unused_base'
                                      ? html`<div class="sub">Unused</div>`
                                      : ''
                                }
                              </td>
                              <td>${mod ? `${mod.name}${ownerTag}` : ownerTag || '—'}</td>
                              <td class="col-48v">${p.phantom48v ? '48V' : '—'}</td>
                              <td>${formatPatchStandDisplay(p, activeResolved.inputs)}</td>
                              <td>${eff.chain.summary}</td>
                              <td class="col-len">
                                ${p.cableLengthFt != null ? `${p.cableLengthFt} ft` : '—'}
                              </td>
                              <td>${p.notes || '—'}</td>
                            </tr>
                          `;
                        })}
                      </tbody>
                    </table>`
              }
              ${
                activeResolved.outputs.length > 0
                  ? html`
                      <h2>
                        Output / Mix Patch — ${activeResolved.act.name}
                        (${activeResolved.outputs.filter((o) => o.isActive).length} active)
                      </h2>
                      <table>
                        <thead>
                          <tr>
                            <th class="col-num">Out</th>
                            <th>Bus / Mix</th>
                            <th>Console Output</th>
                            <th>Return Chain</th>
                            <th>Destination</th>
                            <th class="col-len">Cable</th>
                            <th>Notes</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${activeResolved.outputs.map((eff) => {
                            const p = eff.patch;
                            const destMod = p.destinationModelId
                              ? modelsById.get(p.destinationModelId)
                              : null;
                            return html`
                              <tr class=${eff.isActive ? '' : 'row-unused'}>
                                <td class="col-num">${p.outputNumber}</td>
                                <td><strong>${p.busName || `Out ${p.outputNumber}`}</strong></td>
                                <td>
                                  ${p.mixerOutputLabel || (p.mixerDeviceId ? `Out ${p.outputNumber}` : '—')}
                                </td>
                                <td>${eff.chain.summary}</td>
                                <td>
                                  ${
                                    [p.destinationLabel, destMod?.name]
                                      .filter(Boolean)
                                      .join(' · ') || '—'
                                  }
                                </td>
                                <td class="col-len">
                                  ${p.cableLengthFt != null ? `${p.cableLengthFt} ft` : '—'}
                                </td>
                                <td>${p.notes || '—'}</td>
                              </tr>
                            `;
                          })}
                        </tbody>
                      </table>
                    `
                  : ''
              }
            `
          : ''
      }
      ${
        this.sheet.rollup.standDemand.length > 0
          ? html`
              <h2>Event Stand &amp; Rigging Summary (Shared Stands Counted Once)</h2>
              <div class="stand-grid">
                ${this.sheet.rollup.standDemand.map(
                  (s) => html`
                    <div class="stand-box">
                      <strong>${s.peakNeededQty}× ${s.label}</strong>
                      ${
                        s.notes.length > 0
                          ? html`<div class="sub">${s.notes.join(' · ')}</div>`
                          : ''
                      }
                    </div>
                  `,
                )}
              </div>
            `
          : ''
      }
      ${
        matrix && matrix.inputRows.length > 0
          ? html`
              <div class="page-break">
                <h2>Festival Changeover Matrix (${matrix.acts.length} layers)</h2>
                <table>
                  <thead>
                    <tr>
                      <th class="col-num">Ch</th>
                      ${matrix.acts.map((a) => html`<th>${a.name}</th>`)}
                    </tr>
                  </thead>
                  <tbody>
                    ${matrix.inputRows.map(
                      (row) => html`
                        <tr>
                          <td class="col-num">${row.slotNumber}</td>
                          ${matrix.acts.map((act) => {
                            const cell = row.cellsByActId[act.id];
                            if (!cell || cell.status === 'empty') return html`<td>—</td>`;
                            const cls =
                              cell.status === 'changed'
                                ? 'cell-changed'
                                : cell.status === 'added'
                                  ? 'cell-added'
                                  : cell.status === 'unused'
                                    ? 'row-unused'
                                    : '';
                            return html`<td class=${cls}>
                              <strong>${cell.label}</strong>
                              ${cell.detail ? html`<div class="sub">${cell.detail}</div>` : ''}
                              ${
                                cell.changes.length > 0
                                  ? html`<div class="sub">[${cell.changes.join(', ')}]</div>`
                                  : ''
                              }
                            </td>`;
                          })}
                        </tr>
                      `,
                    )}
                  </tbody>
                </table>
              </div>
            `
          : ''
      }

      <div class="footer-bar">
        <span>StageManifest · Event Patch Sheet</span>
        <span>${this.event.name}</span>
      </div>
    `;
  }
}

if (!customElements.get('sm-event-patch-sheet')) {
  customElements.define('sm-event-patch-sheet', SmEventPatchSheet);
}
