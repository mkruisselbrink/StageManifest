// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Hybrid inline Input Patch Table (`<sm-event-patch-inputs>`) supporting fast inline
 * edits, `Festival Base` inheritance (`Override`, `Unused`, `Revert`), structured
 * shared-stand chips, live multi-hop signal chain summaries, and row-level diagnostics.
 */

import {
  formatPatchStandDisplay,
  formatStandTypeLabel,
  MIC_STAND_TYPES,
  type Category,
  type EffectiveInputPatch,
  type EventAct,
  type EventInputPatch,
  type EventPatchDevice,
  type ItemModel,
  type PatchValidationIssue,
  type SpecSchemaKey,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { renderModelOptions, sortModelsForPatch } from './sm-event-patch-helpers.js';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';

const INPUT_PREFERRED_SCHEMAS: ReadonlySet<SpecSchemaKey> = new Set(['microphone', 'wireless']);

/** Event Input Patch inline table (`<sm-event-patch-inputs>`). */
export class SmEventPatchInputs extends LitElement {
  public static override styles = [baseControlStyles, eventPatchStyles];

  public static override properties = {
    act: { attribute: false },
    effectiveInputs: { attribute: false },
    devices: { attribute: false },
    models: { attribute: false },
    categories: { attribute: false },
    eventModelIds: { attribute: false },
    issues: { attribute: false },
    canEdit: { type: Boolean },
  };

  public act!: EventAct;
  public effectiveInputs: readonly EffectiveInputPatch[] = [];
  public devices: readonly EventPatchDevice[] = [];
  public models: readonly ItemModel[] = [];
  public categories: readonly Category[] = [];
  public eventModelIds: ReadonlySet<string> = new Set();
  public issues: readonly PatchValidationIssue[] = [];
  public canEdit = false;

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private handleDeviceRouteChange(patch: EventInputPatch, deviceId: string, chVal: string): void {
    const dev = this.devices.find((d) => d.id === deviceId) ?? null;
    const chNum = chVal.trim() ? Math.max(1, Math.trunc(Number(chVal))) : null;
    if (!dev) {
      this.emit('sm-update-input', {
        patchId: patch.id,
        body: { entryDeviceId: null, entryChannel: null, mixerDeviceId: null, mixerChannel: null },
      });
    } else if (dev.role === 'mixer') {
      this.emit('sm-update-input', {
        patchId: patch.id,
        body: {
          entryDeviceId: null,
          entryChannel: null,
          mixerDeviceId: dev.id,
          mixerChannel: chNum ?? patch.channelNumber,
        },
      });
    } else {
      this.emit('sm-update-input', {
        patchId: patch.id,
        body: {
          entryDeviceId: dev.id,
          entryChannel: chNum ?? 1,
          mixerDeviceId: null,
          mixerChannel: null,
        },
      });
    }
  }

  private renderBadges(eff: EffectiveInputPatch) {
    const p = eff.patch;
    return html`
      ${eff.origin === 'inherited_base' ? html`<span class="badge">House Base</span>` : ''}
      ${eff.origin === 'overridden_base' ? html`<span class="badge badge-warn">Override</span>` : ''}
      ${eff.origin === 'unused_base' ? html`<span class="badge">Unused</span>` : ''}
      ${p.gearOwner !== 'ours' ? html`<span class="badge">${p.gearOwner === 'artist' ? 'Artist' : 'Venue'}</span>` : ''}
      ${p.changeoverMode === 'shared_house' ? html`<span class="badge badge-info">Shared House</span>` : ''}
      ${p.changeoverMode === 'dedicated_prewired' ? html`<span class="badge badge-accent">Dedicated</span>` : ''}
      ${p.routingHops.items.length > 0 ? html`<span class="badge badge-accent">Custom Hops</span>` : ''}
    `;
  }

  private renderRow(
    eff: EffectiveInputPatch,
    modelsById: ReadonlyMap<string, ItemModel>,
    suggested: readonly ItemModel[],
    others: readonly ItemModel[],
    rowIssues: readonly PatchValidationIssue[],
  ) {
    const p = eff.patch;
    const hasError = rowIssues.some((i) => i.severity === 'error');
    const hasWarn = rowIssues.some((i) => i.severity === 'warning');
    const editable =
      this.canEdit && eff.origin !== 'inherited_base' && eff.origin !== 'unused_base';
    const routeDevId = p.entryDeviceId ?? p.mixerDeviceId ?? '';
    const routeCh = p.entryDeviceId ? (p.entryChannel ?? '') : (p.mixerChannel ?? '');
    const standDisplay = formatPatchStandDisplay(p, this.effectiveInputs);
    const issueTitle = rowIssues.map((i) => i.message).join(' | ');

    return html`
      <tr
        class="${eff.origin === 'inherited_base' ? 'row-inherited' : ''} ${eff.origin === 'unused_base' ? 'row-unused' : ''} ${hasError ? 'row-has-error' : ''}"
      >
        <th scope="row" class="col-ch">
          ${
            editable
              ? html`<input
                  type="number"
                  min="1"
                  class="cell-input cell-input-num"
                  style="width:46px;text-align:center"
                  aria-label="Channel number"
                  .value=${String(p.channelNumber)}
                  @change=${(e: Event) => {
                    const v = Math.max(1, Math.trunc(Number((e.target as HTMLInputElement).value)));
                    if (v !== p.channelNumber) {
                      this.emit('sm-update-input', { patchId: p.id, body: { channelNumber: v } });
                    }
                  }}
                />`
              : html`${p.channelNumber}`
          }
          ${
            hasError
              ? html`<span class="issue-dot error" title=${issueTitle}></span>`
              : hasWarn
                ? html`<span class="issue-dot warning" title=${issueTitle}></span>`
                : ''
          }
        </th>

        <td>
          ${
            editable
              ? html`<input
                  type="text"
                  class="cell-input"
                  aria-label="Channel ${p.channelNumber} source"
                  placeholder="e.g. Kick, Lead Vox"
                  .value=${p.sourceName}
                  @change=${(e: Event) =>
                    this.emit('sm-update-input', {
                      patchId: p.id,
                      body: { sourceName: (e.target as HTMLInputElement).value },
                    })}
                />`
              : html`<strong>${p.sourceName || `Ch ${p.channelNumber}`}</strong>`
          }
          <div class="cell-sub">${this.renderBadges(eff)}</div>
        </td>

        <td>
          ${
            editable
              ? html`<select
                  class="cell-select"
                  aria-label="Channel ${p.channelNumber} mic or DI"
                  .value=${p.gearModelId ?? ''}
                  @change=${(e: Event) => {
                    const val = (e.target as HTMLSelectElement).value || null;
                    const mod = val ? modelsById.get(val) : undefined;
                    const body: Record<string, unknown> = { gearModelId: val };
                    if (mod?.specs.phantomPowerRequired !== undefined) {
                      body.phantom48v = mod.specs.phantomPowerRequired;
                    }
                    this.emit('sm-update-input', { patchId: p.id, body });
                  }}
                >
                  ${renderModelOptions(
                    suggested,
                    others,
                    p.gearModelId,
                    'Mics, Wireless & Event Gear',
                    '— Select Mic / DI —',
                  )}
                </select>`
              : html`${p.gearModelId ? (modelsById.get(p.gearModelId)?.name ?? 'Model') : '—'}`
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
              ? html`<div class="shared-stand-pill">
                  <span>${standDisplay}</span>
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
                      .value=${p.standType}
                      @change=${(e: Event) =>
                        this.emit('sm-update-input', {
                          patchId: p.id,
                          body: { standType: (e.target as HTMLSelectElement).value },
                        })}
                    >
                      <option value="none" ?selected=${p.standType === 'none'}>
                        ${formatStandTypeLabel('none')}
                      </option>
                      ${MIC_STAND_TYPES.map(
                        (st) =>
                          html`<option value=${st} ?selected=${p.standType === st}>
                            ${formatStandTypeLabel(st)}
                          </option>`,
                      )}
                      <option value="custom" ?selected=${p.standType === 'custom'}>
                        ${formatStandTypeLabel('custom')}
                      </option>
                    </select>
                    ${p.standNote ? html`<div class="cell-sub">${p.standNote}</div>` : ''}`
                : html`${standDisplay}`
          }
        </td>

        <td>
          ${
            editable && this.devices.length > 0
              ? html`<div class="route-inline">
                  <select
                    class="cell-select"
                    aria-label="Channel ${p.channelNumber} stage or mixer device"
                    .value=${routeDevId}
                    @change=${(e: Event) =>
                      this.handleDeviceRouteChange(
                        p,
                        (e.target as HTMLSelectElement).value,
                        String(routeCh),
                      )}
                  >
                    <option value="">— Direct / Unrouted —</option>
                    ${this.devices.map(
                      (d) =>
                        html`<option value=${d.id} ?selected=${routeDevId === d.id}>
                          ${d.label} (${d.role})
                        </option>`,
                    )}
                  </select>
                  <input
                    type="number"
                    min="1"
                    class="cell-input cell-input-num"
                    aria-label="Channel ${p.channelNumber} device input number"
                    placeholder="Ch"
                    .value=${routeCh === '' ? '' : String(routeCh)}
                    ?disabled=${!routeDevId}
                    @change=${(e: Event) =>
                      this.handleDeviceRouteChange(
                        p,
                        routeDevId,
                        (e.target as HTMLInputElement).value,
                      )}
                  />
                </div>`
              : ''
          }
          ${
            eff.chain.hops.length > 0
              ? html`<div class="cell-sub">
                  <span class="chain-pill">${eff.chain.summary}</span>
                </div>`
              : !editable
                ? html`<span style="color:var(--sm-text-muted)">—</span>`
                : ''
          }
        </td>

        <td>
          ${
            editable
              ? html`<input
                  type="number"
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
                            @click=${() => this.emit('sm-delete-input', { patchId: p.id })}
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
    const { suggested, others } = sortModelsForPatch(
      this.models,
      this.categories,
      this.eventModelIds,
      INPUT_PREFERRED_SCHEMAS,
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
                <table class="patch-table">
                  <thead>
                    <tr>
                      <th class="col-ch" scope="col">Ch</th>
                      <th scope="col" style="min-width:140px">Source</th>
                      <th scope="col" style="min-width:170px">Mic / DI</th>
                      <th scope="col" style="width:62px;text-align:center">48V</th>
                      <th scope="col" style="min-width:165px">Stand / Mount</th>
                      <th scope="col" style="min-width:210px">Stage / Signal Chain</th>
                      <th scope="col" style="width:74px">Len (ft)</th>
                      <th scope="col" style="min-width:120px">Notes</th>
                      ${this.canEdit ? html`<th scope="col" style="width:145px;text-align:right">Actions</th>` : ''}
                    </tr>
                  </thead>
                  <tbody>
                    ${this.effectiveInputs.map((eff) =>
                      this.renderRow(
                        eff,
                        modelsById,
                        suggested,
                        others,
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
