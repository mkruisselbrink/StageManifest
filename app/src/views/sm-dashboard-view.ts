// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Snipe-IT-inspired Dashboard landing view (`<sm-dashboard-view>`) featuring
 * clickable KPI summary cards, a sortable Categories Overview table, upcoming
 * events, recent activity, and quick taxonomy metadata counts.
 */

import { formatCents, type ActivityLog } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import {
  ariaSortValue,
  eventStatusBadgeClass,
  formatDateTime,
  formatEventStatus,
  formatSchemaLabel,
  formatShortDate,
} from '../formatters.js';
import { navigateTo } from '../router.js';

const dashCss = css`
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 0.75rem;
    margin-bottom: 1.1rem;
  }
  .kpi-card {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    cursor: pointer;
    text-align: left;
    transition: border-color 120ms ease;
  }
  .kpi-card:hover {
    border-color: var(--sm-accent);
  }
  .kpi-card:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }
  .kpi-label {
    font-size: 0.78rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--sm-text-muted);
  }
  .kpi-num {
    font-size: 1.65rem;
    font-weight: 700;
    line-height: 1.1;
  }
  .main-grid {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
    gap: 1rem;
    align-items: start;
  }
  @media (max-width: 980px) {
    .main-grid {
      grid-template-columns: 1fr;
    }
  }
  .side-stack {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .mini-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0;
    border-bottom: 1px solid var(--sm-border);
    font-size: 0.88rem;
  }
  .mini-row:last-child {
    border-bottom: none;
  }
  th.sortable {
    cursor: pointer;
    user-select: none;
  }
  th.sortable:hover {
    color: var(--sm-text);
  }
`;

type CatSortKey = 'name' | 'models' | 'units' | 'bulk' | 'value';

/** Default landing Dashboard view (`<sm-dashboard-view>`). */
export class SmDashboardView extends LitElement {
  public static override styles = [baseControlStyles, dashCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    recentActivity: { state: true },
    sortKey: { state: true },
    sortDir: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  private recentActivity: readonly ActivityLog[] = [];
  private sortKey: CatSortKey = 'units';
  private sortDir: 'asc' | 'desc' = 'desc';

  public override connectedCallback(): void {
    super.connectedCallback();
    if (!this.state?.offlineMode) {
      void this.loadActivity();
    }
  }

  private async loadActivity(): Promise<void> {
    try {
      const res = await this.store.client.listActivity('limit=8');
      this.recentActivity = res.activity;
    } catch {
      this.recentActivity = [];
    }
  }

  private toggleSort(key: CatSortKey): void {
    if (this.sortKey === key) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortKey = key;
      this.sortDir = key === 'name' ? 'asc' : 'desc';
    }
  }

