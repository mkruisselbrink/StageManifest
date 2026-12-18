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
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';

function formatPatchDeviceRole(role: EventPatchDeviceRole): string {
  if (role === 'mixer') return 'Mixer';
  if (role === 'stagebox') return 'Stagebox';
  return 'Subsnake';
}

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
    canSyncPackList: { type: Boolean },
    validationExpanded: { state: true },
    devicesCollapsed: { state: true },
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
  public canSyncPackList = false;

  private validationExpanded = false;
  private devicesCollapsed = false;
  private userToggledDevices = false;
  private mobileQuery: MediaQueryList | null = null;
  private readonly handleMobileChange = (e: MediaQueryListEvent): void => {
    if (!this.userToggledDevices) {
      this.devicesCollapsed = e.matches;
    }
  };

  public override connectedCallback(): void {
    super.connectedCallback();
    // Collapse topology strip by default on phone screens so Input Patch channels are immediately visible
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.mobileQuery = window.matchMedia('(max-width: 640px)');
      if (!this.userToggledDevices) {
        this.devicesCollapsed = this.mobileQuery.matches;
      }
      this.mobileQuery.addEventListener('change', this.handleMobileChange);
    }
  }

  public override disconnectedCallback(): void {
    this.mobileQuery?.removeEventListener('change', this.handleMobileChange);
    this.mobileQuery = null;
    super.disconnectedCallback();
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private handleTabKeydown(e: KeyboardEvent, tabIds: readonly string[], idx: number): void {
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabIds.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabIds.length) % tabIds.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabIds.length - 1;
    if (nextIdx < 0) return;
    e.preventDefault();
    const targetId = tabIds[nextIdx];
    if (!targetId) return;
    this.emit('sm-select-view', { view: targetId });
    void this.updateComplete.then(() => {
      const buttons = this.renderRoot.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      buttons[nextIdx]?.focus();
    });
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
      sheet.rollup.standDemand.reduce((sum, st) => sum + st.deltaToAdd, 0) +
      (sheet.rollup.cableDemand ?? []).reduce((sum, c) => sum + c.quantityToAdd, 0);

    const tabIds: string[] = [
      ...this.resolvedAll.map((r) => r.act.id),
      ...(this.resolvedAll.length >= 2 ? ['__matrix__'] : []),
    ];
    const hasShortfalls = totalDelta > 0;
    const valBannerContent = html`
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
    `;

    return html`
      <div class="patch-stack">
        <div class="act-bar">
          ${
            this.resolvedAll.length > 0
              ? html`<div class="act-tablist-wrap">
                  <div
                    role="tablist"
                    aria-label="Event Acts and Changeover Matrix"
                    class="act-tablist"
                  >
                    ${this.resolvedAll.map((r, idx) => {
                      const activeId =
                        this.selectedView === '__matrix__'
                          ? ''
                          : (this.activeResolved?.act.id ?? this.selectedView);
                      const selected = activeId === r.act.id;
                      return html`
                        <button
                          type="button"
                          role="tab"
                          id="patch-tab-${r.act.id}"
                          class="act-tab"
                          tabindex=${selected ? '0' : '-1'}
                          aria-selected=${String(selected)}
                          @click=${() => this.emit('sm-select-view', { view: r.act.id })}
                          @keydown=${(e: KeyboardEvent) => this.handleTabKeydown(e, tabIds, idx)}
                        >
                          ${r.act.actKind === 'festival_base' ? `★ ${r.act.name}` : r.act.name}
                          <span class="act-tab-count"
                            >(${r.inputs.filter((i) => i.isActive).length})</span
                          >
                        </button>
                      `;
                    })}
                    ${
                      this.resolvedAll.length >= 2
                        ? html`<button
                            type="button"
                            role="tab"
                            id="patch-tab-matrix"
                            class="act-tab"
                            tabindex=${this.selectedView === '__matrix__' ? '0' : '-1'}
                            aria-selected=${String(this.selectedView === '__matrix__')}
                            @click=${() => this.emit('sm-select-view', { view: '__matrix__' })}
                            @keydown=${(e: KeyboardEvent) =>
                              this.handleTabKeydown(e, tabIds, tabIds.length - 1)}
                          >
                            Changeover Matrix
                          </button>`
                        : ''
                    }
                  </div>
                </div>`
              : html`<div></div>`
          }

          <div class="act-actions">
            ${
              this.canEditPatch && sheet.acts.length > 0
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
                            ${
                              this.activeResolved.act.actKind !== 'festival_base'
                                ? html`<button
                                    type="button"
                                    class="btn btn-sm"
                                    @click=${() =>
                                      this.emit('sm-open-clone-act', {
                                        act: this.activeResolved?.act,
                                      })}
                                  >
                                    Clone Act
                                  </button>`
                                : ''
                            }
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
                                    style="margin-right:0.35rem"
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
              class="btn btn-sm ${this.canSyncPackList && totalDelta > 0 ? 'btn-primary' : ''}"
              @click=${() => this.emit('sm-open-rollup')}
            >
              ${this.canSyncPackList ? 'Rollup & Sync' : 'Peak Rollup'}${
                totalDelta > 0 ? ` (+${totalDelta})` : ''
              }
            </button>
          </div>
        </div>

        <section class="card">
          <div class="section-head" style=${this.devicesCollapsed ? 'margin-bottom:0' : ''}>
            <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;min-width:0">
              <h2>
                ${
                  this.devicesCollapsed
                    ? `Patch Devices (${sheet.devices.length})`
                    : `Patch Devices & Multi-Hop Topology (${sheet.devices.length})`
                }
              </h2>
              ${
                sheet.devices.length > 0
                  ? html`<button
                      type="button"
                      class="btn btn-sm"
                      aria-expanded=${String(!this.devicesCollapsed)}
                      @click=${() => {
                        this.userToggledDevices = true;
                        this.devicesCollapsed = !this.devicesCollapsed;
                      }}
                    >
                      ${this.devicesCollapsed ? 'Show Topology ▼' : 'Hide ▲'}
                    </button>`
                  : ''
              }
            </div>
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
            this.devicesCollapsed && sheet.devices.length > 0
              ? html`<div
                  style="font-size:0.78rem;color:var(--sm-text-muted);margin-top:0.25rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"
                >
                  ${sheet.devices.map((d) => d.label).join(' · ')}
                </div>`
              : sheet.devices.length === 0
                ? html`<div style="font-size:0.84rem;color:var(--sm-text-muted)">
                    No mixers, stageboxes, or subsnakes placed yet. Add devices to enable multi-hop
                    signal routing, channel capacity checks, and cable trunk verification.
                  </div>`
                : html`<div class="device-strip">
                    ${sheet.devices.map((dev) => {
                      const mod = modelsById.get(dev.modelId);
                      const up = dev.upstreamDeviceId
                        ? devicesById.get(dev.upstreamDeviceId)
                        : null;
                      const showModelSub = mod && mod.name !== dev.label;
                      return html`
                        <div class="device-chip">
                          <div class="device-chip-head">
                            <strong>${dev.label}</strong>
                            <span class="badge">${formatPatchDeviceRole(dev.role)}</span>
                          </div>
                          ${showModelSub ? html`<div class="device-chip-meta">${mod.name}</div>` : ''}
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
                              ? html`<div class="device-chip-actions">
                                  <button
                                    type="button"
                                    class="btn btn-sm"
                                    @click=${() =>
                                      this.emit('sm-open-device-modal', { device: dev })}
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
            !this.devicesCollapsed && this.quickImport.length > 0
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
                        + ${model.name} (${formatPatchDeviceRole(suggestedRole)})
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
                  ${
                    sheet.validation.length > 0
                      ? html`<button
                          type="button"
                          class="val-summary"
                          aria-expanded=${String(this.validationExpanded)}
                          @click=${() => (this.validationExpanded = !this.validationExpanded)}
                        >
                          ${valBannerContent}
                        </button>`
                      : html`<div class="val-summary">${valBannerContent}</div>`
                  }
                  ${
                    this.validationExpanded && sheet.validation.length > 0
                      ? html`
                          <ul class="val-list">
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
                          </ul>
                          ${
                            hasShortfalls || sheet.validation.length > 8
                              ? html`<div
                                  style="margin-top:0.5rem;display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap"
                                >
                                  ${
                                    sheet.validation.length > 8
                                      ? html`<span
                                          style="font-size:0.78rem;color:var(--sm-text-muted)"
                                        >
                                          Scroll list to view all ${sheet.validation.length}
                                          diagnostics
                                        </span>`
                                      : html`<span></span>`
                                  }
                                  ${
                                    hasShortfalls
                                      ? html`<button
                                          type="button"
                                          class="btn btn-sm"
                                          @click=${() => this.emit('sm-open-rollup')}
                                        >
                                          ${this.canSyncPackList ? 'Open Rollup & Sync →' : 'View Peak Rollup →'}
                                        </button>`
                                      : ''
                                  }
                                </div>`
                              : ''
                          }
                        `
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
