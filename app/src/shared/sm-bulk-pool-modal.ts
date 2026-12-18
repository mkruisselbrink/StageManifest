// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Add / Adjust Bulk Stock Pool modal (`<sm-bulk-pool-modal>`) used by
 * both `/bulk` and `/models/:id` (Units & Bulk Stock tab). Detects existing
 * `(model, location/container)` pools live and offers explicit `Add (+)` vs
 * `Set exact (=)` modes with a live quantity preview.
 */

import type { BulkStock } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import {
  formatLocationPath,
  getDefaultHomeLocationId,
  rememberLastLocationId,
} from '../lib/location-tree.js';
import { emitToast } from '../lib/toast.js';
import '@stagemanifest/ui/define/sm-model-picker';
import '@stagemanifest/ui/define/sm-unit-picker';
import '@stagemanifest/ui/define/sm-location-picker';
import '@stagemanifest/ui/define/sm-modal';

const poolModalCss = css`
  .pool-callout {
    padding: 0.6rem 0.75rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    font-size: 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .mode-row {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .preview-line {
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
`;

/** Reusable Add / Adjust Bulk Stock Pool modal (`<sm-bulk-pool-modal>`). */
export class SmBulkPoolModal extends LitElement {
  public static override styles = [baseControlStyles, poolModalCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    open: { type: Boolean },
    lockedModelId: { type: String },
    draftModelId: { state: true },
    draftHolderMode: { state: true },
    draftLocationId: { state: true },
    draftContainerId: { state: true },
    draftQty: { state: true },
    adjustMode: { state: true },
    saving: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public open = false;
  public lockedModelId = '';

  private draftModelId = '';
  private draftHolderMode: 'location' | 'container' = 'location';
  private draftLocationId = '';
  private draftContainerId = '';
  private draftQty = 1;
  private adjustMode: 'add' | 'set' = 'add';
  private saving = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    const justOpened = changed.has('open') && this.open && !changed.get('open');
    if (justOpened && this.state) {
      const bulkModels = this.state.models.filter((m) => m.trackingMode !== 'serialized');
      this.draftModelId = this.lockedModelId || bulkModels[0]?.id || '';
      this.draftHolderMode = 'location';
      this.draftLocationId = getDefaultHomeLocationId(this.state.locations);
      this.draftContainerId = '';
      this.draftQty = 1;
      this.adjustMode = 'add';
      this.saving = false;
    }
  }

  private get effectiveModelId(): string {
    return (
      this.lockedModelId ||
      this.draftModelId ||
      this.state?.models.find((m) => m.trackingMode !== 'serialized')?.id ||
      ''
    );
  }

  private findExistingPool(): BulkStock | null {
    const modelId = this.effectiveModelId;
    if (!modelId || !this.state) return null;
    const locId = this.draftHolderMode === 'location' ? this.draftLocationId || null : null;
    const contId = this.draftHolderMode === 'container' ? this.draftContainerId || null : null;
    return (
      this.state.bulkStock.find(
        (b) => b.modelId === modelId && b.locationId === locId && b.containerUnitId === contId,
      ) ?? null
    );
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
  }

