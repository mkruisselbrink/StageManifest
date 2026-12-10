// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Model Overview edit form tab (`<sm-model-overview-tab>`) for `/models/:id`. */

import { WSS_BUILTIN_SPEAKERS, type ItemModel, type TrackingMode } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';

const formCss = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0.85rem;
  }
`;

/** Editable overview form for a single `ItemModel` (`<sm-model-overview-tab>`). */
export class SmModelOverviewTab extends LitElement {
  public static override styles = [baseControlStyles, formCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    model: { attribute: false },
    canEdit: { type: Boolean },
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
  public canEdit = false;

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

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('model') && this.model) {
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
      this.dispatchEvent(new CustomEvent('sm-model-saved', { bubbles: true, composed: true }));
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: { message: 'Model saved', variant: 'success' },
          bubbles: true,
          composed: true,
        }),
      );
    } catch (err) {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: err instanceof Error ? err.message : 'Failed to save model',
            variant: 'error',
          },
          bubbles: true,
          composed: true,
        }),
      );
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    const s = this.state;
    return html`
      <form class="card" @submit=${this.handleSave}>
        <div class="form-grid">
          <div class="field">
            <label for="md-name">Model Name</label>
            <input
              id="md-name"
              class="input"
              required
              ?disabled=${!this.canEdit}
              .value=${this.draftName}
              @input=${(e: Event) => (this.draftName = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="field">
            <label for="md-num">Model / Part Number</label>
            <input
              id="md-num"
              class="input"
              ?disabled=${!this.canEdit}
              .value=${this.draftModelNumber}
              @input=${(e: Event) => (this.draftModelNumber = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="field">
            <label for="md-mfr">Manufacturer</label>
            <select
              id="md-mfr"
              class="select"
              ?disabled=${!this.canEdit}
              .value=${this.draftManufacturerId}
              @change=${(e: Event) =>
                (this.draftManufacturerId = (e.target as HTMLSelectElement).value)}
            >
              <option value="" ?selected=${this.draftManufacturerId === ''}>— None —</option>
              ${s.manufacturers.map(
                (m) =>
                  html`<option value=${m.id} ?selected=${m.id === this.draftManufacturerId}>
                    ${m.name}
                  </option>`,
              )}
            </select>
          </div>
          <div class="field">
            <label for="md-cat">Category</label>
            <select
              id="md-cat"
              class="select"
              ?disabled=${!this.canEdit}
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
              ?disabled=${!this.canEdit}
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
          </div>
          <sm-weight-input
            label="Weight"
            .weightGrams=${this.draftWeightGrams}
            ?disabled=${!this.canEdit}
            @sm-change=${(e: CustomEvent<{ weightGrams: number | null }>) => {
              this.draftWeightGrams = e.detail.weightGrams;
            }}
          ></sm-weight-input>
          ${
            this.canEdit
              ? html`
                  <sm-money-input
                    label="Default Replacement Cost"
                    currency=${s.instanceCurrency}
                    .valueCents=${this.draftCostCents}
                    @sm-change=${(e: CustomEvent<{ valueCents: number | null }>) => {
                      this.draftCostCents = e.detail.valueCents;
                    }}
                  ></sm-money-input>
                `
              : ''
          }
          <div class="field">
            <label for="md-wss">WebSpeakerSim Built-In Mapping</label>
            <select
              id="md-wss"
              class="select"
              ?disabled=${!this.canEdit}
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
          </div>
          <label style="display:flex;align-items:center;gap:0.5rem;padding-top:1.4rem">
            <input
              type="checkbox"
              ?disabled=${!this.canEdit}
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
            ?disabled=${!this.canEdit}
            .value=${this.draftNotes}
            @input=${(e: Event) => (this.draftNotes = (e.target as HTMLTextAreaElement).value)}
          ></textarea>
        </div>
        ${
          this.canEdit
            ? html`
                <div style="display:flex;justify-content:flex-end;margin-top:0.9rem">
                  <button type="submit" class="btn btn-primary" ?disabled=${this.saving}>
                    ${this.saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              `
            : ''
        }
      </form>
    `;
  }
}

if (!customElements.get('sm-model-overview-tab')) {
  customElements.define('sm-model-overview-tab', SmModelOverviewTab);
}
