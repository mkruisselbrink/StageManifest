// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Bulk & Consumable Stock Manager (`/bulk`, `<sm-bulk-view>`) with inline
 * quantity +/- controls, Add/Set Pool modal, and Transfer modal.
 */

import type { BulkStock } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { navigateTo } from '../router.js';

const bulkCss = css`
  .link-btn {
    background: none;
    border: none;
    padding: 0;
    color: var(--sm-accent);
    cursor: pointer;
    font: inherit;
    font-weight: 600;
    text-align: left;
  }
  .link-btn:hover {
    text-decoration: underline;
  }
`;

/** Bulk and consumable stock pool management view (`<sm-bulk-view>`). */
export class SmBulkView extends LitElement {
  public static override styles = [baseControlStyles, bulkCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    showAdd: { state: true },
    transferSource: { state: true },
    draftModelId: { state: true },
    draftHolderMode: { state: true },
    draftLocationId: { state: true },
    draftContainerId: { state: true },
    draftQty: { state: true },
    transferMode: { state: true },
    transferLocId: { state: true },
    transferContainerId: { state: true },
    transferQty: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;

  private showAdd = false;
  private transferSource: BulkStock | null = null;
  private draftModelId = '';
  private draftHolderMode: 'location' | 'container' = 'location';
  private draftLocationId = '';
  private draftContainerId = '';
  private draftQty = 1;
  private transferMode: 'location' | 'container' = 'location';
  private transferLocId = '';
  private transferContainerId = '';
  private transferQty = 1;

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async adjustQty(pool: BulkStock, delta: number): Promise<void> {
    const next = Math.max(0, pool.quantity + delta);
    try {
      await this.store.client.upsertBulkStock({
        modelId: pool.modelId,
        locationId: pool.locationId,
        containerUnitId: pool.containerUnitId,
        quantity: next,
      });
      await this.store.refreshAll();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  private async handleAddPool(e: Event): Promise<void> {
    e.preventDefault();
    const modelId =
      this.draftModelId || this.state.models.find((m) => m.trackingMode !== 'serialized')?.id || '';
    if (!modelId) return;
    try {
      await this.store.client.upsertBulkStock({
        modelId,
        locationId: this.draftHolderMode === 'location' ? this.draftLocationId || null : null,
        containerUnitId:
          this.draftHolderMode === 'container' ? this.draftContainerId || null : null,
        quantity: this.draftQty,
      });
      this.showAdd = false;
      await this.store.refreshAll();
      this.emitToast('Bulk stock saved', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  }

  private async handleTransfer(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.transferSource) return;
    try {
      await this.store.client.transferBulkStock({
        sourceBulkStockId: this.transferSource.id,
        targetLocationId: this.transferMode === 'location' ? this.transferLocId || null : null,
        targetContainerUnitId:
          this.transferMode === 'container' ? this.transferContainerId || null : null,
        quantity: this.transferQty,
      });
      this.transferSource = null;
      await this.store.refreshAll();
      this.emitToast('Transferred bulk stock', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Transfer failed', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const locById = new Map(s.locations.map((l) => [l.id, l.name]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const bulkModels = s.models.filter((m) => m.trackingMode !== 'serialized');
    const totalsByModel = new Map<string, { qty: number; pools: number }>();
    for (const pool of s.bulkStock) {
      const cur = totalsByModel.get(pool.modelId) ?? { qty: 0, pools: 0 };
      cur.qty += pool.quantity;
      cur.pools += 1;
      totalsByModel.set(pool.modelId, cur);
    }
    const sortedPools = [...s.bulkStock].sort((a, b) =>
      (modelById.get(a.modelId)?.name ?? a.modelId).localeCompare(
        modelById.get(b.modelId)?.name ?? b.modelId,
      ),
    );

    return html`
      <div
        style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;flex-wrap:wrap;gap:0.5rem"
      >
        <div>
          <h1 style="margin:0;font-size:1.35rem">Bulk &amp; Consumable Stock</h1>
          <span style="color:var(--sm-text-muted);font-size:0.86rem" class="tabular">
            ${s.bulkStock.length} stock pools · ${s.bulkStock.reduce((a, b) => a + b.quantity, 0)}
            total items
          </span>
        </div>
        ${
          this.isAdmin
            ? html`<button
                type="button"
                class="btn btn-primary btn-sm"
                @click=${() => {
                  this.draftModelId = bulkModels[0]?.id ?? '';
                  this.draftHolderMode = 'location';
                  this.draftLocationId = s.locations[0]?.id ?? '';
                  this.draftContainerId = '';
                  this.draftQty = 1;
                  this.showAdd = true;
                }}
              >
                + Add / Set Stock Pool
              </button>`
            : ''
        }
      </div>

      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Type</th>
              <th scope="col">Location / Container</th>
              <th scope="col">Quantity</th>
              ${this.isAdmin ? html`<th scope="col">Actions</th>` : ''}
            </tr>
          </thead>
          <tbody>
            ${sortedPools.map((pool) => {
              const m = modelById.get(pool.modelId);
              const totals = totalsByModel.get(pool.modelId);
              const holder = pool.locationId
                ? (locById.get(pool.locationId) ?? pool.locationId)
                : pool.containerUnitId
                  ? `Container: ${unitById.get(pool.containerUnitId)?.name ?? unitById.get(pool.containerUnitId)?.assetTag ?? pool.containerUnitId}`
                  : 'Unassigned';
              return html`
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:0.6rem">
                      <sm-thumbnail
                        attachment-id=${m?.imageAttachmentId ?? ''}
                        label=${m?.name ?? pool.modelId}
                        size="sm"
                      ></sm-thumbnail>
                      <div>
                        <button
                          type="button"
                          class="link-btn"
                          @click=${() => m && navigateTo(`/models/${encodeURIComponent(m.id)}`)}
                        >
                          ${m?.name ?? pool.modelId}
                        </button>
                        ${
                          totals && totals.pools > 1
                            ? html`<div
                                class="tabular"
                                style="font-size:0.78rem;color:var(--sm-text-muted)"
                              >
                                Model total: ${totals.qty} across ${totals.pools} pools
                              </div>`
                            : ''
                        }
                      </div>
                    </div>
                  </td>
                  <td>
                    <span class="badge">
                      ${m?.trackingMode === 'consumable' ? 'Consumable' : 'Bulk'}
                    </span>
                  </td>
                  <td>${holder}</td>
                  <td class="tabular"><strong>${pool.quantity}</strong></td>
                  ${
                    this.isAdmin
                      ? html`<td>
                          <div style="display:flex;gap:0.35rem;flex-wrap:wrap">
                            <button
                              type="button"
                              class="btn btn-sm"
                              aria-label="Decrease quantity"
                              @click=${() => void this.adjustQty(pool, -1)}
                            >
                              −1
                            </button>
                            <button
                              type="button"
                              class="btn btn-sm"
                              aria-label="Increase quantity"
                              @click=${() => void this.adjustQty(pool, 1)}
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              class="btn btn-sm"
                              @click=${() => {
                                this.transferSource = pool;
                                this.transferQty = Math.min(1, pool.quantity);
                                this.transferMode = pool.containerUnitId ? 'location' : 'container';
                                this.transferLocId = '';
                                this.transferContainerId = '';
                              }}
                            >
                              Transfer
                            </button>
                          </div>
                        </td>`
                      : ''
                  }
                </tr>
              `;
            })}
            ${
              s.bulkStock.length === 0
                ? html`<tr>
                    <td colspan="5" style="text-align:center;color:var(--sm-text-muted)">
                      No bulk or consumable stock pools yet.
                    </td>
                  </tr>`
                : ''
            }
          </tbody>
        </table>
      </div>

      <sm-modal
        heading="Add / Set Bulk Stock Pool"
        ?open=${this.showAdd}
        @sm-close=${() => (this.showAdd = false)}
      >
        <form
          id="bulk-add-form"
          style="display:flex;flex-direction:column;gap:0.75rem"
          @submit=${this.handleAddPool}
        >
          <sm-model-picker
            label="Bulk / Consumable Model"
            .models=${bulkModels}
            .value=${this.draftModelId}
            .allowEmpty=${false}
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              this.draftModelId = e.detail.value ?? '';
            }}
          ></sm-model-picker>
          <div style="display:flex;gap:1rem;font-size:0.88rem">
            <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
              <input
                type="radio"
                name="add-pool-mode"
                .checked=${this.draftHolderMode === 'location'}
                @change=${() => (this.draftHolderMode = 'location')}
              />
              Storage Location
            </label>
            <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
              <input
                type="radio"
                name="add-pool-mode"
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
                    .units=${s.units}
                    .models=${s.models}
                    containers-first
                    .value=${this.draftContainerId}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      this.draftContainerId = e.detail.value ?? '';
                    }}
                  ></sm-unit-picker>
                `
          }
          <div class="field">
            <label for="b-qty">Quantity</label>
            <input
              id="b-qty"
              class="input tabular"
              type="number"
              min="0"
              required
              .value=${String(this.draftQty)}
              @input=${(e: Event) => {
                this.draftQty = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
              }}
            />
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${() => (this.showAdd = false)}>Cancel</button>
          <button type="submit" form="bulk-add-form" class="btn btn-primary">Save Pool</button>
        </div>
      </sm-modal>

      <sm-modal
        heading="Transfer Bulk Stock"
        ?open=${this.transferSource !== null}
        @sm-close=${() => (this.transferSource = null)}
      >
        ${
          this.transferSource
            ? html`<div
                style="padding:0.55rem 0.75rem;margin-bottom:0.75rem;border-radius:var(--sm-radius-sm);background:var(--sm-surface-raised);border:1px solid var(--sm-border);font-size:0.86rem"
              >
                <strong
                  >${modelById.get(this.transferSource.modelId)?.name ?? this.transferSource.modelId}</strong
                >
                · From:
                <strong>
                  ${
                    this.transferSource.locationId
                      ? (locById.get(this.transferSource.locationId) ?? 'Location')
                      : this.transferSource.containerUnitId
                        ? `Container: ${unitById.get(this.transferSource.containerUnitId)?.name ?? unitById.get(this.transferSource.containerUnitId)?.assetTag ?? 'Container'}`
                        : 'Unassigned'
                  }
                </strong>
                (${this.transferSource.quantity} available)
              </div>`
            : ''
        }
        <form
          id="bulk-tx-form"
          style="display:flex;flex-direction:column;gap:0.75rem"
          @submit=${this.handleTransfer}
        >
          <div class="field">
            <label for="tx-qty"
              >Quantity to transfer (max ${this.transferSource?.quantity ?? 0})</label
            >
            <input
              id="tx-qty"
              class="input tabular"
              type="number"
              min="1"
              max=${this.transferSource?.quantity ?? 1}
              required
              .value=${String(this.transferQty)}
              @input=${(e: Event) => {
                this.transferQty = Math.max(1, Number((e.target as HTMLInputElement).value) || 1);
              }}
            />
          </div>
          <div style="display:flex;gap:1rem;font-size:0.88rem">
            <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
              <input
                type="radio"
                name="tx-dest-mode"
                .checked=${this.transferMode === 'location'}
                @change=${() => (this.transferMode = 'location')}
              />
              Storage Location
            </label>
            <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
              <input
                type="radio"
                name="tx-dest-mode"
                .checked=${this.transferMode === 'container'}
                @change=${() => (this.transferMode = 'container')}
              />
              Inside Container
            </label>
          </div>
          ${
            this.transferMode === 'location'
              ? html`
                  <sm-location-picker
                    label="Target Location"
                    .locations=${s.locations.filter((l) => l.id !== this.transferSource?.locationId)}
                    .value=${this.transferLocId}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      this.transferLocId = e.detail.value ?? '';
                    }}
                  ></sm-location-picker>
                `
              : html`
                  <sm-unit-picker
                    label="Target Container"
                    .units=${s.units.filter((u) => u.id !== this.transferSource?.containerUnitId)}
                    .models=${s.models}
                    containers-first
                    .value=${this.transferContainerId}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      this.transferContainerId = e.detail.value ?? '';
                    }}
                  ></sm-unit-picker>
                `
          }
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${() => (this.transferSource = null)}>
            Cancel
          </button>
          <button type="submit" form="bulk-tx-form" class="btn btn-primary">Transfer</button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-bulk-view')) {
  customElements.define('sm-bulk-view', SmBulkView);
}
