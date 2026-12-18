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
  type PatchValidationIssue,
  type SpecSchemaKey,
  type StandTypeRecord,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import {
  buildInputDeviceRouteBody,
  buildInputModelUpdateBody,
  renderInputPatchBadges,
  renderRowIssuePill,
  renderStandTypeOptions,
  sortModelsForPatch,
  type PatchModelPickerData,
} from './event-patch-mappers.js';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';
import { eventPatchTableStyles } from './sm-event-patch-table.css.js';
import '@stagemanifest/ui/define/sm-model-picker';

const INPUT_PREFERRED_SCHEMAS: ReadonlySet<SpecSchemaKey> = new Set(['microphone', 'wireless']);

/** Event Input Patch inline table (`<sm-event-patch-inputs>`). */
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

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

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
    this.emit('sm-update-input', {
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
                      this.emit('sm-update-input', { patchId: p.id, body: { channelNumber: v } });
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
                    this.emit('sm-update-input', {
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
                    this.emit('sm-update-input', {
                      patchId: p.id,
                      body: buildInputModelUpdateBody(modelsById, e.detail.value || null),
                    })}
                ></sm-model-picker>`
              : html`<span class=${isUnused ? 'unused-text' : ''}
                  >${selectedModelName || '—'}</span
                >`
          }
        </td>

        <td style="text-align:center">
          <button
            type="button"
            class="phantom-toggle ${p.phantom48v ? 'is-on' : ''}"
            aria-pressed=${String(p.phantom48v)}
            aria-label="Channel ${p.channelNumber} 48V phantom power"
            ?disabled=${!editable}
            @click=${() =>
              this.emit('sm-update-input', { patchId: p.id, body: { phantom48v: !p.phantom48v } })}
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
                            this.emit('sm-update-input', {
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
                        this.emit('sm-update-input', {
                          patchId: p.id,
                          body: { standType: (e.target as HTMLSelectElement).value },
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
                ? html`<span style="color:var(--sm-text-muted)">—</span>`
                : ''
          }
        </td>

        <td style="text-align:center">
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
                    this.emit('sm-update-input', {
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
                    this.emit('sm-update-input', {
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
                              this.emit('sm-override-input', {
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
                              this.emit('sm-override-input', {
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
                                  @click=${() => this.emit('sm-edit-input-details', { patch: p })}
                                >
                                  Details
                                </button>`
                              : ''
                          }
                          <button
                            type="button"
                            class="btn btn-sm ${eff.origin === 'act_only' ? 'btn-danger' : ''}"
                            @click=${() =>
                              this.emit('sm-delete-input', {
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
    const issuesByPatch = new Map<string, PatchValidationIssue[]>();
    for (const iss of this.issues) {
      if (iss.patchKind !== 'input' || !iss.patchId) continue;
      if (iss.actId && iss.actId !== this.act.id) continue;
      const list = issuesByPatch.get(iss.patchId) ?? [];
      list.push(iss);
      issuesByPatch.set(iss.patchId, list);
    }

    return html`
      <section class="card">
        <div class="section-head">
          <h2>Input Patch (${this.effectiveInputs.filter((e) => e.isActive).length} active)</h2>
          ${
            this.canEdit
              ? html`<div class="act-actions">
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    @click=${() => this.emit('sm-add-input')}
                  >
                    + Add Channel
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => this.emit('sm-open-stereo-input')}
                  >
                    + Add Stereo Pair
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => this.emit('sm-add-blank-inputs', { count: 4 })}
                  >
                    + 4 Blank
                  </button>
                </div>`
              : ''
          }
        </div>

        ${
          this.effectiveInputs.length === 0
            ? html`<div style="color:var(--sm-text-muted);font-size:0.88rem;padding:0.5rem 0">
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
                      <th scope="col" style="width:13%">Source</th>
                      <th scope="col" style="width:18%">Mic / DI</th>
                      <th scope="col" style="width:54px;text-align:center">48V</th>
                      <th scope="col" style="width:17%">Stand / Mount</th>
                      <th scope="col" style="width:18%">Stage / Signal Chain</th>
                      <th scope="col" style="width:68px;text-align:center">Len (ft)</th>
                      <th scope="col">Notes</th>
                      ${this.canEdit ? html`<th scope="col" style="width:114px;text-align:right">Actions</th>` : ''}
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
