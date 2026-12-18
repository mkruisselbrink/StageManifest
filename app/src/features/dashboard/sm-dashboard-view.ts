// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Snipe-IT-inspired Dashboard landing view (`<sm-dashboard-view>`) featuring
 * clickable KPI summary cards, a sortable Categories Overview table, upcoming
 * events, recent activity, and quick taxonomy metadata counts.
 */

import { formatCents, type ActivityLog } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import {
  eventStatusBadgeClass,
  formatEventStatus,
  formatSchemaLabel,
} from '../../lib/format/status.js';
import { formatDateTime, formatShortDate } from '../../lib/format/datetime.js';
import { SortController } from '../../lib/sort-controller.js';
import { navigateTo } from '../../routing/router.js';
import { dashboardViewStyles } from './sm-dashboard-view.css.js';

type CatSortKey = 'name' | 'models' | 'units' | 'bulk' | 'value';

/** Default landing Dashboard view (`<sm-dashboard-view>`). */
export class SmDashboardView extends LitElement {
  public static override styles = [baseControlStyles, dashboardViewStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    recentActivity: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  private recentActivity: readonly ActivityLog[] = [];
  private readonly sort = new SortController<CatSortKey>(this, 'units', 'desc', {
    defaultDirForKey: (k) => (k === 'name' ? 'asc' : 'desc'),
  });
  private wasOffline = false;

  public override connectedCallback(): void {
    super.connectedCallback();
    this.wasOffline = Boolean(this.state?.offlineMode);
    if (!this.wasOffline) {
      void this.loadActivity();
    }
  }

  protected override updated(): void {
    const nowOffline = Boolean(this.state?.offlineMode);
    const reconnected = this.wasOffline && !nowOffline;
    this.wasOffline = nowOffline;
    if (reconnected) {
      void this.loadActivity();
    }
  }

  private async loadActivity(): Promise<void> {
    try {
      const res = await this.store.units.listActivity('limit=8');
      this.recentActivity = res.activity;
    } catch {
      this.recentActivity = [];
    }
  }

  protected override render() {
    const s = this.state;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const showCosts = isAdmin;
    const totalBulkQty = s.bulkStock.reduce((acc, b) => acc + b.quantity, 0);
    const openIssues = s.issues.filter((i) => i.status === 'open').length;
    const activeEvents = s.events
      .filter((e) => e.status !== 'returned' && e.status !== 'cancelled')
      .sort((a, b) => a.startAt.localeCompare(b.startAt));

    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const catStats = s.categories.map((cat) => {
      const activeModels = s.models.filter((m) => m.categoryId === cat.id);
      const allCatModelIds = new Set(
        s.allModels.filter((m) => m.categoryId === cat.id).map((m) => m.id),
      );
      const units = s.units.filter((u) => allCatModelIds.has(u.modelId) && u.status !== 'retired');
      const bulkQty = s.bulkStock
        .filter((b) => allCatModelIds.has(b.modelId))
        .reduce((acc, b) => acc + b.quantity, 0);
      let valueCents = 0;
      if (showCosts) {
        for (const u of units) {
          const m = modelById.get(u.modelId);
          valueCents += u.purchaseCostCents ?? m?.defaultReplacementCostCents ?? 0;
        }
        for (const b of s.bulkStock) {
          if (!allCatModelIds.has(b.modelId)) continue;
          const m = modelById.get(b.modelId);
          valueCents += b.quantity * (m?.defaultReplacementCostCents ?? 0);
        }
      }
      return {
        cat,
        modelCount: activeModels.length,
        unitCount: units.length,
        bulkQty,
        valueCents,
      };
    });

    catStats.sort((a, b) => {
      const mult = this.sort.factor();
      switch (this.sort.key) {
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

    const arrow = (k: CatSortKey) => this.sort.arrow(k);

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
                  <th scope="col" aria-sort=${this.sort.ariaSort('name')}>
                    <button type="button" class="sort-btn" @click=${() => this.sort.toggle('name')}>
                      Category${arrow('name')}
                    </button>
                  </th>
                  <th scope="col">Schema</th>
                  <th
                    scope="col"
                    style="text-align:right"
                    aria-sort=${this.sort.ariaSort('models')}
                  >
                    <button
                      type="button"
                      class="sort-btn"
                      @click=${() => this.sort.toggle('models')}
                    >
                      Models${arrow('models')}
                    </button>
                  </th>
                  <th scope="col" style="text-align:right" aria-sort=${this.sort.ariaSort('units')}>
                    <button
                      type="button"
                      class="sort-btn"
                      @click=${() => this.sort.toggle('units')}
                    >
                      Units${arrow('units')}
                    </button>
                  </th>
                  <th scope="col" style="text-align:right" aria-sort=${this.sort.ariaSort('bulk')}>
                    <button type="button" class="sort-btn" @click=${() => this.sort.toggle('bulk')}>
                      Bulk${arrow('bulk')}
                    </button>
                  </th>
                  ${
                    showCosts
                      ? html`<th
                          scope="col"
                          style="text-align:right"
                          aria-sort=${this.sort.ariaSort('value')}
                        >
                          <button
                            type="button"
                            class="sort-btn"
                            @click=${() => this.sort.toggle('value')}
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
