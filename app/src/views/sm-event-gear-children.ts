// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Helper renderer for inline Container Child (serialized units + container bulk)
 * disclosure and exclusion controls inside `<sm-event-gear-list>`.
 */

import type { AssetUnit, BulkStock, EventContainerOverride, ItemModel } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { formatUnitStatus, unitStatusBadgeClass } from '../formatters.js';
import { navigateTo } from '../router.js';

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

  const excludedUnitCount = inlineChildren.filter((cu) =>
    containerOverrides.some((o) => o.action === 'exclude' && o.targetUnitId === cu.id),
  ).length;
  const excludedBulkCount = inlineChildBulk.filter((cb) =>
    containerOverrides.some((o) => o.action === 'exclude' && o.targetBulkStockId === cb.id),
  ).length;
  const totalExcluded = excludedUnitCount + excludedBulkCount;
  const childIssueCount = inlineChildren.filter((cu) => {
    const excluded = containerOverrides.some(
      (o) => o.action === 'exclude' && o.targetUnitId === cu.id,
    );
    return !excluded && (cu.status !== 'available' || blockingUnitIds.has(cu.id));
  }).length;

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
              </span>
              ${
                isAdmin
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
          const label = bm?.name ?? cb.modelId;
          return html`
            <div class="child-row">
              <span style="display:flex;align-items:center;gap:0.35rem;flex-wrap:wrap">
                <span>${label}</span>
                <span class="badge tabular">×${cb.quantity} bulk</span>
                ${ov ? html`<span class="badge badge-warn">Excluded</span>` : ''}
              </span>
              ${
                isAdmin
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
