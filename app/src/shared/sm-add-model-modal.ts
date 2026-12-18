// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Streamlined Add Equipment Model modal (`<sm-add-model-modal>`) with smart
 * Category -> Tracking Mode auto-sync, inline Interconnect configuration with
 * automatic cable naming when Category is `cable`, and optional collapsible
 * Additional Details (Weight, Cost, Container, Notes) and Initial Inventory.
 */

import {
  formatPortLabel,
  JSON_SCHEMA_VERSION,
  suggestInterconnectModelName,
  type InterconnectSpec,
  type TrackingMode,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { getDefaultHomeLocationId, rememberLastLocationId } from '../lib/location-tree.js';
import { navigateTo } from '../routing/router.js';
import { addModelCss } from './sm-add-model-modal.css.js';
import {
  renderAddModelDetailsSection,
  renderAddModelInventorySection,
} from './add-model-form-fields.js';
import { emitToast } from '../lib/toast.js';
import '@stagemanifest/ui/define/sm-manufacturer-picker';
import '@stagemanifest/ui/define/sm-confirm-dialog';
import '@stagemanifest/ui/define/sm-interconnect-editor';
import '@stagemanifest/ui/define/sm-modal';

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
    draftInterconnect: { state: true },
    draftIsContainer: { state: true },
    draftCostCents: { state: true },
    draftWeightGrams: { state: true },
    draftNotes: { state: true },
    initialQty: { state: true },
    initialSerial: { state: true },
    initialHolderMode: { state: true },
    initialLocationId: { state: true },
    initialContainerId: { state: true },
    confirmDiscard: { state: true },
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
  private draftInterconnect: InterconnectSpec | undefined = undefined;
  private draftIsContainer = false;
  private draftCostCents: number | null = null;
  private draftWeightGrams: number | null = null;
  private draftNotes = '';
  private initialQty = 0;
  private initialSerial = '';
  private initialHolderMode: 'location' | 'container' = 'location';
  private initialLocationId = '';
  private initialContainerId = '';
  private confirmDiscard = false;

  private resetDraftFields(keepCategory: boolean): void {
    this.draftName = '';
    this.draftModelNumber = '';
    this.draftCostCents = null;
    this.draftWeightGrams = null;
    this.draftIsContainer = false;
    this.draftNotes = '';
    this.initialQty = 0;
    this.initialSerial = '';
    if (!keepCategory) {
      const catId = this.defaultCategoryId || this.state.categories[0]?.id || '';
      const cat = this.state.categories.find((c) => c.id === catId);
      this.draftManufacturerId = '';
      this.draftCategoryId = catId;
      this.draftTrackingMode = cat?.defaultTrackingMode ?? 'serialized';
      this.trackingOverridden = false;
      this.draftInterconnect = undefined;
      this.initialHolderMode = 'location';
      this.initialLocationId = getDefaultHomeLocationId(this.state.locations);
      this.initialContainerId = '';
      this.confirmDiscard = false;
    } else if (this.draftInterconnect) {
      this.draftInterconnect = { ...this.draftInterconnect, lengthFt: null, lengthM: null };
    }
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('open') && this.open && !changed.get('open')) {
      this.resetDraftFields(false);
      for (const det of this.renderRoot.querySelectorAll('details')) det.open = false;
    }
  }

  private isDirty(): boolean {
    return Boolean(
      this.draftName.trim() ||
      this.draftModelNumber.trim() ||
      this.draftManufacturerId ||
      this.draftCostCents !== null ||
      this.draftWeightGrams !== null ||
      this.draftIsContainer ||
      this.draftNotes.trim() ||
      this.draftInterconnect ||
      this.initialQty > 0,
    );
  }

  private requestClose(): void {
    if (this.isDirty()) this.confirmDiscard = true;
    else this.close();
  }

  private close(): void {
    this.confirmDiscard = false;
    this.dispatchEvent(new CustomEvent('sm-modals-close', { bubbles: true, composed: true }));
  }

  private async handleCreateInline(kind: 'manufacturer' | 'location', name: string): Promise<void> {
    try {
      const created =
        kind === 'manufacturer'
          ? (await this.store.client.createManufacturer({ name })).manufacturer
          : (await this.store.client.createLocation({ name })).location;
      await this.store.refresh('models', 'categories', 'manufacturers');
      if (kind === 'manufacturer') this.draftManufacturerId = created.id;
      else this.initialLocationId = created.id;
      emitToast(this, `Created ${kind} "${created.name}"`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : `Failed to create ${kind}`, 'error');
    }
  }

  private getSelectedCategory() {
    const catId = this.draftCategoryId || this.state.categories[0]?.id || '';
    return this.state.categories.find((c) => c.id === catId) ?? null;
  }

  private getSuggestedModelName(isCable: boolean): string {
    const mfrName =
      this.state.manufacturers.find((m) => m.id === this.draftManufacturerId)?.name ?? null;
    if (isCable) {
      const cableName = suggestInterconnectModelName(this.draftInterconnect, {
        manufacturerName: mfrName,
        unitSystem: this.state.unitSystem,
        connectorTypes: this.state.connectorTypes,
      });
      if (cableName) return cableName;
    }
    const partNum = this.draftModelNumber.trim();
    if (mfrName && partNum) return `${mfrName} ${partNum}`;
    return '';
  }

  private submitValidated(mode: 'open' | 'close' | 'another'): void {
    const form = this.renderRoot.querySelector<HTMLFormElement>('#add-model-form');
    if (form && !form.reportValidity()) return;
    void this.submitModel(mode);
  }

  private async submitModel(mode: 'open' | 'close' | 'another'): Promise<void> {
    const cat = this.getSelectedCategory();
    const catId = cat?.id;
    const isCable = cat?.specSchemaKey === 'cable';
    const effectiveName = this.draftName.trim() || this.getSuggestedModelName(isCable);
    if (!effectiveName) {
      emitToast(
        this,
        isCable
          ? 'Enter a Model Name, set Manufacturer + Part #, or choose cable details to auto-name.'
          : 'Enter a Model Name, or specify both Manufacturer and Model / Part Number.',
        'error',
      );
      return;
    }
    if (!catId || this.saving) return;

    const qty = Math.max(0, Math.trunc(this.initialQty));
    if (
      qty > 0 &&
      this.draftTrackingMode !== 'serialized' &&
      this.initialHolderMode === 'container' &&
      !this.initialContainerId
    ) {
      emitToast(
        this,
        'Select a container unit for initial bulk stock, or switch to Storage Location.',
        'error',
      );
      return;
    }

    this.saving = true;
    let createdModel: { id: string; name: string } | null = null;
    try {
      const specs =
        isCable && this.draftInterconnect
          ? { schemaVersion: JSON_SCHEMA_VERSION, custom: {}, interconnect: this.draftInterconnect }
          : undefined;
      const { model } = await this.store.client.createModel({
        name: effectiveName,
        modelNumber: this.draftModelNumber.trim() || null,
        manufacturerId: this.draftManufacturerId || null,
        categoryId: catId,
        trackingMode: this.draftTrackingMode,
        isContainer: this.draftIsContainer,
        defaultReplacementCostCents: this.draftCostCents,
        weightGrams: this.draftWeightGrams,
        notes: this.draftNotes.trim(),
        ...(specs ? { specs } : {}),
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

      await this.store.refresh('models', 'categories', 'manufacturers');
      emitToast(
        this,
        qty > 0
          ? `Created ${model.name} with ${qty} initial ${this.draftTrackingMode === 'serialized' ? (qty === 1 ? 'unit' : 'units') : 'qty'}`
          : `Created ${model.name}`,
        'success',
      );
      if (mode === 'another') {
        this.resetDraftFields(true);
        return;
      }
      this.close();
      if (mode === 'open') {
        const target =
          cat?.specSchemaKey && !(isCable && this.draftInterconnect)
            ? `/models/${encodeURIComponent(model.id)}?tab=specs&edit=1`
            : `/models/${encodeURIComponent(model.id)}`;
        navigateTo(target);
      }
    } catch (err) {
      if (createdModel) {
        await this.store.refresh('models', 'categories', 'manufacturers');
        this.close();
        emitToast(
          this,
          `Created ${createdModel.name}, but adding initial stock failed: ${err instanceof Error ? err.message : 'error'}`,
          'error',
        );
      } else {
        emitToast(this, err instanceof Error ? err.message : 'Failed to create model', 'error');
      }
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    const s = this.state;
    const cat = this.getSelectedCategory();
    const isCable = cat?.specSchemaKey === 'cable';
    const suggestedName = this.getSuggestedModelName(isCable);
    const connById = new Map(s.connectorTypes.map((c) => [c.id, c.label]));
    const catDefaultPorts = !isCable ? (cat?.defaultPorts?.items ?? []) : [];
    const defaultPortsSummary = catDefaultPorts
      .map((p) => {
        const conn = connById.get(p.connector) ?? p.connector;
        const formatted = formatPortLabel(p);
        return formatted ? `${p.count}× ${formatted} (${conn})` : `${p.count}× ${conn}`;
      })
      .join(', ');

    return html`
      <sm-modal
        heading="Add Equipment Model"
        style=${isCable ? '--sm-modal-max-width:780px' : ''}
        ?open=${this.open}
        @sm-close=${this.requestClose}
      >
        <form
          id="add-model-form"
          @submit=${(e: Event) => {
            e.preventDefault();
            void this.submitModel('open');
          }}
        >
          <div class="form-grid">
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
                    const nextCat = s.categories.find((c) => c.id === nextId);
                    if (nextCat?.defaultTrackingMode) {
                      this.draftTrackingMode = nextCat.defaultTrackingMode;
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
              @sm-create=${(e: CustomEvent<{ name: string }>) =>
                void this.handleCreateInline('manufacturer', e.detail.name)}
            ></sm-manufacturer-picker>
            <div class="field">
              <label for="m-num">Model / Part Number</label>
              <input
                id="m-num"
                class="input"
                placeholder=${isCable ? 'Optional part #' : 'e.g. BETA52A'}
                .value=${this.draftModelNumber}
                @input=${(e: Event) =>
                  (this.draftModelNumber = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field" style="grid-column:1 / -1">
              <label for="m-name">
                ${suggestedName || isCable ? 'Model Name (optional)' : 'Model Name'}
              </label>
              <input
                id="m-name"
                class="input"
                ?required=${!suggestedName}
                placeholder=${
                  suggestedName
                    ? `Auto: ${suggestedName}`
                    : isCable
                      ? 'Auto-generated from cable details or Manufacturer + Part #…'
                      : 'e.g. Shure Beta 52A Kick Mic (optional if Manufacturer + Part # set)'
                }
                .value=${this.draftName}
                @input=${(e: Event) => (this.draftName = (e.target as HTMLInputElement).value)}
              />
              ${
                !this.draftName.trim() && suggestedName
                  ? html`<span class="field-hint">Will save as: ${suggestedName}</span>`
                  : ''
              }
            </div>
          </div>

          ${
            isCable
              ? html`
                  <div class="cable-section">
                    <div class="cable-section-title">Cable / Interconnect Details</div>
                    <sm-interconnect-editor
                      .value=${this.draftInterconnect}
                      .signalTypes=${s.signalTypes}
                      .connectorTypes=${s.connectorTypes}
                      unitSystem=${s.unitSystem}
                      @sm-change=${(e: CustomEvent<{ interconnect?: InterconnectSpec }>) => {
                        if (e.detail?.interconnect) {
                          this.draftInterconnect = e.detail.interconnect;
                        }
                      }}
                    ></sm-interconnect-editor>
                  </div>
                `
              : defaultPortsSummary
                ? html`
                    <div class="default-ports-hint">
                      <strong>Default I/O ports from ${cat?.name}:</strong>
                      ${defaultPortsSummary} — editable after saving.
                    </div>
                  `
                : ''
          }
          ${renderAddModelDetailsSection({
            state: s,
            costCents: this.draftCostCents,
            weightGrams: this.draftWeightGrams,
            isContainer: this.draftIsContainer,
            notes: this.draftNotes,
            onCostChange: (v) => (this.draftCostCents = v),
            onWeightChange: (v) => (this.draftWeightGrams = v),
            onContainerChange: (v) => (this.draftIsContainer = v),
            onNotesChange: (v) => (this.draftNotes = v),
          })}
          ${renderAddModelInventorySection({
            state: s,
            trackingMode: this.draftTrackingMode,
            qty: this.initialQty,
            serial: this.initialSerial,
            holderMode: this.initialHolderMode,
            locationId: this.initialLocationId,
            containerId: this.initialContainerId,
            onQtyChange: (v) => (this.initialQty = v),
            onSerialChange: (v) => (this.initialSerial = v),
            onHolderModeChange: (v) => (this.initialHolderMode = v),
            onLocationChange: (v) => (this.initialLocationId = v),
            onCreateLocation: (name) => void this.handleCreateInline('location', name),
            onContainerChange: (v) => (this.initialContainerId = v),
          })}
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${this.requestClose}>Cancel</button>
          <button
            type="button"
            class="btn"
            ?disabled=${this.saving}
            @click=${() => this.submitValidated('another')}
          >
            Save &amp; Add Another
          </button>
          <button
            type="button"
            class="btn"
            ?disabled=${this.saving}
            @click=${() => this.submitValidated('close')}
          >
            Save &amp; Stay
          </button>
          <button
            type="submit"
            form="add-model-form"
            class="btn btn-primary"
            ?disabled=${this.saving}
          >
            ${
              this.saving
                ? 'Saving…'
                : isCable && this.draftInterconnect
                  ? 'Save & Open →'
                  : 'Save & Configure →'
            }
          </button>
        </div>
      </sm-modal>
      <sm-confirm-dialog
        heading="Discard New Model?"
        message="You have unsaved model details in this dialog. Discard them?"
        confirm-label="Discard"
        danger
        ?open=${this.confirmDiscard}
        @sm-cancel=${() => (this.confirmDiscard = false)}
        @sm-confirm=${this.close}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-add-model-modal')) {
  customElements.define('sm-add-model-modal', SmAddModelModal);
}
