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
import { html, LitElement } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { labelSheetPanelStyles } from './sm-label-sheet-panel.css.js';
import '@stagemanifest/ui/define/sm-category-picker';

type LabelLayout = 'grid' | 'avery5160' | 'thermal';

/** Configurable Code128 SVG label sheet panel (`<sm-label-sheet-panel>`). */
export class SmLabelSheetPanel extends LitElement {
  public static override styles = [baseControlStyles, labelSheetPanelStyles];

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
      <div class="card no-print sm-mb-md">
        <div class="controls">
          <input
            class="input label-search"
            type="search"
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
            class="select sm-w-auto"
            aria-label="Label print layout"
            .value=${this.layout}
            @change=${(e: Event) =>
              (this.layout = (e.target as HTMLSelectElement).value as LabelLayout)}
          >
            <option value="grid">Layout: Standard Grid (Letter / A4)</option>
            <option value="avery5160">Layout: Avery 5160 (3×10 — 2.625″ × 1″)</option>
            <option value="thermal">Layout: Thermal Roll (2.25″ × 1.25″)</option>
          </select>
          <label class="sm-check-label">
            <input
              type="checkbox"
              .checked=${this.includeRetired}
              @change=${(e: Event) =>
                (this.includeRetired = (e.target as HTMLInputElement).checked)}
            />
            Include retired
          </label>
        </div>
        <div class="sm-row-between sm-text-sm">
          <span class="tabular sm-muted">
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
          <div class="sm-row-sm">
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
              <section class="card sm-empty-card">
                <p class="sm-m-0 sm-mb-sm sm-muted">No active units match the current filters.</p>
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
