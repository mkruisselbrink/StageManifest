// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Public unauthenticated read-only Share View (`/share/:token`, `<sm-share-view>`).
 * Displays filtered Catalog/Assets tables or Event/Single-Act Advancing packets
 * with zero sidebar/admin chrome and clean `410 Gone` / `404` handling.
 */

import { formatCents, formatWeight, type ShareLinkScope } from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { formatTrackingMode, formatUnitStatus } from '../formatters.js';
import {
  renderSharedEventAdvancing,
  type SharedEventAdvancingPayload,
} from './sm-share-event-section.js';
import { shareViewStyles } from './sm-share-view.css.js';

interface PublicShareResponse {
  readonly meta: {
    readonly label: string;
    readonly targetKind: 'filtered_catalog' | 'filtered_assets' | 'event_advancing';
    readonly expiresAt: string | null;
    readonly companyName: string | null;
    readonly currency: string;
    readonly scope: ShareLinkScope;
  };
  readonly inventory?: {
    readonly detailLevel: 'models' | 'units';
    readonly models: readonly {
      readonly id: string;
      readonly name: string;
      readonly modelNumber: string | null;
      readonly categoryName: string;
      readonly manufacturerName: string | null;
      readonly trackingMode: string;
      readonly weightGrams: number | null;
      readonly quantity: number;
      readonly defaultReplacementCostCents: number | null;
      readonly notes: string;
    }[];
    readonly units: readonly {
      readonly id: string;
      readonly assetTag: string;
      readonly name: string | null;
      readonly modelName: string;
      readonly categoryName: string;
      readonly status: string;
      readonly locationName: string;
      readonly serial: string | null;
      readonly purchaseCostCents: number | null;
      readonly notes: string;
    }[];
  };
  readonly eventAdvancing?: SharedEventAdvancingPayload;
}

/** Standalone public read-only view for `/share/:token`. */
export class SmShareView extends LitElement {
  public static override styles = [baseControlStyles, shareViewStyles];

  public static override properties = {
    token: { type: String },
    loading: { state: true },
    errorCode: { state: true },
    errorMessage: { state: true },
    payload: { state: true },
    searchQuery: { state: true },
    selectedActId: { state: true },
    activeTab: { state: true },
    plotMode: { state: true },
  };

