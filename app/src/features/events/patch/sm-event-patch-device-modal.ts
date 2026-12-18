// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Add / Edit Named Multi-Hop Patch Device modal (`<sm-event-patch-device-modal>`),
 * reusing `@stagemanifest/ui`'s `<sm-modal>`, `<sm-model-picker>`, and `<sm-unit-picker>`.
 */

import {
  findKitPairedCatTails,
  isCatBoxModel,
  isCatTailsModel,
  type AssetUnit,
  type Category,
  type EventPatchDevice,
  type EventPatchDeviceRole,
  type ItemModel,
  type Kit,
  type KitItem,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { buildPairedCatDevicePayloads, sortPatchDeviceModels } from './event-patch-actions.js';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';
import '@stagemanifest/ui/define/sm-model-picker';
import '@stagemanifest/ui/define/sm-unit-picker';
import '@stagemanifest/ui/define/sm-modal';

/** Named Patch Device create/edit modal (`<sm-event-patch-device-modal>`). */
export class SmEventPatchDeviceModal extends LitElement {
  public static override styles = [baseControlStyles, eventPatchStyles];

  public static override properties = {
    open: { type: Boolean },
    editingDevice: { attribute: false },
    devices: { attribute: false },
    models: { attribute: false },
    categories: { attribute: false },
    units: { attribute: false },
    kits: { attribute: false },
    kitItems: { attribute: false },
    devRole: { state: true },
    devLabel: { state: true },
    devModelId: { state: true },
    devUnitId: { state: true },
    devUpstreamId: { state: true },
    devUpstreamCh: { state: true },
    devUpstreamRetCh: { state: true },
    devTrunkFt: { state: true },
    devNotes: { state: true },
    pairTails: { state: true },
    tailsModelId: { state: true },
    tailsUnitId: { state: true },
    tailsLabel: { state: true },
    tailsMatchedKitName: { state: true },
  };

  public open = false;
  public editingDevice: EventPatchDevice | null = null;
  public devices: readonly EventPatchDevice[] = [];
  public models: readonly ItemModel[] = [];
  public categories: readonly Category[] = [];
  public units: readonly AssetUnit[] = [];
  public kits: readonly Kit[] = [];
  public kitItems: readonly KitItem[] = [];

  private devRole: EventPatchDeviceRole = 'mixer';
  private devLabel = '';
  private devModelId = '';
  private devUnitId = '';
  private devUpstreamId = '';
  private devUpstreamCh = '';
  private devUpstreamRetCh = '';
  private devTrunkFt = '';
  private devNotes = '';
  private pairTails = false;
  private tailsModelId = '';
  private tailsUnitId = '';
  private tailsLabel = '';
  private tailsMatchedKitName = '';

  private applyKitTailsMatch(
    boxModel: ItemModel,
    boxUnitId: string | null,
    activeModels: readonly ItemModel[],
  ): void {
    const kitMatch = findKitPairedCatTails(
      boxModel.id,
      boxUnitId,
      activeModels,
      this.kits,
      this.kitItems,
    );
    if (!kitMatch) {
      this.tailsMatchedKitName = '';
      return;
    }
    this.pairTails = true;
    this.tailsModelId = kitMatch.tailsModel.id;
    this.tailsUnitId = kitMatch.pinnedUnitId ?? '';
    this.tailsLabel = `${this.devLabel.trim() || boxModel.name} Tails`;
    this.tailsMatchedKitName = kitMatch.kitName;
    const primaryMixer = this.devices.find((d) => d.role === 'mixer');
    if (!this.devUpstreamId && primaryMixer) {
      this.devUpstreamId = primaryMixer.id;
      if (!this.devUpstreamCh) this.devUpstreamCh = '1';
    }
    if (!this.devTrunkFt) this.devTrunkFt = '50';
  }

  protected override updated(changed: Map<string, unknown>): void {
    if ((changed.has('open') || changed.has('editingDevice')) && this.open) {
      const d = this.editingDevice;
      this.devRole = d?.role ?? 'mixer';
      this.devLabel = d?.label ?? '';
      this.devModelId = d?.modelId ?? '';
      this.devUnitId = d?.assignedUnitId ?? '';
      this.devUpstreamId = d?.upstreamDeviceId ?? '';
      this.devUpstreamCh = d?.upstreamStartChannel != null ? String(d.upstreamStartChannel) : '';
      this.devUpstreamRetCh =
        d?.upstreamReturnStartChannel != null ? String(d.upstreamReturnStartChannel) : '';
      this.devTrunkFt = d?.trunkLengthFt != null ? String(d.trunkLengthFt) : '';
      this.devNotes = d?.notes ?? '';
      this.pairTails = false;
      this.tailsModelId = '';
      this.tailsUnitId = '';
      this.tailsLabel = '';
      this.tailsMatchedKitName = '';
    }
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
  }

  protected override render() {
    const activeModels = sortPatchDeviceModels(this.models, this.categories);
    const matchingUnits = this.devModelId
      ? this.units.filter((u) => u.modelId === this.devModelId && u.status !== 'retired')
      : [];
    const upstreamOptions = this.devices.filter((d) => d.id !== this.editingDevice?.id);
    const selectedModel = activeModels.find((m) => m.id === this.devModelId);
    const showPairTailsOption = !this.editingDevice && isCatBoxModel(selectedModel);
    const tailsModels = [...activeModels].sort((a, b) => {
      const aT = isCatTailsModel(a) ? 0 : 1;
      const bT = isCatTailsModel(b) ? 0 : 1;
      return aT - bT || a.name.localeCompare(b.name);
    });
    const matchingTailsUnits = this.tailsModelId
      ? this.units.filter((u) => u.modelId === this.tailsModelId && u.status !== 'retired')
      : [];
    const isPairedSubmit = showPairTailsOption && this.pairTails && Boolean(this.tailsModelId);

    return html`
      <sm-modal
        heading=${this.editingDevice ? 'Edit Patch Device' : 'Add Named Patch Device'}
        ?open=${this.open}
        @sm-close=${() => this.close()}
      >
        <form
          id="patch-device-form"
          class="patch-stack"
          @submit=${(e: Event) => {
            e.preventDefault();
            if (!this.devLabel.trim() || !this.devModelId) return;
            const hasUpstream = this.devRole !== 'mixer' && Boolean(this.devUpstreamId);
            if (isPairedSubmit && selectedModel) {
              const paired = buildPairedCatDevicePayloads({
                boxModel: selectedModel,
                boxLabel: this.devLabel,
                boxUnitId: this.devUnitId,
                tailsModelId: this.tailsModelId,
                tailsLabel: this.tailsLabel,
                tailsUnitId: this.tailsUnitId,
                upstreamDeviceId: hasUpstream ? this.devUpstreamId : '',
                upstreamStartCh: this.devUpstreamCh,
                upstreamReturnCh: this.devUpstreamRetCh,
                trunkLengthFt: this.devTrunkFt,
                notes: this.devNotes,
              });
              this.dispatchEvent(
                new CustomEvent('sm-save-device', {
                  detail: { deviceId: null, ...paired },
                  bubbles: true,
                  composed: true,
                }),
              );
              return;
            }
            this.dispatchEvent(
              new CustomEvent('sm-save-device', {
                detail: {
                  deviceId: this.editingDevice?.id ?? null,
                  body: {
                    role: this.devRole,
                    label: this.devLabel.trim(),
                    modelId: this.devModelId,
                    assignedUnitId: this.devUnitId || null,
                    upstreamDeviceId: hasUpstream ? this.devUpstreamId : null,
                    upstreamStartChannel:
                      hasUpstream && this.devUpstreamCh ? Number(this.devUpstreamCh) : null,
                    upstreamReturnStartChannel:
                      hasUpstream && this.devUpstreamRetCh ? Number(this.devUpstreamRetCh) : null,
                    trunkLengthFt:
                      hasUpstream && this.devTrunkFt !== '' ? Number(this.devTrunkFt) : null,
                    notes: this.devNotes,
                  },
                },
                bubbles: true,
                composed: true,
              }),
            );
          }}
        >
          <div class="form-grid">
            <div class="field-group">
              <label for="pd-role">Device Role</label>
              <select
                id="pd-role"
                class="select"
                .value=${this.devRole}
                @change=${(e: Event) => {
                  this.devRole = (e.target as HTMLSelectElement).value as EventPatchDeviceRole;
                  if (this.devRole === 'mixer') {
                    this.devUpstreamId = '';
                    this.devUpstreamCh = '';
                    this.devUpstreamRetCh = '';
                    this.devTrunkFt = '';
                  }
                }}
              >
                <option value="mixer" ?selected=${this.devRole === 'mixer'}>
                  Mixer / Recorder
                </option>
                <option value="stagebox" ?selected=${this.devRole === 'stagebox'}>
                  Digital Stagebox
                </option>
                <option value="subsnake" ?selected=${this.devRole === 'subsnake'}>
                  Subsnake / CAT Box / Tails
                </option>
              </select>
            </div>
            <div class="field-group">
              <label for="pd-label">Stage / Console Label *</label>
              <input
                id="pd-label"
                class="input"
                type="text"
                required
                placeholder="e.g. FOH SQ-5, DX168, SL Drum Subsnake"
                .value=${this.devLabel}
                @input=${(e: Event) => (this.devLabel = (e.target as HTMLInputElement).value)}
              />
            </div>
          </div>

          <div class="field-group">
            <span class="field-label">Catalog Model *</span>
            <sm-model-picker
              accessible-label="Catalog Model"
              .models=${activeModels}
              .value=${this.devModelId}
              placeholder="Search mixer, stagebox, subsnake, or CAT box…"
              @sm-change=${(e: CustomEvent<{ value: string }>) => {
                this.devModelId = e.detail.value;
                this.devUnitId = '';
                const m = activeModels.find((mod) => mod.id === e.detail.value);
                if (!this.devLabel.trim() && m) {
                  this.devLabel = m.name;
                }
                if (!this.editingDevice && m && isCatBoxModel(m)) {
                  if (this.devRole === 'mixer') this.devRole = 'subsnake';
                  this.pairTails = false;
                  this.tailsModelId = '';
                  this.tailsUnitId = '';
                  this.tailsMatchedKitName = '';
                  this.applyKitTailsMatch(m, null, activeModels);
                } else {
                  this.pairTails = false;
                  this.tailsMatchedKitName = '';
                }
              }}
            ></sm-model-picker>
          </div>

          ${
            showPairTailsOption
              ? html`<div
                  class="patch-stack"
                  style="padding:0.65rem 0.75rem;border:1px solid var(--sm-border);border-radius:var(--sm-radius-sm);background:var(--sm-surface-raised)"
                >
                  <label
                    style="display:flex;align-items:center;gap:0.5rem;font-weight:500;flex-wrap:wrap"
                  >
                    <input
                      type="checkbox"
                      .checked=${this.pairTails}
                      @change=${(e: Event) => {
                        this.pairTails = (e.target as HTMLInputElement).checked;
                        if (this.pairTails && !this.tailsModelId && selectedModel) {
                          this.applyKitTailsMatch(
                            selectedModel,
                            this.devUnitId || null,
                            activeModels,
                          );
                        }
                        if (this.pairTails && !this.tailsLabel.trim()) {
                          this.tailsLabel = `${this.devLabel.trim() || 'CAT Box'} Tails`;
                        }
                      }}
                    />
                    Also add console-end CAT Tails (auto-chained)
                    ${
                      this.tailsMatchedKitName
                        ? html`<span class="badge">From kit "${this.tailsMatchedKitName}"</span>`
                        : ''
                    }
                  </label>
                  ${
                    this.pairTails
                      ? html`
                          <div class="form-grid">
                            <div class="field-group">
                              <span class="field-label">Console-End CAT Tails Model *</span>
                              <sm-model-picker
                                accessible-label="Console-End CAT Tails Model"
                                .models=${tailsModels}
                                .value=${this.tailsModelId}
                                placeholder="Select matching CAT Tails…"
                                @sm-change=${(e: CustomEvent<{ value: string }>) => {
                                  this.tailsModelId = e.detail.value;
                                  this.tailsUnitId = '';
                                }}
                              ></sm-model-picker>
                            </div>
                            <div class="field-group">
                              <label for="pd-tails-label">CAT Tails Label</label>
                              <input
                                id="pd-tails-label"
                                class="input"
                                type="text"
                                placeholder="e.g. CAT Box A Tails"
                                .value=${this.tailsLabel}
                                @input=${(e: Event) =>
                                  (this.tailsLabel = (e.target as HTMLInputElement).value)}
                              />
                            </div>
                          </div>
                          ${
                            matchingTailsUnits.length > 0
                              ? html`<div class="field-group">
                                  <span class="field-label"
                                    >Specific CAT Tails Unit (optional)</span
                                  >
                                  <sm-unit-picker
                                    accessible-label="Assigned CAT Tails Unit"
                                    .units=${matchingTailsUnits}
                                    .models=${activeModels}
                                    .value=${this.tailsUnitId}
                                    placeholder="Any available unit of this model"
                                    @sm-change=${(e: CustomEvent<{ value: string }>) => {
                                      this.tailsUnitId = e.detail.value;
                                    }}
                                  ></sm-unit-picker>
                                </div>`
                              : ''
                          }
                          <div style="font-size:0.78rem;color:var(--sm-text-muted)">
                            Creates both devices wired as
                            <strong>${this.devLabel.trim() || 'CAT Box'}</strong>
                            —(${this.devTrunkFt || '50'} ft Cat6)—▶
                            <strong>${this.tailsLabel.trim() || 'CAT Tails'}</strong>
                            —(built-in fanout)—▶ upstream mixer/device.
                          </div>
                        `
                      : ''
                  }
                </div>`
              : ''
          }
          ${
            matchingUnits.length > 0
              ? html`<div class="field-group">
                  <span class="field-label">Specific Serialized Unit (optional)</span>
                  <sm-unit-picker
                    accessible-label="Assigned Serialized Unit"
                    .units=${matchingUnits}
                    .models=${activeModels}
                    .value=${this.devUnitId}
                    placeholder="Any available unit of this model"
                    @sm-change=${(e: CustomEvent<{ value: string }>) => {
                      this.devUnitId = e.detail.value;
                      if (!this.editingDevice && selectedModel && isCatBoxModel(selectedModel)) {
                        this.applyKitTailsMatch(
                          selectedModel,
                          this.devUnitId || null,
                          activeModels,
                        );
                      }
                    }}
                  ></sm-unit-picker>
                </div>`
              : ''
          }
          ${
            this.devRole !== 'mixer' && upstreamOptions.length > 0
              ? html`
                  <div class="form-grid">
                    <div class="field-group">
                      <label for="pd-up">Connects Upstream Into</label>
                      <select
                        id="pd-up"
                        class="select"
                        .value=${this.devUpstreamId}
                        @change=${(e: Event) => {
                          this.devUpstreamId = (e.target as HTMLSelectElement).value;
                          if (this.devUpstreamId && !this.devUpstreamCh) {
                            this.devUpstreamCh = '1';
                          } else if (!this.devUpstreamId) {
                            this.devUpstreamCh = '';
                            this.devUpstreamRetCh = '';
                            this.devTrunkFt = '';
                          }
                        }}
                      >
                        <option value="">— None / Standalone —</option>
                        ${upstreamOptions.map(
                          (d) =>
                            html`<option value=${d.id} ?selected=${this.devUpstreamId === d.id}>
                              ${d.label} (${d.role})
                            </option>`,
                        )}
                      </select>
                    </div>
                    <div class="field-group">
                      <label for="pd-up-ch">Upstream Start Send Ch</label>
                      <input
                        id="pd-up-ch"
                        class="input"
                        type="number"
                        min="1"
                        placeholder="1"
                        .value=${this.devUpstreamCh}
                        ?disabled=${!this.devUpstreamId}
                        @input=${(e: Event) =>
                          (this.devUpstreamCh = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                    <div class="field-group">
                      <label for="pd-up-ret">Upstream Start Return Ch</label>
                      <input
                        id="pd-up-ret"
                        class="input"
                        type="number"
                        min="1"
                        placeholder="Optional"
                        .value=${this.devUpstreamRetCh}
                        ?disabled=${!this.devUpstreamId}
                        @input=${(e: Event) =>
                          (this.devUpstreamRetCh = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                    <div class="field-group">
                      <label for="pd-trunk">Trunk Cable Length (ft)</label>
                      <input
                        id="pd-trunk"
                        class="input"
                        type="number"
                        min="0"
                        step="5"
                        placeholder="e.g. 100"
                        .value=${this.devTrunkFt}
                        ?disabled=${!this.devUpstreamId}
                        @input=${(e: Event) =>
                          (this.devTrunkFt = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                  </div>
                `
              : ''
          }

          <div class="field-group">
            <label for="pd-notes">Notes</label>
            <input
              id="pd-notes"
              class="input"
              type="text"
              placeholder="Placement, SLink/Dante port, or stage side"
              .value=${this.devNotes}
              @input=${(e: Event) => (this.devNotes = (e.target as HTMLInputElement).value)}
            />
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn btn-sm" @click=${() => this.close()}>Cancel</button>
          <button
            type="submit"
            form="patch-device-form"
            class="btn btn-primary btn-sm"
            ?disabled=${!this.devLabel.trim() || !this.devModelId || (showPairTailsOption && this.pairTails && !this.tailsModelId)}
          >
            ${this.editingDevice ? 'Save Device' : isPairedSubmit ? 'Add CAT Pair' : 'Add Device'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-event-patch-device-modal')) {
  customElements.define('sm-event-patch-device-modal', SmEventPatchDeviceModal);
}
