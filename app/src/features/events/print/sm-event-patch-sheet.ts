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
  formatStandTypeLabel,
  resolveEffectiveActPatches,
  type ChangeoverMatrixRow,
  type EffectiveInputPatch,
  type EventAct,
  type EventInputPatch,
  type EventPatchSheetPayload,
  type ItemModel,
  type StageEvent,
} from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { html, LitElement } from 'lit';
import { formatEventStatus } from '../../../lib/format/status.js';
import { formatDateRange } from '../../../lib/format/datetime.js';
import { patchSheetStyles } from './sm-event-patch-sheet.css.js';

/** Printable `@media print` Patch Sheet & Changeover Matrix (`<sm-event-patch-sheet>`). */
export class SmEventPatchSheet extends LitElement {
  public static override styles = [patchSheetStyles];

  public static override properties = {
    active: { type: Boolean, reflect: true },
    state: { attribute: false },
    models: { attribute: false },
    event: { attribute: false },
    sheet: { attribute: false },
    selectedActId: { type: String },
    footerLabel: { type: String },
  };

  public active = false;
  public state!: AppStateSnapshot;
  public models: readonly ItemModel[] | null = null;
  public event: StageEvent | null = null;
  public sheet: EventPatchSheetPayload | null = null;
  public selectedActId = '';
  public footerLabel = 'Event Patch Sheet';

  private renderStandCell(
    p: EventInputPatch,
    effectiveInputs: readonly EffectiveInputPatch[],
    isUnused: boolean,
  ) {
    const ownerTag =
      !p.sharedStandWithPatchId && p.standType !== 'none' && p.standOwner !== 'ours'
        ? ` (${p.standOwner})`
        : '';
    if (p.sharedStandWithPatchId) {
      return html`<span class=${isUnused ? 'unused-text' : ''}
        >${formatPatchStandDisplay(p, effectiveInputs, this.state.standTypes)}</span
      >`;
    }
    if (p.standType === 'custom') {
      const text = p.standNote.trim() || 'Custom stand';
      return html`<span class=${isUnused ? 'unused-text' : ''}>${text}${ownerTag}</span>`;
    }
    const primary =
      p.standType === 'none'
        ? 'Handheld'
        : formatStandTypeLabel(p.standType, this.state.standTypes);
    const note = p.standNote.trim();
    return html`<div class=${isUnused ? 'unused-text' : ''}>${primary}${ownerTag}</div>
      ${note ? html`<div class="sub ${isUnused ? 'unused-text' : ''}">${note}</div>` : ''}`;
  }

  private renderMatrixTable(
    heading: string,
    slotLabel: string,
    rows: readonly ChangeoverMatrixRow[],
    acts: readonly EventAct[],
  ) {
    return html`
      <h3>${heading}</h3>
      <table>
        <thead>
          <tr>
            <th class="col-num">${slotLabel}</th>
            ${acts.map((a) => html`<th>${a.name}</th>`)}
          </tr>
        </thead>
        <tbody>
          ${rows.map(
            (row) => html`
              <tr>
                <td class="col-num">${row.slotNumber}</td>
                ${acts.map((act) => {
                  const cell = row.cellsByActId[act.id];
                  if (!cell || cell.status === 'empty') return html`<td>—</td>`;
                  const isUnused = cell.status === 'unused';
                  const cls =
                    cell.status === 'changed'
                      ? 'cell-changed'
                      : cell.status === 'added'
                        ? 'cell-added'
                        : isUnused
                          ? 'row-unused'
                          : '';
                  return html`<td class=${cls}>
                    <div class=${isUnused ? 'unused-text' : ''}>
                      <strong>${cell.label}</strong>
                    </div>
                    ${
                      cell.detail
                        ? html`<div class="sub ${isUnused ? 'unused-text' : ''}">
                            ${cell.detail}
                          </div>`
                        : ''
                    }
                    ${
                      cell.route && !isUnused
                        ? html`<div class="route-line">${cell.route}</div>`
                        : ''
                    }
                    ${(() => {
                      const visibleChanges = cell.changes.filter(
                        (ch) => !(isUnused && ch.toLowerCase() === 'unused'),
                      );
                      return visibleChanges.length > 0
                        ? html`<div class="sub">[${visibleChanges.join(', ')}]</div>`
                        : '';
                    })()}
                  </td>`;
                })}
              </tr>
            `,
          )}
        </tbody>
      </table>
    `;
  }

