// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Admin-only Insurance & Valuation dashboard (`<sm-valuation-view>`) with
 * right-aligned financial totals, CSV export, print cleanup, and an inline
 * Missing Cost Audit linking directly to every unpriced unit or model.
 */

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
  .kpi-btn:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }
  .kpi-warn {
    border-color: var(--sm-warning);
  }
  .num-col {
    text-align: right;
  }
  tfoot td {
    font-weight: 700;
    border-top: 2px solid var(--sm-border-strong);
    background: var(--sm-surface-raised);
  }
  .audit-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0;
    border-bottom: 1px solid var(--sm-border);
    font-size: 0.88rem;
  }
  .audit-row:last-child {
    border-bottom: none;
  }
  @media print {
    .no-print {
      display: none !important;
    }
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

  private scrollToAudit(): void {
    const el = this.renderRoot.querySelector<HTMLElement>('#missing-cost-audit');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected override render() {
    if (this.loading) return html`<div class="card">Loading valuation…</div>`;
    if (!this.report) {
      return html`<div class="card" style="color:var(--sm-danger)">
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
      <div
        style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;flex-wrap:wrap;gap:0.5rem"
      >
        <h1 style="margin:0;font-size:1.35rem">Insurance &amp; Valuation</h1>
        <div class="no-print" style="display:flex;gap:0.5rem">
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
          class="card kpi-btn ${missingCount > 0 ? 'kpi-warn' : ''}"
          @click=${() => (missingCount > 0 ? this.scrollToAudit() : navigateTo('/catalog?missingCost=1'))}
        >
          <div style="color:var(--sm-text-muted);font-size:0.84rem">
            Missing Cost Audit ${missingCount > 0 ? '↓' : '✓'}
          </div>
          <div
            class="kpi-val tabular"
            style=${missingCount > 0 ? 'color:var(--sm-warning)' : 'color:var(--sm-success)'}
          >
            ${missingCount} ${missingCount === 1 ? 'item' : 'items'}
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
                  <td
                    class="tabular num-col"
                    style=${c.missingCostItemCount > 0 ? 'color:var(--sm-warning);font-weight:600' : ''}
                  >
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

      <section id="missing-cost-audit" class="card" style="margin-top:1rem">
        <div
          style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.6rem"
        >
          <div>
            <h2 style="margin:0;font-size:1.05rem">Missing Cost Audit (${missingCount})</h2>
            <div style="font-size:0.82rem;color:var(--sm-text-muted)">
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
            ? html`<div style="color:var(--sm-success);font-size:0.88rem">
                All active units and stocked models have valuation costs recorded.
              </div>`
            : r.missingCostItems.map((item) => {
                const targetUrl =
                  item.kind === 'unit'
                    ? `/u/${encodeURIComponent(unitTagById.get(item.id) ?? item.id)}`
                    : `/models/${encodeURIComponent(item.id)}`;
                return html`
                  <div class="audit-row">
                    <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
                      <span class="badge">${item.kind === 'unit' ? 'Unit' : 'Model'}</span>
                      <button type="button" class="link-btn" @click=${() => navigateTo(targetUrl)}>
                        ${item.label}
                      </button>
                    </div>
                    <span style="font-size:0.82rem;color:var(--sm-text-muted)">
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
