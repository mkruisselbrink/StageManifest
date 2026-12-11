// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Units & Bulk Stock tab (`<sm-model-units-tab>`) inside `/models/:id`,
 * providing inline `+ Add Unit` for serialized models and inline `−1` / `+1` /
 * `+ Add Stock Pool` management for bulk & consumable models.
 */

import { formatCents, type AssetUnit, type BulkStock, type ItemModel } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { formatUnitStatus } from '../formatters.js';
import { navigateTo } from '../router.js';

/** Units table or inline Bulk Stock pool manager for one `ItemModel` (`<sm-model-units-tab>`). */
export class SmModelUnitsTab extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    model: { attribute: false },
    units: { attribute: false },
    isAdmin: { type: Boolean },
    showAddPool: { state: true },
    poolMode: { state: true },
    poolLocId: { state: true },
    poolContainerId: { state: true },
    poolQty: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public model!: ItemModel;
  public units: readonly AssetUnit[] = [];
  public isAdmin = false;

  private showAddPool = false;
  private poolMode: 'location' | 'container' = 'location';
  private poolLocId = '';
  private poolContainerId = '';
  private poolQty = 1;

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async adjustPool(pool: BulkStock, delta: number): Promise<void> {
    try {
      await this.store.client.upsertBulkStock({
        modelId: pool.modelId,
        locationId: pool.locationId,
        containerUnitId: pool.containerUnitId,
        quantity: Math.max(0, pool.quantity + delta),
      });
      await this.store.refreshAll();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to update stock pool', 'error');
    }
  }

  private async saveNewPool(e: Event): Promise<void> {
    e.preventDefault();
    try {
      await this.store.client.upsertBulkStock({
        modelId: this.model.id,
        locationId: this.poolMode === 'location' ? this.poolLocId || null : null,
        containerUnitId: this.poolMode === 'container' ? this.poolContainerId || null : null,
        quantity: Math.max(0, this.poolQty),
      });
      this.showAddPool = false;
      await this.store.refreshAll();
      this.emitToast('Saved stock pool', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to save stock pool', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const locById = new Map(s.locations.map((l) => [l.id, l.name]));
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
                this.isAdmin
                  ? html`<button
                      type="button"
                      class="btn btn-primary btn-sm"
                      @click=${() => {
                        this.poolMode = 'location';
                        this.poolLocId = s.locations[0]?.id ?? '';
                        this.poolContainerId = '';
                        this.poolQty = 1;
                        this.showAddPool = true;
                      }}
                    >
                      + Add Stock Pool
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
              <div
                style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.5rem 0;border-bottom:1px solid var(--sm-border)"
              >
                <span>
                  ${
                    b.locationId
                      ? (locById.get(b.locationId) ?? 'Location')
                      : c
                        ? `Container: ${c.assetTag}${c.name ? ` · ${c.name}` : ''}`
                        : 'Unassigned'
                  }
                </span>
                <div style="display:flex;align-items:center;gap:0.4rem">
                  <strong class="tabular">${b.quantity} qty</strong>
                  ${
                    this.isAdmin
                      ? html`
                          <button
                            type="button"
                            class="btn btn-sm"
                            aria-label="Decrease quantity"
                            ?disabled=${b.quantity <= 0}
                            @click=${() => void this.adjustPool(b, -1)}
                          >
                            −1
                          </button>
                          <button
                            type="button"
                            class="btn btn-sm"
                            aria-label="Increase quantity"
                            @click=${() => void this.adjustPool(b, 1)}
                          >
                            +1
                          </button>
                        `
                      : ''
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

        <sm-modal
          heading="Add / Set Stock Pool"
          ?open=${this.showAddPool}
          @sm-close=${() => (this.showAddPool = false)}
        >
          <form
            id="model-pool-form"
            style="display:flex;flex-direction:column;gap:0.75rem"
            @submit=${this.saveNewPool}
          >
            <div style="display:flex;gap:1rem;font-size:0.88rem">
              <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
                <input
                  type="radio"
                  name="mp-holder"
                  .checked=${this.poolMode === 'location'}
                  @change=${() => (this.poolMode = 'location')}
                />
                Storage Location
              </label>
              <label style="display:inline-flex;align-items:center;gap:0.35rem;cursor:pointer">
                <input
                  type="radio"
                  name="mp-holder"
                  .checked=${this.poolMode === 'container'}
                  @change=${() => (this.poolMode = 'container')}
                />
                Inside Container
              </label>
            </div>
            ${
              this.poolMode === 'location'
                ? html`
                    <sm-location-picker
                      label="Storage Location"
                      .locations=${s.locations}
                      .value=${this.poolLocId}
                      @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                        this.poolLocId = e.detail.value ?? '';
                      }}
                    ></sm-location-picker>
                  `
                : html`
                    <sm-unit-picker
                      label="Container Unit"
                      .units=${s.units}
                      .models=${s.models}
                      containers-first
                      .value=${this.poolContainerId}
                      @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                        this.poolContainerId = e.detail.value ?? '';
                      }}
                    ></sm-unit-picker>
                  `
            }
            <div class="field">
              <label for="mp-qty">Quantity</label>
              <input
                id="mp-qty"
                class="input tabular"
                type="number"
                min="0"
                required
                .value=${String(this.poolQty)}
                @input=${(e: Event) => {
                  this.poolQty = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
                }}
              />
            </div>
          </form>
          <div slot="footer">
            <button type="button" class="btn" @click=${() => (this.showAddPool = false)}>
              Cancel
            </button>
            <button type="submit" form="model-pool-form" class="btn btn-primary">Save Pool</button>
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
          ${
            this.isAdmin
              ? html`<button
                  type="button"
                  class="btn btn-primary btn-sm"
                  @click=${() =>
                    this.dispatchEvent(
                      new CustomEvent('sm-open-add-unit', { bubbles: true, composed: true }),
                    )}
                >
                  + Add Unit
                </button>`
              : ''
          }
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
                ${this.isAdmin ? html`<th scope="col">Purchase Cost</th>` : ''}
              </tr>
            </thead>
            <tbody>
              ${this.units.map(
                (u) => html`
                  <tr
                    style="cursor:pointer"
                    @click=${() => navigateTo(`/u/${encodeURIComponent(u.assetTag)}`)}
                  >
                    <td class="mono"><strong>${u.assetTag}</strong></td>
                    <td>${u.name ?? '—'}</td>
                    <td class="mono">${u.serial ?? '—'}</td>
                    <td>
                      <span
                        class="badge ${
                          u.status === 'available'
                            ? 'badge-success'
                            : u.status === 'needs_repair'
                              ? 'badge-warning'
                              : 'badge-danger'
                        }"
                        >${formatUnitStatus(u.status)}</span
                      >
                    </td>
                    <td>${u.homeLocationId ? (locById.get(u.homeLocationId) ?? '—') : '—'}</td>
                    ${
                      this.isAdmin
                        ? html`<td class="tabular">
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
                      <td colspan="6" style="text-align:center;color:var(--sm-text-muted)">
                        No serialized units for this model yet.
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
