// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Streamlined Add Equipment Model modal (`<sm-add-model-modal>`) with smart
 * Category -> Tracking Mode auto-sync, Manufacturer & Container fields, optional
 * initial inventory creation, and primary `Save & Configure ->` workflow.
 */

import type { TrackingMode } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { getDefaultHomeLocationId, rememberLastLocationId } from '../location-helpers.js';
import { navigateTo } from '../router.js';

const addModelCss = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.75rem;
  }
  details.opt-section {
    margin-top: 0.85rem;
    padding: 0.65rem 0.8rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
  }
  details.opt-section summary {
    cursor: pointer;
    font-weight: 600;
    font-size: 0.88rem;
  }
  .seg-row {
    display: flex;
    gap: 0.85rem;
    font-size: 0.84rem;
    margin-bottom: 0.5rem;
  }
  .seg-row label {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    cursor: pointer;
  }
`;

/** Modal dialog for creating a new `ItemModel` with optional initial inventory. */
export class SmAddModelModal extends LitElement {
  public static override styles = [baseControlStyles, addModelCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    open: { type: Boolean },
    defaultCategoryId: { type: String },
    saving: { state: true },
    draftName: { state: true },
    draftModelNumber: { state: true },
    draftManufacturerId: { state: true },
    draftCategoryId: { state: true },
    draftTrackingMode: { state: true },
    trackingOverridden: { state: true },
    draftIsContainer: { state: true },
    draftCostCents: { state: true },
    draftWeightGrams: { state: true },
    draftNotes: { state: true },
    initialQty: { state: true },
    initialSerial: { state: true },
    initialHolderMode: { state: true },
    initialLocationId: { state: true },
    initialContainerId: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public open = false;
  public defaultCategoryId = '';

  private saving = false;
  private draftName = '';
  private draftModelNumber = '';
  private draftManufacturerId = '';
  private draftCategoryId = '';
  private draftTrackingMode: TrackingMode = 'serialized';
  private trackingOverridden = false;
  private draftIsContainer = false;
  private draftCostCents: number | null = null;
  private draftWeightGrams: number | null = null;
  private draftNotes = '';
  private initialQty = 0;
  private initialSerial = '';
  private initialHolderMode: 'location' | 'container' = 'location';
  private initialLocationId = '';
  private initialContainerId = '';

  protected override willUpdate(changed: Map<string, unknown>): void {
    const justOpened = changed.has('open') && this.open && !changed.get('open');
    if (justOpened) {
      const catId = this.defaultCategoryId || this.state.categories[0]?.id || '';
      const cat = this.state.categories.find((c) => c.id === catId);
      this.draftName = '';
      this.draftModelNumber = '';
      this.draftManufacturerId = '';
      this.draftCategoryId = catId;
      this.draftTrackingMode = cat?.defaultTrackingMode ?? 'serialized';
      this.trackingOverridden = false;
      this.draftIsContainer = false;
      this.draftCostCents = null;
      this.draftWeightGrams = null;
      this.draftNotes = '';
      this.initialQty = 0;
      this.initialSerial = '';
      this.initialHolderMode = 'location';
      this.initialLocationId = getDefaultHomeLocationId(this.state.locations);
      this.initialContainerId = '';
      const det = this.renderRoot.querySelector('details');
      if (det) det.open = false;
    }
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('sm-modals-close', { bubbles: true, composed: true }));
  }

  private async submitModel(openAfterSave: boolean): Promise<void> {
    const catId = this.draftCategoryId || this.state.categories[0]?.id;
    if (!this.draftName.trim() || !catId || this.saving) return;
    const qty = Math.max(0, Math.trunc(this.initialQty));
    if (
      qty > 0 &&
      this.draftTrackingMode !== 'serialized' &&
      this.initialHolderMode === 'container' &&
      !this.initialContainerId
    ) {
      this.emitToast(
        'Select a container unit for initial bulk stock, or switch to Storage Location.',
        'error',
      );
      return;
    }
    this.saving = true;
    let createdModel: { id: string; name: string } | null = null;
    try {
      const { model } = await this.store.client.createModel({
        name: this.draftName.trim(),
        modelNumber: this.draftModelNumber.trim() || null,
        manufacturerId: this.draftManufacturerId || null,
        categoryId: catId,
        trackingMode: this.draftTrackingMode,
        isContainer: this.draftIsContainer,
        defaultReplacementCostCents: this.draftCostCents,
        weightGrams: this.draftWeightGrams,
        notes: this.draftNotes.trim(),
      });
      createdModel = model;

      if (qty > 0) {
        if (
          this.initialLocationId &&
          (this.draftTrackingMode === 'serialized' || this.initialHolderMode === 'location')
        ) {
          rememberLastLocationId(this.initialLocationId);
        }
        if (this.draftTrackingMode === 'serialized') {
          for (let i = 0; i < qty; i += 1) {
            await this.store.client.createUnit({
              modelId: model.id,
              serial: qty === 1 && this.initialSerial.trim() ? this.initialSerial.trim() : null,
              homeLocationId: this.initialLocationId || null,
            });
          }
        } else {
          await this.store.client.upsertBulkStock({
            modelId: model.id,
            locationId:
              this.initialHolderMode === 'location' ? this.initialLocationId || null : null,
            containerUnitId:
              this.initialHolderMode === 'container' ? this.initialContainerId || null : null,
            quantity: qty,
          });
        }
      }

      await this.store.refreshAll();
      this.close();
      this.emitToast(
        qty > 0
          ? `Created ${model.name} with ${qty} initial ${this.draftTrackingMode === 'serialized' ? (qty === 1 ? 'unit' : 'units') : 'qty'}`
          : `Created ${model.name}`,
        'success',
      );
      if (openAfterSave) {
        const cat = this.state.categories.find((c) => c.id === catId);
        const target = cat?.specSchemaKey
          ? `/models/${encodeURIComponent(model.id)}?tab=specs&edit=1`
          : `/models/${encodeURIComponent(model.id)}`;
        navigateTo(target);
      }
    } catch (err) {
      if (createdModel) {
        await this.store.refreshAll();
        this.close();
        this.emitToast(
          `Created ${createdModel.name}, but adding initial stock failed: ${err instanceof Error ? err.message : 'error'}`,
          'error',
        );
      } else {
        this.emitToast(err instanceof Error ? err.message : 'Failed to create model', 'error');
      }
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    const s = this.state;
    const isSerialized = this.draftTrackingMode === 'serialized';
    return html`
      <sm-modal heading="Add Equipment Model" ?open=${this.open} @sm-close=${this.close}>
        <form
          id="add-model-form"
          @submit=${(e: Event) => {
            e.preventDefault();
            void this.submitModel(true);
          }}
        >
          <div class="form-grid">
            <div class="field">
              <label for="m-name">Model Name</label>
              <input
                id="m-name"
                class="input"
                required
                placeholder="e.g. Shure Beta 52A Kick Mic"
                .value=${this.draftName}
                @input=${(e: Event) => (this.draftName = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="m-num">Model / Part Number</label>
              <input
                id="m-num"
                class="input"
                placeholder="e.g. BETA52A"
                .value=${this.draftModelNumber}
                @input=${(e: Event) =>
                  (this.draftModelNumber = (e.target as HTMLInputElement).value)}
              />
            </div>
            <sm-manufacturer-picker
              label="Manufacturer"
              .manufacturers=${s.manufacturers}
              .value=${this.draftManufacturerId}
              placeholder="Search manufacturer…"
              @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                this.draftManufacturerId = e.detail.value ?? '';
              }}
            ></sm-manufacturer-picker>
            <div class="field">
              <label for="m-cat">Category</label>
              <select
                id="m-cat"
                class="select"
                .value=${this.draftCategoryId || s.categories[0]?.id || ''}
                @change=${(e: Event) => {
                  const nextId = (e.target as HTMLSelectElement).value;
                  this.draftCategoryId = nextId;
                  if (!this.trackingOverridden) {
                    const cat = s.categories.find((c) => c.id === nextId);
                    if (cat?.defaultTrackingMode) {
                      this.draftTrackingMode = cat.defaultTrackingMode;
                    }
                  }
                }}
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
              <label for="m-track">Tracking Mode</label>
              <select
                id="m-track"
                class="select"
                .value=${this.draftTrackingMode}
                @change=${(e: Event) => {
                  this.draftTrackingMode = (e.target as HTMLSelectElement).value as TrackingMode;
                  this.trackingOverridden = true;
                }}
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
            <sm-money-input
              label="Replacement Cost"
              currency=${s.instanceCurrency}
              .valueCents=${this.draftCostCents}
              @sm-change=${(e: CustomEvent<{ valueCents: number | null }>) => {
                this.draftCostCents = e.detail.valueCents;
              }}
            ></sm-money-input>
            <sm-weight-input
              label="Weight"
              unit-system=${s.unitSystem}
              .weightGrams=${this.draftWeightGrams}
              @sm-change=${(e: CustomEvent<{ weightGrams: number | null }>) => {
                this.draftWeightGrams = e.detail.weightGrams;
              }}
            ></sm-weight-input>
            <label
              style="display:flex;align-items:center;gap:0.45rem;padding-top:1.35rem;font-size:0.88rem"
            >
              <input
                type="checkbox"
                .checked=${this.draftIsContainer}
                @change=${(e: Event) =>
                  (this.draftIsContainer = (e.target as HTMLInputElement).checked)}
              />
              Container / Rack / Case
            </label>
          </div>

          <div class="field" style="margin-top:0.7rem">
            <label for="m-notes">Notes (optional)</label>
            <textarea
              id="m-notes"
              class="textarea"
              rows="2"
              .value=${this.draftNotes}
              @input=${(e: Event) => (this.draftNotes = (e.target as HTMLTextAreaElement).value)}
            ></textarea>
          </div>

          <details class="opt-section">
            <summary>
              Initial Inventory (Optional)
              ${this.initialQty > 0 ? html`<span class="badge">${this.initialQty}</span>` : ''}
            </summary>
            <div style="margin-top:0.65rem">
              ${
                !isSerialized
                  ? html`
                      <div class="seg-row">
                        <label>
                          <input
                            type="radio"
                            name="init-holder"
                            .checked=${this.initialHolderMode === 'location'}
                            @change=${() => (this.initialHolderMode = 'location')}
                          />
                          Storage Location
                        </label>
                        <label>
                          <input
                            type="radio"
                            name="init-holder"
                            .checked=${this.initialHolderMode === 'container'}
                            @change=${() => (this.initialHolderMode = 'container')}
                          />
                          Inside Container
                        </label>
                      </div>
                    `
                  : ''
              }
              <div class="form-grid">
                <div class="field">
                  <label for="m-init-qty">
                    ${isSerialized ? 'Initial Units to Create' : 'Initial Stock Quantity'}
                  </label>
                  <input
                    id="m-init-qty"
                    class="input tabular"
                    type="number"
                    min="0"
                    max="100"
                    .value=${String(this.initialQty)}
                    @input=${(e: Event) => {
                      this.initialQty = Math.max(
                        0,
                        Math.min(100, Number((e.target as HTMLInputElement).value) || 0),
                      );
                    }}
                  />
                </div>
                ${
                  isSerialized || this.initialHolderMode === 'location'
                    ? html`
                        <sm-location-picker
                          label="Home Location"
                          .locations=${s.locations}
                          .value=${this.initialLocationId}
                          @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                            this.initialLocationId = e.detail.value ?? '';
                          }}
                        ></sm-location-picker>
                      `
                    : html`
                        <sm-unit-picker
                          label="Container Unit"
                          .units=${s.units.filter((u) => u.status !== 'retired')}
                          .models=${s.allModels}
                          containers-first
                          .value=${this.initialContainerId}
                          @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                            this.initialContainerId = e.detail.value ?? '';
                          }}
                        ></sm-unit-picker>
                      `
                }
                ${
                  isSerialized && this.initialQty === 1
                    ? html`
                        <div class="field">
                          <label for="m-init-serial">Serial Number (optional)</label>
                          <input
                            id="m-init-serial"
                            class="input mono"
                            .value=${this.initialSerial}
                            @input=${(e: Event) =>
                              (this.initialSerial = (e.target as HTMLInputElement).value)}
                          />
                        </div>
                      `
                    : ''
                }
              </div>
            </div>
          </details>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${this.close}>Cancel</button>
          <button
            type="button"
            class="btn"
            ?disabled=${this.saving}
            @click=${() => {
              const form = this.renderRoot.querySelector<HTMLFormElement>('#add-model-form');
              if (form && !form.reportValidity()) return;
              void this.submitModel(false);
            }}
          >
            Save &amp; Stay
          </button>
          <button
            type="submit"
            form="add-model-form"
            class="btn btn-primary"
            ?disabled=${this.saving}
          >
            ${this.saving ? 'Saving…' : 'Save & Configure →'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-add-model-modal')) {
  customElements.define('sm-add-model-modal', SmAddModelModal);
}