  private async handleSubmit(e: Event): Promise<void> {
    e.preventDefault();
    if (this.saving) return;
    const modelId = this.effectiveModelId;
    if (!modelId) return;
    if (this.draftHolderMode === 'container' && !this.draftContainerId) {
      emitToast(this, 'Select a container unit first.', 'error');
      return;
    }
    const existing = this.findExistingPool();
    const nextQty =
      existing && this.adjustMode === 'add'
        ? Math.max(0, existing.quantity + this.draftQty)
        : Math.max(0, this.draftQty);

    this.saving = true;
    try {
      if (this.draftHolderMode === 'location' && this.draftLocationId) {
        rememberLastLocationId(this.draftLocationId);
      }
      await this.store.client.units.upsertBulkStock({
        modelId,
        locationId: this.draftHolderMode === 'location' ? this.draftLocationId || null : null,
        containerUnitId:
          this.draftHolderMode === 'container' ? this.draftContainerId || null : null,
        quantity: nextQty,
      });
      await this.store.refresh('bulkStock');
      this.close();
      emitToast(
        this,
        existing
          ? `Updated stock pool (${existing.quantity} → ${nextQty})`
          : `Created stock pool (${nextQty})`,
        'success',
      );
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    if (!this.state) return html``;
    const s = this.state;
    const bulkModels = s.models.filter((m) => m.trackingMode !== 'serialized');
    const existing = this.findExistingPool();
    const holderLabel =
      this.draftHolderMode === 'location'
        ? formatLocationPath(this.draftLocationId || null, s.locations)
        : (() => {
            const c = s.units.find((u) => u.id === this.draftContainerId);
            return c ? `${c.assetTag}${c.name ? ` · ${c.name}` : ''}` : 'container';
          })();
    const nextQty =
      existing && this.adjustMode === 'add'
        ? existing.quantity + this.draftQty
        : Math.max(0, this.draftQty);
    const canSubmit =
      !this.saving &&
      Boolean(this.effectiveModelId) &&
      (this.draftHolderMode === 'location' || Boolean(this.draftContainerId));

    return html`
      <sm-modal
        heading=${existing ? 'Adjust Stock Pool' : 'Add Stock Pool'}
        ?open=${this.open}
        @sm-close=${this.close}
      >
        <form
          id="bulk-pool-form"
          style="display:flex;flex-direction:column;gap:0.75rem"
          @submit=${this.handleSubmit}
        >
          ${
            !this.lockedModelId
              ? html`
                  <sm-model-picker
                    label="Bulk / Consumable Model"
                    .models=${bulkModels}
                    .value=${this.draftModelId}
                    .allowEmpty=${false}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      this.draftModelId = e.detail.value ?? '';
                    }}
                  ></sm-model-picker>
                `
              : ''
          }
          <div style="display:flex;gap:1rem;font-size:0.88rem">
            <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
              <input
                type="radio"
                name="pool-holder-mode"
                .checked=${this.draftHolderMode === 'location'}
                @change=${() => (this.draftHolderMode = 'location')}
              />
              Storage Location
            </label>
            <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
              <input
                type="radio"
                name="pool-holder-mode"
                .checked=${this.draftHolderMode === 'container'}
                @change=${() => (this.draftHolderMode = 'container')}
              />
              Inside Container
            </label>
          </div>
          ${
            this.draftHolderMode === 'location'
              ? html`
                  <sm-location-picker
                    label="Storage Location"
                    .locations=${s.locations}
                    .value=${this.draftLocationId}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      this.draftLocationId = e.detail.value ?? '';
                    }}
                  ></sm-location-picker>
                `
              : html`
                  <sm-unit-picker
                    label="Container Unit"
                    .units=${s.units.filter((u) => u.status !== 'retired')}
                    .models=${s.allModels}
                    containers-first
                    .value=${this.draftContainerId}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      this.draftContainerId = e.detail.value ?? '';
                    }}
                  ></sm-unit-picker>
                `
          }
          ${
            existing
              ? html`
                  <div class="pool-callout">
                    <div>
                      Existing pool in <strong>${holderLabel}</strong>: currently
                      <strong class="tabular">${existing.quantity}</strong>.
                    </div>
                    <div class="mode-row" role="group" aria-label="Stock update mode">
                      <button
                        type="button"
                        class="btn btn-sm ${this.adjustMode === 'add' ? 'btn-primary' : ''}"
                        @click=${() => (this.adjustMode = 'add')}
                      >
                        Add (+)
                      </button>
                      <button
                        type="button"
                        class="btn btn-sm ${this.adjustMode === 'set' ? 'btn-primary' : ''}"
                        @click=${() => {
                          this.adjustMode = 'set';
                          this.draftQty = existing.quantity;
                        }}
                      >
                        Set exact (=)
                      </button>
                    </div>
                  </div>
                `
              : ''
          }

          <div class="field">
            <label for="pool-qty">
              ${existing && this.adjustMode === 'add' ? 'Quantity to add' : 'Quantity'}
            </label>
            <input
              id="pool-qty"
              class="input tabular"
              type="number"
              min=${existing && this.adjustMode === 'add' ? '1' : '0'}
              required
              .value=${String(this.draftQty)}
              @input=${(e: Event) => {
                this.draftQty = Math.max(
                  0,
                  Math.trunc(Number((e.target as HTMLInputElement).value) || 0),
                );
              }}
            />
            ${
              existing
                ? html`<span class="preview-line tabular">
                    Result: ${existing.quantity} → <strong>${nextQty}</strong>
                  </span>`
                : ''
            }
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${this.close}>Cancel</button>
          <button
            type="submit"
            form="bulk-pool-form"
            class="btn btn-primary"
            ?disabled=${!canSubmit}
          >
            ${
              this.saving
                ? 'Saving…'
                : existing
                  ? this.adjustMode === 'add'
                    ? `Add ${this.draftQty} (→ ${nextQty})`
                    : `Set to ${nextQty}`
                  : 'Create Pool'
            }
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-bulk-pool-modal')) {
  customElements.define('sm-bulk-pool-modal', SmBulkPoolModal);
}
