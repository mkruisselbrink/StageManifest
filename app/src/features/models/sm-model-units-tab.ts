// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Units & Bulk Stock tab (`<sm-model-units-tab>`) inside `/models/:id`,
 * providing serialized units listing and inline `−1` / `+1` / direct quantity /
 * `+ Add / Adjust Stock Pool` management for bulk & consumable models.
 */

import { formatCents, type AssetUnit, type BulkStock, type ItemModel } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import { formatUnitStatus, unitStatusBadgeClass } from '../../lib/formatters.js';
import { formatLocationPath, resolveInheritedLocationId } from '../../lib/location-tree.js';
import { navigateTo } from '../../routing/router.js';
import '../../shared/sm-bulk-pool-modal.js';
import { emitToast } from '../../lib/toast.js';
import '@stagemanifest/ui/define/sm-unit-picker';
import '@stagemanifest/ui/define/sm-location-picker';
import '@stagemanifest/ui/define/sm-modal';

const unitsTabCss = css`
  .qty-inline {
    width: 68px;
    min-height: 30px;
    height: 30px;
    text-align: center;
    padding: 0.2rem 0.35rem;
    appearance: textfield;
    -moz-appearance: textfield;
  }
  .qty-inline::-webkit-outer-spin-button,
  .qty-inline::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  .pool-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--sm-border);
  }
  .pool-row:last-of-type {
    border-bottom: none;
    padding-bottom: 0.1rem;
  }
  .pool-action-slot {
    min-width: 108px;
    display: inline-flex;
    justify-content: flex-end;
  }
  .pool-action-slot > button {
    width: 100%;
    justify-content: center;
  }
  .num-col {
    text-align: right;
  }
`;

