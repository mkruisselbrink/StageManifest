// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Configurable printable 1D Code128 asset label sheet (`<sm-label-sheet-panel>`)
 * supporting search/category filtering, retired exclusion, explicit unit selection,
 * and Avery 5160 / Thermal Roll / Standard Grid `@media print` layouts with no 60-unit cap.
 */

import { renderCode128Svg } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

type LabelLayout = 'grid' | 'avery5160' | 'thermal';

const labelCss = css`
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
    align-items: center;
    margin-bottom: 0.85rem;
  }
  .label-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 0.65rem;
  }
  .label-grid.avery5160 {
    grid-template-columns: repeat(3, 1fr);
    gap: 0.125in;
  }
  .label-grid.thermal {
    grid-template-columns: 1fr;
    max-width: 2.4in;
    gap: 0.15in;
  }
  .label-card {
    border: 1px dashed var(--sm-border-strong);
    border-radius: var(--sm-radius-sm);
    padding: 0.45rem 0.5rem;
    background: #ffffff;
    color: #000000;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    min-height: 118px;
    gap: 0.2rem;
    break-inside: avoid;
    position: relative;
  }
  .label-title {
    font-size: 0.74rem;
    font-weight: 700;
    text-align: center;
    padding: 0 1.4rem;
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .label-subtitle {
    font-size: 0.68rem;
    color: #4b5563;
    text-align: center;
    padding: 0 1rem;
    line-height: 1.2;
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .label-card.unselected {
    opacity: 0.4;
  }
  .label-pick {
    position: absolute;
    top: 0.35rem;
    left: 0.35rem;
  }
  @media print {
    .no-print,
    .label-pick,
    .label-card.unselected {
      display: none !important;
    }
    .label-grid.avery5160 {
      grid-template-columns: repeat(3, 2.625in);
      gap: 0 0.125in;
    }
    .label-grid.avery5160 .label-card {
      height: 1in;
      border: none;
      padding: 0.08in;
      justify-content: center;
    }
    .label-grid.thermal .label-card {
      width: 2.25in;
      height: 1.25in;
      border: none;
      page-break-after: always;
      justify-content: center;
    }
  }
`;

/** Configurable Code128 SVG label sheet panel (`<sm-label-sheet-panel>`). */
export class SmLabelSheetPanel extends LitElement {
  public static override styles = [baseControlStyles, labelCss];

  public static override properties = {
    state: { attribute: false },
    initialSelectedUnitIds: { attribute: false },
    searchQuery: { state: true },
    categoryFilter: { state: true },
    includeRetired: { state: true },
    layout: { state: true },
    selectedIds: { state: true },
  };

  public state!: AppStateSnapshot;
  public initialSelectedUnitIds: readonly string[] = [];

