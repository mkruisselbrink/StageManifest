// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Containers & Racks hierarchy view (`<sm-containers-view>`) with recursive weight
 * and value rollups plus a printable 1D Code128 SVG Label Sheet generator.
 */

import {
  buildContainerTree,
  formatCents,
  formatWeight,
  renderCode128Svg,
  type ContainerTreeNode,
} from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

const viewCss = css`
  .tree-node {
    margin-left: 1.1rem;
    padding-left: 0.75rem;
    border-left: 2px solid var(--sm-border);
    margin-top: 0.5rem;
  }
  .tree-root {
    margin-left: 0;
    padding-left: 0;
    border-left: none;
  }
  .node-card {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    padding: 0.55rem 0.8rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
  }
  .label-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 0.65rem;
    margin-top: 0.75rem;
  }
  .label-card {
    border: 1px dashed var(--sm-border-strong);
    border-radius: var(--sm-radius-sm);
    padding: 0.5rem;
    background: #ffffff;
    color: #000000;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    break-inside: avoid;
  }
  @media print {
    .no-print {
      display: none !important;
    }
  }
`;

/** Containers & Racks tree plus printable 1D Code128 asset label sheet. */
export class SmContainersView extends LitElement {
  public static override styles = [baseControlStyles, viewCss];

  public static override properties = {
    state: { attribute: false },
    showLabelSheet: { state: true },
  };

  public state!: AppStateSnapshot;
  private showLabelSheet = false;

  private renderNode(node: ContainerTreeNode, isRoot: boolean): TemplateResult {
    const s = this.state;
    const showCosts = s.user?.role === 'admin' && !s.offlineMode;
    return html`
      <div class="tree-node ${isRoot ? 'tree-root' : ''}">
        <div class="node-card">
          <div>
            <strong class="mono">${node.unit.assetTag}</strong>
            <span>${node.unit.name ?? node.model?.name ?? 'Unit'}</span>
            ${node.unit.mountKind ? html`<span class="badge">${node.unit.mountKind}</span>` : ''}
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap" class="tabular">
            <span class="badge">${node.rollups.unitCount} units</span>
            ${
              node.rollups.bulkItemCount > 0
                ? html`<span class="badge">${node.rollups.bulkItemCount} bulk</span>`
                : ''
            }
            <span class="badge">${formatWeight(node.rollups.totalWeightGrams, s.unitSystem)}</span>
            ${
              showCosts && node.rollups.totalValueCents > 0
                ? html`<span class="badge"
                    >${formatCents(node.rollups.totalValueCents, s.instanceCurrency)}</span
                  >`
                : ''
            }
          </div>
        </div>
        ${node.childUnits.map((child) => this.renderNode(child, false))}
      </div>
    `;
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const tree = buildContainerTree(s.units, s.bulkStock, modelById);
    const containerRoots = tree.filter(
      (n) => n.model?.isContainer || n.childUnits.length > 0 || n.bulkPools.length > 0,
    );

    return html`
      <div
        class="no-print"
        style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;margin-bottom:1rem;flex-wrap:wrap"
      >
        <div>
          <h1 style="margin:0;font-size:1.35rem">Containers, Racks &amp; Labels</h1>
          <span style="color:var(--sm-text-muted);font-size:0.86rem" class="tabular">
            ${containerRoots.length} top-level containers / assemblies
          </span>
        </div>
        <div style="display:flex;gap:0.5rem">
          <button
            type="button"
            class="btn ${this.showLabelSheet ? 'btn-primary' : ''}"
            @click=${() => {
              this.showLabelSheet = !this.showLabelSheet;
            }}
          >
            ${this.showLabelSheet ? 'Back to Container Tree' : 'Printable Code128 Labels'}
          </button>
          ${
            this.showLabelSheet
              ? html`<button type="button" class="btn btn-primary" @click=${() => window.print()}>
                  Print Labels
                </button>`
              : ''
          }
        </div>
      </div>

      ${
        this.showLabelSheet
          ? html`
              <div class="label-grid">
                ${s.units.slice(0, 60).map((u) => {
                  const svgStr = renderCode128Svg(u.assetTag, {
                    barHeightPx: 40,
                    moduleWidthPx: 1.5,
                    showText: false,
                  });
                  return html`
                    <div class="label-card">
                      <div style="font-size:0.75rem;font-weight:700;text-align:center">
                        ${modelById.get(u.modelId)?.name ?? u.assetTag}
                      </div>
                      <div>${unsafeHTML(svgStr)}</div>
                      <div class="mono" style="font-size:0.78rem;font-weight:600">
                        ${u.assetTag}
                      </div>
                    </div>
                  `;
                })}
              </div>
            `
          : html`
              ${
                containerRoots.length === 0
                  ? html`<div class="card" style="color:var(--sm-text-muted)">
                      No containers or mounted assemblies yet.
                    </div>`
                  : containerRoots.map((n) => this.renderNode(n, true))
              }
            `
      }
    `;
  }
}

if (!customElements.get('sm-containers-view')) {
  customElements.define('sm-containers-view', SmContainersView);
}
