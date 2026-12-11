// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Admin-only Insurance & Valuation dashboard (`<sm-valuation-view>`) with CSV export. */

import { formatCents, type InventoryValuationReport } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { navigateTo } from '../router.js';

const valCss = css`
  .kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0.85rem;
    margin-bottom: 1rem;
  }
  .kpi-val {
    font-size: 1.6rem;
    font-weight: 700;
    margin-top: 0.25rem;
  }
  .kpi-btn {
    text-align: left;
    cursor: pointer;
    width: 100%;
    transition: border-color 120ms ease;
  }
  .kpi-btn:hover {
    border-color: var(--sm-accent);
  }
`;

/** Insurance & Valuation dashboard (`<sm-valuation-view>`). */
export class SmValuationView extends LitElement {
  public static override styles = [baseControlStyles, valCss];

  public static override properties = {
    store: { attribute: false },
    report: { state: true },
    currency: { state: true },
    loading: { state: true },
  };

  public store!: AppStateStore;
  private report: InventoryValuationReport | null = null;
  private currency = 'USD';
  private loading = true;

  public override connectedCallback(): void {
    super.connectedCallback();
    void this.load();
  }

  private async load(): Promise<void> {
    this.loading = true;
    try {
      const res = await this.store.client.getValuation();
      this.report = res.valuation;
      this.currency = res.currency;
    } catch {
      this.report = null;
    } finally {
      this.loading = false;
    }
  }

  private exportCsv(): void {
    if (!this.report) return;
    const rows = [
      ['Category', 'Units', 'Bulk Qty', 'Purchase Cost', 'Replacement Value', 'Missing Cost'],
      ...this.report.byCategory.map((c) => [
        c.categoryName,
        String(c.serializedUnitCount),
        String(c.bulkQuantity),
        (c.purchaseCostCents / 100).toFixed(2),
        (c.replacementValueCents / 100).toFixed(2),
        String(c.missingCostItemCount),
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'stagemanifest-valuation.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  protected override render() {
    if (this.loading) return html`<div class="card">Loading valuation…</div>`;
    if (!this.report) {
      return html`<div class="card" style="color:var(--sm-danger)">
        Valuation is restricted to admin accounts while online.
      </div>`;
    }
    const r = this.report;
    return html`
      <div
        style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;flex-wrap:wrap;gap:0.5rem"
      >
        <h1 style="margin:0;font-size:1.35rem">Insurance &amp; Valuation</h1>
        <div style="display:flex;gap:0.5rem">
          <button type="button" class="btn btn-sm" @click=${this.exportCsv}>Export CSV</button>
          <button type="button" class="btn btn-sm" @click=${() => window.print()}>Print</button>
        </div>
      </div>

      <div class="kpis">
        <div class="card">
          <div style="color:var(--sm-text-muted);font-size:0.84rem">Total Purchase Cost*</div>
          <div class="kpi-val tabular">${formatCents(r.totalPurchaseCostCents, this.currency)}</div>
        </div>
        <div class="card">
          <div style="color:var(--sm-text-muted);font-size:0.84rem">Total Replacement Value</div>
          <div class="kpi-val tabular">
            ${formatCents(r.totalReplacementValueCents, this.currency)}
          </div>
        </div>
        <button
          type="button"
          class="card kpi-btn"
          @click=${() => navigateTo('/catalog?missingCost=1')}
        >
          <div style="color:var(--sm-text-muted);font-size:0.84rem">Missing Cost Audit →</div>
          <div class="kpi-val tabular">
            ${r.missingCostItems.length} ${r.missingCostItems.length === 1 ? 'item' : 'items'}
          </div>
        </button>
      </div>

      <p style="margin:0 0 0.75rem;font-size:0.82rem;color:var(--sm-text-muted)">
        * Serialized units use recorded purchase cost when present; bulk &amp; consumable stock
        pools fall back to the model's default replacement value for both purchase and replacement
        totals.
      </p>

      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">Units</th>
              <th scope="col">Bulk Qty</th>
              <th scope="col">Purchase Cost</th>
              <th scope="col">Replacement Value</th>
              <th scope="col">Missing Cost</th>
            </tr>
          </thead>
          <tbody>
            ${r.byCategory.map(
              (c) => html`
                <tr>
                  <td><strong>${c.categoryName}</strong></td>
                  <td class="tabular">${c.serializedUnitCount}</td>
                  <td class="tabular">${c.bulkQuantity}</td>
                  <td class="tabular">${formatCents(c.purchaseCostCents, this.currency)}</td>
                  <td class="tabular">${formatCents(c.replacementValueCents, this.currency)}</td>
                  <td class="tabular">${c.missingCostItemCount}</td>
                </tr>
              `,
            )}
          </tbody>
        </table>
      </div>
    `;
  }
}

if (!customElements.get('sm-valuation-view')) {
  customElements.define('sm-valuation-view', SmValuationView);
}
