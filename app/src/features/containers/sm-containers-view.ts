// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Containers & Racks hierarchy view (`<sm-containers-view>`) with clickable unit
 * links, accurate child rollups, unified per-container expand/collapse (for both
 * child units and bulk pools), and quick unit move/unmount.
 */

import {
  buildContainerTree,
  formatCents,
  formatWeight,
  validateParentAssignment,
  type ItemModel,
  type AssetUnit,
  type ContainerTreeNode,
  type MountKind,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement, nothing, type TemplateResult } from 'lit';
import { formatUnitStatus, unitStatusBadgeClass } from '../../lib/format/status.js';
import { formatMountKind } from '../../lib/format/location.js';
import { formatLocationPath } from '../../lib/location-tree.js';
import { navigateTo } from '../../routing/router.js';
import { containersViewStyles } from './sm-containers-view.css.js';
import { renderContainerAddGearModal } from './container-add-gear-modal.js';
import { emitToast } from '../../lib/toast.js';
import '@stagemanifest/ui/define/sm-unit-picker';
import '@stagemanifest/ui/define/sm-location-picker';
import '@stagemanifest/ui/define/sm-modal';

/** Containers & Racks hierarchy view (`<sm-containers-view>`). */
export class SmContainersView extends LitElement {
  public static override styles = [baseControlStyles, containersViewStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    expandedNodeIds: { state: true },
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

  private expandedNodeIds = new Set<string>();
  private searchQuery = '';
  private movingUnit: AssetUnit | null = null;
  private moveParentId = '';
  private moveMountKind: MountKind = 'stored';
  private moveLocationId = '';
  private savingMove = false;
  private addGearTarget: AssetUnit | null = null;
  private addGearUnitId = '';
  private addGearMountKind: MountKind = 'stored';

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private toggleNode(unitId: string): void {
    const next = new Set(this.expandedNodeIds);
    if (next.has(unitId)) next.delete(unitId);
    else next.add(unitId);
    this.expandedNodeIds = next;
  }

  private expandNode(unitId: string): void {
    if (this.expandedNodeIds.has(unitId)) return;
    const next = new Set(this.expandedNodeIds);
    next.add(unitId);
    this.expandedNodeIds = next;
  }

  private hasContents(node: ContainerTreeNode): boolean {
    return node.childUnits.length > 0 || node.bulkPools.length > 0;
  }

  private matchesNode(
    node: ContainerTreeNode,
    q: string,
    modelById: ReadonlyMap<string, ItemModel>,
  ): boolean {
    const hay =
      `${node.unit.assetTag} ${node.unit.name ?? ''} ${node.model?.name ?? ''}`.toLowerCase();
    if (hay.includes(q)) return true;
    return this.hasMatchingDescendant(node, q, modelById);
  }

  private hasMatchingDescendant(
    node: ContainerTreeNode,
    q: string,
    modelById: ReadonlyMap<string, ItemModel>,
  ): boolean {
    if (
      node.bulkPools.some((b) => (modelById.get(b.modelId)?.name ?? '').toLowerCase().includes(q))
    ) {
      return true;
    }
    return node.childUnits.some((child) => this.matchesNode(child, q, modelById));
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
      await this.store.units.updateUnit(this.addGearUnitId, {
        parentUnitId: this.addGearTarget.id,
        mountKind: this.addGearMountKind,
        homeLocationId: null,
      });
      this.addGearTarget = null;
      this.addGearUnitId = '';
      await this.store.refresh('units');
      emitToast(this, 'Added unit to container', 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to add gear', 'error');
    } finally {
      this.savingMove = false;
    }
  }

  private async handleSaveMove(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.movingUnit) return;
    this.savingMove = true;
    try {
      await this.store.units.updateUnit(this.movingUnit.id, {
        parentUnitId: this.moveParentId || null,
        mountKind: this.moveParentId ? this.moveMountKind : null,
        homeLocationId: this.moveParentId ? null : this.moveLocationId || null,
      });
      const tag = this.movingUnit.assetTag;
      this.movingUnit = null;
      await this.store.refresh('units');
      emitToast(this, `Updated placement for ${tag}`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to move unit', 'error');
    } finally {
      this.savingMove = false;
    }
  }

  private renderNode(
    node: ContainerTreeNode,
    isRoot: boolean,
    q: string,
    modelById: ReadonlyMap<string, ItemModel>,
  ): TemplateResult {
    const s = this.state;
    const showCosts = this.isAdmin;
    const childCount = Math.max(0, node.rollups.unitCount - 1);
    const hasContents = this.hasContents(node);
    const isExpanded =
      hasContents &&
      (this.expandedNodeIds.has(node.unit.id) ||
        (Boolean(q) && this.hasMatchingDescendant(node, q, modelById)));
    const childrenId = `tree-children-${node.unit.id}`;
    const nodeLabel = node.unit.name ?? node.model?.name ?? node.unit.assetTag;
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
            ${
              hasContents
                ? html`<button
                    type="button"
                    class="tree-toggle no-print"
                    aria-expanded=${isExpanded ? 'true' : 'false'}
                    aria-controls=${childrenId}
                    aria-label=${`${isExpanded ? 'Collapse' : 'Expand'} ${nodeLabel}`}
                    @click=${() => this.toggleNode(node.unit.id)}
                  >
                    ${isExpanded ? '▾' : '▸'}
                  </button>`
                : html`<span class="tree-toggle-spacer no-print" aria-hidden="true"></span>`
            }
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
                ? html`<span class="badge">${node.rollups.bulkItemCount} bulk</span>`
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
              this.isAdmin
                ? html`<div
                    class="no-print"
                    style="display:flex;gap:0.4rem;min-width:160px;justify-content:flex-end"
                  >
                    ${
                      node.model?.isContainer
                        ? html`<button
                            type="button"
                            class="btn btn-sm"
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
                    <button
                      type="button"
                      class="btn btn-sm"
                      @click=${() => this.openMoveModal(node.unit)}
                    >
                      Move
                    </button>
                  </div>`
                : ''
            }
          </div>
        </div>

        ${
          hasContents
            ? html`<div
                id=${childrenId}
                hidden=${isExpanded ? nothing : 'until-found'}
                @beforematch=${() => this.expandNode(node.unit.id)}
              >
                ${node.childUnits.map((child) => this.renderNode(child, false, q, modelById))}
                ${node.bulkPools.map((b) => {
                  const bm = modelById.get(b.modelId);
                  return html`
                    <div class="tree-node">
                      <div class="node-card" style="background:var(--sm-surface-raised)">
                        <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
                          <span class="tree-toggle-spacer no-print" aria-hidden="true"></span>
                          <button
                            type="button"
                            class="link-btn"
                            style="color:var(--sm-text)"
                            @click=${() => navigateTo(`/models/${encodeURIComponent(b.modelId)}`)}
                          >
                            ${bm?.name ?? b.modelId}
                          </button>
                          <span class="badge">
                            ${bm?.trackingMode === 'consumable' ? 'Consumable' : 'Bulk'}
                          </span>
                        </div>
                        <div style="display:flex;align-items:center;gap:0.65rem">
                          <strong class="tabular">${b.quantity} qty</strong>
                          ${
                            this.isAdmin
                              ? html`<div
                                  class="no-print"
                                  style="display:flex;min-width:160px;justify-content:flex-end"
                                >
                                  <button
                                    type="button"
                                    class="btn btn-sm"
                                    @click=${() => navigateTo('/bulk')}
                                  >
                                    Manage
                                  </button>
                                </div>`
                              : ''
                          }
                        </div>
                      </div>
                    </div>
                  `;
                })}
              </div>`
            : ''
        }
      </div>
    `;
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const tree = buildContainerTree(s.units, s.bulkStock, modelById);
    const containerRoots = tree.filter(
      (n) =>
        n.model?.isContainer ||
        n.bulkPools.length > 0 ||
        n.childUnits.some((c) => c.unit.mountKind !== 'attached'),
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
    const visibleRoots = q
      ? containerRoots.filter((n) => this.matchesNode(n, q, modelById))
      : containerRoots;
    const allExpandableIds: string[] = [];
    const collectExpandableIds = (n: ContainerTreeNode) => {
      if (this.hasContents(n)) allExpandableIds.push(n.unit.id);
      for (const c of n.childUnits) collectExpandableIds(c);
    };
    for (const r of visibleRoots) collectExpandableIds(r);
    const allExpanded =
      allExpandableIds.length > 0 && allExpandableIds.every((id) => this.expandedNodeIds.has(id));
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
          <h1 style="margin:0;font-size:1.35rem">Containers &amp; Racks</h1>
          <span style="color:var(--sm-text-muted);font-size:0.86rem" class="tabular">
            ${visibleRoots.length} of ${containerRoots.length} top-level containers / assemblies
          </span>
        </div>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center">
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
            allExpandableIds.length > 0
              ? html`<button
                  type="button"
                  class="btn btn-sm"
                  @click=${() => {
                    this.expandedNodeIds = allExpanded ? new Set() : new Set(allExpandableIds);
                  }}
                >
                  ${allExpanded ? 'Collapse All' : 'Expand All'}
                </button>`
              : ''
          }
        </div>
      </div>

      ${
        visibleRoots.length === 0
          ? html`<div class="card" style="color:var(--sm-text-muted)">
              ${q ? 'No containers match your search.' : 'No containers or mounted assemblies yet.'}
            </div>`
          : visibleRoots.map((n) => this.renderNode(n, true, q, modelById))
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
