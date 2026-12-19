// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Hybrid inline Input Patch Table (`<sm-event-patch-inputs>`) supporting fast inline
 * edits, `Festival Base` inheritance (`Override`, `Unused`, `Revert`), structured
 * shared-stand chips, live multi-hop signal chain summaries, and row-level diagnostics.
 */

import {
  formatPatchStandDisplay,
  type Category,
  type EffectiveInputPatch,
  type EventAct,
  type EventInputPatch,
  type EventPatchDevice,
  type ItemModel,
  type PatchStandType,
  type PatchValidationIssue,
  type SpecSchemaKey,
  type StandTypeRecord,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { emitSmEvent } from '../../../lib/events.js';
import {
  buildInputDeviceRouteBody,
  buildInputModelUpdateBody,
  groupPatchIssuesById,
  renderInputPatchBadges,
  renderInputPatchHeader,
  renderRowIssuePill,
  renderStandTypeOptions,
  sortModelsForPatch,
  type PatchModelPickerData,
} from './event-patch-mappers.js';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';
import { eventPatchTableStyles } from './sm-event-patch-table.css.js';
import '@stagemanifest/ui/define/sm-model-picker';

const INPUT_PREFERRED_SCHEMAS: ReadonlySet<SpecSchemaKey> = new Set(['microphone', 'wireless']);

/**
 * Event Input Patch inline table (`<sm-event-patch-inputs>`).
 *
 * @fires sm-add-input
 * @fires sm-add-blank-inputs
 * @fires sm-open-stereo-input
 * @fires sm-update-input
 * @fires sm-override-input
 * @fires sm-delete-input
 * @fires sm-edit-input-details
 */
export class SmEventPatchInputs extends LitElement {
  public static override styles = [baseControlStyles, eventPatchStyles, eventPatchTableStyles];

  public static override properties = {
    act: { attribute: false },
    effectiveInputs: { attribute: false },
    devices: { attribute: false },
    models: { attribute: false },
    categories: { attribute: false },
    eventModelIds: { attribute: false },
    issues: { attribute: false },
    standTypes: { attribute: false },
    canEdit: { type: Boolean },
  };

  public act!: EventAct;
  public effectiveInputs: readonly EffectiveInputPatch[] = [];
  public devices: readonly EventPatchDevice[] = [];
  public models: readonly ItemModel[] = [];
  public standTypes: readonly StandTypeRecord[] = [];
  public categories: readonly Category[] = [];
  public eventModelIds: ReadonlySet<string> = new Set();
  public issues: readonly PatchValidationIssue[] = [];
  public canEdit = false;

  private handleDeviceRouteChange(
    patch: EventInputPatch,
    deviceId: string,
    chVal: string,
    deviceChanged = false,
  ): void {
    let resolvedCh = chVal;
    if (deviceChanged && deviceId) {
      const used = new Set<number>();
      for (const eff of this.effectiveInputs) {
        if (eff.patch.id === patch.id || eff.origin === 'unused_base') continue;
        const p = eff.patch;
        if (p.entryDeviceId === deviceId && p.entryChannel != null) used.add(p.entryChannel);
        else if (!p.entryDeviceId && p.mixerDeviceId === deviceId && p.mixerChannel != null) {
          used.add(p.mixerChannel);
        }
      }
      const preferred = Number(chVal) || patch.channelNumber;
      if (preferred >= 1 && !used.has(preferred)) {
        resolvedCh = String(preferred);
      } else {
        let next = 1;
        while (used.has(next)) next += 1;
        resolvedCh = String(next);
      }
    }
    emitSmEvent(this, 'sm-update-input', {
      patchId: patch.id,
      body: buildInputDeviceRouteBody(this.devices, patch, deviceId, resolvedCh),
    });
  }

  private renderRow(
    eff: EffectiveInputPatch,
    modelsById: ReadonlyMap<string, ItemModel>,
    pickerData: PatchModelPickerData,
    rowIssues: readonly PatchValidationIssue[],
  ) {
    const p = eff.patch;
    const hasError = rowIssues.some((i) => i.severity === 'error');
    const hasWarn = rowIssues.some((i) => i.severity === 'warning');
    const editable =
      this.canEdit && eff.origin !== 'inherited_base' && eff.origin !== 'unused_base';
    const routeDevId = p.entryDeviceId ?? p.mixerDeviceId ?? '';
    const routeCh = p.entryDeviceId ? (p.entryChannel ?? '') : (p.mixerChannel ?? '');
    const standDisplay = formatPatchStandDisplay(p, this.effectiveInputs, this.standTypes);
    const isUnused = eff.origin === 'unused_base';
    const selectedModelName = p.gearModelId ? (modelsById.get(p.gearModelId)?.name ?? '') : '';
    const selectedDevName = routeDevId
      ? (this.devices.find((d) => d.id === routeDevId)?.label ?? '')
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
                  aria-label="Channel ${p.channelNumber} number"
                  .value=${String(p.channelNumber)}
                  @change=${(e: Event) => {
                    const input = e.target as HTMLInputElement;
                    const v = Math.max(1, Math.trunc(Number(input.value) || p.channelNumber));
                    input.value = String(v);
                    if (v !== p.channelNumber) {
                      emitSmEvent(this, 'sm-update-input', {
                        patchId: p.id,
                        body: { channelNumber: v },
                      });
                    }
                  }}
                />`
              : html`${p.channelNumber}`
          }
        </th>

        <td>
          ${
            editable
              ? html`<input
                  type="text"
                  class="cell-input"
                  aria-label="Channel ${p.channelNumber} source"
                  title=${p.sourceName}
                  placeholder="e.g. Kick, Lead Vox"
                  .value=${p.sourceName}
                  @change=${(e: Event) =>
                    emitSmEvent(this, 'sm-update-input', {
                      patchId: p.id,
                      body: { sourceName: (e.target as HTMLInputElement).value },
                    })}
                />`
              : html`<strong class=${isUnused ? 'unused-text' : ''}
                  >${p.sourceName || `Ch ${p.channelNumber}`}</strong
                >`
          }
          <div class="cell-sub">${renderInputPatchBadges(eff)}${renderRowIssuePill(rowIssues)}</div>
        </td>

        <td>
          ${
            editable
              ? html`<sm-model-picker
                  compact
                  accessible-label="Channel ${p.channelNumber} mic or DI"
                  .models=${pickerData.models}
                  .preferredIds=${pickerData.preferredIds}
                  .categoryNamesById=${pickerData.categoryNamesById}
                  preferred-label="Mics, Wireless & Event Gear"
                  other-label="Other Catalog Models"
                  .value=${p.gearModelId ?? ''}
                  placeholder="Search mic / DI…"
                  empty-label="— No Mic / DI —"
                  @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                    emitSmEvent(this, 'sm-update-input', {
                      patchId: p.id,
                      body: buildInputModelUpdateBody(modelsById, e.detail.value || null),
                    })}
                ></sm-model-picker>`
              : html`<span class=${isUnused ? 'unused-text' : ''}
                  >${selectedModelName || '—'}</span
                >`
          }
        </td>

        <td class="cell-center">
          <button
            type="button"
            class="phantom-toggle ${p.phantom48v ? 'is-on' : ''}"
            aria-pressed=${String(p.phantom48v)}
            aria-label="Channel ${p.channelNumber} 48V phantom power"
            ?disabled=${!editable}
            @click=${() =>
              emitSmEvent(this, 'sm-update-input', {
                patchId: p.id,
                body: { phantom48v: !p.phantom48v },
              })}
          >
            ${p.phantom48v ? '48V' : 'Off'}
          </button>
        </td>

        <td>
          ${
            p.sharedStandWithPatchId
              ? html`<div class="shared-stand-pill" title=${standDisplay}>
                  <span class="shared-stand-text">${standDisplay}</span>
                  ${
                    editable
                      ? html`<button
                          type="button"
                          class="link-btn"
                          aria-label="Unlink shared stand"
                          title="Clear shared stand"
                          @click=${() =>
                            emitSmEvent(this, 'sm-update-input', {
                              patchId: p.id,
                              body: { sharedStandWithPatchId: null },
                            })}
                        >
                          ×
                        </button>`
                      : ''
                  }
                </div>`
              : editable
                ? html`<select
                      class="cell-select"
                      aria-label="Channel ${p.channelNumber} stand type"
                      title=${standDisplay}
                      .value=${p.standType}
                      @change=${(e: Event) =>
                        emitSmEvent(this, 'sm-update-input', {
                          patchId: p.id,
                          body: {
                            standType: (e.target as HTMLSelectElement).value as PatchStandType,
                          },
                        })}
                    >
                      ${renderStandTypeOptions(p.standType, this.standTypes)}
                    </select>
                    ${p.standNote ? html`<div class="cell-sub">${p.standNote}</div>` : ''}`
                : html`<span class=${isUnused ? 'unused-text' : ''}>${standDisplay}</span>`
          }
        </td>

        <td>
          ${
            editable && this.devices.length > 0
              ? html`<div class="route-inline">
                  <select
                    class="cell-select"
                    aria-label="Channel ${p.channelNumber} stage or mixer device"
                    title=${selectedDevName}
                    .value=${routeDevId}
                    @change=${(e: Event) =>
                      this.handleDeviceRouteChange(
                        p,
                        (e.target as HTMLSelectElement).value,
                        String(routeCh),
                        true,
                      )}
                  >
                    <option value="">— Direct / Unrouted —</option>
                    ${this.devices.map(
                      (d) =>
                        html`<option value=${d.id} ?selected=${routeDevId === d.id}>
                          ${d.label}
                        </option>`,
                    )}
                  </select>
                  ${
                    routeDevId
                      ? html`<input
                          type="number"
                          inputmode="numeric"
                          min="1"
                          class="cell-input cell-input-num"
                          aria-label="Channel ${p.channelNumber} device input number"
                          placeholder="#"
                          .value=${routeCh === '' ? '' : String(routeCh)}
                          @change=${(e: Event) =>
                            this.handleDeviceRouteChange(
                              p,
                              routeDevId,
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

        <td class="cell-center">
          ${
            editable
              ? html`<input
                  type="number"
                  inputmode="numeric"
                  min="0"
                  step="5"
                  class="cell-input cell-input-num"
                  aria-label="Channel ${p.channelNumber} cable length feet"
                  placeholder="25"
                  .value=${p.cableLengthFt != null ? String(p.cableLengthFt) : ''}
                  @change=${(e: Event) => {
                    const raw = (e.target as HTMLInputElement).value.trim();
                    emitSmEvent(this, 'sm-update-input', {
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
                  aria-label="Channel ${p.channelNumber} notes"
                  placeholder="Notes"
                  .value=${p.notes}
                  @change=${(e: Event) =>
                    emitSmEvent(this, 'sm-update-input', {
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
                              emitSmEvent(this, 'sm-override-input', {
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
                              emitSmEvent(this, 'sm-override-input', {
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
                                    emitSmEvent(this, 'sm-edit-input-details', { patch: p })}
                                >
                                  Details
                                </button>`
                              : ''
                          }
                          <button
                            type="button"
                            class="btn btn-sm ${eff.origin === 'act_only' ? 'btn-danger' : ''}"
                            @click=${() =>
                              emitSmEvent(this, 'sm-delete-input', {
                                patchId: p.id,
                                confirmRequired:
                                  eff.origin === 'act_only' &&
                                  Boolean(p.sourceName.trim() || p.gearModelId),
                                label: p.sourceName.trim() || `Ch ${p.channelNumber}`,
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
      this.effectiveInputs
        .map((e) => e.patch.gearModelId)
        .filter((id): id is string => Boolean(id)),
    );
    const pickerData = sortModelsForPatch(
      this.models,
      this.categories,
      this.eventModelIds,
      INPUT_PREFERRED_SCHEMAS,
      selectedIds,
    );
    const issuesByPatch = groupPatchIssuesById(this.issues, 'input', this.act.id);

    return html`
      <section class="card">
        ${renderInputPatchHeader({
          activeCount: this.effectiveInputs.filter((e) => e.isActive).length,
          canEdit: this.canEdit,
          onAddChannel: () => emitSmEvent(this, 'sm-add-input'),
          onAddStereoPair: () => emitSmEvent(this, 'sm-open-stereo-input'),
          onAddBlank: () => emitSmEvent(this, 'sm-add-blank-inputs', { count: 4 }),
        })}
        ${
          this.effectiveInputs.length === 0
            ? html`<div class="patch-table-empty">
                No input channels
                yet.${this.canEdit ? ' Click "+ Add Channel" or "+ Add Stereo Pair" to begin.' : ''}
              </div>`
            : html`<div
                tabindex="0"
                role="region"
                aria-label="Input Patch Table"
                class="table-wrap"
              >
                <table
                  class="patch-table patch-table-fixed ${this.canEdit ? '' : 'patch-table-readonly'}"
                >
                  <thead>
                    <tr>
                      <th class="col-ch" scope="col">Ch</th>
                      <th scope="col" class="col-in-source">Source</th>
                      <th scope="col" class="col-in-mic">Mic / DI</th>
                      <th scope="col" class="col-in-48v">48V</th>
                      <th scope="col" class="col-in-stand">Stand / Mount</th>
                      <th scope="col" class="col-in-chain">Stage / Signal Chain</th>
                      <th scope="col" class="col-patch-len">Len (ft)</th>
                      <th scope="col">Notes</th>
                      ${this.canEdit ? html`<th scope="col" class="col-patch-actions">Actions</th>` : ''}
                    </tr>
                  </thead>
                  <tbody>
                    ${this.effectiveInputs.map((eff) =>
                      this.renderRow(
                        eff,
                        modelsById,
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

if (!customElements.get('sm-event-patch-inputs')) {
  customElements.define('sm-event-patch-inputs', SmEventPatchInputs);
}
