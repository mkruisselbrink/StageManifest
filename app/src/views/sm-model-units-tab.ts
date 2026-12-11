// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Units & Bulk Stock tab (`<sm-model-units-tab>`) inside `/models/:id`.
 */

import { formatCents, type AssetUnit, type ItemModel } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { formatUnitStatus } from '../formatters.js';
import { navigateTo } from '../router.js';

/** Units table or Bulk Stock pool summary for a single `ItemModel` (`<sm-model-units-tab>`). */
export class SmModelUnitsTab extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    state: { attribute: false },
    model: { attribute: false },
    units: { attribute: false },
    isAdmin: { type: Boolean },
  };

  public state!: AppStateSnapshot;
  public model!: ItemModel;
  public units: readonly AssetUnit[] = [];
  public isAdmin = false;

  protected override render() {
    const s = this.state;
    const locById = new Map(s.locations.map((l) => [l.id, l.name]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));

    if (this.model.trackingMode !== 'serialized') {
      const bulkPools = s.bulkStock.filter((b) => b.modelId === this.model.id);
      return html`
        <div class="card">
          <div
            style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem"
          >
            <strong>Bulk Stock Pools</strong>
            <button type="button" class="btn btn-sm" @click=${() => navigateTo('/bulk')}>
              Manage in Bulk Stock →
            </button>
          </div>
          ${bulkPools.map((b) => {
            const c = b.containerUnitId ? unitById.get(b.containerUnitId) : null;
            return html`
              <div
                style="display:flex;justify-content:space-between;padding:0.45rem 0;border-bottom:1px solid var(--sm-border)"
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
                <strong class="tabular">${b.quantity} qty</strong>
              </div>
            `;
          })}
          ${
            bulkPools.length === 0
              ? html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.88rem">
                  No bulk stock pools recorded for this model yet.
                </p>`
              : ''
          }
        </div>
      `;
    }

    return html`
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
    `;
  }
}

if (!customElements.get('sm-model-units-tab')) {
  customElements.define('sm-model-units-tab', SmModelUnitsTab);
}
