// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Top workspace header (`<sm-event-patch-header>`) for the Event Patch List:
 * scrollable Act / Festival Base / Changeover Matrix tablist, Named Multi-Hop
 * Patch Devices strip with quick-add chips, and collapsible Hardware Validation banner.
 */

import type {
  EventPatchDeviceRole,
  EventPatchSheetPayload,
  ItemModel,
  ResolvedActPatches,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';

/** Act switcher, Named Patch Devices strip, and Validation banner (`<sm-event-patch-header>`). */
export class SmEventPatchHeader extends LitElement {
  public static override styles = [baseControlStyles, eventPatchStyles];

  public static override properties = {
    sheet: { attribute: false },
    resolvedAll: { attribute: false },
    activeResolved: { attribute: false },
    models: { attribute: false },
    quickImport: { attribute: false },
    selectedView: { type: String },
    canEditPatch: { type: Boolean },
    validationExpanded: { state: true },
  };

  public sheet!: EventPatchSheetPayload;
  public resolvedAll: readonly ResolvedActPatches[] = [];
  public activeResolved: ResolvedActPatches | null = null;
  public models: readonly ItemModel[] = [];
  public quickImport: readonly {
    readonly model: ItemModel;
    readonly suggestedRole: EventPatchDeviceRole;
  }[] = [];
  public selectedView = '';
  public canEditPatch = false;

  private validationExpanded = false;

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected override render() {
    const sheet = this.sheet;
    const modelsById = new Map(this.models.map((m) => [m.id, m]));
    const devicesById = new Map(sheet.devices.map((d) => [d.id, d]));
    const hasBase = sheet.acts.some((a) => a.actKind === 'festival_base');
    const errCount = sheet.validation.filter((v) => v.severity === 'error').length;
    const warnCount = sheet.validation.filter((v) => v.severity === 'warning').length;
    const infoCount = sheet.validation.filter((v) => v.severity === 'info').length;
    const totalDelta =
      sheet.rollup.gearDemand.reduce((sum, g) => sum + g.deltaToAdd, 0) +
      sheet.rollup.standDemand.reduce((sum, st) => sum + st.deltaToAdd, 0);

    return html`
      <div class="patch-stack">
        <div class="act-bar">
          <div role="tablist" aria-label="Event Acts and Changeover Matrix" class="act-tablist">
            ${this.resolvedAll.map(
              (r) => html`
                <button
                  type="button"
                  role="tab"
                  class="act-tab"
                  aria-selected=${String(this.selectedView === r.act.id)}
                  @click=${() => this.emit('sm-select-view', { view: r.act.id })}
                >
                  ${r.act.actKind === 'festival_base' ? `★ ${r.act.name}` : r.act.name}
                  <span style="opacity:0.7;font-size:0.78rem;margin-left:0.2rem"
                    >(${r.inputs.filter((i) => i.isActive).length})</span
                  >
                </button>
              `,
            )}
            ${
              this.resolvedAll.length >= 2
                ? html`<button
                    type="button"
                    role="tab"
                    class="act-tab"
                    aria-selected=${String(this.selectedView === '__matrix__')}
                    @click=${() => this.emit('sm-select-view', { view: '__matrix__' })}
                  >
                    Changeover Matrix
                  </button>`
                : ''
            }
          </div>

          <div class="act-actions">
            ${
              this.canEditPatch
                ? html`
                    <button
                      type="button"
                      class="btn btn-sm"
                      @click=${() => this.emit('sm-open-add-act')}
                    >
                      + Add Act
                    </button>
                    ${
                      !hasBase
                        ? html`<button
                            type="button"
                            class="btn btn-sm"
                            @click=${() => this.emit('sm-enable-festival-base')}
                          >
                            Enable Festival Base
                          </button>`
                        : ''
                    }
                    ${
                      this.activeResolved
                        ? html`
                            <button
                              type="button"
                              class="btn btn-sm"
                              @click=${() =>
                                this.emit('sm-open-clone-act', { act: this.activeResolved?.act })}
                            >
                              Clone Act
                            </button>
                            <button
                              type="button"
                              class="btn btn-sm"
                              @click=${() =>
                                this.emit('sm-open-rename-act', { act: this.activeResolved?.act })}
                            >
                              Rename
                            </button>
                            ${
                              sheet.acts.length > 1
                                ? html`<button
                                    type="button"
                                    class="btn btn-sm btn-danger"
                                    @click=${() =>
                                      this.emit('sm-request-delete-act', {
                                        actId: this.activeResolved?.act.id,
                                      })}
                                  >
                                    Delete Act
                                  </button>`
                                : ''
                            }
                          `
                        : ''
                    }
                  `
                : ''
            }
            <button
              type="button"
              class="btn btn-sm ${totalDelta > 0 ? 'btn-primary' : ''}"
              @click=${() => this.emit('sm-open-rollup')}
            >
              Rollup &amp; Sync${totalDelta > 0 ? ` (+${totalDelta})` : ''}
            </button>
            <button
              type="button"
              class="btn btn-sm"
              @click=${() => this.emit('sm-print-patch-sheet')}
            >
              Print Patch Sheet
            </button>
          </div>
        </div>

        <section class="card">
          <div class="section-head">
            <h2>Patch Devices &amp; Multi-Hop Topology (${sheet.devices.length})</h2>
            ${
              this.canEditPatch
                ? html`<button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => this.emit('sm-open-device-modal', { device: null })}
                  >
                    + Add Patch Device
                  </button>`
                : ''
            }
          </div>

          ${
            sheet.devices.length === 0
              ? html`<div style="font-size:0.84rem;color:var(--sm-text-muted)">
                  No mixers, stageboxes, or subsnakes placed yet. Add devices to enable multi-hop
                  signal routing, channel capacity checks, and cable trunk verification.
                </div>`
              : html`<div class="device-strip">
                  ${sheet.devices.map((dev) => {
                    const mod = modelsById.get(dev.modelId);
                    const up = dev.upstreamDeviceId ? devicesById.get(dev.upstreamDeviceId) : null;
                    return html`
                      <div class="device-chip">
                        <div class="device-chip-head">
                          <strong>${dev.label}</strong>
                          <span class="badge">${dev.role}</span>
                        </div>
                        <div class="device-chip-meta">${mod?.name ?? dev.modelId}</div>
                        ${
                          up
                            ? html`<div class="device-chip-route">
                                →
                                ${up.label}${dev.upstreamStartChannel ? ` Ch ${dev.upstreamStartChannel}+` : ''}${dev.trunkLengthFt ? ` · ${dev.trunkLengthFt} ft trunk` : ''}
                              </div>`
                            : ''
                        }
                        ${
                          this.canEditPatch
                            ? html`<div style="display:flex;gap:0.3rem;margin-top:0.25rem">
                                <button
                                  type="button"
                                  class="btn btn-sm"
                                  @click=${() => this.emit('sm-open-device-modal', { device: dev })}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  class="btn btn-sm btn-danger"
                                  @click=${() =>
                                    this.emit('sm-request-delete-device', { deviceId: dev.id })}
                                >
                                  Remove
                                </button>
                              </div>`
                            : ''
                        }
                      </div>
                    `;
                  })}
                </div>`
          }
          ${
            this.quickImport.length > 0
              ? html`<div class="quick-import-row">
                  <span>Quick-add from Event Pack List:</span>
                  ${this.quickImport.map(
                    ({ model, suggestedRole }) => html`
                      <button
                        type="button"
                        class="btn btn-sm"
                        @click=${() =>
                          this.emit('sm-quick-import-device', { model, role: suggestedRole })}
                      >
                        + ${model.name} (${suggestedRole})
                      </button>
                    `,
                  )}
                </div>`
              : ''
          }
        </section>

        ${
          sheet.inputPatches.length > 0 ||
          sheet.outputPatches.length > 0 ||
          sheet.devices.length > 0
            ? html`
                <div
                  class="val-banner ${errCount > 0 ? 'has-errors' : warnCount > 0 ? 'has-warnings' : 'all-clear'}"
                >
                  <div
                    class="val-summary"
                    role="button"
                    tabindex="0"
                    aria-expanded=${String(this.validationExpanded)}
                    @click=${() => (this.validationExpanded = !this.validationExpanded)}
                    @keydown=${(e: KeyboardEvent) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        this.validationExpanded = !this.validationExpanded;
                      }
                    }}
                  >
                    <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
                      <strong>Hardware &amp; Cable Validation</strong>
                      ${
                        errCount === 0 && warnCount === 0
                          ? html`<span class="badge badge-ok">All Checks Clear</span>`
                          : html`
                              ${errCount > 0 ? html`<span class="badge badge-danger">${errCount} error${errCount === 1 ? '' : 's'}</span>` : ''}
                              ${warnCount > 0 ? html`<span class="badge badge-warn">${warnCount} warning${warnCount === 1 ? '' : 's'}</span>` : ''}
                              ${infoCount > 0 ? html`<span class="badge">${infoCount} info</span>` : ''}
                            `
                      }
                    </div>
                    ${
                      sheet.validation.length > 0
                        ? html`<span style="font-size:0.8rem;color:var(--sm-text-muted)">
                            ${this.validationExpanded ? 'Hide details ▲' : 'Show details ▼'}
                          </span>`
                        : ''
                    }
                  </div>
                  ${
                    this.validationExpanded && sheet.validation.length > 0
                      ? html`<ul class="val-list">
                          ${sheet.validation.map(
                            (iss) => html`
                              <li class="val-item">
                                <span
                                  class="badge ${iss.severity === 'error' ? 'badge-danger' : iss.severity === 'warning' ? 'badge-warn' : ''}"
                                >
                                  ${iss.severity.toUpperCase()}
                                </span>
                                <span>
                                  ${iss.actName ? html`<strong>${iss.actName}:</strong> ` : ''}${iss.message}
                                </span>
                              </li>
                            `,
                          )}
                        </ul>`
                      : ''
                  }
                </div>
              `
            : ''
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-event-patch-header')) {
  customElements.define('sm-event-patch-header', SmEventPatchHeader);
}
