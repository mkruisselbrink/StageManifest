// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Units & Bulk Stock tab (`<sm-model-units-tab>`) inside `/models/:id`,
 * providing serialized units listing and inline `−1` / `+1` / direct quantity /
 * `+ Add / Adjust Stock Pool` management for bulk & consumable models.
 */

import { formatCents, type AssetUnit, type BulkStock, type ItemModel } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { formatUnitStatus, unitStatusBadgeClass } from '../formatters.js';
import { formatLocationPath, resolveInheritedLocationId } from '../location-helpers.js';
import { navigateTo } from '../router.js';
import './sm-bulk-pool-modal.js';

const unitsTabCss = css`
  .qty-inline {
    width: 72px;
    text-align: right;
    padding: 0.25rem 0.45rem;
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
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public model!: ItemModel;
  public units: readonly AssetUnit[] = [];
  public isAdmin = false;

  private showAddPool = false;

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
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
      await this.store.client.upsertBulkStock({
        modelId: pool.modelId,
        locationId: pool.locationId,
        containerUnitId: pool.containerUnitId,
        quantity: clean,
      });
      await this.store.refreshAll();
    } catch (err) {
      if (inputEl) inputEl.value = String(pool.quantity);
      this.emitToast(err instanceof Error ? err.message : 'Failed to update stock pool', 'error');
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
              <div
                style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.5rem 0;border-bottom:1px solid var(--sm-border)"
              >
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
