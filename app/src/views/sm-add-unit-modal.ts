// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Streamlined Add Serialized Unit modal (`<sm-add-unit-modal>`) featuring live
 * next-asset-tag preview, Custom Name/Label, batch unit creation (`Quantity`),
 * container-first parent selection with conditional Mount Kind & inherited
 * location notice, and collapsible Purchase Details.
 */

import { formatCents, type MountKind } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import {
  getDefaultHomeLocationId,
  rememberLastLocationId,
  resolveInheritedLocationId,
} from '../location-helpers.js';

const addUnitCss = css`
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
  .hint {
    font-size: 0.76rem;
    color: var(--sm-text-muted);
    margin-top: 0.2rem;
  }
`;

/** Modal dialog for creating one or more `AssetUnit` records (`<sm-add-unit-modal>`). */
export class SmAddUnitModal extends LitElement {
  public static override styles = [baseControlStyles, addUnitCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    open: { type: Boolean },
    defaultModelId: { type: String },
    saving: { state: true },
    nextTagHint: { state: true },
    draftModelId: { state: true },
    draftQuantity: { state: true },
    draftTag: { state: true },
    draftName: { state: true },
    draftSerial: { state: true },
    draftBatchSerials: { state: true },
    draftParentId: { state: true },
    draftMountKind: { state: true },
    draftLocationId: { state: true },
    draftSupplierId: { state: true },
    draftPurchaseCostCents: { state: true },
    draftPurchaseDate: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public open = false;
  public defaultModelId = '';

  private saving = false;
  private nextTagHint = '';
  private draftModelId = '';
  private draftQuantity = 1;
  private draftTag = '';
  private draftName = '';
  private draftSerial = '';
  private draftBatchSerials = '';
  private draftParentId = '';
  private draftMountKind: MountKind = 'stored';
  private draftLocationId = '';
  private draftSupplierId = '';
  private draftPurchaseCostCents: number | null = null;
  private draftPurchaseDate = '';

  protected override willUpdate(changed: Map<string, unknown>): void {
    const justOpened = changed.has('open') && this.open && !changed.get('open');
    if (justOpened || (changed.has('defaultModelId') && this.open)) {
      const firstSerialized =
        this.defaultModelId ||
        this.state.models.find((m) => m.trackingMode === 'serialized')?.id ||
        '';
      this.draftModelId = firstSerialized;
      this.draftQuantity = 1;
      this.draftTag = '';
      this.draftName = '';
      this.draftSerial = '';
      this.draftBatchSerials = '';
      this.draftParentId = '';
      this.draftMountKind = 'stored';
      this.draftLocationId = getDefaultHomeLocationId(this.state.locations);
      this.draftSupplierId = '';
      this.draftPurchaseCostCents = null;
      this.draftPurchaseDate = '';
      const det = this.renderRoot.querySelector('details');
      if (det) det.open = false;
      void this.loadNextTag();
    }
  }

  private async loadNextTag(): Promise<void> {
    try {
      const res = await this.store.client.getNextAssetTag();
      this.nextTagHint = res.nextAssetTag;
    } catch {
      this.nextTagHint = '';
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

  private async handleCreateLocation(name: string): Promise<void> {
    try {
      const res = await this.store.client.createLocation({ name });
      await this.store.refreshAll();
      this.draftLocationId = res.location.id;
      this.emitToast(`Created location "${res.location.name}"`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to create location', 'error');
    }
  }

  private async handleCreateSupplier(name: string): Promise<void> {
    try {
      const res = await this.store.client.createSupplier({ name });
      await this.store.refreshAll();
      this.draftSupplierId = res.supplier.id;
      this.emitToast(`Created supplier "${res.supplier.name}"`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to create supplier', 'error');
    }
  }

  private async handleCreateUnit(e: Event): Promise<void> {
    e.preventDefault();
    const modelId =
      this.draftModelId || this.state.models.find((m) => m.trackingMode === 'serialized')?.id || '';
    if (!modelId || this.saving) return;
    this.saving = true;
    const createdTags: string[] = [];
    try {
      const count = Math.max(1, Math.min(50, Math.trunc(this.draftQuantity)));
      const baseName = this.draftName.trim();
      const batchSerialLines = this.draftBatchSerials
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      for (let i = 0; i < count; i += 1) {
        const unitName = baseName ? (count > 1 ? `${baseName} #${i + 1}` : baseName) : null;
        const unitSerial =
          count === 1 ? this.draftSerial.trim() || null : batchSerialLines[i] || null;
        const res = await this.store.client.createUnit({
          modelId,
          assetTag: count === 1 && this.draftTag.trim() ? this.draftTag.trim() : undefined,
          name: unitName,
          serial: unitSerial,
          parentUnitId: this.draftParentId || null,
          mountKind: this.draftParentId ? this.draftMountKind : null,
          homeLocationId: this.draftParentId ? null : this.draftLocationId || null,
          supplierId: this.draftSupplierId || null,
          purchaseCostCents: this.draftPurchaseCostCents,
          purchaseDate: this.draftPurchaseDate || null,
        });
        createdTags.push(res.unit.assetTag);
      }
      if (!this.draftParentId && this.draftLocationId) {
        rememberLastLocationId(this.draftLocationId);
      }
      this.close();
      await this.store.refreshAll();
      this.dispatchEvent(new CustomEvent('sm-unit-created', { bubbles: true, composed: true }));
      this.emitToast(
        createdTags.length === 1
          ? `Created unit ${createdTags[0]}`
          : `Created ${createdTags.length} units (${createdTags[0]} – ${createdTags[createdTags.length - 1]})`,
        'success',
      );
    } catch (err) {
      if (createdTags.length > 0) {
        await this.store.refreshAll();
        this.dispatchEvent(new CustomEvent('sm-unit-created', { bubbles: true, composed: true }));
      }
      this.emitToast(
        createdTags.length > 0
          ? `Created ${createdTags.length} unit(s), then failed: ${err instanceof Error ? err.message : 'error'}`
          : err instanceof Error
            ? err.message
            : 'Failed to create unit',
        'error',
      );
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    const s = this.state;
    const serializedModels = s.models.filter((m) => m.trackingMode === 'serialized');
    const selectedModel = serializedModels.find((m) => m.id === this.draftModelId);
    const isBatch = this.draftQuantity > 1;
    const isNested = Boolean(this.draftParentId);
    const activeUnits = s.units.filter((u) => u.status !== 'retired');
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const costHint =
      selectedModel?.defaultReplacementCostCents != null
        ? `Model replacement cost: ${formatCents(selectedModel.defaultReplacementCostCents, s.instanceCurrency)}`
        : '';

    return html`
      <sm-modal heading="Add Serialized Unit" ?open=${this.open} @sm-close=${this.close}>
        <form id="add-unit-form" @submit=${this.handleCreateUnit}>
          ${
            serializedModels.length === 0
              ? html`<p style="margin:0 0 0.75rem;color:var(--sm-warning);font-size:0.86rem">
                  No serialized equipment models exist yet. Create a serialized model in Catalog
                  first.
                </p>`
              : ''
          }
          <div class="form-grid">
            <sm-model-picker
              label="Model"
              .models=${serializedModels}
              .value=${this.draftModelId}
              .allowEmpty=${false}
              @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                this.draftModelId = e.detail.value ?? '';
              }}
            ></sm-model-picker>
            <div class="field">
              <label for="u-qty">Quantity</label>
              <input
                id="u-qty"
                class="input tabular"
                type="number"
                min="1"
                max="50"
                .value=${String(this.draftQuantity)}
                @input=${(e: Event) => {
                  this.draftQuantity = Math.max(
                    1,
                    Math.min(50, Number((e.target as HTMLInputElement).value) || 1),
                  );
                }}
              />
            </div>
            <div class="field">
              <label for="u-name"
                >${isBatch ? 'Label Prefix (adds #1, #2…)' : 'Custom Name / Label'}</label
              >
              <input
                id="u-name"
                class="input"
                placeholder=${isBatch ? 'e.g. SM58' : 'e.g. Everse 8 #3'}
                .value=${this.draftName}
                @input=${(e: Event) => (this.draftName = (e.target as HTMLInputElement).value)}
              />
            </div>
            ${
              !isBatch
                ? html`
                    <div class="field">
                      <label for="u-tag">Asset Tag (blank for auto)</label>
                      <input
                        id="u-tag"
                        class="input mono"
                        placeholder=${this.nextTagHint ? `Auto (next: ${this.nextTagHint})` : 'Auto'}
                        .value=${this.draftTag}
                        @input=${(e: Event) =>
                          (this.draftTag = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                    <div class="field">
                      <label for="u-serial">Serial Number</label>
                      <input
                        id="u-serial"
                        class="input mono"
                        .value=${this.draftSerial}
                        @input=${(e: Event) =>
                          (this.draftSerial = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                  `
                : html`
                    <div class="field" style="grid-column:1 / -1">
                      <label for="u-batch-serials"
                        >Serial Numbers (optional, one per line for up to ${this.draftQuantity}
                        units)</label
                      >
                      <textarea
                        id="u-batch-serials"
                        class="textarea mono"
                        rows="3"
                        placeholder="Paste or scan one serial number per line…"
                        .value=${this.draftBatchSerials}
                        @input=${(e: Event) =>
                          (this.draftBatchSerials = (e.target as HTMLTextAreaElement).value)}
                      ></textarea>
                    </div>
                  `
            }
            <sm-unit-picker
              label="Parent Container (optional)"
              .units=${activeUnits}
              .models=${s.allModels}
              containers-first
              .value=${this.draftParentId}
              placeholder="Search rack, case, or unit…"
              @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                this.draftParentId = e.detail.value ?? '';
              }}
            ></sm-unit-picker>
            ${
              isNested
                ? html`
                    <div class="field">
                      <label for="u-mount">Mount Kind</label>
                      <select
                        id="u-mount"
                        class="select"
                        .value=${this.draftMountKind}
                        @change=${(e: Event) =>
                          (this.draftMountKind = (e.target as HTMLSelectElement)
                            .value as MountKind)}
                      >
                        <option value="mounted">Mounted (racked / bolted)</option>
                        <option value="stored">Stored (in case / drawer)</option>
                        <option value="attached">Attached (bag / accessory)</option>
                      </select>
                    </div>
                  `
                : html`
                    <div class="field" style="grid-column:1 / -1">
                      <label for="u-batch-serials"
                        >Serial Numbers (optional, one per line for up to ${this.draftQuantity}
                        units)</label
                      >
                      <textarea
                        id="u-batch-serials"
                        class="textarea mono"
                        rows="3"
                        placeholder="Paste or scan one serial number per line…"
                        .value=${this.draftBatchSerials}
                        @input=${(e: Event) =>
                          (this.draftBatchSerials = (e.target as HTMLTextAreaElement).value)}
                      ></textarea>
                    </div>
                  `
            }
            <div>
              <sm-location-picker
                label="Home Location"
                creatable
                create-prefix="Create location"
                .locations=${s.locations}
                .value=${isNested ? resolveInheritedLocationId(this.draftParentId, unitById) : this.draftLocationId}
                ?disabled=${isNested}
                placeholder=${isNested ? 'Inherited from parent container' : 'Search or select…'}
                empty-label=${isNested ? 'Inherited from parent container' : '— Unassigned —'}
                @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                  this.draftLocationId = e.detail.value ?? '';
                }}
                @sm-create=${(e: CustomEvent<{ name: string }>) =>
                  void this.handleCreateLocation(e.detail.name)}
              ></sm-location-picker>
              ${
                isNested
                  ? html`<div class="hint">
                      Home location is inherited from the parent container.
                    </div>`
                  : html`
                      <div class="field" style="grid-column:1 / -1">
                        <label for="u-batch-serials"
                          >Serial Numbers (optional, one per line for up to ${this.draftQuantity}
                          units)</label
                        >
                        <textarea
                          id="u-batch-serials"
                          class="textarea mono"
                          rows="3"
                          placeholder="Paste or scan one serial number per line…"
                          .value=${this.draftBatchSerials}
                          @input=${(e: Event) =>
                            (this.draftBatchSerials = (e.target as HTMLTextAreaElement).value)}
                        ></textarea>
                      </div>
                    `
              }
            </div>
          </div>

          <details class="opt-section">
            <summary>Purchase Details (Optional)</summary>
            <div class="form-grid" style="margin-top:0.65rem">
              <sm-supplier-picker
                label="Supplier"
                creatable
                create-prefix="Create supplier"
                .suppliers=${s.suppliers}
                .value=${this.draftSupplierId}
                placeholder="Search supplier…"
                @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                  this.draftSupplierId = e.detail.value ?? '';
                }}
                @sm-create=${(e: CustomEvent<{ name: string }>) =>
                  void this.handleCreateSupplier(e.detail.name)}
              ></sm-supplier-picker>
              <div>
                <sm-money-input
                  label="Purchase Cost"
                  currency=${s.instanceCurrency}
                  .valueCents=${this.draftPurchaseCostCents}
                  @sm-change=${(e: CustomEvent<{ valueCents: number | null }>) => {
                    this.draftPurchaseCostCents = e.detail.valueCents;
                  }}
                ></sm-money-input>
                ${costHint ? html`<div class="hint">${costHint}</div>` : ''}
              </div>
              <div class="field">
                <label for="u-pdate">Purchase Date</label>
                <input
                  id="u-pdate"
                  class="input"
                  type="date"
                  .value=${this.draftPurchaseDate}
                  @input=${(e: Event) =>
                    (this.draftPurchaseDate = (e.target as HTMLInputElement).value)}
                />
              </div>
            </div>
          </details>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${this.close}>Cancel</button>
          <button
            type="submit"
            form="add-unit-form"
            class="btn btn-primary"
            ?disabled=${this.saving || serializedModels.length === 0}
          >
            ${this.saving ? 'Saving…' : isBatch ? `Create ${this.draftQuantity} Units` : 'Save Unit'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-add-unit-modal')) {
  customElements.define('sm-add-unit-modal', SmAddUnitModal);
}
