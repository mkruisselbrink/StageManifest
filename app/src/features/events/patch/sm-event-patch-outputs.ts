// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Hybrid inline Output / Mix Patch Table (`<sm-event-patch-outputs>`) with mixer
 * output port suggestions, multi-hop return chain resolution, `Festival Base`
 * inheritance (`Override`, `Unused`, `Revert`), and row details modal trigger.
 */

import {
  getDeviceChannelCapabilities,
  type Category,
  type EffectiveOutputPatch,
  type EventAct,
  type EventOutputPatch,
  type EventPatchDevice,
  type ItemModel,
  type PatchValidationIssue,
  type SpecSchemaKey,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { emitSmEvent } from '../../../lib/events.js';
import {
  renderRowIssuePill,
  sortModelsForPatch,
  type PatchModelPickerData,
} from './event-patch-mappers.js';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';
import { eventPatchTableStyles } from './sm-event-patch-table.css.js';
import '@stagemanifest/ui/define/sm-model-picker';

const OUTPUT_PREFERRED_SCHEMAS: ReadonlySet<SpecSchemaKey> = new Set(['speaker', 'wireless']);

/**
 * Event Output / Mix Patch inline table (`<sm-event-patch-outputs>`).
 *
 * @fires sm-add-output
 * @fires sm-add-stereo-output
 * @fires sm-update-output
 * @fires sm-override-output
 * @fires sm-delete-output
 * @fires sm-edit-output-details
 */
export class SmEventPatchOutputs extends LitElement {
  public static override styles = [baseControlStyles, eventPatchStyles, eventPatchTableStyles];

  public static override properties = {
    act: { attribute: false },
    effectiveOutputs: { attribute: false },
    devices: { attribute: false },
    models: { attribute: false },
    categories: { attribute: false },
    eventModelIds: { attribute: false },
    issues: { attribute: false },
    canEdit: { type: Boolean },
  };

  public act!: EventAct;
  public effectiveOutputs: readonly EffectiveOutputPatch[] = [];
  public devices: readonly EventPatchDevice[] = [];
  public models: readonly ItemModel[] = [];
  public categories: readonly Category[] = [];
  public eventModelIds: ReadonlySet<string> = new Set();
  public issues: readonly PatchValidationIssue[] = [];
  public canEdit = false;

  private handleReturnChange(patch: EventOutputPatch, deviceId: string, chVal: string): void {
    const chNum = chVal.trim() ? Math.max(1, Math.trunc(Number(chVal))) : null;
    emitSmEvent(this, 'sm-update-output', {
      patchId: patch.id,
      body: { returnDeviceId: deviceId || null, returnChannel: deviceId ? (chNum ?? 1) : null },
    });
  }

  private renderRow(
    eff: EffectiveOutputPatch,
    modelsById: ReadonlyMap<string, ItemModel>,
    mixers: readonly EventPatchDevice[],
    returnBoxes: readonly EventPatchDevice[],
    pickerData: PatchModelPickerData,
    rowIssues: readonly PatchValidationIssue[],
  ) {
    const p = eff.patch;
    const hasError = rowIssues.some((i) => i.severity === 'error');
    const hasWarn = rowIssues.some((i) => i.severity === 'warning');
    const editable =
      this.canEdit && eff.origin !== 'inherited_base' && eff.origin !== 'unused_base';
    const isUnused = eff.origin === 'unused_base';
    const selectedMixerName = p.mixerDeviceId
      ? (mixers.find((m) => m.id === p.mixerDeviceId)?.label ?? '')
      : '';
    const showChainPill =
      eff.chain.hops.length > 0 &&
      (!editable || eff.chain.hops.length > 1 || p.routingHops.items.length > 0);

    return html`
      <tr
        class="${eff.origin === 'inherited_base' ? 'row-inherited' : ''} ${isUnused ? 'row-unused' : ''} ${hasError ? 'row-has-error' : hasWarn ? 'row-has-warning' : ''}"
      >
        <th scope="row" class="col-ch">
          ${
            editable
              ? html`<input
                  type="number"
                  min="1"
                  inputmode="numeric"
                  class="cell-input cell-input-num cell-ch-num"
                  aria-label="Output ${p.outputNumber} number"
                  .value=${String(p.outputNumber)}
                  @change=${(e: Event) => {
                    const input = e.target as HTMLInputElement;
                    const v = Math.max(1, Math.trunc(Number(input.value) || p.outputNumber));
                    input.value = String(v);
                    if (v !== p.outputNumber) {
                      emitSmEvent(this, 'sm-update-output', {
                        patchId: p.id,
                        body: { outputNumber: v },
                      });
                    }
                  }}
                />`
              : html`${p.outputNumber}`
          }
        </th>

        <td>
          ${
            editable
              ? html`<input
                  type="text"
                  class="cell-input"
                  aria-label="Output ${p.outputNumber} bus name"
                  title=${p.busName}
                  placeholder="e.g. Main L, Wedge 1"
                  .value=${p.busName}
                  @change=${(e: Event) =>
                    emitSmEvent(this, 'sm-update-output', {
                      patchId: p.id,
                      body: { busName: (e.target as HTMLInputElement).value },
                    })}
                />`
              : html`<strong class=${isUnused ? 'unused-text' : ''}
                  >${p.busName || `Out ${p.outputNumber}`}</strong
                >`
          }
          <div class="cell-sub">
            ${eff.origin === 'inherited_base' ? html`<span class="badge">House Base</span>` : ''}
            ${eff.origin === 'overridden_base' ? html`<span class="badge badge-warn">Override</span>` : ''}
            ${eff.origin === 'unused_base' ? html`<span class="badge">Unused</span>` : ''}
            ${p.destinationOwner !== 'ours' ? html`<span class="badge">${p.destinationOwner === 'artist' ? 'Artist' : 'Venue'}</span>` : ''}
            ${renderRowIssuePill(rowIssues)}
          </div>
        </td>

        <td>
          ${
            editable
              ? html`<div class="cell-stack">
                  ${
                    mixers.length > 0
                      ? html`<select
                          class="cell-select"
                          aria-label="Output ${p.outputNumber} mixer"
                          title=${selectedMixerName}
                          .value=${p.mixerDeviceId ?? ''}
                          @change=${(e: Event) =>
                            emitSmEvent(this, 'sm-update-output', {
                              patchId: p.id,
                              body: {
                                mixerDeviceId: (e.target as HTMLSelectElement).value || null,
                              },
                            })}
                        >
                          <option value="">— Mixer —</option>
                          ${mixers.map(
                            (m) =>
                              html`<option value=${m.id} ?selected=${p.mixerDeviceId === m.id}>
                                ${m.label}
                              </option>`,
                          )}
                        </select>`
                      : ''
                  }
                  <input
                    type="text"
                    list="mixer-out-labels"
                    class="cell-input"
                    aria-label="Output ${p.outputNumber} console port"
                    placeholder="Out ${p.outputNumber}"
                    .value=${p.mixerOutputLabel}
                    @change=${(e: Event) =>
                      emitSmEvent(this, 'sm-update-output', {
                        patchId: p.id,
                        body: { mixerOutputLabel: (e.target as HTMLInputElement).value },
                      })}
                  />
                </div>`
              : html`${p.mixerOutputLabel || (p.mixerDeviceId ? `Out ${p.outputNumber}` : '—')}`
          }
        </td>

        <td>
          ${
            editable && returnBoxes.length > 0
              ? html`<div class="route-inline">
                  <select
                    class="cell-select"
                    aria-label="Output ${p.outputNumber} return device"
                    title=${p.returnDeviceId ? (returnBoxes.find((d) => d.id === p.returnDeviceId)?.label ?? '') : ''}
                    .value=${p.returnDeviceId ?? ''}
                    @change=${(e: Event) =>
                      this.handleReturnChange(
                        p,
                        (e.target as HTMLSelectElement).value,
                        p.returnChannel != null ? String(p.returnChannel) : '',
                      )}
                  >
                    <option value="">— Direct —</option>
                    ${returnBoxes.map(
                      (d) =>
                        html`<option value=${d.id} ?selected=${p.returnDeviceId === d.id}>
                          ${d.label}
                        </option>`,
                    )}
                  </select>
                  ${
                    p.returnDeviceId
                      ? html`<input
                          type="number"
                          inputmode="numeric"
                          min="1"
                          class="cell-input cell-input-num"
                          aria-label="Output ${p.outputNumber} return channel"
                          placeholder="#"
                          .value=${p.returnChannel != null ? String(p.returnChannel) : ''}
                          @change=${(e: Event) =>
                            this.handleReturnChange(
                              p,
                              p.returnDeviceId ?? '',
                              (e.target as HTMLInputElement).value,
                            )}
                        />`
                      : ''
                  }
                </div>`
              : ''
          }
          ${
            showChainPill
              ? html`<div class="cell-sub">
                  <span class="chain-pill">${eff.chain.summary}</span>
                </div>`
              : !editable && eff.chain.hops.length === 0
                ? html`<span class="sm-muted">—</span>`
                : ''
          }
        </td>

        <td>
          ${
            editable
              ? html`<div class="cell-stack">
                  <input
                    type="text"
                    class="cell-input"
                    aria-label="Output ${p.outputNumber} destination label"
                    placeholder="e.g. FOH Left, DS Center"
                    .value=${p.destinationLabel}
                    @change=${(e: Event) =>
                      emitSmEvent(this, 'sm-update-output', {
                        patchId: p.id,
                        body: { destinationLabel: (e.target as HTMLInputElement).value },
                      })}
                  />
                  <sm-model-picker
                    compact
                    accessible-label="Output ${p.outputNumber} destination model"
                    .models=${pickerData.models}
                    .preferredIds=${pickerData.preferredIds}
                    .categoryNamesById=${pickerData.categoryNamesById}
                    preferred-label="Speakers, IEM & Event Gear"
                    other-label="Other Catalog Models"
                    .value=${p.destinationModelId ?? ''}
                    placeholder="Search speaker / IEM…"
                    empty-label="— Speaker / IEM Model —"
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                      emitSmEvent(this, 'sm-update-output', {
                        patchId: p.id,
                        body: { destinationModelId: e.detail.value || null },
                      })}
                  ></sm-model-picker>
                </div>`
              : html`${
                  [
                    p.destinationLabel,
                    p.destinationModelId ? modelsById.get(p.destinationModelId)?.name : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'
                }`
          }
        </td>

        <td class="cell-center">
          ${
            editable
              ? html`<input
                  type="number"
                  inputmode="numeric"
                  min="0"
                  step="5"
                  class="cell-input cell-input-num"
                  aria-label="Output ${p.outputNumber} cable length feet"
                  placeholder="25"
                  .value=${p.cableLengthFt != null ? String(p.cableLengthFt) : ''}
                  @change=${(e: Event) => {
                    const raw = (e.target as HTMLInputElement).value.trim();
                    emitSmEvent(this, 'sm-update-output', {
                      patchId: p.id,
                      body: { cableLengthFt: raw === '' ? null : Number(raw) },
                    });
                  }}
                />`
              : html`<span class="tabular"
                  >${p.cableLengthFt != null ? `${p.cableLengthFt} ft` : '—'}</span
                >`
          }
        </td>

        <td>
          ${
            editable
              ? html`<input
                  type="text"
                  class="cell-input"
                  aria-label="Output ${p.outputNumber} notes"
                  placeholder="Notes"
                  .value=${p.notes}
                  @change=${(e: Event) =>
                    emitSmEvent(this, 'sm-update-output', {
                      patchId: p.id,
                      body: { notes: (e.target as HTMLInputElement).value },
                    })}
                />`
              : html`${p.notes || '—'}`
          }
        </td>

        ${
          this.canEdit
            ? html`<td>
                <div class="row-actions">
                  ${
                    eff.origin === 'inherited_base'
                      ? html`
                          <button
                            type="button"
                            class="btn btn-sm"
                            @click=${() =>
                              emitSmEvent(this, 'sm-override-output', {
                                basePatch: eff.basePatch,
                                action: 'replace',
                              })}
                          >
                            Override
                          </button>
                          <button
                            type="button"
                            class="btn btn-sm"
                            @click=${() =>
                              emitSmEvent(this, 'sm-override-output', {
                                basePatch: eff.basePatch,
                                action: 'unused',
                              })}
                          >
                            Unused
                          </button>
                        `
                      : html`
                          ${
                            eff.origin !== 'unused_base'
                              ? html`<button
                                  type="button"
                                  class="btn btn-sm"
                                  @click=${() =>
                                    emitSmEvent(this, 'sm-edit-output-details', { patch: p })}
                                >
                                  Details
                                </button>`
                              : ''
                          }
                          <button
                            type="button"
                            class="btn btn-sm ${eff.origin === 'act_only' ? 'btn-danger' : ''}"
                            @click=${() =>
                              emitSmEvent(this, 'sm-delete-output', {
                                patchId: p.id,
                                confirmRequired:
                                  eff.origin === 'act_only' &&
                                  Boolean(p.busName.trim() || p.destinationModelId),
                                label: p.busName.trim() || `Out ${p.outputNumber}`,
                              })}
                          >
                            ${eff.origin === 'act_only' ? 'Del' : 'Revert'}
                          </button>
                        `
                  }
                </div>
              </td>`
            : ''
        }
      </tr>
    `;
  }

  protected override render() {
    const modelsById = new Map(this.models.map((m) => [m.id, m]));
    const selectedIds = new Set(
      this.effectiveOutputs
        .map((e) => e.patch.destinationModelId)
        .filter((id): id is string => Boolean(id)),
    );
    const pickerData = sortModelsForPatch(
      this.models,
      this.categories,
      this.eventModelIds,
      OUTPUT_PREFERRED_SCHEMAS,
      selectedIds,
    );
    const mixers = this.devices.filter((d) => d.role === 'mixer');
    const returnBoxes = this.devices.filter((d) => d.role !== 'mixer');
    const suggestedOutLabels = mixers[0]
      ? getDeviceChannelCapabilities(mixers[0], modelsById.get(mixers[0].modelId)).outputPortLabels
      : [];

    const issuesByPatch = new Map<string, PatchValidationIssue[]>();
    for (const iss of this.issues) {
      if (iss.patchKind !== 'output' || !iss.patchId) continue;
      if (iss.actId && iss.actId !== this.act.id) continue;
      const list = issuesByPatch.get(iss.patchId) ?? [];
      list.push(iss);
      issuesByPatch.set(iss.patchId, list);
    }

    return html`
      <section class="card">
        <div class="section-head">
          <h2>
            Output / Mix Patch (${this.effectiveOutputs.filter((e) => e.isActive).length} active)
          </h2>
          ${
            this.canEdit
              ? html`<div class="act-actions">
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    @click=${() => emitSmEvent(this, 'sm-add-output')}
                  >
                    + Add Output
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => emitSmEvent(this, 'sm-add-stereo-output')}
                  >
                    + Stereo Out
                  </button>
                </div>`
              : ''
          }
        </div>

        <datalist id="mixer-out-labels">
          ${[
            ...new Set([
              ...suggestedOutLabels,
              'Main L',
              'Main R',
              'Aux 1',
              'Aux 2',
              'Aux 3',
              'Aux 4',
            ]),
          ].map((lbl) => html`<option value=${lbl}></option>`)}
        </datalist>

        ${
          this.effectiveOutputs.length === 0
            ? html`<div class="patch-table-empty">
                No output buses patched
                yet.${this.canEdit ? ' Add Main L/R, subs, wedges, or IEM mixes.' : ''}
              </div>`
            : html`<div
                tabindex="0"
                role="region"
                aria-label="Output Patch Table"
                class="table-wrap"
              >
                <table
                  class="patch-table patch-table-fixed ${this.canEdit ? '' : 'patch-table-readonly'}"
                >
                  <thead>
                    <tr>
                      <th class="col-ch" scope="col">Out</th>
                      <th scope="col" class="col-out-bus">Bus / Mix</th>
                      <th scope="col" class="col-out-console">Console Output</th>
                      <th scope="col" class="col-out-chain">Return Chain</th>
                      <th scope="col" class="col-out-dest">Destination Gear</th>
                      <th scope="col" class="col-patch-len">Len (ft)</th>
                      <th scope="col">Notes</th>
                      ${this.canEdit ? html`<th scope="col" class="col-patch-actions">Actions</th>` : ''}
                    </tr>
                  </thead>
                  <tbody>
                    ${this.effectiveOutputs.map((eff) =>
                      this.renderRow(
                        eff,
                        modelsById,
                        mixers,
                        returnBoxes,
                        pickerData,
                        issuesByPatch.get(eff.patch.id) ?? [],
                      ),
                    )}
                  </tbody>
                </table>
              </div>`
        }
      </section>
    `;
  }
}

if (!customElements.get('sm-event-patch-outputs')) {
  customElements.define('sm-event-patch-outputs', SmEventPatchOutputs);
}
