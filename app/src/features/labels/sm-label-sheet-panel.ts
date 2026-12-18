// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Configurable printable 1D Code128 asset label sheet (`<sm-label-sheet-panel>`)
 * supporting search/category filtering, retired exclusion, explicit unit selection,
 * and Avery 5160 / Thermal Roll / Standard Grid `@media print` layouts with no 60-unit cap.
 */

import { renderCode128Svg } from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import '@stagemanifest/ui/define/sm-category-picker';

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
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.125in;
  }
  @media screen and (max-width: 600px) {
    .label-grid.avery5160 {
      grid-template-columns: repeat(auto-fill, minmax(min(210px, 100%), 1fr));
    }
  }
  .label-grid.thermal {
    grid-template-columns: 1fr;
    max-width: 2.4in;
    gap: 0.15in;
  }
  .label-card {
    box-sizing: border-box;
    border: 1.5px solid var(--sm-accent);
    border-radius: var(--sm-radius-sm);
    padding: 0.45rem 0.5rem;
    background: #ffffff;
    color: #000000;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    min-height: 124px;
    gap: 0.25rem;
    break-inside: avoid;
    position: relative;
    cursor: pointer;
  }
  .label-card svg {
    max-width: 100%;
    height: auto;
    display: block;
  }
  .label-card.hidden-selected {
    display: none;
  }
  .label-header {
    min-height: 2.85rem;
    width: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
  }
  .label-title {
    font-size: 0.74rem;
    font-weight: 700;
    text-align: center;
    padding: 0 1.65rem;
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .label-subtitle {
    font-size: 0.68rem;
    color: #374151;
    text-align: center;
    padding: 0 1rem;
    line-height: 1.2;
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .label-tag {
    font-size: 0.78rem;
    font-weight: 600;
  }
  .label-card.unselected {
    border: 1px dashed #cbd5e1;
    background: #f8fafc;
  }
  .label-card.unselected svg {
    opacity: 0.3;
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
    .label-title,
    .label-subtitle {
      padding: 0;
    }
    .label-card svg {
      max-width: 100%;
      height: auto;
      display: block;
    }
    .label-card.hidden-selected {
      display: flex !important;
    }
    .label-grid.avery5160 {
      grid-template-columns: repeat(3, 2.625in);
      gap: 0 0.125in;
    }
    .label-grid.avery5160 .label-card {
      height: 1in;
      min-height: 0;
      overflow: hidden;
      border: none;
      padding: 0.04in 0.07in;
      gap: 0.08rem;
      justify-content: center;
    }
    .label-grid.avery5160 .label-header,
    .label-grid.thermal .label-header {
      min-height: 0;
    }
    .label-grid.avery5160 .label-title {
      font-size: 0.68rem;
      line-height: 1.12;
    }
    .label-grid.avery5160 .label-subtitle {
      font-size: 0.62rem;
      line-height: 1.1;
    }
    .label-grid.avery5160 .label-card svg {
      max-height: 28px;
      width: auto;
      max-width: 100%;
    }
    .label-grid.avery5160 .label-tag {
      font-size: 0.7rem;
      line-height: 1.1;
    }
    .label-grid.thermal {
      display: block;
      max-width: none;
      gap: 0;
    }
    .label-grid.thermal .label-card {
      width: 2.25in;
      height: 1.25in;
      min-height: 0;
      overflow: hidden;
      border: none;
      padding: 0.05in 0.08in;
      gap: 0.1rem;
      page-break-after: always;
      break-after: page;
      justify-content: center;
    }
    .label-grid.thermal .label-title {
      font-size: 0.72rem;
      line-height: 1.15;
    }
    .label-grid.thermal .label-subtitle {
      font-size: 0.64rem;
      line-height: 1.1;
    }
    .label-grid.thermal .label-card svg {
      max-height: 36px;
      width: auto;
      max-width: 100%;
    }
    .label-grid.thermal .label-tag {
      font-size: 0.74rem;
      line-height: 1.1;
    }
    .label-grid.thermal .label-card.last-selected {
      page-break-after: auto;
      break-after: auto;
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

  public override connectedCallback(): void {
    super.connectedCallback();
    this.syncPrintPageStyle();
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.getElementById('sm-label-print-page')?.remove();
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('initialSelectedUnitIds') && this.initialSelectedUnitIds.length > 0) {
      this.selectedIds = new Set(this.initialSelectedUnitIds);
    }
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('layout')) {
      this.syncPrintPageStyle();
    }
  }

  private syncPrintPageStyle(): void {
    const styleId = 'sm-label-print-page';
    const existing = document.getElementById(styleId);
    if (this.layout === 'grid') {
      existing?.remove();
      return;
    }
    const cssText =
      this.layout === 'avery5160'
        ? '@page { size: letter portrait; margin: 0.5in 0.1875in; }'
        : '@page { size: 2.25in 1.25in; margin: 0; }';
    const el = existing ?? document.createElement('style');
    el.id = styleId;
    el.textContent = cssText;
    if (!existing) document.head.appendChild(el);
  }

  private toggleUnit(id: string): void {
    const base = this.selectedIds ? new Set(this.selectedIds) : new Set<string>();
    if (base.has(id)) base.delete(id);
    else base.add(id);
    this.selectedIds = base;
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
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

    const visibleIdSet = new Set(visibleUnits.map((u) => u.id));
    const activeSelection = this.selectedIds ?? new Set<string>();
    const allUnitsById = new Map(s.units.map((u) => [u.id, u]));
    const hiddenSelectedUnits = [...activeSelection]
      .filter((id) => !visibleIdSet.has(id))
      .map((id) => allUnitsById.get(id))
      .filter((u): u is NonNullable<typeof u> => Boolean(u));
    const visibleSelectedCount = visibleUnits.filter((u) => activeSelection.has(u.id)).length;
    const totalPrintableCount = visibleSelectedCount + hiddenSelectedUnits.length;
    const orderedPrintUnits = [
      ...visibleUnits.filter((u) => activeSelection.has(u.id)),
      ...hiddenSelectedUnits,
    ];
    const lastSelectedId = orderedPrintUnits.at(-1)?.id ?? null;

    const renderLabelCard = (u: (typeof s.units)[number], hiddenSelected: boolean) => {
      const isPicked = activeSelection.has(u.id);
      const isLastSelected = u.id === lastSelectedId;
      const modelName = modelById.get(u.modelId)?.name ?? u.assetTag;
      const subtitle = u.name && u.name.trim() && u.name.trim() !== modelName ? u.name.trim() : '';
      const svgStr = renderCode128Svg(u.assetTag, {
        barHeightPx: this.layout === 'avery5160' ? 32 : 40,
        moduleWidthPx: this.layout === 'avery5160' ? 1.25 : 1.5,
        showText: false,
      });
      return html`
        <label
          class="label-card ${hiddenSelected ? 'hidden-selected' : isPicked ? '' : 'unselected'} ${isLastSelected ? 'last-selected' : ''}"
        >
          <input
            class="label-pick"
            type="checkbox"
            aria-label="Include label for ${u.assetTag}"
            .checked=${isPicked}
            @change=${() => this.toggleUnit(u.id)}
          />
          <div class="label-header">
            <div class="label-title">${modelName}</div>
            ${subtitle ? html`<div class="label-subtitle">${subtitle}</div>` : ''}
          </div>
          <div>${unsafeHTML(svgStr)}</div>
          <div class="mono label-tag">${u.assetTag}</div>
        </label>
      `;
    };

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
          <sm-category-picker
            compact
            accessible-label="Filter labels by category"
            allow-empty
            empty-label="All categories"
            placeholder="All categories"
            .categories=${s.categories}
            .value=${this.categoryFilter}
            @sm-change=${(e: CustomEvent<{ value: string | null }>) =>
              (this.categoryFilter = e.detail.value ?? '')}
          ></sm-category-picker>
          <select
            class="select"
            style="width:auto"
            aria-label="Label print layout"
            .value=${this.layout}
            @change=${(e: Event) =>
              (this.layout = (e.target as HTMLSelectElement).value as LabelLayout)}
          >
            <option value="grid">Layout: Standard Grid (Letter / A4)</option>
            <option value="avery5160">Layout: Avery 5160 (3×10 — 2.625″ × 1″)</option>
            <option value="thermal">Layout: Thermal Roll (2.25″ × 1.25″)</option>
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
            Showing ${visibleUnits.length}
            ${this.includeRetired ? '' : 'active '}unit${visibleUnits.length === 1 ? '' : 's'} ·
            <strong>${totalPrintableCount}</strong> selected to print
            ${
              hiddenSelectedUnits.length > 0
                ? ` (${hiddenSelectedUnits.length} hidden by filter)`
                : ''
            }
            ${
              totalPrintableCount === 0 && visibleUnits.length > 0
                ? ' — pick units below or click Select All Visible'
                : ''
            }
          </span>
          <div style="display:flex;gap:0.4rem">
            <button
              type="button"
              class="btn btn-sm"
              @click=${() => (this.selectedIds = new Set([...activeSelection, ...visibleIdSet]))}
            >
              Select All Visible
            </button>
            <button type="button" class="btn btn-sm" @click=${() => (this.selectedIds = new Set())}>
              Select None
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              ?disabled=${totalPrintableCount === 0}
              @click=${() => window.print()}
            >
              Print ${totalPrintableCount} Label${totalPrintableCount === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>

      ${
        visibleUnits.length === 0
          ? html`
              <section class="card" style="text-align:center;padding:1.5rem">
                <p style="margin:0 0 0.65rem;color:var(--sm-text-muted)">
                  No active units match the current filters.
                </p>
                <button
                  type="button"
                  class="btn btn-sm"
                  @click=${() => {
                    this.searchQuery = '';
                    this.categoryFilter = '';
                  }}
                >
                  Reset Filters
                </button>
              </section>
            `
          : html`
              <div class="label-grid ${this.layout}">
                ${visibleUnits.map((u) => renderLabelCard(u, false))}
                ${hiddenSelectedUnits.map((u) => renderLabelCard(u, true))}
              </div>
            `
      }
    `;
  }
}

if (!customElements.get('sm-label-sheet-panel')) {
  customElements.define('sm-label-sheet-panel', SmLabelSheetPanel);
}
