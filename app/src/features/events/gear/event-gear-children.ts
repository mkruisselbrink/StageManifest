// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Helper renderer for inline Container Child (serialized units + container bulk)
 * disclosure and exclusion controls inside `<sm-event-gear-list>`.
 */

import type {
  AssetUnit,
  BulkStock,
  EventContainerOverride,
  EventItem,
  EventUnitAssignment,
  ItemModel,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { formatUnitStatus, unitStatusBadgeClass } from '../../../lib/format/status.js';
import { navigateTo } from '../../../routing/router.js';
import '@stagemanifest/ui/define/sm-unit-picker';

/**
 * Resolves container unit IDs to preview for a gear line: uses explicitly pinned units,
 * or falls back to the sole active unit of a single-unit container model.
 */
export function resolvePreviewContainerIds(
  model: ItemModel | undefined,
  pinnedUnitIds: readonly string[],
  units: readonly AssetUnit[],
): readonly string[] {
  if (pinnedUnitIds.length > 0) return pinnedUnitIds;
  if (!model?.isContainer) return [];
  const activeUnits = units.filter((u) => u.modelId === model.id && u.status !== 'retired');
  return activeUnits.length === 1 ? [activeUnits[0]!.id] : [];
}

/** Recursively collects all descendant units and nested bulk pools inside `rootContainerIds`. */
export function collectContainerDescendants(
  rootContainerIds: readonly string[],
  units: readonly AssetUnit[],
  bulkStock: readonly BulkStock[],
): { readonly childUnits: AssetUnit[]; readonly childBulk: BulkStock[] } {
  const visited = new Set<string>(rootContainerIds);
  const queue = [...rootContainerIds];
  const childUnits: AssetUnit[] = [];
  const childBulk: BulkStock[] = [];
  for (let i = 0; i < queue.length; i++) {
    const parentId = queue[i]!;
    for (const b of bulkStock) {
      if (b.containerUnitId === parentId && b.quantity > 0) childBulk.push(b);
    }
    for (const u of units) {
      if (u.parentUnitId === parentId && !visited.has(u.id)) {
        visited.add(u.id);
        childUnits.push(u);
        queue.push(u.id);
      }
    }
  }
  return { childUnits, childBulk };
}

/** Returns true when `startParentId` or any ancestor container above it is in `excludedUnitIds`. */
export function isAncestorExcluded(
  startParentId: string | null,
  excludedUnitIds: ReadonlySet<string>,
  unitsById: ReadonlyMap<string, AssetUnit>,
): boolean {
  const seen = new Set<string>();
  let cur = startParentId;
  while (cur && !seen.has(cur)) {
    if (excludedUnitIds.has(cur)) return true;
    seen.add(cur);
    cur = unitsById.get(cur)?.parentUnitId ?? null;
  }
  return false;
}

/** Props needed to render inline container child exclusions on a gear line. */
export interface GearChildrenRenderOpts {
  readonly inlineChildren: readonly AssetUnit[];
  readonly inlineChildBulk: readonly BulkStock[];
  readonly containerOverrides: readonly EventContainerOverride[];
  readonly blockingUnitIds: ReadonlySet<string>;
  readonly modelById: ReadonlyMap<string, ItemModel>;
  readonly isAdmin: boolean;
  readonly onToggleUnitExclusion: (unitId: string, assetTag: string, existingOvId?: string) => void;
  readonly onToggleBulkExclusion: (bulkId: string, label: string, existingOvId?: string) => void;
}

/** Renders the collapsible inline container children (units + bulk) section. */
export function renderGearContainerChildren(opts: GearChildrenRenderOpts): TemplateResult | string {
  const {
    inlineChildren,
    inlineChildBulk,
    containerOverrides,
    blockingUnitIds,
    modelById,
    isAdmin,
  } = opts;
  if (inlineChildren.length === 0 && inlineChildBulk.length === 0) return '';

  const excludedUnitIds = new Set(
    containerOverrides
      .filter((o) => o.action === 'exclude' && o.targetUnitId)
      .map((o) => o.targetUnitId!),
  );
  const childById = new Map(inlineChildren.map((u) => [u.id, u]));
  const isChildExcluded = (cu: AssetUnit): boolean =>
    excludedUnitIds.has(cu.id) || isAncestorExcluded(cu.parentUnitId, excludedUnitIds, childById);
  const isBulkExcluded = (cb: BulkStock): boolean =>
    containerOverrides.some((o) => o.action === 'exclude' && o.targetBulkStockId === cb.id) ||
    isAncestorExcluded(cb.containerUnitId, excludedUnitIds, childById);

  const excludedUnitCount = inlineChildren.filter(isChildExcluded).length;
  const excludedBulkCount = inlineChildBulk.filter(isBulkExcluded).length;
  const totalExcluded = excludedUnitCount + excludedBulkCount;
  const childIssueCount = inlineChildren.filter(
    (cu) => !isChildExcluded(cu) && (cu.status !== 'available' || blockingUnitIds.has(cu.id)),
  ).length;

  return html`
    <details class="child-box">
      <summary>
        Contains
        ${
          inlineChildren.length > 0
            ? `${inlineChildren.length} unit${inlineChildren.length === 1 ? '' : 's'}`
            : ''
        }${inlineChildren.length > 0 && inlineChildBulk.length > 0 ? ' + ' : ''}${
          inlineChildBulk.length > 0
            ? `${inlineChildBulk.length} bulk pool${inlineChildBulk.length === 1 ? '' : 's'}`
            : ''
        }${totalExcluded > 0 ? ` (${totalExcluded} excluded)` : ''}
        ${
          childIssueCount > 0
            ? html`<span class="badge badge-danger">
                ${childIssueCount} ${childIssueCount === 1 ? 'issue' : 'issues'}
              </span>`
            : ''
        }
      </summary>
      <div class="child-list">
        ${inlineChildren.map((cu) => {
          const ov = containerOverrides.find(
            (o) => o.action === 'exclude' && o.targetUnitId === cu.id,
          );
          const viaParent = !ov && isAncestorExcluded(cu.parentUnitId, excludedUnitIds, childById);
          const hasBlocking = blockingUnitIds.has(cu.id);
          return html`
            <div class="child-row">
              <span style="display:flex;align-items:center;gap:0.35rem;flex-wrap:wrap">
                <button
                  type="button"
                  class="link-btn mono"
                  @click=${() => navigateTo(`/u/${encodeURIComponent(cu.assetTag)}`)}
                >
                  ${cu.assetTag}
                </button>
                <span>${cu.name ?? modelById.get(cu.modelId)?.name ?? ''}</span>
                ${
                  cu.status !== 'available'
                    ? html`<span class="badge ${unitStatusBadgeClass(cu.status)}">
                        ${formatUnitStatus(cu.status)}
                      </span>`
                    : ''
                }
                ${hasBlocking ? html`<span class="badge badge-danger">Blocking Issue</span>` : ''}
                ${ov ? html`<span class="badge badge-warn">Excluded</span>` : ''}
                ${viaParent ? html`<span class="badge badge-warn">Excluded (via parent)</span>` : ''}
              </span>
              ${
                isAdmin && !viaParent
                  ? html`<button
                      type="button"
                      class="btn btn-sm"
                      style="padding:0.12rem 0.45rem;font-size:0.76rem"
                      @click=${() => opts.onToggleUnitExclusion(cu.id, cu.assetTag, ov?.id)}
                    >
                      ${ov ? 'Restore' : 'Exclude'}
                    </button>`
                  : ''
              }
            </div>
          `;
        })}
        ${inlineChildBulk.map((cb) => {
          const bm = modelById.get(cb.modelId);
          const ov = containerOverrides.find(
            (o) => o.action === 'exclude' && o.targetBulkStockId === cb.id,
          );
          const viaParent =
            !ov && isAncestorExcluded(cb.containerUnitId, excludedUnitIds, childById);
          const label = bm?.name ?? cb.modelId;
          return html`
            <div class="child-row">
              <span style="display:flex;align-items:center;gap:0.35rem;flex-wrap:wrap">
                <span>${label}</span>
                <span class="badge tabular">×${cb.quantity} bulk</span>
                ${ov ? html`<span class="badge badge-warn">Excluded</span>` : ''}
                ${viaParent ? html`<span class="badge badge-warn">Excluded (via parent)</span>` : ''}
              </span>
              ${
                isAdmin && !viaParent
                  ? html`<button
                      type="button"
                      class="btn btn-sm"
                      style="padding:0.12rem 0.45rem;font-size:0.76rem"
                      @click=${() => opts.onToggleBulkExclusion(cb.id, label, ov?.id)}
                    >
                      ${ov ? 'Restore' : 'Exclude'}
                    </button>`
                  : ''
              }
            </div>
          `;
        })}
      </div>
    </details>
  `;
}

/** Props needed to render the pinned unit chips & inline pin picker for a serialized gear line. */
export interface GearPinBarOpts {
  readonly item: EventItem;
  readonly lineAssignments: readonly EventUnitAssignment[];
  readonly pinCandidates: readonly AssetUnit[];
  readonly unitById: ReadonlyMap<string, AssetUnit>;
  readonly models: readonly ItemModel[];
  readonly isAdmin: boolean;
  readonly isPinning: boolean;
  readonly onStartPin: () => void;
  readonly onCancelPin: () => void;
  readonly onPinUnit: (unitId: string) => void;
  readonly onUnpin: (assignmentId: string) => void;
}

/** Renders pinned unit chips and the `+ Pin unit` combobox for one serialized gear line. */
export function renderGearPinBar(opts: GearPinBarOpts): TemplateResult | string {
  const { item, lineAssignments, pinCandidates, unitById, models, isAdmin, isPinning } = opts;
  if (lineAssignments.length === 0 && !(isAdmin && pinCandidates.length > 0)) return '';
  return html`
    <div class="pin-bar">
      ${lineAssignments.map((a) => {
        const u = unitById.get(a.unitId);
        return html`
          <span class="pin-chip">
            <button
              type="button"
              class="link-btn mono"
              @click=${() => navigateTo(`/u/${encodeURIComponent(u?.assetTag ?? a.unitId)}`)}
            >
              ${u?.assetTag ?? a.unitId}
            </button>
            ${u?.name ? html`<span>· ${u.name}</span>` : ''}
            ${
              isAdmin && !a.packedAt && a.bindingMode !== 'container_child'
                ? html`<button
                    type="button"
                    class="x-btn"
                    aria-label="Unpin ${u?.assetTag ?? a.unitId}"
                    @click=${() => opts.onUnpin(a.id)}
                  >
                    ✕
                  </button>`
                : ''
            }
          </span>
        `;
      })}
      ${
        isAdmin && lineAssignments.length < item.quantity && pinCandidates.length > 0
          ? isPinning
            ? html`
                <div style="min-width:220px;flex:0 1 260px">
                  <sm-unit-picker
                    .units=${pinCandidates}
                    .models=${models}
                    placeholder="Select unit to pin…"
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      if (e.detail.value) opts.onPinUnit(e.detail.value);
                    }}
                  ></sm-unit-picker>
                </div>
                <button type="button" class="btn btn-sm" @click=${opts.onCancelPin}>Cancel</button>
              `
            : html`<button
                type="button"
                class="link-btn"
                style="font-size:0.78rem"
                @click=${opts.onStartPin}
              >
                + Pin unit
              </button>`
          : ''
      }
    </div>
  `;
}
