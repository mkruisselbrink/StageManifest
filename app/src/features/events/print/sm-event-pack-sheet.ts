// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Dedicated printable Pack Sheet (`<sm-event-pack-sheet>`) rendered in
 * `@media print` with 3 non-redundant fixed-column sections:
 * 1. Serialized Gear & Containers (nested child units, container bulk, and struck-through excluded children)
 * 2. Unassigned Serialized Gear (write-in tag blanks)
 * 3. Loose Bulk & Consumables (resolved warehouse bin, `—` IN for consumables)
 * plus effective unit weight and admin replacement value totals.
 */

import {
  expandPlannedEventContainers,
  formatCents,
  formatWeight,
  getEffectiveUnitWeightGrams,
  type AssetUnit,
  type BulkStock,
  type EventItem,
  type EventUnitAssignment,
} from '@stagemanifest/core';
import type { AppStateSnapshot, EventDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import {
  formatEventKind,
  formatEventStatus,
  formatTrackingMode,
} from '../../../lib/format/status.js';
import { formatDateRange, formatDateTime } from '../../../lib/format/datetime.js';
import { formatLocationPath } from '../../../lib/location-tree.js';
import { packSheetStyles } from './sm-event-pack-sheet.css.js';

interface SheetUnitRow {
  readonly unit: AssetUnit;
  readonly assignment?: EventUnitAssignment;
  readonly nested: boolean;
  readonly excluded: boolean;
}

interface SheetContainerBulkRow {
  readonly modelId: string;
  readonly quantity: number;
  readonly packedQty: number;
  readonly returnedQty: number;
  readonly isConsumable: boolean;
  readonly excluded: boolean;
}

/** Dedicated printable Event Pack Sheet (`<sm-event-pack-sheet>`). */
export class SmEventPackSheet extends LitElement {
  public static override styles = [baseControlStyles, packSheetStyles];

  public static override properties = {
    state: { attribute: false },
    detail: { attribute: false },
  };

  public state!: AppStateSnapshot;
  public detail!: EventDetailResponse;

  protected override render() {
    if (!this.detail || !this.state) return html``;
    const { event, items, assignments, containerOverrides } = this.detail;
    const s = this.state;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const stockById = new Map(s.bulkStock.map((b) => [b.id, b]));
    const assignByUnitId = new Map(assignments.map((a) => [a.unitId, a]));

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

    // Dynamic planned-container expansion so Planned pack sheets include nested children & container bulk
    const plannedExpansion =
      event.status === 'planned'
        ? expandPlannedEventContainers({
            eventId: event.id,
            eventItems: items,
            assignments,
            overrides: containerOverrides,
            units: s.units,
            bulkStock: s.bulkStock,
          })
        : null;

    // Build top-level serialized units + nested children + nested container bulk
    const allPresentUnitIds = new Set<string>(assignments.map((a) => a.unitId));
    if (plannedExpansion) {
      for (const c of plannedExpansion.childUnits) allPresentUnitIds.add(c.unit.id);
    }

    const topLevelUnits: AssetUnit[] = [];
    for (const uid of allPresentUnitIds) {
      const u = unitById.get(uid);
      if (!u) continue;
      if (!u.parentUnitId || !allPresentUnitIds.has(u.parentUnitId)) {
        topLevelUnits.push(u);
      }
    }
    topLevelUnits.sort((a, b) => a.assetTag.localeCompare(b.assetTag));

    // Container bulk items already materialized on this event
    const containerBulkItemsByParent = new Map<string, EventItem[]>();
    const looseBulkItems: EventItem[] = [];
    for (const it of items) {
      const m = modelById.get(it.modelId);
      if (!m || m.trackingMode === 'serialized') continue;
      const boundPool = it.sourceBulkStockId ? stockById.get(it.sourceBulkStockId) : null;
      const parentContainerId =
        it.source === 'container_child'
          ? (it.packContainerUnitId ?? boundPool?.containerUnitId ?? null)
          : null;
      if (parentContainerId && allPresentUnitIds.has(parentContainerId)) {
        const list = containerBulkItemsByParent.get(parentContainerId) ?? [];
        list.push(it);
        containerBulkItemsByParent.set(parentContainerId, list);
      } else {
        looseBulkItems.push(it);
      }
    }

    // Flatten Section 1 rows (containers + nested children + excluded mounted children + container bulk)
    const section1Rows: Array<
      | { readonly kind: 'unit'; readonly data: SheetUnitRow }
      | { readonly kind: 'bulk'; readonly data: SheetContainerBulkRow }
    > = [];
    let totalGrams = 0;
    let missingWeightCount = 0;
    let totalValueCents = 0;

    const addWeightAndValue = (unit: AssetUnit | null, modelId: string, qty: number) => {
      const m = modelById.get(modelId);
      const grams = unit && m ? getEffectiveUnitWeightGrams(m, unit) : (m?.weightGrams ?? null);
      if (grams !== null) totalGrams += grams * qty;
      else missingWeightCount += qty;
      if (isAdmin) {
        const cents = m?.defaultReplacementCostCents ?? unit?.purchaseCostCents ?? null;
        if (cents !== null) totalValueCents += cents * qty;
      }
    };

    const visitUnit = (u: AssetUnit, nested: boolean) => {
      const a = assignByUnitId.get(u.id);
      section1Rows.push({
        kind: 'unit',
        data: { unit: u, assignment: a, nested, excluded: false },
      });
      addWeightAndValue(u, u.modelId, 1);

      // Direct physical children of this container
      const physicalChildren = s.units
        .filter((c) => c.parentUnitId === u.id)
        .sort((x, y) => x.assetTag.localeCompare(y.assetTag));
      for (const child of physicalChildren) {
        if (allPresentUnitIds.has(child.id)) {
          visitUnit(child, true);
        } else if (excludedUnitIds.has(child.id)) {
          section1Rows.push({
            kind: 'unit',
            data: { unit: child, nested: true, excluded: true },
          });
        }
      }

      // Container bulk rows (materialized or planned-expanded + excluded pools after Start Packing)
      const matBulk = containerBulkItemsByParent.get(u.id) ?? [];
      if (matBulk.length > 0 || !plannedExpansion) {
        for (const it of matBulk) {
          const bm = modelById.get(it.modelId);
          section1Rows.push({
            kind: 'bulk',
            data: {
              modelId: it.modelId,
              quantity: it.quantity,
              packedQty: it.packedQuantity,
              returnedQty: it.returnedQuantity,
              isConsumable: bm?.trackingMode === 'consumable',
              excluded: false,
            },
          });
          addWeightAndValue(null, it.modelId, it.quantity);
        }
        // Also surface excluded container bulk pools with strikethrough once packing started
        const matBulkPoolIds = new Set(
          matBulk.map((it) => it.sourceBulkStockId).filter((id): id is string => Boolean(id)),
        );
        const excludedPools = s.bulkStock.filter(
          (b: BulkStock) =>
            b.containerUnitId === u.id &&
            b.quantity > 0 &&
            excludedBulkIds.has(b.id) &&
            !matBulkPoolIds.has(b.id),
        );
        for (const pool of excludedPools) {
          const bm = modelById.get(pool.modelId);
          section1Rows.push({
            kind: 'bulk',
            data: {
              modelId: pool.modelId,
              quantity: pool.quantity,
              packedQty: 0,
              returnedQty: 0,
              isConsumable: bm?.trackingMode === 'consumable',
              excluded: true,
            },
          });
        }
      } else {
        const containerPools = s.bulkStock.filter(
          (b: BulkStock) => b.containerUnitId === u.id && b.quantity > 0,
        );
        for (const pool of containerPools) {
          const bm = modelById.get(pool.modelId);
          const excluded = excludedBulkIds.has(pool.id);
          section1Rows.push({
            kind: 'bulk',
            data: {
              modelId: pool.modelId,
              quantity: pool.quantity,
              packedQty: 0,
              returnedQty: 0,
              isConsumable: bm?.trackingMode === 'consumable',
              excluded,
            },
          });
          if (!excluded) addWeightAndValue(null, pool.modelId, pool.quantity);
        }
      }
    };

    for (const root of topLevelUnits) visitUnit(root, false);

    // Section 2: Unassigned serialized demand
    const unassignedLines = items
      .map((it) => {
        const m = modelById.get(it.modelId);
        if (m && m.trackingMode !== 'serialized') return null;
        const assignedCount = assignments.filter((a) => a.eventItemId === it.id).length;
        const missing = Math.max(0, it.quantity - assignedCount);
        if (missing > 0) addWeightAndValue(null, it.modelId, missing);
        return missing > 0 ? { item: it, model: m, missing } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    // Section 3 weights/values
    for (const it of looseBulkItems) {
      addWeightAndValue(null, it.modelId, it.quantity);
    }

    const resolveLooseSource = (it: EventItem): string => {
      if (it.sourceBulkStockId) {
        const pool = stockById.get(it.sourceBulkStockId);
        if (pool?.locationId) return formatLocationPath(pool.locationId, s.locations);
        if (pool?.containerUnitId) {
          const c = unitById.get(pool.containerUnitId);
          return c ? `In ${c.assetTag} · ${c.name ?? 'Container'}` : 'In Container';
        }
      }
      const pools = s.bulkStock.filter((b) => b.modelId === it.modelId && b.quantity > 0);
      if (pools.length === 1 && pools[0]!.locationId) {
        return formatLocationPath(pools[0]!.locationId, s.locations);
      }
      return 'Warehouse / Loose';
    };

    return html`
      <div
        style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:0.4rem"
      >
        <h1 style="margin:0;font-size:1.35rem">${event.name} — Pack Sheet</h1>
        <span style="font-size:0.82rem;text-transform:uppercase">
          ${formatEventKind(event.eventKind)} · ${formatEventStatus(event.status)}
        </span>
      </div>

      <div class="meta-grid">
        <div>
          <strong>Window:</strong><br />
          ${formatDateRange(event.startAt, event.endAt, s.instanceTimezone)}
        </div>
        <div>
          <strong>Venue:</strong><br />
          ${event.venue || '—'}${event.address ? html`<br />${event.address}` : ''}
        </div>
        <div>
          <strong>Client / Contact:</strong><br />
          ${event.client || '—'}${event.contactName ? ` · ${event.contactName}` : ''}${event.contactPhone ? ` (${event.contactPhone})` : ''}
        </div>
      </div>

      ${
        event.crewNotes
          ? html`<div
              style="padding:0.5rem 0.7rem;border:1px solid #999;margin-bottom:0.85rem;font-size:0.85rem"
            >
              <strong>Crew Notes:</strong> ${event.crewNotes}
            </div>`
          : ''
      }
      ${
        section1Rows.length > 0
          ? html`
              <h2>1. Serialized Gear &amp; Containers</h2>
              <table>
                <thead>
                  <tr>
                    <th class="chk">Out</th>
                    <th class="chk">In</th>
                    <th class="col-tag">Tag</th>
                    <th>Model / Item</th>
                    <th class="col-serial">Serial / Qty</th>
                  </tr>
                </thead>
                <tbody>
                  ${section1Rows.map((entry) => {
                    if (entry.kind === 'unit') {
                      const { unit: u, assignment: a, nested, excluded } = entry.data;
                      const m = modelById.get(u.modelId);
                      return html`
                        <tr class=${excluded ? 'excluded-row' : ''}>
                          <td class="chk">${excluded ? '—' : a?.packedAt ? '☑' : '☐'}</td>
                          <td class="chk">${excluded ? '—' : a?.returnedAt ? '☑' : '☐'}</td>
                          <td class="mono ${nested ? 'nested-cell' : ''}">
                            ${nested ? '↳ ' : ''}${u.assetTag}
                          </td>
                          <td>
                            ${m?.name ?? ''}${u.name ? ` · ${u.name}` : ''}
                            ${excluded ? html` <strong>(EXCLUDED)</strong>` : ''}
                          </td>
                          <td class="mono">${u.serial ?? '—'}</td>
                        </tr>
                      `;
                    }
                    const b = entry.data;
                    const bm = modelById.get(b.modelId);
                    const outOk = b.packedQty >= b.quantity && b.quantity > 0;
                    const inOk = !b.isConsumable && b.packedQty > 0 && b.returnedQty >= b.packedQty;
                    const outMark = b.excluded
                      ? '—'
                      : outOk
                        ? '☑'
                        : b.packedQty > 0
                          ? `${b.packedQty}/${b.quantity}`
                          : '☐';
                    const inMark =
                      b.excluded || b.isConsumable
                        ? '—'
                        : inOk
                          ? '☑'
                          : b.returnedQty > 0
                            ? `${b.returnedQty}/${b.packedQty}`
                            : '☐';
                    return html`
                      <tr class=${b.excluded ? 'excluded-row' : ''}>
                        <td class="chk tabular">${outMark}</td>
                        <td class="chk tabular">${inMark}</td>
                        <td class="nested-cell">↳ Bulk</td>
                        <td>
                          ${bm?.name ?? b.modelId}
                          ${b.excluded ? html` <strong>(EXCLUDED)</strong>` : ''}
                        </td>
                        <td class="tabular">×${b.quantity}</td>
                      </tr>
                    `;
                  })}
                </tbody>
              </table>
            `
          : ''
      }
      ${
        unassignedLines.length > 0
          ? html`
              <h2>2. Unassigned Serialized Gear</h2>
              <table>
                <thead>
                  <tr>
                    <th class="chk">Out</th>
                    <th class="chk">In</th>
                    <th class="col-tag">Needed</th>
                    <th>Model</th>
                    <th class="col-serial">Tag Written In</th>
                  </tr>
                </thead>
                <tbody>
                  ${unassignedLines.map(
                    ({ item, model, missing }) => html`
                      <tr>
                        <td class="chk">☐</td>
                        <td class="chk">☐</td>
                        <td class="tabular">×${missing}</td>
                        <td>
                          ${model?.name ?? item.modelId}
                          ${item.notes ? html`<div class="sub">${item.notes}</div>` : ''}
                        </td>
                        <td>____________</td>
                      </tr>
                    `,
                  )}
                </tbody>
              </table>
            `
          : ''
      }
      ${
        looseBulkItems.length > 0
          ? html`
              <h2>3. Loose Bulk &amp; Consumables</h2>
              <table>
                <thead>
                  <tr>
                    <th class="chk">Out</th>
                    <th class="chk">In</th>
                    <th class="col-qty">Qty</th>
                    <th>Model / Storage Bin</th>
                    <th class="col-track">Tracking</th>
                  </tr>
                </thead>
                <tbody>
                  ${looseBulkItems.map((it) => {
                    const m = modelById.get(it.modelId);
                    const isConsumable = m?.trackingMode === 'consumable';
                    const outOk = it.packedQuantity >= it.quantity && it.quantity > 0;
                    const inOk =
                      !isConsumable &&
                      it.packedQuantity > 0 &&
                      it.returnedQuantity >= it.packedQuantity;
                    const outMark = outOk
                      ? '☑'
                      : it.packedQuantity > 0
                        ? `${it.packedQuantity}/${it.quantity}`
                        : '☐';
                    const inMark = isConsumable
                      ? '—'
                      : inOk
                        ? '☑'
                        : it.returnedQuantity > 0
                          ? `${it.returnedQuantity}/${it.packedQuantity}`
                          : '☐';
                    return html`
                      <tr>
                        <td class="chk tabular">${outMark}</td>
                        <td class="chk tabular">${inMark}</td>
                        <td class="tabular col-qty">${it.quantity}</td>
                        <td>
                          ${m?.name ?? it.modelId}
                          <span class="sub"> · ${resolveLooseSource(it)}</span>
                          ${it.notes ? html`<div class="sub">${it.notes}</div>` : ''}
                        </td>
                        <td>${formatTrackingMode(m?.trackingMode ?? 'bulk')}</td>
                      </tr>
                    `;
                  })}
                </tbody>
              </table>
            `
          : ''
      }

      <div class="footer-bar">
        <span>
          Total Est. Weight: <strong>${formatWeight(totalGrams, s.unitSystem)}</strong>${
            missingWeightCount > 0
              ? ` (${missingWeightCount} item${missingWeightCount === 1 ? '' : 's'} unweighed)`
              : ''
          }
        </span>
        ${
          isAdmin
            ? html`<span
                >Est. Replacement Value:
                <strong>${formatCents(totalValueCents, s.instanceCurrency)}</strong></span
              >`
            : ''
        }
        <span class="sub">
          ${s.companyName?.trim() || 'StageManifest'} · Event Pack Sheet · Printed
          ${formatDateTime(new Date().toISOString(), s.instanceTimezone)}
        </span>
      </div>
    `;
  }
}

if (!customElements.get('sm-event-pack-sheet')) {
  customElements.define('sm-event-pack-sheet', SmEventPackSheet);
}
