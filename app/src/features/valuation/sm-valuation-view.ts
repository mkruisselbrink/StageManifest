// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Admin-only Insurance & Valuation dashboard (`<sm-valuation-view>`) with
 * right-aligned financial totals, CSV export, print cleanup, and an inline
 * Missing Cost Audit linking directly to every unpriced unit or model.
 */

import { formatCents, type InventoryValuationReport } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { downloadTextFile } from 'stagebus/utils';
import { navigateTo } from '../../routing/router.js';
import { valuationViewStyles } from './sm-valuation-view.css.js';

/** Insurance & Valuation dashboard (`<sm-valuation-view>`). */
export class SmValuationView extends LitElement {
  public static override styles = [baseControlStyles, valuationViewStyles];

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
      const res = await this.store.catalog.getValuation();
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
    downloadTextFile(csv, 'stagemanifest-valuation.csv', 'text/csv');
  }

  private scrollToAudit(): void {
    const el = this.renderRoot.querySelector<HTMLElement>('#missing-cost-audit');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected override render() {
    if (this.loading) return html`<div class="card">Loading valuation…</div>`;
    if (!this.report) {
      return html`<div class="card val-danger">
        Valuation is restricted to admin accounts while online.
      </div>`;
    }
    const r = this.report;
    const snap = this.store.getSnapshot();
    const catById = new Map(snap.categories.map((c) => [c.id, c.name]));
    const unitTagById = new Map(snap.units.map((u) => [u.id, u.assetTag]));
    const totalUnits = r.byCategory.reduce((acc, c) => acc + c.serializedUnitCount, 0);
    const totalBulk = r.byCategory.reduce((acc, c) => acc + c.bulkQuantity, 0);
    const missingCount = r.missingCostItems.length;

    return html`
      <div class="val-head">
        <h1 class="val-title">Insurance &amp; Valuation</h1>
        <div class="no-print val-actions">
          <button type="button" class="btn btn-sm" @click=${this.exportCsv}>Export CSV</button>
          <button type="button" class="btn btn-sm" @click=${() => window.print()}>Print</button>
        </div>
      </div>

      <div class="kpis">
        <div class="card">
          <div class="sm-muted-sm">Total Purchase Cost*</div>
          <div class="kpi-val tabular">${formatCents(r.totalPurchaseCostCents, this.currency)}</div>
        </div>
        <div class="card">
          <div class="sm-muted-sm">Total Replacement Value</div>
          <div class="kpi-val tabular">
            ${formatCents(r.totalReplacementValueCents, this.currency)}
          </div>
        </div>
        <button
          type="button"
          class="card kpi-btn ${missingCount > 0 ? 'kpi-warn' : ''}"
          @click=${() => (missingCount > 0 ? this.scrollToAudit() : navigateTo('/catalog?missingCost=1'))}
        >
          <div class="sm-muted-sm">Missing Cost Audit ${missingCount > 0 ? '↓' : '✓'}</div>
          <div class="kpi-val tabular ${missingCount > 0 ? 'sm-warn-text' : 'sm-success-text'}">
            ${missingCount} ${missingCount === 1 ? 'item' : 'items'}
          </div>
        </button>
      </div>

      <p class="val-footnote">
        * Serialized units use recorded purchase cost when present; bulk &amp; consumable stock
        pools fall back to the model's default replacement value for both purchase and replacement
        totals.
      </p>

      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col" class="num-col">Units</th>
              <th scope="col" class="num-col">Bulk Qty</th>
              <th scope="col" class="num-col">Purchase Cost</th>
              <th scope="col" class="num-col">Replacement Value</th>
              <th scope="col" class="num-col">Missing Cost</th>
            </tr>
          </thead>
          <tbody>
            ${r.byCategory.map(
              (c) => html`
                <tr>
                  <td><strong>${c.categoryName}</strong></td>
                  <td class="tabular num-col">${c.serializedUnitCount}</td>
                  <td class="tabular num-col">${c.bulkQuantity}</td>
                  <td class="tabular num-col">
                    ${formatCents(c.purchaseCostCents, this.currency)}
                  </td>
                  <td class="tabular num-col">
                    ${formatCents(c.replacementValueCents, this.currency)}
                  </td>
                  <td class="tabular num-col ${c.missingCostItemCount > 0 ? 'missing-cell' : ''}">
                    ${c.missingCostItemCount}
                  </td>
                </tr>
              `,
            )}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              <td class="tabular num-col">${totalUnits}</td>
              <td class="tabular num-col">${totalBulk}</td>
              <td class="tabular num-col">
                ${formatCents(r.totalPurchaseCostCents, this.currency)}
              </td>
              <td class="tabular num-col">
                ${formatCents(r.totalReplacementValueCents, this.currency)}
              </td>
              <td class="tabular num-col">${missingCount}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <section id="missing-cost-audit" class="card sm-mt-lg">
        <div class="audit-head">
          <div>
            <h2 class="sm-card-title">Missing Cost Audit (${missingCount})</h2>
            <div class="sm-muted-xs">
              Items with neither a unit purchase cost nor a model default replacement cost.
            </div>
          </div>
          <button
            type="button"
            class="btn btn-sm no-print"
            @click=${() => navigateTo('/catalog?missingCost=1')}
          >
            View Unpriced Models in Catalog →
          </button>
        </div>
        ${
          missingCount === 0
            ? html`<div class="sm-success-text sm-text-sm">
                All active units and stocked models have valuation costs recorded.
              </div>`
            : r.missingCostItems.map((item) => {
                const targetUrl =
                  item.kind === 'unit'
                    ? `/u/${encodeURIComponent(unitTagById.get(item.id) ?? item.id)}`
                    : `/models/${encodeURIComponent(item.id)}`;
                return html`
                  <div class="audit-row">
                    <div class="sm-row sm-row-wrap">
                      <span class="badge">${item.kind === 'unit' ? 'Unit' : 'Model'}</span>
                      <button type="button" class="link-btn" @click=${() => navigateTo(targetUrl)}>
                        ${item.label}
                      </button>
                    </div>
                    <span class="sm-muted-xs">
                      ${catById.get(item.categoryId) ?? 'Uncategorized'}
                    </span>
                  </div>
                `;
              })
        }
      </section>
    `;
  }
}

if (!customElements.get('sm-valuation-view')) {
  customElements.define('sm-valuation-view', SmValuationView);
}
