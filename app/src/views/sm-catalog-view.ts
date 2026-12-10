// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Catalog & Faceted Spec Browser view (`<sm-catalog-view>`) with tag scanner
 * jump, bulk stock overview, and model/unit detail inspection including
 * `.wss-speaker.json` acoustic plots.
 */

import {
  formatCents,
  formatWeight,
  type AcousticProfileSummary,
  type AssetUnit,
  type ItemModel,
  type ParsedScannedCode,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, ModelDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import './sm-catalog-modals.js';

const catalogCss = css`
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 1rem;
  }
  .filters {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 0.6rem;
    margin-bottom: 1rem;
  }
  .unit-list {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    margin-top: 0.75rem;
  }
  .unit-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    padding: 0.5rem 0.75rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-raised);
  }
`;

/** Main equipment catalog browser (`<sm-catalog-view>`). */
export class SmCatalogView extends LitElement {
  public static override styles = [baseControlStyles, catalogCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    searchQuery: { state: true },
    categoryFilter: { state: true },
    manufacturerFilter: { state: true },
    trackingFilter: { state: true },
    showAddModel: { state: true },
    showAddUnit: { state: true },
    selectedModelDetail: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;

  private searchQuery = '';
  private categoryFilter = '';
  private manufacturerFilter = '';
  private trackingFilter = '';
  private showAddModel = false;
  private showAddUnit = false;
  private selectedModelDetail: ModelDetailResponse | null = null;

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async openModelDetail(model: ItemModel): Promise<void> {
    if (this.state.offlineMode) {
      const units = this.state.units.filter((u) => u.modelId === model.id);
      this.selectedModelDetail = { model, units, attachments: [] };
      return;
    }
    try {
      this.selectedModelDetail = await this.store.client.getModel(model.id);
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to load model', 'error');
    }
  }

  private handleScan(e: CustomEvent<ParsedScannedCode>): void {
    const parsed = e.detail;
    if (parsed.kind !== 'asset_tag') {
      this.emitToast(
        parsed.kind === 'snipeit_hardware_id'
          ? `Legacy Snipe-IT QR #${parsed.snipeitId}`
          : 'Unrecognized barcode',
        'error',
      );
      return;
    }
    const unit = this.state.units.find(
      (u) => u.assetTag.toLowerCase() === parsed.assetTag.toLowerCase(),
    );
    if (!unit) {
      this.emitToast(`No unit found with asset tag "${parsed.assetTag}"`, 'error');
      return;
    }
    const model = this.state.models.find((m) => m.id === unit.modelId);
    if (model) {
      void this.openModelDetail(model);
      this.emitToast(`Found ${unit.assetTag} (${model.name})`, 'success');
    }
  }

  private async handleApplyAcoustics(
    model: ItemModel,
    summary: AcousticProfileSummary,
  ): Promise<void> {
    try {
      await this.store.client.updateModel(model.id, {
        specs: {
          ...model.specs,
          maxSplDb: summary.maxContinuousSpl1mDb,
          coverageH: summary.nominalDispersionDeg.horizontal,
          coverageV: summary.nominalDispersionDeg.vertical,
          frequencyRangeHz: `${summary.passbandHz.low3dB}-${summary.passbandHz.high3dB}`,
        },
      });
      await this.store.refreshAll();
      this.selectedModelDetail = await this.store.client.getModel(model.id);
      this.emitToast('Applied acoustic specs to model', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to apply specs', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const catById = new Map(s.categories.map((c) => [c.id, c]));
    const mfrById = new Map(s.manufacturers.map((m) => [m.id, m]));
    const unitsByModel = new Map<string, AssetUnit[]>();
    for (const u of s.units) {
      const list = unitsByModel.get(u.modelId) ?? [];
      list.push(u);
      unitsByModel.set(u.modelId, list);
    }
    const bulkByModel = new Map<string, number>();
    for (const b of s.bulkStock) {
      bulkByModel.set(b.modelId, (bulkByModel.get(b.modelId) ?? 0) + b.quantity);
    }

    const q = this.searchQuery.trim().toLowerCase();
    const filtered = s.models.filter((m) => {
      if (this.categoryFilter && m.categoryId !== this.categoryFilter) return false;
      if (this.manufacturerFilter && m.manufacturerId !== this.manufacturerFilter) return false;
      if (this.trackingFilter && m.trackingMode !== this.trackingFilter) return false;
      if (q) {
        const hit =
          m.name.toLowerCase().includes(q) ||
          (m.modelNumber?.toLowerCase().includes(q) ?? false) ||
          (unitsByModel.get(m.id)?.some((u) => u.assetTag.toLowerCase().includes(q)) ?? false);
        if (!hit) return false;
      }
      return true;
    });

    const showCosts = s.user?.role === 'admin' && !s.offlineMode;
    const detail = this.selectedModelDetail;
    const acousticAtt = detail?.attachments.find(
      (a) => a.kind === 'wss_speaker' && a.metadata?.acousticSummary,
    );
    const acousticSummary =
      (acousticAtt?.metadata?.acousticSummary as AcousticProfileSummary | undefined) ?? null;

    return html`
      <div class="toolbar">
        <div>
          <h1 style="margin:0;font-size:1.35rem">Equipment Catalog</h1>
          <span style="color:var(--sm-text-muted);font-size:0.86rem" class="tabular">
            ${filtered.length} models · ${s.units.length} serialized units
          </span>
        </div>
        ${
          this.isAdmin
            ? html`
                <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
                  <button
                    type="button"
                    class="btn btn-primary"
                    @click=${() => (this.showAddModel = true)}
                  >
                    + Add Model
                  </button>
                  <button type="button" class="btn" @click=${() => (this.showAddUnit = true)}>
                    + Add Unit
                  </button>
                </div>
              `
            : ''
        }
      </div>

      <div style="margin-bottom:0.85rem">
        <sm-tag-scanner-input @sm-scan=${this.handleScan}></sm-tag-scanner-input>
      </div>

      <div class="filters">
        <input
          class="input"
          type="search"
          aria-label="Search models or asset tags"
          placeholder="Search model, part #, or tag…"
          .value=${this.searchQuery}
          @input=${(e: Event) => {
            this.searchQuery = (e.target as HTMLInputElement).value;
          }}
        />
        <select
          class="select"
          aria-label="Filter by category"
          .value=${this.categoryFilter}
          @change=${(e: Event) => {
            this.categoryFilter = (e.target as HTMLSelectElement).value;
          }}
        >
          <option value="">All categories</option>
          ${s.categories.map((c) => html`<option value=${c.id}>${c.name}</option>`)}
        </select>
        <select
          class="select"
          aria-label="Filter by manufacturer"
          .value=${this.manufacturerFilter}
          @change=${(e: Event) => {
            this.manufacturerFilter = (e.target as HTMLSelectElement).value;
          }}
        >
          <option value="">All manufacturers</option>
          ${s.manufacturers.map((m) => html`<option value=${m.id}>${m.name}</option>`)}
        </select>
        <select
          class="select"
          aria-label="Filter by tracking mode"
          .value=${this.trackingFilter}
          @change=${(e: Event) => {
            this.trackingFilter = (e.target as HTMLSelectElement).value;
          }}
        >
          <option value="">All tracking modes</option>
          <option value="serialized">Serialized</option>
          <option value="bulk">Bulk</option>
          <option value="consumable">Consumable</option>
        </select>
      </div>

      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Category</th>
              <th scope="col">Mode</th>
              <th scope="col">Stock</th>
              <th scope="col">Weight</th>
              ${showCosts ? html`<th scope="col">Replacement</th>` : ''}
            </tr>
          </thead>
          <tbody>
            ${filtered.map((m) => {
              const unitCount = unitsByModel.get(m.id)?.length ?? 0;
              const bulkQty = bulkByModel.get(m.id) ?? 0;
              const mfr = m.manufacturerId ? mfrById.get(m.manufacturerId)?.name : null;
              return html`
                <tr style="cursor:pointer" @click=${() => void this.openModelDetail(m)}>
                  <td>
                    <strong>${m.name}</strong>
                    ${m.isContainer ? html`<span class="badge">Container</span>` : ''}
                    ${
                      mfr
                        ? html`<div style="font-size:0.8rem;color:var(--sm-text-muted)">
                            ${mfr}
                          </div>`
                        : ''
                    }
                  </td>
                  <td>${catById.get(m.categoryId)?.name ?? '—'}</td>
                  <td><span class="badge">${m.trackingMode}</span></td>
                  <td class="tabular">
                    ${m.trackingMode === 'serialized' ? `${unitCount} units` : `${bulkQty} qty`}
                  </td>
                  <td class="tabular">
                    ${m.weightGrams !== null ? formatWeight(m.weightGrams, s.unitSystem) : '—'}
                  </td>
                  ${
                    showCosts
                      ? html`<td class="tabular">
                          ${
                            m.defaultReplacementCostCents !== null
                              ? formatCents(m.defaultReplacementCostCents, s.instanceCurrency)
                              : '—'
                          }
                        </td>`
                      : ''
                  }
                </tr>
              `;
            })}
            ${
              filtered.length === 0
                ? html`<tr>
                    <td
                      colspan=${showCosts ? 6 : 5}
                      style="text-align:center;color:var(--sm-text-muted)"
                    >
                      No matching equipment models.
                    </td>
                  </tr>`
                : ''
            }
          </tbody>
        </table>
      </div>

      <sm-catalog-modals
        .store=${this.store}
        .state=${s}
        ?openModel=${this.showAddModel}
        ?openUnit=${this.showAddUnit}
        @sm-modals-close=${() => {
          this.showAddModel = false;
          this.showAddUnit = false;
        }}
      ></sm-catalog-modals>

      <sm-modal
        heading=${detail?.model.name ?? ''}
        ?open=${detail !== null}
        @sm-close=${() => {
          this.selectedModelDetail = null;
        }}
      >
        ${
          detail
            ? html`
                <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.75rem">
                  <span class="badge">${detail.model.trackingMode}</span>
                  ${
                    detail.model.weightGrams !== null
                      ? html`<span class="badge tabular"
                          >${formatWeight(detail.model.weightGrams, s.unitSystem)}</span
                        >`
                      : ''
                  }
                  ${
                    showCosts && detail.model.defaultReplacementCostCents !== null
                      ? html`<span class="badge tabular"
                          >${formatCents(
                            detail.model.defaultReplacementCostCents,
                            s.instanceCurrency,
                          )}</span
                        >`
                      : ''
                  }
                </div>
                ${
                  acousticSummary
                    ? html`
                        <sm-speaker-acoustics-card
                          .summary=${acousticSummary}
                          ?can-apply=${this.isAdmin}
                          @sm-apply-specs=${(e: CustomEvent<AcousticProfileSummary>) =>
                            void this.handleApplyAcoustics(detail.model, e.detail)}
                        ></sm-speaker-acoustics-card>
                      `
                    : ''
                }
                <h3 style="margin:0.85rem 0 0.4rem;font-size:0.95rem">
                  Serialized Units (${detail.units.length})
                </h3>
                <div class="unit-list">
                  ${detail.units.map(
                    (u) => html`
                      <div class="unit-row">
                        <div>
                          <strong class="mono">${u.assetTag}</strong>
                          ${u.name ? html` — ${u.name}` : ''}
                          ${
                            u.serial
                              ? html`<span style="color:var(--sm-text-muted)"> (${u.serial})</span>`
                              : ''
                          }
                        </div>
                        <span
                          class="badge ${
                            u.status === 'available'
                              ? 'badge-success'
                              : u.status === 'needs_repair'
                                ? 'badge-warning'
                                : 'badge-danger'
                          }"
                          >${u.status}</span
                        >
                      </div>
                    `,
                  )}
                </div>
              `
            : ''
        }
        <div slot="footer">
          <button type="button" class="btn" @click=${() => (this.selectedModelDetail = null)}>
            Close
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-catalog-view')) {
  customElements.define('sm-catalog-view', SmCatalogView);
}