  protected override render() {
    const s = this.state;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const showCosts = isAdmin;
    const totalBulkQty = s.bulkStock.reduce((acc, b) => acc + b.quantity, 0);
    const openIssues = s.issues.filter((i) => i.status === 'open').length;
    const activeEvents = s.events.filter(
      (e) => e.status !== 'returned' && e.status !== 'cancelled',
    );

    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const catStats = s.categories.map((cat) => {
      const models = s.models.filter((m) => m.categoryId === cat.id);
      const modelIds = new Set(models.map((m) => m.id));
      const units = s.units.filter((u) => modelIds.has(u.modelId) && u.status !== 'retired');
      const bulkQty = s.bulkStock
        .filter((b) => modelIds.has(b.modelId))
        .reduce((acc, b) => acc + b.quantity, 0);
      let valueCents = 0;
      if (showCosts) {
        for (const u of units) {
          const m = modelById.get(u.modelId);
          valueCents += u.purchaseCostCents ?? m?.defaultReplacementCostCents ?? 0;
        }
        for (const b of s.bulkStock) {
          if (!modelIds.has(b.modelId)) continue;
          const m = modelById.get(b.modelId);
          valueCents += b.quantity * (m?.defaultReplacementCostCents ?? 0);
        }
      }
      return {
        cat,
        modelCount: models.length,
        unitCount: units.length,
        bulkQty,
        valueCents,
      };
    });

    catStats.sort((a, b) => {
      const mult = this.sortDir === 'asc' ? 1 : -1;
      switch (this.sortKey) {
        case 'name':
          return a.cat.name.localeCompare(b.cat.name) * mult;
        case 'models':
          return (a.modelCount - b.modelCount) * mult;
        case 'units':
          return (a.unitCount - b.unitCount) * mult;
        case 'bulk':
          return (a.bulkQty - b.bulkQty) * mult;
        case 'value':
          return (a.valueCents - b.valueCents) * mult;
      }
    });

    const arrow = (k: CatSortKey) =>
      this.sortKey === k ? (this.sortDir === 'asc' ? ' ▲' : ' ▼') : '';

    return html`
      <div style="margin-bottom:1rem">
        <h1 style="margin:0;font-size:1.35rem">Inventory Dashboard</h1>
        <span style="color:var(--sm-text-muted);font-size:0.86rem">
          Overview across categories, assets, bulk stock, and upcoming events
        </span>
      </div>

      <section class="kpi-grid" aria-label="Inventory metrics">
        <button type="button" class="card kpi-card" @click=${() => navigateTo('/assets')}>
          <span class="kpi-label">Assets (Units)</span>
          <span class="kpi-num tabular">${s.units.length}</span>
        </button>
        <button type="button" class="card kpi-card" @click=${() => navigateTo('/catalog')}>
          <span class="kpi-label">Models</span>
          <span class="kpi-num tabular">${s.models.length}</span>
        </button>
        <button
          type="button"
          class="card kpi-card"
          @click=${() => navigateTo(isAdmin ? '/taxonomy?tab=categories' : '/catalog')}
        >
          <span class="kpi-label">Categories</span>
          <span class="kpi-num tabular">${s.categories.length}</span>
        </button>
        <button type="button" class="card kpi-card" @click=${() => navigateTo('/bulk')}>
          <span class="kpi-label">Bulk &amp; Consumables</span>
          <span class="kpi-num tabular">${totalBulkQty}</span>
        </button>
        <button type="button" class="card kpi-card" @click=${() => navigateTo('/events')}>
          <span class="kpi-label">Active Events</span>
          <span class="kpi-num tabular">${activeEvents.length}</span>
        </button>
        <button type="button" class="card kpi-card" @click=${() => navigateTo('/issues')}>
          <span class="kpi-label">Open Issues</span>
          <span class="kpi-num tabular" style=${openIssues > 0 ? 'color:var(--sm-warning)' : ''}>
            ${openIssues}
          </span>
        </button>
      </section>

      <div class="main-grid">
        <section class="card" style="padding:0;overflow:hidden">
          <div
            style="display:flex;justify-content:space-between;align-items:center;padding:0.85rem 1rem;border-bottom:1px solid var(--sm-border)"
          >
            <h2 style="margin:0;font-size:1.05rem">Categories Overview</h2>
            ${
              isAdmin
                ? html`<button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => navigateTo('/taxonomy?tab=categories')}
                  >
                    Manage Categories
                  </button>`
                : ''
            }
          </div>
          <div class="table-wrap" style="border:none;border-radius:0" tabindex="0">
            <table>
              <thead>
                <tr>
                  <th scope="col" aria-sort=${ariaSortValue(this.sortKey, 'name', this.sortDir)}>
                    <button type="button" class="sort-btn" @click=${() => this.toggleSort('name')}>
                      Category${arrow('name')}
                    </button>
                  </th>
                  <th scope="col">Schema</th>
                  <th
                    scope="col"
                    style="text-align:right"
                    aria-sort=${ariaSortValue(this.sortKey, 'models', this.sortDir)}
                  >
                    <button
                      type="button"
                      class="sort-btn"
                      @click=${() => this.toggleSort('models')}
                    >
                      Models${arrow('models')}
                    </button>
                  </th>
                  <th
                    scope="col"
                    style="text-align:right"
                    aria-sort=${ariaSortValue(this.sortKey, 'units', this.sortDir)}
                  >
                    <button type="button" class="sort-btn" @click=${() => this.toggleSort('units')}>
                      Units${arrow('units')}
                    </button>
                  </th>
                  <th
                    scope="col"
                    style="text-align:right"
                    aria-sort=${ariaSortValue(this.sortKey, 'bulk', this.sortDir)}
                  >
                    <button type="button" class="sort-btn" @click=${() => this.toggleSort('bulk')}>
                      Bulk${arrow('bulk')}
                    </button>
                  </th>
                  ${
                    showCosts
                      ? html`<th
                          scope="col"
                          style="text-align:right"
                          aria-sort=${ariaSortValue(this.sortKey, 'value', this.sortDir)}
                        >
                          <button
                            type="button"
                            class="sort-btn"
                            @click=${() => this.toggleSort('value')}
                          >
                            Est. Value${arrow('value')}
                          </button>
                        </th>`
                      : ''
                  }
                </tr>
              </thead>
              <tbody>
                ${catStats.map(
                  (row) => html`
                    <tr>
                      <td>
                        <button
                          type="button"
                          class="link-btn"
                          @click=${() =>
                            navigateTo(`/catalog?category=${encodeURIComponent(row.cat.id)}`)}
                        >
                          ${row.cat.name}
                        </button>
                      </td>
                      <td>
                        ${
                          row.cat.specSchemaKey
                            ? html`<span class="badge">
                                ${formatSchemaLabel(row.cat.specSchemaKey)}
                              </span>`
                            : html`<span style="color:var(--sm-text-muted)">—</span>`
                        }
                      </td>
                      <td class="tabular" style="text-align:right">
                        <button
                          type="button"
                          class="link-btn"
                          @click=${() =>
                            navigateTo(`/catalog?category=${encodeURIComponent(row.cat.id)}`)}
                        >
                          ${row.modelCount}
                        </button>
                      </td>
                      <td class="tabular" style="text-align:right">
                        <button
                          type="button"
                          class="link-btn"
                          @click=${() =>
                            navigateTo(`/assets?category=${encodeURIComponent(row.cat.id)}`)}
                        >
                          ${row.unitCount}
                        </button>
                      </td>
                      <td class="tabular" style="text-align:right">${row.bulkQty || '—'}</td>
                      ${
                        showCosts
                          ? html`<td class="tabular" style="text-align:right">
                              ${
                                row.valueCents > 0
                                  ? formatCents(row.valueCents, s.instanceCurrency)
                                  : '—'
                              }
                            </td>`
                          : ''
                      }
                    </tr>
                  `,
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div class="side-stack">
          <section class="card">
            <div
              style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem"
            >
              <h2 style="margin:0;font-size:1rem">Metadata &amp; Directory</h2>
              ${
                isAdmin
                  ? html`<button
                      type="button"
                      class="link-btn"
                      style="font-size:0.84rem"
                      @click=${() => navigateTo('/taxonomy')}
                    >
                      Manage →
                    </button>`
                  : ''
              }
            </div>
            <div class="mini-row">
              ${
                isAdmin
                  ? html`<button
                      type="button"
                      class="link-btn"
                      @click=${() => navigateTo('/taxonomy?tab=manufacturers')}
                    >
                      Manufacturers
                    </button>`
                  : html`<span>Manufacturers</span>`
              }
              <strong class="tabular">${s.manufacturers.length}</strong>
            </div>
            <div class="mini-row">
              ${
                isAdmin
                  ? html`<button
                      type="button"
                      class="link-btn"
                      @click=${() => navigateTo('/taxonomy?tab=suppliers')}
                    >
                      Suppliers
                    </button>`
                  : html`<span>Suppliers</span>`
              }
              <strong class="tabular">${s.suppliers.length}</strong>
            </div>
            <div class="mini-row">
              ${
                isAdmin
                  ? html`<button
                      type="button"
                      class="link-btn"
                      @click=${() => navigateTo('/taxonomy?tab=locations')}
                    >
                      Locations
                    </button>`
                  : html`<span>Locations</span>`
              }
              <strong class="tabular">${s.locations.length}</strong>
            </div>
            <div class="mini-row">
              <button type="button" class="link-btn" @click=${() => navigateTo('/kits')}>
                Reusable Kits
              </button>
              <strong class="tabular">${s.kits.length}</strong>
            </div>
          </section>

          <section class="card">
            <div
              style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem"
            >
              <h2 style="margin:0;font-size:1rem">Upcoming Events</h2>
              <button
                type="button"
                class="link-btn"
                style="font-size:0.84rem"
                @click=${() => navigateTo('/events')}
              >
                All →
              </button>
            </div>
            ${
              activeEvents.length === 0
                ? html`<div style="color:var(--sm-text-muted);font-size:0.86rem">
                    No upcoming events.
                  </div>`
                : activeEvents.slice(0, 5).map(
                    (ev) => html`
                      <div class="mini-row">
                        <div style="min-width:0">
                          <button
                            type="button"
                            class="link-btn"
                            @click=${() => navigateTo(`/events/${encodeURIComponent(ev.id)}`)}
                          >
                            ${ev.name}
                          </button>
                          <div class="tabular" style="font-size:0.76rem;color:var(--sm-text-muted)">
                            ${formatShortDate(ev.startAt, s.instanceTimezone)}${ev.venue ? ` · ${ev.venue}` : ''}
                          </div>
                        </div>
                        <span class="badge ${eventStatusBadgeClass(ev.status)}"
                          >${formatEventStatus(ev.status)}</span
                        >
                      </div>
                    `,
                  )
            }
          </section>

          <section class="card">
            <h2 style="margin:0 0 0.5rem;font-size:1rem">Recent Activity</h2>
            ${
              this.recentActivity.length === 0
                ? html`<div style="color:var(--sm-text-muted);font-size:0.86rem">
                    No recent activity recorded.
                  </div>`
                : this.recentActivity.map(
                    (a) => html`
                      <div
                        class="mini-row"
                        style="flex-direction:column;align-items:start;gap:0.15rem"
                      >
                        <span>
                          ${a.summary.replace(
                            /\b(planned|packing|packed|on_site|returned|cancelled)\s*->\s*(planned|packing|packed|on_site|returned|cancelled)\b/g,
                            (_m, from: string, to: string) =>
                              `${formatEventStatus(from)}\u00A0→\u00A0${formatEventStatus(to)}`,
                          )}
                        </span>
                        <span style="font-size:0.75rem;color:var(--sm-text-muted)" class="tabular">
                          ${formatDateTime(a.createdAt, s.instanceTimezone)}
                        </span>
                      </div>
                    `,
                  )
            }
          </section>
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-dashboard-view')) {
  customElements.define('sm-dashboard-view', SmDashboardView);
}
