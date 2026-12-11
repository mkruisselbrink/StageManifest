// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Add Model and Add Unit modal dialogs (`<sm-catalog-modals>`) for the Catalog view. */

import type { TrackingMode } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';

const modalsCss = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 0.75rem;
  }
`;

/** Modal dialogs for creating new `ItemModel` and `AssetUnit` records. */
export class SmCatalogModals extends LitElement {
  public static override styles = [baseControlStyles, modalsCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    openModel: { type: Boolean },
    openUnit: { type: Boolean },
    defaultUnitModelId: { type: String },
    draftModelName: { state: true },
    draftModelNumber: { state: true },
    draftCategoryId: { state: true },
    draftTrackingMode: { state: true },
    draftCostCents: { state: true },
    draftWeightGrams: { state: true },
    draftUnitModelId: { state: true },
    draftUnitTag: { state: true },
    draftUnitSerial: { state: true },
    draftUnitParentId: { state: true },
    draftUnitLocationId: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public openModel = false;
  public openUnit = false;
  public defaultUnitModelId = '';

  private draftModelName = '';
  private draftModelNumber = '';
  private draftCategoryId = '';
  private draftTrackingMode: TrackingMode = 'serialized';
  private draftCostCents: number | null = null;
  private draftWeightGrams: number | null = null;

  private draftUnitModelId = '';
  private draftUnitTag = '';
  private draftUnitSerial = '';
  private draftUnitParentId = '';
  private draftUnitLocationId = '';

  protected override willUpdate(changed: Map<string, unknown>): void {
    if ((changed.has('openUnit') || changed.has('defaultUnitModelId')) && this.openUnit) {
      if (this.defaultUnitModelId) {
        this.draftUnitModelId = this.defaultUnitModelId;
      }
    }
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private closeAll(): void {
    this.dispatchEvent(new CustomEvent('sm-modals-close', { bubbles: true, composed: true }));
  }

  private async handleCreateModel(e: Event): Promise<void> {
    e.preventDefault();
    const catId = this.draftCategoryId || this.state.categories[0]?.id;
    if (!this.draftModelName.trim() || !catId) return;
    try {
      await this.store.client.createModel({
        name: this.draftModelName.trim(),
        modelNumber: this.draftModelNumber.trim() || null,
        categoryId: catId,
        trackingMode: this.draftTrackingMode,
        defaultReplacementCostCents: this.draftCostCents,
        weightGrams: this.draftWeightGrams,
      });
      this.draftModelName = '';
      this.draftModelNumber = '';
      this.draftCostCents = null;
      this.draftWeightGrams = null;
      this.closeAll();
      await this.store.refreshAll();
      this.emitToast('Model created', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to create model', 'error');
    }
  }

  private async handleCreateUnit(e: Event): Promise<void> {
    e.preventDefault();
    const modelId =
      this.draftUnitModelId ||
      this.state.models.find((m) => m.trackingMode === 'serialized')?.id ||
      '';
    if (!modelId) return;
    try {
      const res = await this.store.client.createUnit({
        modelId,
        assetTag: this.draftUnitTag.trim() || undefined,
        serial: this.draftUnitSerial.trim() || null,
        parentUnitId: this.draftUnitParentId || null,
        homeLocationId: this.draftUnitLocationId || null,
      });
      this.draftUnitTag = '';
      this.draftUnitSerial = '';
      this.closeAll();
      await this.store.refreshAll();
      this.dispatchEvent(new CustomEvent('sm-unit-created', { bubbles: true, composed: true }));
      this.emitToast(`Created unit ${res.unit.assetTag}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to create unit', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    return html`
      <sm-modal heading="Add Equipment Model" ?open=${this.openModel} @sm-close=${this.closeAll}>
        <form id="add-model-form" class="form-grid" @submit=${this.handleCreateModel}>
          <div class="field">
            <label for="m-name">Model Name</label>
            <input
              id="m-name"
              class="input"
              required
              .value=${this.draftModelName}
              @input=${(e: Event) => {
                this.draftModelName = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div class="field">
            <label for="m-num">Model Number</label>
            <input
              id="m-num"
              class="input"
              .value=${this.draftModelNumber}
              @input=${(e: Event) => {
                this.draftModelNumber = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div class="field">
            <label for="m-cat">Category</label>
            <select
              id="m-cat"
              class="select"
              .value=${this.draftCategoryId || s.categories[0]?.id || ''}
              @change=${(e: Event) => {
                this.draftCategoryId = (e.target as HTMLSelectElement).value;
              }}
            >
              ${s.categories.map((c) => html`<option value=${c.id}>${c.name}</option>`)}
            </select>
          </div>
          <div class="field">
            <label for="m-track">Tracking Mode</label>
            <select
              id="m-track"
              class="select"
              .value=${this.draftTrackingMode}
              @change=${(e: Event) => {
                this.draftTrackingMode = (e.target as HTMLSelectElement).value as TrackingMode;
              }}
            >
              <option value="serialized">Serialized</option>
              <option value="bulk">Bulk</option>
              <option value="consumable">Consumable</option>
            </select>
          </div>
          <sm-money-input
            label="Replacement Cost"
            currency=${s.instanceCurrency}
            @sm-change=${(e: CustomEvent<{ valueCents: number | null }>) => {
              this.draftCostCents = e.detail.valueCents;
            }}
          ></sm-money-input>
          <sm-weight-input
            label="Weight"
            @sm-change=${(e: CustomEvent<{ weightGrams: number | null }>) => {
              this.draftWeightGrams = e.detail.weightGrams;
            }}
          ></sm-weight-input>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${this.closeAll}>Cancel</button>
          <button type="submit" form="add-model-form" class="btn btn-primary">Save Model</button>
        </div>
      </sm-modal>

      <sm-modal heading="Add Serialized Unit" ?open=${this.openUnit} @sm-close=${this.closeAll}>
        <form id="add-unit-form" class="form-grid" @submit=${this.handleCreateUnit}>
          <sm-model-picker
            label="Model"
            .models=${s.models.filter((m) => m.trackingMode === 'serialized')}
            .value=${
              this.draftUnitModelId ||
              s.models.find((m) => m.trackingMode === 'serialized')?.id ||
              ''
            }
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              this.draftUnitModelId = e.detail.value ?? '';
            }}
          ></sm-model-picker>
          <div class="field">
            <label for="u-tag">Asset Tag (blank for auto)</label>
            <input
              id="u-tag"
              class="input mono"
              placeholder="Auto"
              .value=${this.draftUnitTag}
              @input=${(e: Event) => {
                this.draftUnitTag = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div class="field">
            <label for="u-serial">Serial Number</label>
            <input
              id="u-serial"
              class="input mono"
              .value=${this.draftUnitSerial}
              @input=${(e: Event) => {
                this.draftUnitSerial = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <sm-location-picker
            label="Home Location"
            .locations=${s.locations}
            .value=${this.draftUnitLocationId}
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              this.draftUnitLocationId = e.detail.value ?? '';
            }}
          ></sm-location-picker>
          <sm-unit-picker
            label="Parent Container (optional)"
            .units=${s.units}
            .value=${this.draftUnitParentId}
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              this.draftUnitParentId = e.detail.value ?? '';
            }}
          ></sm-unit-picker>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${this.closeAll}>Cancel</button>
          <button type="submit" form="add-unit-form" class="btn btn-primary">Save Unit</button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-catalog-modals')) {
  customElements.define('sm-catalog-modals', SmCatalogModals);
}