  private searchQuery = '';
  private categoryFilter = '';
  private includeRetired = false;
  private layout: LabelLayout = 'grid';
  private selectedIds: Set<string> | null = null;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('initialSelectedUnitIds') && this.initialSelectedUnitIds.length > 0) {
      this.selectedIds = new Set(this.initialSelectedUnitIds);
    }
  }

  private toggleUnit(id: string): void {
    const base = this.selectedIds ? new Set(this.selectedIds) : new Set<string>();
    if (base.has(id)) base.delete(id);
    else base.add(id);
    this.selectedIds = base;
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const q = this.searchQuery.trim().toLowerCase();

    const visibleUnits = s.units.filter((u) => {
      if (!this.includeRetired && u.status === 'retired') return false;
      const m = modelById.get(u.modelId);
      if (this.categoryFilter && m?.categoryId !== this.categoryFilter) return false;
      if (q) {
        const hit =
          u.assetTag.toLowerCase().includes(q) ||
          (u.name?.toLowerCase().includes(q) ?? false) ||
          (m?.name.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });

    const visibleIds = visibleUnits.map((u) => u.id);
    const activeSelection = this.selectedIds ?? new Set<string>();
    const printableCount = visibleUnits.filter((u) => activeSelection.has(u.id)).length;

    return html`
      <div class="card no-print" style="margin-bottom:0.85rem">
        <div class="controls">
          <input
            class="input"
            type="search"
            style="max-width:240px"
            aria-label="Filter labels"
            placeholder="Filter tag, model, or name…"
            .value=${this.searchQuery}
            @input=${(e: Event) => (this.searchQuery = (e.target as HTMLInputElement).value)}
          />
          <select
            class="select"
            style="width:auto"
            aria-label="Filter labels by category"
            .value=${this.categoryFilter}
            @change=${(e: Event) => (this.categoryFilter = (e.target as HTMLSelectElement).value)}
          >
            <option value="">All categories</option>
            ${s.categories.map((c) => html`<option value=${c.id}>${c.name}</option>`)}
          </select>
          <select
            class="select"
            style="width:auto"
            aria-label="Label print layout"
            .value=${this.layout}
            @change=${(e: Event) =>
              (this.layout = (e.target as HTMLSelectElement).value as LabelLayout)}
          >
            <option value="grid">Standard Grid (Letter / A4)</option>
            <option value="avery5160">Avery 5160 (3×10 — 2.625″ × 1″)</option>
            <option value="thermal">Thermal Roll (2.25″ × 1.25″)</option>
          </select>
          <label style="display:inline-flex;align-items:center;gap:0.35rem;font-size:0.84rem">
            <input
              type="checkbox"
              .checked=${this.includeRetired}
              @change=${(e: Event) =>
                (this.includeRetired = (e.target as HTMLInputElement).checked)}
            />
            Include retired
          </label>
        </div>
        <div
          style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;font-size:0.85rem"
        >
          <span class="tabular" style="color:var(--sm-text-muted)">
            Showing ${visibleUnits.length} active unit${visibleUnits.length === 1 ? '' : 's'} ·
            <strong>${printableCount}</strong> selected to print
            ${
              printableCount === 0 && visibleUnits.length > 0
                ? ' — pick units below or click Select All Visible'
                : ''
            }
          </span>
          <div style="display:flex;gap:0.4rem">
            <button
              type="button"
              class="btn btn-sm"
              @click=${() => (this.selectedIds = new Set(visibleIds))}
            >
              Select All Visible
            </button>
            <button type="button" class="btn btn-sm" @click=${() => (this.selectedIds = new Set())}>
              Select None
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              ?disabled=${printableCount === 0}
              @click=${() => window.print()}
            >
              Print ${printableCount} Label${printableCount === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>

      <div class="label-grid ${this.layout}">
        ${visibleUnits.map((u) => {
          const isPicked = activeSelection.has(u.id);
          const modelName = modelById.get(u.modelId)?.name ?? u.assetTag;
          const subtitle =
            u.name && u.name.trim() && u.name.trim() !== modelName ? u.name.trim() : '';
          const svgStr = renderCode128Svg(u.assetTag, {
            barHeightPx: this.layout === 'avery5160' ? 32 : 40,
            moduleWidthPx: this.layout === 'avery5160' ? 1.25 : 1.5,
            showText: false,
          });
          return html`
            <div class="label-card ${isPicked ? '' : 'unselected'}">
              <input
                class="label-pick"
                type="checkbox"
                aria-label="Include label for ${u.assetTag}"
                .checked=${isPicked}
                @change=${() => this.toggleUnit(u.id)}
              />
              <div>
                <div class="label-title">${modelName}</div>
                ${subtitle ? html`<div class="label-subtitle">${subtitle}</div>` : ''}
              </div>
              <div>${unsafeHTML(svgStr)}</div>
              <div class="mono" style="font-size:0.78rem;font-weight:600">${u.assetTag}</div>
            </div>
          `;
        })}
      </div>
    `;
  }
}

if (!customElements.get('sm-label-sheet-panel')) {
  customElements.define('sm-label-sheet-panel', SmLabelSheetPanel);
}