/** Units table or inline Bulk Stock pool manager for one `ItemModel` (`<sm-model-units-tab>`). */
export class SmModelUnitsTab extends LitElement {
  public static override styles = [baseControlStyles, unitsTabCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    model: { attribute: false },
    units: { attribute: false },
    isAdmin: { type: Boolean },
    showAddPool: { state: true },
    transferPool: { state: true },
    transferToMode: { state: true },
    transferToId: { state: true },
    transferQty: { state: true },
    transferring: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public model!: ItemModel;
  public units: readonly AssetUnit[] = [];
  public isAdmin = false;

  private showAddPool = false;
  private transferPool: BulkStock | null = null;
  private transferToMode: 'location' | 'container' = 'location';
  private transferToId = '';
  private transferQty = 1;
  private transferring = false;

  private async handleTransferSubmit(e: Event): Promise<void> {
    e.preventDefault();
    const src = this.transferPool;
    if (!src || !this.transferToId || this.transferring) return;
    this.transferring = true;
    try {
      await this.store.client.units.transferBulkStock({
        sourceBulkStockId: src.id,
        targetLocationId: this.transferToMode === 'location' ? this.transferToId : null,
        targetContainerUnitId: this.transferToMode === 'container' ? this.transferToId : null,
        quantity: Math.max(1, Math.min(src.quantity, Math.trunc(this.transferQty))),
      });
      await this.store.refresh('units', 'bulkStock');
      this.transferPool = null;
      emitToast(this, 'Transferred bulk stock', 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Transfer failed', 'error');
    } finally {
      this.transferring = false;
    }
  }

  private async handleDeletePool(pool: BulkStock): Promise<void> {
    try {
      await this.store.client.units.deleteBulkStock(pool.id);
      await this.store.refresh('units', 'bulkStock');
      emitToast(this, 'Removed empty bulk stock pool', 'info');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Remove failed', 'error');
    }
  }

  private async setPoolQty(
    pool: BulkStock,
    nextQty: number,
    inputEl?: HTMLInputElement,
  ): Promise<void> {
    const clean = Math.max(0, Math.trunc(nextQty));
    if (clean === pool.quantity) {
      if (inputEl) inputEl.value = String(pool.quantity);
      return;
    }
    try {
      await this.store.client.units.upsertBulkStock({
        modelId: pool.modelId,
        locationId: pool.locationId,
        containerUnitId: pool.containerUnitId,
        quantity: clean,
      });
      await this.store.refresh('units', 'bulkStock');
    } catch (err) {
      if (inputEl) inputEl.value = String(pool.quantity);
      emitToast(this, err instanceof Error ? err.message : 'Failed to update stock pool', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const unitById = new Map(s.units.map((u) => [u.id, u]));

    if (this.model.trackingMode !== 'serialized') {
      const bulkPools = s.bulkStock.filter((b) => b.modelId === this.model.id);
      return html`
        <div class="card">
          <div
            style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.65rem"
          >
            <strong
              >Bulk Stock Pools (${bulkPools.reduce((a, b) => a + b.quantity, 0)} total)</strong
            >
            <div style="display:flex;gap:0.4rem">
              ${
                this.isAdmin && !this.model.archivedAt
                  ? html`<button
                      type="button"
                      class="btn btn-primary btn-sm"
                      @click=${() => (this.showAddPool = true)}
                    >
                      + Add / Adjust Stock Pool
                    </button>`
                  : ''
              }
              <button type="button" class="btn btn-sm" @click=${() => navigateTo('/bulk')}>
                All Bulk Stock →
              </button>
            </div>
          </div>
          ${bulkPools.map((b) => {
            const c = b.containerUnitId ? unitById.get(b.containerUnitId) : null;
            return html`
              <div class="pool-row">
                <span>
                  ${
                    b.locationId
                      ? formatLocationPath(b.locationId, s.locations)
                      : c
                        ? `Container: ${c.assetTag}${c.name ? ` · ${c.name}` : ''}`
                        : 'Unassigned'
                  }
                </span>
                <div style="display:flex;align-items:center;gap:0.4rem">
                  ${
                    this.isAdmin
                      ? html`
                          <input
                            class="input tabular qty-inline"
                            type="number"
                            min="0"
                            aria-label="Stock quantity"
                            .value=${String(b.quantity)}
                            @change=${(e: Event) => {
                              const input = e.target as HTMLInputElement;
                              const raw = input.value.trim();
                              const val = Number(raw);
                              if (!raw || Number.isNaN(val) || val < 0) {
                                input.value = String(b.quantity);
                                return;
                              }
                              void this.setPoolQty(b, val, input);
                            }}
                          />
                          <button
                            type="button"
                            class="btn btn-sm"
                            aria-label="Decrease quantity"
                            ?disabled=${b.quantity <= 0}
                            @click=${() => void this.setPoolQty(b, b.quantity - 1)}
                          >
                            −1
                          </button>
                          <button
                            type="button"
                            class="btn btn-sm"
                            aria-label="Increase quantity"
                            @click=${() => void this.setPoolQty(b, b.quantity + 1)}
                          >
                            +1
                          </button>
                          <span class="pool-action-slot">
                            ${
                              b.quantity > 0
                                ? html`<button
                                    type="button"
                                    class="btn btn-sm"
                                    @click=${() => {
                                      this.transferPool = b;
                                      this.transferToMode = 'location';
                                      this.transferToId = '';
                                      this.transferQty = b.quantity;
                                    }}
                                  >
                                    Transfer
                                  </button>`
                                : html`<button
                                    type="button"
                                    class="btn btn-sm btn-danger"
                                    @click=${() => void this.handleDeletePool(b)}
                                  >
                                    Remove Pool
                                  </button>`
                            }
                          </span>
                        `
                      : html`<strong class="tabular">${b.quantity} qty</strong>`
                  }
                </div>
              </div>
            `;
          })}
          ${
            bulkPools.length === 0
              ? html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.88rem">
                  No stock pools recorded for this model yet.
                </p>`
              : ''
          }
        </div>

        <sm-bulk-pool-modal
          .store=${this.store}
          .state=${s}
          lockedModelId=${this.model.id}
          ?open=${this.showAddPool}
          @sm-close=${() => (this.showAddPool = false)}
        ></sm-bulk-pool-modal>

        <sm-modal
          heading="Transfer Bulk Stock"
          ?open=${this.transferPool !== null}
          @sm-close=${() => (this.transferPool = null)}
        >
          <form
            id="model-transfer-form"
            style="display:flex;flex-direction:column;gap:0.75rem"
            @submit=${this.handleTransferSubmit}
          >
            <div style="display:flex;gap:1rem;font-size:0.88rem">
              <label>
                <input
                  type="radio"
                  name="tr-dest"
                  .checked=${this.transferToMode === 'location'}
                  @change=${() => {
                    this.transferToMode = 'location';
                    this.transferToId = '';
                  }}
                />
                Storage Location
              </label>
              <label>
                <input
                  type="radio"
                  name="tr-dest"
                  .checked=${this.transferToMode === 'container'}
                  @change=${() => {
                    this.transferToMode = 'container';
                    this.transferToId = '';
                  }}
                />
                Container Unit
              </label>
            </div>
            ${
              this.transferToMode === 'location'
                ? html`<sm-location-picker
                    label="Destination Location"
                    .locations=${s.locations}
                    .value=${this.transferToId}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                      (this.transferToId = e.detail.value ?? '')}
                  ></sm-location-picker>`
                : html`<sm-unit-picker
                    label="Destination Container"
                    .units=${s.units.filter((u) => u.status !== 'retired')}
                    .models=${s.allModels}
                    containers-first
                    .value=${this.transferToId}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
                      (this.transferToId = e.detail.value ?? '')}
                  ></sm-unit-picker>`
            }
            <div class="field">
              <label for="mt-qty">Quantity (max ${this.transferPool?.quantity ?? 1})</label>
              <input
                id="mt-qty"
                class="input tabular"
                type="number"
                min="1"
                max=${String(this.transferPool?.quantity ?? 1)}
                .value=${String(this.transferQty)}
                @input=${(e: Event) =>
                  (this.transferQty = Math.max(
                    1,
                    Number((e.target as HTMLInputElement).value) || 1,
                  ))}
              />
            </div>
          </form>
          <div slot="footer">
            <button type="button" class="btn" @click=${() => (this.transferPool = null)}>
              Cancel
            </button>
            <button
              type="submit"
              form="model-transfer-form"
              class="btn btn-primary"
              ?disabled=${this.transferring || !this.transferToId}
            >
              ${this.transferring ? 'Transferring…' : 'Transfer'}
            </button>
          </div>
        </sm-modal>
      `;
    }

    return html`
      <div class="card">
        <div
          style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.65rem"
        >
          <strong>Serialized Units (${this.units.length})</strong>
        </div>
        <div class="table-wrap" tabindex="0">
          <table>
            <thead>
              <tr>
                <th scope="col">Asset Tag</th>
                <th scope="col">Name</th>
                <th scope="col">Serial</th>
                <th scope="col">Status</th>
                <th scope="col">Home Location</th>
                ${this.isAdmin ? html`<th scope="col" class="num-col">Purchase Cost</th>` : ''}
              </tr>
            </thead>
            <tbody>
              ${this.units.map(
                (u) => html`
                  <tr
                    style="cursor:pointer"
                    @click=${() => navigateTo(`/u/${encodeURIComponent(u.assetTag)}`)}
                  >
                    <td class="mono">
                      <button
                        type="button"
                        class="link-btn mono"
                        @click=${(e: Event) => {
                          e.stopPropagation();
                          navigateTo(`/u/${encodeURIComponent(u.assetTag)}`);
                        }}
                      >
                        ${u.assetTag}
                      </button>
                    </td>
                    <td>${u.name ?? '—'}</td>
                    <td class="mono">${u.serial ?? '—'}</td>
                    <td>
                      <span class="badge ${unitStatusBadgeClass(u.status)}"
                        >${formatUnitStatus(u.status)}</span
                      >
                    </td>
                    <td>
                      ${
                        u.parentUnitId
                          ? html`↳
                            ${unitById.get(u.parentUnitId)?.name ?? unitById.get(u.parentUnitId)?.assetTag ?? 'Container'}${
                              resolveInheritedLocationId(u.parentUnitId, unitById)
                                ? ` · ${formatLocationPath(resolveInheritedLocationId(u.parentUnitId, unitById), s.locations)}`
                                : ''
                            }`
                          : formatLocationPath(u.homeLocationId, s.locations)
                      }
                    </td>
                    ${
                      this.isAdmin
                        ? html`<td class="tabular num-col">
                            ${
                              u.purchaseCostCents !== null
                                ? formatCents(u.purchaseCostCents, s.instanceCurrency)
                                : '—'
                            }
                          </td>`
                        : ''
                    }
                  </tr>
                `,
              )}
              ${
                this.units.length === 0
                  ? html`<tr>
                      <td
                        colspan=${this.isAdmin ? 6 : 5}
                        style="text-align:center;color:var(--sm-text-muted)"
                      >
                        No serialized units for this model yet.
                        ${
                          this.isAdmin && !this.model.archivedAt
                            ? html`<div style="margin-top:0.5rem">
                                <button
                                  type="button"
                                  class="btn btn-primary btn-sm"
                                  @click=${() =>
                                    this.dispatchEvent(
                                      new CustomEvent('sm-request-add-unit', {
                                        bubbles: true,
                                        composed: true,
                                      }),
                                    )}
                                >
                                  + Add Unit
                                </button>
                              </div>`
                            : ''
                        }
                      </td>
                    </tr>`
                  : ''
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-model-units-tab')) {
  customElements.define('sm-model-units-tab', SmModelUnitsTab);
}
