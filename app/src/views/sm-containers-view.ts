// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Containers & Racks hierarchy view (`<sm-containers-view>`) with clickable unit
 * links, accurate child rollups, expandable bulk pool rows, quick unit move/unmount,
 * and configurable Code128 SVG Label Sheet (`<sm-label-sheet-panel>`).
 */

import {
  buildContainerTree,
  formatCents,
  formatWeight,
  validateParentAssignment,
  type AssetUnit,
  type ContainerTreeNode,
  type MountKind,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement, type TemplateResult } from 'lit';
import { formatMountKind, formatUnitStatus, unitStatusBadgeClass } from '../formatters.js';
import { formatLocationPath } from '../location-helpers.js';
import { navigateTo } from '../router.js';
import { renderContainerAddGearModal } from './sm-inventory-helpers.js';
import './sm-label-sheet-panel.js';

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
    flex-wrap: wrap;
    padding: 0.55rem 0.8rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
  }
  .node-sub {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
  }
  @media print {
    .no-print {
      display: none !important;
    }
  }
`;

/** Containers & Racks tree plus configurable printable 1D Code128 asset label sheet. */
export class SmContainersView extends LitElement {
  public static override styles = [baseControlStyles, viewCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    initialLabels: { type: Boolean },
    initialLabelUnitIds: { attribute: false },
    showLabelSheet: { state: true },
    expandedBulkIds: { state: true },
    searchQuery: { state: true },
    movingUnit: { state: true },
    moveParentId: { state: true },
    moveMountKind: { state: true },
    moveLocationId: { state: true },
    savingMove: { state: true },
    addGearTarget: { state: true },
    addGearUnitId: { state: true },
    addGearMountKind: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public initialLabels = false;
  public initialLabelUnitIds: readonly string[] = [];

  private showLabelSheet = false;
  private expandedBulkIds = new Set<string>();
  private searchQuery = '';
  private movingUnit: AssetUnit | null = null;
  private moveParentId = '';
  private moveMountKind: MountKind = 'stored';
  private moveLocationId = '';
  private savingMove = false;
  private addGearTarget: AssetUnit | null = null;
  private addGearUnitId = '';
  private addGearMountKind: MountKind = 'stored';

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('initialLabels')) {
      this.showLabelSheet = this.initialLabels;
    }
  }

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private toggleBulk(unitId: string): void {
    const next = new Set(this.expandedBulkIds);
    if (next.has(unitId)) next.delete(unitId);
    else next.add(unitId);
    this.expandedBulkIds = next;
  }

  private openMoveModal(unit: AssetUnit): void {
    this.movingUnit = unit;
    this.moveParentId = unit.parentUnitId ?? '';
    this.moveMountKind = unit.mountKind ?? 'stored';
    this.moveLocationId = unit.homeLocationId ?? '';
  }

  private async handleAddGearToContainer(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.addGearTarget || !this.addGearUnitId) return;
    this.savingMove = true;
    try {
      await this.store.client.updateUnit(this.addGearUnitId, {
        parentUnitId: this.addGearTarget.id,
        mountKind: this.addGearMountKind,
        homeLocationId: null,
      });
      this.addGearTarget = null;
      this.addGearUnitId = '';
      await this.store.refreshAll();
      this.emitToast('Added unit to container', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to add gear', 'error');
    } finally {
      this.savingMove = false;
    }
  }

  private async handleSaveMove(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.movingUnit) return;
    this.savingMove = true;
    try {
      await this.store.client.updateUnit(this.movingUnit.id, {
        parentUnitId: this.moveParentId || null,
        mountKind: this.moveParentId ? this.moveMountKind : null,
        homeLocationId: this.moveParentId ? null : this.moveLocationId || null,
      });
      const tag = this.movingUnit.assetTag;
      this.movingUnit = null;
      await this.store.refreshAll();
      this.emitToast(`Updated placement for ${tag}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to move unit', 'error');
    } finally {
      this.savingMove = false;
    }
  }

  private renderNode(node: ContainerTreeNode, isRoot: boolean): TemplateResult {
    const s = this.state;
    const showCosts = this.isAdmin;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const childCount = Math.max(0, node.rollups.unitCount - 1);
    const hasBulk = node.bulkPools.length > 0;
    const bulkExpanded = this.expandedBulkIds.has(node.unit.id);
    const hasBlockingIssue = s.issues.some(
      (i) => i.unitId === node.unit.id && i.status === 'open' && i.severity === 'blocking',
    );
    const showModelSubtitle =
      Boolean(node.unit.name && node.model?.name) && node.unit.name !== node.model?.name;
    const rootLoc =
      isRoot && node.unit.homeLocationId
        ? formatLocationPath(node.unit.homeLocationId, s.locations)
        : '';

    return html`
      <div class="tree-node ${isRoot ? 'tree-root' : ''}">
        <div class="node-card">
          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
            <button
              type="button"
              class="link-btn mono"
              @click=${() => navigateTo(`/u/${encodeURIComponent(node.unit.assetTag)}`)}
            >
              ${node.unit.assetTag}
            </button>
            <span>${node.unit.name ?? node.model?.name ?? 'Unit'}</span>
            ${showModelSubtitle ? html`<span class="node-sub">(${node.model?.name})</span>` : ''}
            ${node.unit.mountKind ? html`<span class="badge">${formatMountKind(node.unit.mountKind)}</span>` : ''}
            ${
              node.unit.status !== 'available'
                ? html`<span class="badge ${unitStatusBadgeClass(node.unit.status)}"
                    >${formatUnitStatus(node.unit.status)}</span
                  >`
                : ''
            }
            ${hasBlockingIssue ? html`<span class="badge badge-danger">Blocking Issue</span>` : ''}
            ${rootLoc ? html`<span class="node-sub">· ${rootLoc}</span>` : ''}
          </div>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center" class="tabular">
            ${
              childCount > 0
                ? html`<span class="badge">
                    ${childCount} ${childCount === 1 ? 'child' : 'children'}
                  </span>`
                : ''
            }
            ${
              node.rollups.bulkItemCount > 0
                ? hasBulk
                  ? html`<button
                      type="button"
                      class="btn btn-sm"
                      style="padding:0.1rem 0.55rem;min-height:24px;border-radius:999px;font-size:0.75rem"
                      @click=${() => this.toggleBulk(node.unit.id)}
                    >
                      ${bulkExpanded ? '▾' : '▸'} ${node.rollups.bulkItemCount} bulk
                    </button>`
                  : html`<span class="badge">${node.rollups.bulkItemCount} bulk</span>`
                : ''
            }
            <span
              class="badge"
              title=${
                node.rollups.missingWeightCount > 0
                  ? `${node.rollups.missingWeightCount} item(s) missing weight`
                  : ''
              }
            >
              ${formatWeight(node.rollups.totalWeightGrams, s.unitSystem)}${
                node.rollups.missingWeightCount > 0
                  ? ` (+${node.rollups.missingWeightCount} unweighed)`
                  : ''
              }
            </span>
            ${
              showCosts && node.rollups.totalValueCents > 0
                ? html`<span class="badge"
                    >${formatCents(node.rollups.totalValueCents, s.instanceCurrency)}</span
                  >`
                : ''
            }
            ${
              this.isAdmin && node.model?.isContainer
                ? html`<button
                    type="button"
                    class="btn btn-sm no-print"
                    @click=${() => {
                      this.addGearTarget = node.unit;
                      this.addGearUnitId = '';
                      this.addGearMountKind = 'stored';
                    }}
                  >
                    + Add Gear
                  </button>`
                : ''
            }
            ${
              this.isAdmin
                ? html`<button
                    type="button"
                    class="btn btn-sm no-print"
                    @click=${() => this.openMoveModal(node.unit)}
                  >
                    Move
                  </button>`
                : ''
            }
          </div>
        </div>

        ${
          hasBulk && bulkExpanded
            ? node.bulkPools.map((b) => {
                const bm = modelById.get(b.modelId);
                return html`
                  <div class="tree-node">
                    <div class="node-card" style="background:var(--sm-surface-raised)">
                      <div>
                        <button
                          type="button"
                          class="link-btn"
                          @click=${() => navigateTo(`/models/${encodeURIComponent(b.modelId)}`)}
                        >
                          ${bm?.name ?? b.modelId}
                        </button>
                        <span class="badge" style="margin-left:0.35rem">
                          ${bm?.trackingMode === 'consumable' ? 'Consumable' : 'Bulk'}
                        </span>
                      </div>
                      <strong class="tabular">${b.quantity} qty</strong>
                    </div>
                  </div>
                `;
              })
            : ''
        }
        ${node.childUnits.map((child) => this.renderNode(child, false))}
      </div>
    `;
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const tree = buildContainerTree(s.units, s.bulkStock, modelById);
    const containerRoots = tree.filter(
      (n) => n.model?.isContainer || n.childUnits.length > 0 || n.bulkPools.length > 0,
    );
    const unitsById = new Map(s.units.map((u) => [u.id, u]));
    const parentCandidates = this.movingUnit
      ? s.units.filter(
          (u) =>
            (u.status !== 'retired' || u.id === this.moveParentId) &&
            validateParentAssignment(this.movingUnit!.id, u.id, unitsById).ok,
        )
      : [];

    const q = this.searchQuery.trim().toLowerCase();
    const matchesTree = (n: ContainerTreeNode): boolean => {
      const hay = `${n.unit.assetTag} ${n.unit.name ?? ''} ${n.model?.name ?? ''}`.toLowerCase();
      if (hay.includes(q)) return true;
      if (
        n.bulkPools.some((b) => (modelById.get(b.modelId)?.name ?? '').toLowerCase().includes(q))
      ) {
        return true;
      }
      return n.childUnits.some(matchesTree);
    };
    const visibleRoots = q ? containerRoots.filter(matchesTree) : containerRoots;
    const allBulkUnitIds: string[] = [];
    const collectBulkIds = (n: ContainerTreeNode) => {
      if (n.bulkPools.length > 0) allBulkUnitIds.push(n.unit.id);
      for (const c of n.childUnits) collectBulkIds(c);
    };
    for (const r of containerRoots) collectBulkIds(r);
    const allExpanded =
      allBulkUnitIds.length > 0 && allBulkUnitIds.every((id) => this.expandedBulkIds.has(id));
    const addGearCandidates = this.addGearTarget
      ? s.units.filter(
          (u) =>
            u.status !== 'retired' &&
            u.parentUnitId !== this.addGearTarget!.id &&
            validateParentAssignment(u.id, this.addGearTarget!.id, unitsById).ok,
        )
      : [];

    return html`
      <div
        class="no-print"
        style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;margin-bottom:1rem;flex-wrap:wrap"
      >
        <div>
          <h1 style="margin:0;font-size:1.35rem">Containers, Racks &amp; Labels</h1>
          <span style="color:var(--sm-text-muted);font-size:0.86rem" class="tabular">
            ${visibleRoots.length} of ${containerRoots.length} top-level containers / assemblies
          </span>
        </div>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center">
          ${
            !this.showLabelSheet
              ? html`
                  <input
                    type="search"
                    class="input"
                    style="width:240px;flex:0 1 240px;min-height:30px;padding:0.25rem 0.6rem"
                    aria-label="Search containers and contents"
                    placeholder="Search rack, case, or gear…"
                    .value=${this.searchQuery}
                    @input=${(e: Event) => (this.searchQuery = (e.target as HTMLInputElement).value)}
                  />
                  ${
                    allBulkUnitIds.length > 0
                      ? html`<button
                          type="button"
                          class="btn btn-sm"
                          @click=${() => {
                            this.expandedBulkIds = allExpanded
                              ? new Set()
                              : new Set(allBulkUnitIds);
                          }}
                        >
                          ${allExpanded ? 'Collapse Bulk' : 'Expand All Bulk'}
                        </button>`
                      : ''
                  }
                `
              : ''
          }
          <button
            type="button"
            class="btn btn-sm"
            @click=${() => {
              this.showLabelSheet = !this.showLabelSheet;
            }}
          >
            ${this.showLabelSheet ? '← Back to Container Tree' : 'Printable Code128 Labels'}
          </button>
        </div>
      </div>

      ${
        this.showLabelSheet
          ? html`
              <sm-label-sheet-panel
                .state=${s}
                .initialSelectedUnitIds=${this.initialLabelUnitIds}
              ></sm-label-sheet-panel>
            `
          : html`
              ${
                visibleRoots.length === 0
                  ? html`<div class="card" style="color:var(--sm-text-muted)">
                      ${q ? 'No containers match your search.' : 'No containers or mounted assemblies yet.'}
                    </div>`
                  : visibleRoots.map((n) => this.renderNode(n, true))
              }
            `
      }
      ${renderContainerAddGearModal({
        target: this.addGearTarget,
        candidates: addGearCandidates,
        models: s.allModels,
        unitId: this.addGearUnitId,
        mountKind: this.addGearMountKind,
        saving: this.savingMove,
        onUnitChange: (id) => (this.addGearUnitId = id),
        onMountKindChange: (kind) => (this.addGearMountKind = kind),
        onClose: () => (this.addGearTarget = null),
        onSubmit: (e) => void this.handleAddGearToContainer(e),
      })}

      <sm-modal
        heading=${
          this.movingUnit
            ? `Move ${this.movingUnit.assetTag}${this.movingUnit.name ? ` · ${this.movingUnit.name}` : ''}`
            : 'Move Unit'
        }
        ?open=${this.movingUnit !== null}
        @sm-close=${() => (this.movingUnit = null)}
      >
        <form
          id="container-move-form"
          style="display:flex;flex-direction:column;gap:0.75rem"
          @submit=${this.handleSaveMove}
        >
          <sm-unit-picker
            label="Parent Container / Unit (leave empty for top-level)"
            .units=${parentCandidates}
            .models=${s.allModels}
            containers-first
            .value=${this.moveParentId}
            empty-label="— Top-level (not inside a container) —"
            placeholder="Search rack, case, or parent unit…"
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              this.moveParentId = e.detail.value ?? '';
            }}
          ></sm-unit-picker>
          ${
            this.moveParentId
              ? html`
                  <div class="field">
                    <label for="mv-kind">Attachment Kind</label>
                    <select
                      id="mv-kind"
                      class="select"
                      .value=${this.moveMountKind}
                      @change=${(e: Event) =>
                        (this.moveMountKind = (e.target as HTMLSelectElement).value as MountKind)}
                    >
                      <option value="mounted">Mounted (racked / bolted)</option>
                      <option value="stored">Stored (packed inside case)</option>
                      <option value="attached">Attached (bag / accessory)</option>
                    </select>
                  </div>
                `
              : html`
                  <sm-location-picker
                    label="Home Location"
                    .locations=${s.locations}
                    .value=${this.moveLocationId}
                    empty-label="— Unassigned —"
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      this.moveLocationId = e.detail.value ?? '';
                    }}
                  ></sm-location-picker>
                `
          }
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${() => (this.movingUnit = null)}>Cancel</button>
          <button
            type="submit"
            form="container-move-form"
            class="btn btn-primary"
            ?disabled=${this.savingMove}
          >
            ${this.savingMove ? 'Saving…' : 'Save Placement'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-containers-view')) {
  customElements.define('sm-containers-view', SmContainersView);
}
