// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Stereo Input Pair (with structured shared-stand linking) and Act Create /
 * Rename / Clone modal dialogs (`<sm-event-patch-modals>`).
 */

import {
  formatStandTypeLabel,
  MIC_STAND_TYPES,
  type Category,
  type EventAct,
  type EventPatchDevice,
  type ItemModel,
  type PatchChangeoverMode,
  type PatchStandType,
  type SpecSchemaKey,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { sortModelsForPatch } from './sm-event-patch-helpers.js';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';

const STEREO_PREFERRED_SCHEMAS: ReadonlySet<SpecSchemaKey> = new Set(['microphone', 'wireless']);

/** Active dialog mode for `<sm-event-patch-modals>`. */
export type PatchModalMode = 'none' | 'stereo-input' | 'act';

/** Stereo Input Pair and Act create/clone/rename modal bundle (`<sm-event-patch-modals>`). */
export class SmEventPatchModals extends LitElement {
  public static override styles = [baseControlStyles, eventPatchStyles];

  public static override properties = {
    mode: { type: String },
    editingAct: { attribute: false },
    cloningAct: { attribute: false },
    nextChannel: { type: Number },
    devices: { attribute: false },
    models: { attribute: false },
    categories: { attribute: false },
    stName: { state: true },
    stChannel: { state: true },
    stModelId: { state: true },
    stPhantom: { state: true },
    stStandType: { state: true },
    stStandNote: { state: true },
    stShareStand: { state: true },
    stEntryDeviceId: { state: true },
    stEntryCh: { state: true },
    stLengthFt: { state: true },
    stChangeover: { state: true },
    actName: { state: true },
    actNotes: { state: true },
  };

  public mode: PatchModalMode = 'none';
  public editingAct: EventAct | null = null;
  public cloningAct: EventAct | null = null;
  public nextChannel = 1;
  public devices: readonly EventPatchDevice[] = [];
  public models: readonly ItemModel[] = [];
  public categories: readonly Category[] = [];

  private stName = '';
  private stChannel = '1';
  private stModelId = '';
  private stPhantom = false;
  private stStandType: PatchStandType = 'extra_tall';
  private stStandNote = '';
  private stShareStand = true;
  private stEntryDeviceId = '';
  private stEntryCh = '';
  private stLengthFt = '25';
  private stChangeover: PatchChangeoverMode = 'reusable';

  private actName = '';
  private actNotes = '';

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('mode') || changed.has('editingAct') || changed.has('cloningAct')) {
      if (this.mode === 'stereo-input') {
        const preferredDev =
          this.devices.find((d) => d.role === 'subsnake') ??
          this.devices.find((d) => d.role === 'stagebox') ??
          null;
        this.stName = '';
        this.stChannel = String(this.nextChannel);
        this.stModelId = '';
        this.stPhantom = false;
        this.stStandType = 'extra_tall';
        this.stStandNote = '';
        this.stShareStand = true;
        this.stEntryDeviceId = preferredDev?.id ?? '';
        this.stEntryCh = preferredDev ? String(this.nextChannel) : '';
        this.stLengthFt = '25';
        this.stChangeover = 'reusable';
      } else if (this.mode === 'act') {
        if (this.editingAct) {
          this.actName = this.editingAct.name;
          this.actNotes = this.editingAct.notes;
        } else if (this.cloningAct) {
          this.actName = `${this.cloningAct.name} (Copy)`;
          this.actNotes = this.cloningAct.notes;
        } else {
          this.actName = '';
          this.actNotes = '';
        }
      }
    }
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
  }

  private emitSave(name: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected override render() {
    const pickerData = sortModelsForPatch(
      this.models,
      this.categories,
      new Set(),
      STEREO_PREFERRED_SCHEMAS,
    );
    const activeModels = pickerData.models;
    const actTitle = this.editingAct
      ? 'Rename / Edit Act'
      : this.cloningAct
        ? `Clone "${this.cloningAct.name}"`
        : 'Add Act / Set';

    return html`
      <sm-modal
        heading="Add Stereo Input Pair (L + R)"
        ?open=${this.mode === 'stereo-input'}
        @sm-close=${() => this.close()}
      >
        <form
          id="stereo-input-form"
          class="patch-stack"
          @submit=${(e: Event) => {
            e.preventDefault();
            const dev = this.devices.find((d) => d.id === this.stEntryDeviceId) ?? null;
            const chStart = Math.max(1, Math.trunc(Number(this.stChannel) || this.nextChannel));
            const devCh = this.stEntryCh ? Math.max(1, Math.trunc(Number(this.stEntryCh))) : null;
            this.emitSave('sm-save-stereo-input', {
              sourceName: this.stName.trim() || 'Stereo Pair',
              channelNumber: chStart,
              gearModelId: this.stModelId || null,
              phantom48v: this.stPhantom,
              standType: this.stStandType,
              standNote: this.stStandNote,
              entryDeviceId: dev && dev.role !== 'mixer' ? dev.id : null,
              entryChannel: dev && dev.role !== 'mixer' ? devCh : null,
              mixerDeviceId: dev && dev.role === 'mixer' ? dev.id : null,
              mixerChannel: dev && dev.role === 'mixer' ? devCh : null,
              cableLengthFt: this.stLengthFt !== '' ? Number(this.stLengthFt) : null,
              changeoverMode: this.stChangeover,
              stereoPair: true,
              shareStandForStereo: this.stShareStand && this.stStandType !== 'none',
            });
          }}
        >
          <div class="form-grid">
            <div class="field-group">
              <label for="st-name">Base Source Name *</label>
              <input
                id="st-name"
                class="input"
                type="text"
                required
                placeholder="e.g. Orchestra Main, Keys, OH"
                .value=${this.stName}
                @input=${(e: Event) => (this.stName = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field-group">
              <label for="st-ch">Starting Channel (L / R)</label>
              <input
                id="st-ch"
                class="input"
                type="number"
                min="1"
                .value=${this.stChannel}
                @input=${(e: Event) => (this.stChannel = (e.target as HTMLInputElement).value)}
              />
            </div>
          </div>

          <div class="field-group">
            <span class="field-label">Mic / DI Model (applied to both L and R)</span>
            <sm-model-picker
              accessible-label="Stereo Mic or DI Model"
              .models=${pickerData.models}
              .preferredIds=${pickerData.preferredIds}
              .categoryNamesById=${pickerData.categoryNamesById}
              preferred-label="Mics & Wireless"
              other-label="Other Catalog Models"
              .value=${this.stModelId}
              placeholder="Search mic or stereo DI…"
              @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                const nextId = e.detail.value ?? '';
                this.stModelId = nextId;
                const mod = activeModels.find((m) => m.id === nextId);
                const needs48 =
                  mod?.specs.phantomPowerRequired === true ||
                  mod?.ports.items.some((pt) => pt.phantomPowerRequired === true);
                if (needs48 || mod?.specs.phantomPowerRequired === false) {
                  this.stPhantom = Boolean(needs48);
                }
              }}
            ></sm-model-picker>
          </div>

          <div class="form-grid">
            <div class="field-group">
              <label for="st-stand">Stand Type</label>
              <select
                id="st-stand"
                class="select"
                .value=${this.stStandType}
                @change=${(e: Event) => {
                  this.stStandType = (e.target as HTMLSelectElement).value as PatchStandType;
                }}
              >
                <option value="none">${formatStandTypeLabel('none')}</option>
                ${MIC_STAND_TYPES.map(
                  (st) =>
                    html`<option value=${st} ?selected=${this.stStandType === st}>
                      ${formatStandTypeLabel(st)}
                    </option>`,
                )}
                <option value="custom">${formatStandTypeLabel('custom')}</option>
              </select>
            </div>
            <div class="field-group">
              <label for="st-stand-note">Stand / Mount Note</label>
              <input
                id="st-stand-note"
                class="input"
                type="text"
                placeholder="e.g. K&M Stereo Bar, O2X Dual Boom"
                .value=${this.stStandNote}
                @input=${(e: Event) => (this.stStandNote = (e.target as HTMLInputElement).value)}
              />
            </div>
          </div>

          <div style="display:flex;gap:1.2rem;flex-wrap:wrap;align-items:center">
            <label style="display:inline-flex;align-items:center;gap:0.4rem;font-size:0.86rem">
              <input
                type="checkbox"
                .checked=${this.stShareStand}
                ?disabled=${this.stStandType === 'none'}
                @change=${(e: Event) => (this.stShareStand = (e.target as HTMLInputElement).checked)}
              />
              Share single stand (stereo bar / dual boom — R links to L)
            </label>
            <label style="display:inline-flex;align-items:center;gap:0.4rem;font-size:0.86rem">
              <input
                type="checkbox"
                .checked=${this.stPhantom}
                @change=${(e: Event) => (this.stPhantom = (e.target as HTMLInputElement).checked)}
              />
              48V Phantom Power
            </label>
          </div>

          <div class="form-grid">
            ${
              this.devices.length > 0
                ? html`
                    <div class="field-group">
                      <label for="st-dev">Stage / Mixer Device</label>
                      <select
                        id="st-dev"
                        class="select"
                        .value=${this.stEntryDeviceId}
                        @change=${(e: Event) => {
                          this.stEntryDeviceId = (e.target as HTMLSelectElement).value;
                          if (this.stEntryDeviceId && !this.stEntryCh.trim()) {
                            this.stEntryCh = this.stChannel || String(this.nextChannel);
                          }
                        }}
                      >
                        <option value="">— Direct / Unrouted —</option>
                        ${this.devices.map(
                          (d) =>
                            html`<option value=${d.id} ?selected=${this.stEntryDeviceId === d.id}>
                              ${d.label} (${d.role})
                            </option>`,
                        )}
                      </select>
                    </div>
                    <div class="field-group">
                      <label for="st-dev-ch">Start Device Ch (L / R)</label>
                      <input
                        id="st-dev-ch"
                        class="input"
                        type="number"
                        min="1"
                        .value=${this.stEntryCh}
                        ?disabled=${!this.stEntryDeviceId}
                        @input=${(e: Event) =>
                          (this.stEntryCh = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                  `
                : ''
            }
            <div class="field-group">
              <label for="st-len">Cable Length Each (ft)</label>
              <input
                id="st-len"
                class="input"
                type="number"
                min="0"
                step="5"
                .value=${this.stLengthFt}
                @input=${(e: Event) => (this.stLengthFt = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field-group">
              <label for="st-mode">Changeover Mode</label>
              <select
                id="st-mode"
                class="select"
                .value=${this.stChangeover}
                @change=${(e: Event) => {
                  this.stChangeover = (e.target as HTMLSelectElement).value as PatchChangeoverMode;
                }}
              >
                <option value="reusable">Reusable Across Acts</option>
                <option value="shared_house">Shared House (Locked)</option>
                <option value="dedicated_prewired">Dedicated Pre-Wired</option>
              </select>
            </div>
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn btn-sm" @click=${() => this.close()}>Cancel</button>
          <button
            type="submit"
            form="stereo-input-form"
            class="btn btn-primary btn-sm"
            ?disabled=${!this.stName.trim()}
          >
            Add L &amp; R Channels
          </button>
        </div>
      </sm-modal>

      <sm-modal heading=${actTitle} ?open=${this.mode === 'act'} @sm-close=${() => this.close()}>
        <form
          id="patch-act-form"
          class="patch-stack"
          @submit=${(e: Event) => {
            e.preventDefault();
            if (!this.actName.trim()) return;
            this.emitSave('sm-save-act', {
              editingActId: this.editingAct?.id ?? null,
              cloningActId: this.cloningAct?.id ?? null,
              body: { name: this.actName.trim(), notes: this.actNotes },
            });
          }}
        >
          <div class="field-group">
            <label for="act-name">Act / Set Name *</label>
            <input
              id="act-name"
              class="input"
              type="text"
              required
              placeholder="e.g. Act 1: Opener, Headliner, String Quartet"
              .value=${this.actName}
              @input=${(e: Event) => (this.actName = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="field-group">
            <label for="act-notes">Notes</label>
            <input
              id="act-notes"
              class="input"
              type="text"
              placeholder="Changeover notes or stage plot info"
              .value=${this.actNotes}
              @input=${(e: Event) => (this.actNotes = (e.target as HTMLInputElement).value)}
            />
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn btn-sm" @click=${() => this.close()}>Cancel</button>
          <button
            type="submit"
            form="patch-act-form"
            class="btn btn-primary btn-sm"
            ?disabled=${!this.actName.trim()}
          >
            ${this.editingAct ? 'Save Act' : this.cloningAct ? 'Clone Act' : 'Add Act'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-event-patch-modals')) {
  customElements.define('sm-event-patch-modals', SmEventPatchModals);
}
