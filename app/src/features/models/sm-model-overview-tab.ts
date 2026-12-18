// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Model Overview tab (`<sm-model-overview-tab>`) for `/models/:id`,
 * displaying a clean read-only summary by default and switching to the
 * full metadata editor when `editing` is enabled.
 */

import {
  WSS_BUILTIN_SPEAKERS,
  type Attachment,
  type ItemModel,
  type TrackingMode,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { modelOverviewStyles } from './sm-model-overview-tab.css.js';
import './sm-model-readonly-overview.js';
import '@stagemanifest/ui/define/sm-manufacturer-picker';
import '@stagemanifest/ui/define/sm-money-input';
import '@stagemanifest/ui/define/sm-weight-input';

/**
 * Read-only overview and editable metadata form for one `ItemModel` (`<sm-model-overview-tab>`).
 *
 * @fires sm-start-edit
 * @fires sm-open-tab
 */
export class SmModelOverviewTab extends LitElement {
  public static override styles = [baseControlStyles, modelOverviewStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    model: { attribute: false },
    attachments: { attribute: false },
    canEdit: { type: Boolean },
    editing: { type: Boolean },
    saving: { state: true },
    draftName: { state: true },
    draftModelNumber: { state: true },
    draftManufacturerId: { state: true },
    draftCategoryId: { state: true },
    draftTrackingMode: { state: true },
    draftIsContainer: { state: true },
    draftWeightGrams: { state: true },
    draftCostCents: { state: true },
    draftWssBuiltinId: { state: true },
    draftNotes: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public model!: ItemModel;
  public attachments: readonly Attachment[] = [];
  public canEdit = false;
  public editing = false;

  private saving = false;
  private draftName = '';
  private draftModelNumber = '';
  private draftManufacturerId = '';
  private draftCategoryId = '';
  private draftTrackingMode: TrackingMode = 'serialized';
  private draftIsContainer = false;
  private draftWeightGrams: number | null = null;
  private draftCostCents: number | null = null;
  private draftWssBuiltinId = '';
  private draftNotes = '';
  private loadedModelId = '';
  private wasEditing = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    const enteringEdit = !this.wasEditing && this.editing;
    this.wasEditing = this.editing;
    if (
      this.model &&
      (this.model.id !== this.loadedModelId ||
        enteringEdit ||
        (!this.editing && changed.has('model')))
    ) {
      this.loadedModelId = this.model.id;
      const m = this.model;
      this.draftName = m.name;
      this.draftModelNumber = m.modelNumber ?? '';
      this.draftManufacturerId = m.manufacturerId ?? '';
      this.draftCategoryId = m.categoryId;
      this.draftTrackingMode = m.trackingMode;
      this.draftIsContainer = m.isContainer;
      this.draftWeightGrams = m.weightGrams;
      this.draftCostCents = m.defaultReplacementCostCents;
      this.draftWssBuiltinId = m.wssBuiltinSpeakerId ?? '';
      this.draftNotes = m.notes;
    }
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private async handleSave(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.model || !this.draftName.trim()) return;
    this.saving = true;
    try {
      await this.store.client.updateModel(this.model.id, {
        name: this.draftName.trim(),
        modelNumber: this.draftModelNumber.trim() || null,
        manufacturerId: this.draftManufacturerId || null,
        categoryId: this.draftCategoryId,
        trackingMode: this.draftTrackingMode,
        isContainer: this.draftIsContainer,
        weightGrams: this.draftWeightGrams,
        defaultReplacementCostCents: this.draftCostCents,
        wssBuiltinSpeakerId: this.draftWssBuiltinId || null,
        notes: this.draftNotes,
      });
      this.emit('sm-model-saved');
      this.emit('sm-toast', { message: 'Model saved', variant: 'success' });
    } catch (err) {
      this.emit('sm-toast', {
        message: err instanceof Error ? err.message : 'Failed to save model',
        variant: 'error',
      });
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    if (!this.editing || !this.canEdit) {
      return html`
        <sm-model-readonly-overview
          .store=${this.store}
          .state=${this.state}
          .model=${this.model}
          .attachments=${this.attachments}
          ?canEdit=${this.canEdit}
        ></sm-model-readonly-overview>
      `;
    }
    const s = this.state;
    const activeCat = s.categories.find((c) => c.id === this.draftCategoryId);
    const showWssMapping =
      activeCat?.specSchemaKey === 'speaker' || Boolean(this.draftWssBuiltinId);
    const trackingLocked =
      s.units.some((u) => u.modelId === this.model.id) ||
      s.bulkStock.some((b) => b.modelId === this.model.id) ||
      s.kitItems.some((k) => k.modelId === this.model.id);
    return html`
      <form
        class="card"
        @input=${() => this.emit('sm-dirty')}
        @change=${() => this.emit('sm-dirty')}
        @sm-change=${() => this.emit('sm-dirty')}
        @submit=${this.handleSave}
      >
        <div
          style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.85rem;padding-bottom:0.65rem;border-bottom:1px solid var(--sm-border)"
        >
          <strong style="font-size:0.95rem">Edit Model Overview</strong>
          <div style="display:flex;gap:0.45rem">
            <button type="button" class="btn btn-sm" @click=${() => this.emit('sm-cancel-edit')}>
              Cancel
            </button>
            <button type="submit" class="btn btn-primary btn-sm" ?disabled=${this.saving}>
              ${this.saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </div>
        <div class="form-grid">
          <div class="field">
            <label for="md-name">Model Name</label>
            <input
              id="md-name"
              class="input"
              required
              .value=${this.draftName}
              @input=${(e: Event) => (this.draftName = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="field">
            <label for="md-num">Model / Part Number</label>
            <input
              id="md-num"
              class="input"
              .value=${this.draftModelNumber}
              @input=${(e: Event) => (this.draftModelNumber = (e.target as HTMLInputElement).value)}
            />
          </div>
          <sm-manufacturer-picker
            label="Manufacturer"
            creatable
            create-prefix="Create manufacturer"
            .manufacturers=${s.manufacturers}
            .value=${this.draftManufacturerId}
            placeholder="Search manufacturer…"
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              this.draftManufacturerId = e.detail.value ?? '';
            }}
            @sm-create=${async (e: CustomEvent<{ name: string }>) => {
              try {
                const res = await this.store.client.createManufacturer({ name: e.detail.name });
                await this.store.refresh('manufacturers');
                this.draftManufacturerId = res.manufacturer.id;
                this.emit('sm-dirty');
                this.emit('sm-toast', {
                  message: `Created manufacturer "${res.manufacturer.name}"`,
                  variant: 'success',
                });
              } catch (err) {
                this.emit('sm-toast', {
                  message: err instanceof Error ? err.message : 'Failed to create manufacturer',
                  variant: 'error',
                });
              }
            }}
          ></sm-manufacturer-picker>
          <div class="field">
            <label for="md-cat">Category</label>
            <select
              id="md-cat"
              class="select"
              .value=${this.draftCategoryId}
              @change=${(e: Event) =>
                (this.draftCategoryId = (e.target as HTMLSelectElement).value)}
            >
              ${s.categories.map(
                (c) =>
                  html`<option value=${c.id} ?selected=${c.id === this.draftCategoryId}>
                    ${c.name}
                  </option>`,
              )}
            </select>
          </div>
          <div class="field">
            <label for="md-track">Tracking Mode</label>
            <select
              id="md-track"
              class="select"
              ?disabled=${trackingLocked}
              .value=${this.draftTrackingMode}
              @change=${(e: Event) =>
                (this.draftTrackingMode = (e.target as HTMLSelectElement).value as TrackingMode)}
            >
              <option value="serialized" ?selected=${this.draftTrackingMode === 'serialized'}>
                Serialized
              </option>
              <option value="bulk" ?selected=${this.draftTrackingMode === 'bulk'}>Bulk</option>
              <option value="consumable" ?selected=${this.draftTrackingMode === 'consumable'}>
                Consumable
              </option>
            </select>
            ${
              trackingLocked
                ? html`<span style="font-size:0.75rem;color:var(--sm-text-muted)">
                    Locked while units, stock pools, or kits reference this model.
                  </span>`
                : ''
            }
          </div>
          <sm-weight-input
            label="Weight"
            unit-system=${s.unitSystem}
            .weightGrams=${this.draftWeightGrams}
            @sm-change=${(e: CustomEvent<{ weightGrams: number | null }>) => {
              this.draftWeightGrams = e.detail.weightGrams;
            }}
          ></sm-weight-input>
          <sm-money-input
            label="Default Replacement Cost"
            currency=${s.instanceCurrency}
            .valueCents=${this.draftCostCents}
            @sm-change=${(e: CustomEvent<{ valueCents: number | null }>) => {
              this.draftCostCents = e.detail.valueCents;
            }}
          ></sm-money-input>
          ${
            showWssMapping
              ? html`<div class="field">
                  <label for="md-wss">WebSpeakerSim Built-In Mapping</label>
                  <select
                    id="md-wss"
                    class="select"
                    .value=${this.draftWssBuiltinId}
                    @change=${(e: Event) =>
                      (this.draftWssBuiltinId = (e.target as HTMLSelectElement).value)}
                  >
                    <option value="" ?selected=${this.draftWssBuiltinId === ''}>— None —</option>
                    ${WSS_BUILTIN_SPEAKERS.map(
                      (b) =>
                        html`<option value=${b.id} ?selected=${b.id === this.draftWssBuiltinId}>
                          ${b.name}
                        </option>`,
                    )}
                  </select>
                </div>`
              : ''
          }
          <label style="display:flex;align-items:center;gap:0.5rem;padding-top:1.4rem">
            <input
              type="checkbox"
              .checked=${this.draftIsContainer}
              @change=${(e: Event) =>
                (this.draftIsContainer = (e.target as HTMLInputElement).checked)}
            />
            Is a Container / Rack
          </label>
        </div>
        <div class="field" style="margin-top:0.85rem">
          <label for="md-notes">Notes</label>
          <textarea
            id="md-notes"
            class="textarea"
            rows="3"
            .value=${this.draftNotes}
            @input=${(e: Event) => (this.draftNotes = (e.target as HTMLTextAreaElement).value)}
          ></textarea>
        </div>
      </form>
    `;
  }
}

if (!customElements.get('sm-model-overview-tab')) {
  customElements.define('sm-model-overview-tab', SmModelOverviewTab);
}
