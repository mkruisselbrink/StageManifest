// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Planned-status gear preview renderer used inside `<sm-event-pack-tab>` before
 * "Start Packing" locks in the pack snapshot.
 */

import type { ItemModel } from '@stagemanifest/core';
import type { AppStateSnapshot, EventDetailResponse } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import { formatTrackingMode } from '../../../lib/format/status.js';
import {
  collectContainerDescendants,
  isAncestorExcluded,
  resolvePreviewContainerIds,
} from '../gear/event-gear-children.js';

/** Renders the Planned Gear Preview block with nested pinned container children. */
export function renderPlannedPackPreview(
  s: AppStateSnapshot,
  detail: EventDetailResponse,
  modelById: ReadonlyMap<string, ItemModel>,
): TemplateResult {
  const { items, assignments, containerOverrides } = detail;
  const excludedUnitIds = new Set(
    containerOverrides
      .filter((o) => o.action === 'exclude' && o.targetUnitId)
      .map((o) => o.targetUnitId!),
  );
  const excludedBulkIds = new Set(
    containerOverrides
      .filter((o) => o.action === 'exclude' && o.targetBulkStockId)
      .map((o) => o.targetBulkStockId!),
  );

  return html`
    <div class="callout">
      <strong>Event is still in Planned status.</strong> Click <strong>Start Packing</strong> above
      to lock in a pack snapshot and expand racked/contained gear for barcode and bulk check-off.
    </div>
    <h2 style="margin:0 0 0.5rem;font-size:1rem">Planned Gear Preview (${items.length})</h2>
    ${items.map((it) => {
      const m = modelById.get(it.modelId);
      const pinnedUnits = assignments.filter((a) => a.eventItemId === it.id).map((a) => a.unitId);
      const effectiveContainerIds = resolvePreviewContainerIds(m, pinnedUnits, s.units);
      const { childUnits, childBulk } = collectContainerDescendants(
        effectiveContainerIds,
        s.units,
        s.bulkStock,
      );
      const unitById = new Map(s.units.map((u) => [u.id, u]));
      return html`
        <div class="item-row">
          <div>
            <strong>${m?.name ?? it.modelId}</strong>
            <span class="badge"> ${formatTrackingMode(m?.trackingMode ?? 'serialized')} </span>
          </div>
          <span class="tabular">×${it.quantity}</span>
        </div>
        ${childUnits.map((cu) => {
          const excluded =
            excludedUnitIds.has(cu.id) ||
            isAncestorExcluded(cu.parentUnitId, excludedUnitIds, unitById);
          return html`
            <div class="item-row nested">
              <span>
                ↳ <span class="mono">${cu.assetTag}</span>
                ${modelById.get(cu.modelId)?.name ?? ''}${cu.name ? ` · ${cu.name}` : ''}
                ${excluded ? html`<span class="badge badge-warn">Excluded</span>` : ''}
              </span>
              <span class="tabular">${excluded ? '—' : '×1'}</span>
            </div>
          `;
        })}
        ${childBulk.map((cb) => {
          const excluded =
            excludedBulkIds.has(cb.id) ||
            isAncestorExcluded(cb.containerUnitId, excludedUnitIds, unitById);
          return html`
            <div class="item-row nested">
              <span>
                ↳ ${modelById.get(cb.modelId)?.name ?? cb.modelId}
                <span class="badge">Container Bulk</span>
                ${excluded ? html`<span class="badge badge-warn">Excluded</span>` : ''}
              </span>
              <span class="tabular">${excluded ? '—' : `×${cb.quantity}`}</span>
            </div>
          `;
        })}
      `;
    })}
    ${
      items.length === 0
        ? html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.86rem">
            Add gear on the Plan &amp; Readiness tab first.
          </p>`
        : ''
    }
  `;
}