  protected override render() {
    if (!this.event || !this.sheet) return '';
    const modelsList = this.models ?? this.state.allModels;
    const modelsById = new Map(modelsList.map((m) => [m.id, m]));
    const devicesById = new Map(this.sheet.devices.map((d) => [d.id, d]));
    const resolvedAll = resolveEffectiveActPatches(
      this.sheet.acts,
      this.sheet.devices,
      this.sheet.inputPatches,
      this.sheet.outputPatches,
    );
    const hasBase = this.sheet.acts.some((a) => a.actKind === 'festival_base');
    const isMatrixOnly = this.selectedActId === '__matrix__' && resolvedAll.length > 1;
    const activeResolved = isMatrixOnly
      ? null
      : (resolvedAll.find((r) => r.act.id === this.selectedActId) ?? resolvedAll[0] ?? null);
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

    const hasInputNotes = Boolean(activeResolved?.inputs.some((i) => i.patch.notes.trim()));
    const hasOutputNotes = Boolean(activeResolved?.outputs.some((o) => o.patch.notes.trim()));
    const totalIn = this.sheet.rollup.totalActiveInputsPeak;
    const totalOut = this.sheet.rollup.totalActiveOutputsPeak;
    const countPrefix = isMultiAct ? 'Peak' : 'Active';

    return html`
      <div class="sheet-header">
        <div class="sheet-header-main">
          <h1>${this.event.name} — Patch Sheet</h1>
          <div class="sheet-meta">
            ${[
              this.event.venue,
              formatDateRange(this.event.startAt, this.event.endAt, this.state.instanceTimezone),
              formatEventStatus(this.event.status),
              isMatrixOnly
                ? 'View: Festival Changeover Matrix'
                : activeResolved
                  ? `Act: ${activeResolved.act.name}`
                  : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
          ${this.event.crewNotes ? html`<div class="sub">${this.event.crewNotes}</div>` : ''}
        </div>
        <div class="sheet-header-stats">
          <strong>${totalIn}</strong> ${countPrefix}
          Inputs${totalOut > 0 ? html` · <strong>${totalOut}</strong> ${countPrefix} Outputs` : ''}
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
                  const modPart = mod && mod.name !== d.label ? ` (${mod.name})` : '';
                  return html`<div class="topo-item">
                    <strong>${d.label}</strong>${modPart}${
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
                          <th style="width:${hasInputNotes ? '15.5%' : '16.5%'}">Source</th>
                          <th style="width:${hasInputNotes ? '16.5%' : '18.5%'}">Mic / DI</th>
                          <th class="col-48v">48V</th>
                          <th style="width:${hasInputNotes ? '17.5%' : '18.5%'}">Stand / Mount</th>
                          <th style="width:${hasInputNotes ? '21%' : '23%'}">Signal Chain</th>
                          <th class="col-len">Cable</th>
                          <th>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${activeResolved.inputs.map((eff) => {
                          const p = eff.patch;
                          const mod = p.gearModelId ? modelsById.get(p.gearModelId) : null;
                          const ownerTag = p.gearOwner !== 'ours' ? ` (${p.gearOwner})` : '';
                          const isUnused = !eff.isActive;
                          const originTag =
                            eff.origin === 'overridden_base'
                              ? 'Override'
                              : eff.origin === 'unused_base'
                                ? 'Unused'
                                : eff.origin === 'act_only' &&
                                    hasBase &&
                                    activeResolved.act.actKind !== 'festival_base'
                                  ? 'Guest'
                                  : '';
                          return html`
                            <tr class=${isUnused ? 'row-unused' : ''}>
                              <td class="col-num">${p.channelNumber}</td>
                              <td>
                                <strong class=${isUnused ? 'unused-text' : ''}
                                  >${p.sourceName || `Ch ${p.channelNumber}`}</strong
                                >
                                ${originTag ? html`<div class="sub">${originTag}</div>` : ''}
                              </td>
                              <td class=${isUnused ? 'unused-text' : ''}>
                                ${mod ? `${mod.name}${ownerTag}` : ownerTag.trim() || '—'}
                              </td>
                              <td class="col-48v">${p.phantom48v ? '48V' : '—'}</td>
                              <td>${this.renderStandCell(p, activeResolved.inputs, isUnused)}</td>
                              <td class=${isUnused ? 'unused-text' : ''}>${eff.chain.summary}</td>
                              <td class="col-len">
                                ${p.cableLengthFt != null ? `${p.cableLengthFt} ft` : '—'}
                              </td>
                              <td>${p.notes}</td>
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
                            <th style="width:${hasOutputNotes ? '14%' : '15%'}">Bus / Mix</th>
                            <th style="width:13%">Console Out</th>
                            <th style="width:${hasOutputNotes ? '23%' : '26%'}">Return Chain</th>
                            <th style="width:${hasOutputNotes ? '21%' : '23%'}">Destination</th>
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
                            const isUnused = !eff.isActive;
                            const originTag =
                              eff.origin === 'overridden_base'
                                ? 'Override'
                                : eff.origin === 'unused_base'
                                  ? 'Unused'
                                  : eff.origin === 'act_only' &&
                                      hasBase &&
                                      activeResolved.act.actKind !== 'festival_base'
                                    ? 'Guest'
                                    : '';
                            const destOwnerTag =
                              p.destinationOwner !== 'ours' ? `(${p.destinationOwner})` : '';
                            const destText = [
                              p.destinationLabel,
                              destMod
                                ? `${destMod.name}${destOwnerTag ? ` ${destOwnerTag}` : ''}`
                                : destOwnerTag,
                            ]
                              .filter(Boolean)
                              .join(' · ');
                            return html`
                              <tr class=${isUnused ? 'row-unused' : ''}>
                                <td class="col-num">${p.outputNumber}</td>
                                <td>
                                  <strong class=${isUnused ? 'unused-text' : ''}
                                    >${p.busName || `Out ${p.outputNumber}`}</strong
                                  >
                                  ${originTag ? html`<div class="sub">${originTag}</div>` : ''}
                                </td>
                                <td>
                                  ${
                                    p.mixerOutputLabel ||
                                    (p.mixerDeviceId ? `Out ${p.outputNumber}` : '—')
                                  }
                                </td>
                                <td class=${isUnused ? 'unused-text' : ''}>${eff.chain.summary}</td>
                                <td class=${isUnused ? 'unused-text' : ''}>${destText || '—'}</td>
                                <td class="col-len">
                                  ${p.cableLengthFt != null ? `${p.cableLengthFt} ft` : '—'}
                                </td>
                                <td>${p.notes}</td>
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
      ${(() => {
        const ourStands = this.sheet.rollup.standDemand;
        const externalStands = this.sheet.rollup.externalStandSummary ?? [];
        const venueStands = externalStands.filter((s) => s.owner === 'venue');
        const artistStands = externalStands.filter((s) => s.owner === 'artist');
        if (ourStands.length === 0 && externalStands.length === 0) return '';
        const hasExternal = externalStands.length > 0;
        const renderGroup = (
          label: string | null,
          items: readonly {
            readonly peakNeededQty: number;
            readonly label: string;
            readonly notes: readonly string[];
          }[],
          external: boolean,
        ) =>
          items.length === 0
            ? ''
            : html`
                ${label ? html`<div class="stand-group-label">${label}</div>` : ''}
                <div class="stand-grid">
                  ${items.map(
                    (s) => html`
                      <div class="stand-box ${external ? 'stand-box-external' : ''}">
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
              `;
        return html`
          <h2>Event Stand &amp; Rigging Summary (Shared Stands Counted Once)</h2>
          ${renderGroup(hasExternal ? 'Our Stands' : null, ourStands, false)}
          ${renderGroup('Venue-Provided Stands', venueStands, true)}
          ${renderGroup('Artist-Provided Stands', artistStands, true)}
        `;
      })()}
      ${
        matrix && (matrix.inputRows.length > 0 || matrix.outputRows.length > 0)
          ? html`
              <div class=${isMatrixOnly ? '' : 'page-break'}>
                <h2>Festival Changeover Matrix (${matrix.acts.length} layers)</h2>
                ${
                  matrix.inputRows.length > 0
                    ? this.renderMatrixTable('Inputs', 'Ch', matrix.inputRows, matrix.acts)
                    : ''
                }
                ${
                  matrix.outputRows.length > 0
                    ? this.renderMatrixTable(
                        'Outputs / Mixes',
                        'Out',
                        matrix.outputRows,
                        matrix.acts,
                      )
                    : ''
                }
              </div>
            `
          : ''
      }

      <div class="footer-bar">
        <span>${this.state.companyName?.trim() || 'StageManifest'} · ${this.footerLabel}</span>
        <span>${this.event.name}</span>
      </div>
    `;
  }
}

if (!customElements.get('sm-event-patch-sheet')) {
  customElements.define('sm-event-patch-sheet', SmEventPatchSheet);
}