  public token = '';
  private loading = true;
  private errorCode = 0;
  private errorMessage = '';
  private payload: PublicShareResponse | null = null;
  private searchQuery = '';
  private selectedActId = '';
  private activeTab: 'stage-plot' | 'power' | 'patch' | 'pack' = 'stage-plot';
  private plotMode: 'combined' | 'stage_setup' | 'power_backbone' = 'combined';

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('token') && this.token) {
      void this.load();
    }
  }

  private async load(): Promise<void> {
    this.loading = true;
    this.errorCode = 0;
    this.errorMessage = '';
    this.payload = null;
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(this.token)}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as PublicShareResponse & {
        error?: { message?: string };
      };
      if (!res.ok) {
        this.errorCode = res.status;
        this.errorMessage = json.error?.message ?? 'Shared link unavailable.';
        return;
      }
      this.payload = json;
      if (json.eventAdvancing) {
        const firstAct = json.eventAdvancing.acts[0];
        this.selectedActId = firstAct?.act.id ?? '';
        const sc = json.meta.scope;
        if ((sc.includeStagePlot ?? true) && firstAct?.stagePlot) this.activeTab = 'stage-plot';
        else if ((sc.includePowerSchedule ?? true) && firstAct?.powerSchedule) {
          this.activeTab = 'power';
        } else if ((sc.includePatchList ?? true) && firstAct?.patch) this.activeTab = 'patch';
        else if (sc.includePackList && json.eventAdvancing.packList) this.activeTab = 'pack';
        else if (sc.includeStagePlot ?? true) this.activeTab = 'stage-plot';
        else if (sc.includePowerSchedule ?? true) this.activeTab = 'power';
        else if (sc.includePatchList ?? true) this.activeTab = 'patch';
        else this.activeTab = 'pack';
      }
    } catch {
      this.errorCode = 500;
      this.errorMessage = 'Could not load shared link.';
    } finally {
      this.loading = false;
    }
  }

  private renderInventory(p: PublicShareResponse) {
    const inv = p.inventory!;
    const sc = p.meta.scope;
    const q = this.searchQuery.trim().toLowerCase();

    if (inv.detailLevel === 'units') {
      const rows = inv.units.filter(
        (u) =>
          !q ||
          `${u.assetTag} ${u.name ?? ''} ${u.modelName} ${u.locationName}`
            .toLowerCase()
            .includes(q),
      );
      return html`
        <div
          class="no-print"
          style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap"
        >
          <input
            type="search"
            class="input"
            style="max-width:300px"
            placeholder="Filter shared units…"
            .value=${this.searchQuery}
            @input=${(e: Event) => (this.searchQuery = (e.target as HTMLInputElement).value)}
          />
          <span style="font-size:0.84rem;color:var(--sm-text-muted)">
            ${rows.length} of ${inv.units.length} units
          </span>
        </div>
        <div class="card" style="padding:0;overflow:hidden">
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tag</th>
                  <th>Model</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Location</th>
                  ${sc.includeSerials ? html`<th>Serial</th>` : ''}
                  ${sc.includeCosts ? html`<th style="text-align:right">Cost</th>` : ''}
                  ${sc.includeNotes ? html`<th>Notes</th>` : ''}
                </tr>
              </thead>
              <tbody>
                ${
                  rows.length === 0
                    ? html`<tr>
                        <td colspan="8" style="text-align:center;color:var(--sm-text-muted)">
                          No matching units in this shared view.
                        </td>
                      </tr>`
                    : rows.map(
                        (u) => html`
                          <tr>
                            <td class="tabular">
                              <strong>${u.assetTag}</strong>${u.name ? ` · ${u.name}` : ''}
                            </td>
                            <td>${u.modelName}</td>
                            <td>${u.categoryName}</td>
                            <td>
                              <span class="badge">
                                ${formatUnitStatus(u.status as 'available')}
                              </span>
                            </td>
                            <td>${u.locationName}</td>
                            ${
                              sc.includeSerials
                                ? html`<td class="mono">${u.serial || '—'}</td>`
                                : ''
                            }
                            ${
                              sc.includeCosts
                                ? html`<td class="tabular" style="text-align:right">
                                    ${
                                      u.purchaseCostCents !== null
                                        ? formatCents(u.purchaseCostCents, p.meta.currency)
                                        : '—'
                                    }
                                  </td>`
                                : ''
                            }
                            ${sc.includeNotes ? html`<td>${u.notes || '—'}</td>` : ''}
                          </tr>
                        `,
                      )
                }
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    const rows = inv.models.filter(
      (m) =>
        !q ||
        `${m.name} ${m.modelNumber ?? ''} ${m.manufacturerName ?? ''} ${m.categoryName}`
          .toLowerCase()
          .includes(q),
    );
    return html`
      <div
        class="no-print"
        style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap"
      >
        <input
          type="search"
          class="input"
          style="max-width:300px"
          placeholder="Filter shared catalog…"
          .value=${this.searchQuery}
          @input=${(e: Event) => (this.searchQuery = (e.target as HTMLInputElement).value)}
        />
        <span style="font-size:0.84rem;color:var(--sm-text-muted)">
          ${rows.length} of ${inv.models.length} models
        </span>
      </div>
      <div class="card" style="padding:0;overflow:hidden">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Model</th>
                <th>Category</th>
                <th style="text-align:right">Stock</th>
                <th style="text-align:right">Weight</th>
                ${sc.includeCosts ? html`<th style="text-align:right">Replacement</th>` : ''}
                ${sc.includeNotes ? html`<th>Notes</th>` : ''}
              </tr>
            </thead>
            <tbody>
              ${
                rows.length === 0
                  ? html`<tr>
                      <td colspan="6" style="text-align:center;color:var(--sm-text-muted)">
                        No matching catalog models in this shared view.
                      </td>
                    </tr>`
                  : rows.map(
                      (m) => html`
                        <tr>
                          <td>
                            <strong>${m.name}</strong>
                            <div style="font-size:0.8rem;color:var(--sm-text-muted)">
                              ${
                                [m.manufacturerName, m.modelNumber].filter(Boolean).join(' · ') ||
                                formatTrackingMode(m.trackingMode as 'serialized')
                              }
                            </div>
                          </td>
                          <td>${m.categoryName}</td>
                          <td class="tabular" style="text-align:right">
                            ${
                              m.trackingMode === 'serialized'
                                ? `${m.quantity} units`
                                : `${m.quantity} qty`
                            }
                          </td>
                          <td class="tabular" style="text-align:right">
                            ${
                              m.weightGrams !== null ? formatWeight(m.weightGrams, 'imperial') : '—'
                            }
                          </td>
                          ${
                            sc.includeCosts
                              ? html`<td class="tabular" style="text-align:right">
                                  ${
                                    m.defaultReplacementCostCents !== null
                                      ? formatCents(m.defaultReplacementCostCents, p.meta.currency)
                                      : '—'
                                  }
                                </td>`
                              : ''
                          }
                          ${sc.includeNotes ? html`<td>${m.notes || '—'}</td>` : ''}
                        </tr>
                      `,
                    )
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  protected override render() {
    if (this.loading) {
      return html`<div class="page"><div class="card">Loading shared view…</div></div>`;
    }
    if (this.errorMessage || !this.payload) {
      const isTransient = this.errorCode >= 500 || this.errorCode === 0;
      return html`
        <div class="page">
          <div
            class="card"
            style="max-width:520px;margin:3rem auto;text-align:center;display:grid;gap:0.65rem"
          >
            <h1 style="margin:0;font-size:1.3rem">
              ${
                this.errorCode === 410
                  ? 'Shared Link Unavailable'
                  : isTransient
                    ? 'Unable to Load Shared Link'
                    : 'Shared Link Not Found'
              }
            </h1>
            <p style="margin:0;color:var(--sm-text-muted)">${this.errorMessage}</p>
            ${
              isTransient
                ? html`<div>
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      @click=${() => void this.load()}
                    >
                      Retry
                    </button>
                  </div>`
                : ''
            }
          </div>
        </div>
      `;
    }

    const p = this.payload;
    return html`
      <div class="page">
        <header class="header">
          <div>
            <div
              style="font-size:0.82rem;font-weight:700;color:var(--sm-accent);text-transform:uppercase;letter-spacing:0.04em"
            >
              ${p.meta.companyName || 'StageManifest'}
            </div>
            <h1 style="margin:0.15rem 0 0;font-size:1.4rem">${p.meta.label}</h1>
          </div>
          <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap">
            <span class="badge badge-info">Read-Only Shared Link</span>
            ${
              p.meta.expiresAt
                ? html`<span class="badge">
                    Expires ${new Date(p.meta.expiresAt).toLocaleDateString()}
                  </span>`
                : ''
            }
            <button type="button" class="btn btn-sm no-print" @click=${() => window.print()}>
              Print
            </button>
          </div>
        </header>

        ${
          p.inventory
            ? this.renderInventory(p)
            : p.eventAdvancing
              ? renderSharedEventAdvancing({
                  data: p.eventAdvancing,
                  scope: p.meta.scope,
                  selectedActId: this.selectedActId,
                  activeTab: this.activeTab,
                  plotMode: this.plotMode,
                  onSelectAct: (id) => (this.selectedActId = id),
                  onSelectTab: (tab) => (this.activeTab = tab),
                  onPlotMode: (mode) => (this.plotMode = mode),
                })
              : ''
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-share-view')) {
  customElements.define('sm-share-view', SmShareView);
}
