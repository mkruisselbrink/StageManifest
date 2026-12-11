// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Dedicated printable Pack Sheet (`<sm-event-pack-sheet>`) rendered only in
 * `@media print` (or preview mode), ordered with Standalone Gear first followed
 * by container/rack groups, unassigned serialized demand callouts, accurate
 * serialized & bulk packed/returned tallies, container provenance, and optional
 * admin replacement value total.
 */

import { formatCents, formatWeight } from '@stagemanifest/core';
import type { AppStateSnapshot, EventDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { formatEventKind, formatEventStatus, formatTrackingMode } from '../formatters.js';

const sheetCss = css`
  :host {
    display: none;
  }
  :host([preview]) {
    display: block;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius);
    padding: 1.25rem;
    background: #ffffff;
    color: #000000;
    margin-top: 1rem;
  }
  @media print {
    :host {
      display: block !important;
      color: #000000;
      background: #ffffff;
    }
  }
  .meta-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.6rem;
    padding: 0.65rem 0;
    border-top: 2px solid #000;
    border-bottom: 1px solid #888;
    margin-bottom: 0.9rem;
    font-size: 0.85rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
    margin-bottom: 0.9rem;
  }
  th,
  td {
    border-bottom: 1px solid #ccc;
    padding: 0.35rem 0.45rem;
    text-align: left;
  }
  th {
    font-size: 0.75rem;
    text-transform: uppercase;
    border-bottom: 1.5px solid #000;
  }
  .chk {
    font-size: 1rem;
    text-align: center;
    width: 44px;
  }
  .sub {
    color: #444;
    font-size: 0.78rem;
  }
`;

/** Dedicated printable Event Pack Sheet (`<sm-event-pack-sheet>`). */
export class SmEventPackSheet extends LitElement {
  public static override styles = [baseControlStyles, sheetCss];

  public static override properties = {
    state: { attribute: false },
    detail: { attribute: false },
    preview: { type: Boolean, reflect: true },
  };

  public state!: AppStateSnapshot;
  public detail!: EventDetailResponse;
  public preview = false;

  protected override render() {
    if (!this.detail || !this.state) return html``;
    const { event, items, assignments } = this.detail;
    const s = this.state;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const stockById = new Map(s.bulkStock.map((b) => [b.id, b]));
    const locById = new Map(s.locations.map((l) => [l.id, l.name]));

    let totalGrams = 0;
    let totalValueCents = 0;
    for (const it of items) {
      const m = modelById.get(it.modelId);
      if (m?.weightGrams) totalGrams += m.weightGrams * it.quantity;
      if (m?.defaultReplacementCostCents) {
        totalValueCents += m.defaultReplacementCostCents * it.quantity;
      }
    }

    // Group assigned units: Standalone Gear first, then container groups sorted by parent tag
    const standaloneRows: (typeof assignments)[number][] = [];
    const containerGroups = new Map<
      string,
      { tag: string; heading: string; rows: (typeof assignments)[number][] }
    >();
    for (const a of assignments) {
      const u = unitById.get(a.unitId);
      const parent = u?.parentUnitId ? unitById.get(u.parentUnitId) : null;
      if (!parent) {
        standaloneRows.push(a);
      } else {
        const heading = `${parent.assetTag} — ${parent.name ?? modelById.get(parent.modelId)?.name ?? 'Container'}`;
        const grp = containerGroups.get(parent.id) ?? { tag: parent.assetTag, heading, rows: [] };
        grp.rows.push(a);
        containerGroups.set(parent.id, grp);
      }
    }
    const orderedGroups: Array<{ heading: string; rows: (typeof assignments)[number][] }> = [];
    if (standaloneRows.length > 0) {
      orderedGroups.push({ heading: 'Standalone Gear', rows: standaloneRows });
    }
    for (const grp of [...containerGroups.values()].sort((a, b) => a.tag.localeCompare(b.tag))) {
      orderedGroups.push({ heading: grp.heading, rows: grp.rows });
    }

    const unassignedLines = items
      .map((it) => {
        const m = modelById.get(it.modelId);
        if (m && m.trackingMode !== 'serialized') return null;
        const assignedCount = assignments.filter((a) => a.eventItemId === it.id).length;
        const missing = Math.max(0, it.quantity - assignedCount);
        return missing > 0 ? { item: it, model: m, missing } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const bulkSourceLabel = (it: (typeof items)[number]): string => {
      if (it.packContainerUnitId) {
        const c = unitById.get(it.packContainerUnitId);
        return c ? `In ${c.assetTag} · ${c.name ?? 'Container'}` : 'In Container';
      }
      if (it.sourceBulkStockId) {
        const pool = stockById.get(it.sourceBulkStockId);
        if (pool?.containerUnitId) {
          const c = unitById.get(pool.containerUnitId);
          return c ? `In ${c.assetTag} · ${c.name ?? 'Container'}` : 'In Container';
        }
        if (pool?.locationId) {
          return locById.get(pool.locationId) ?? 'Location';
        }
      }
      return it.source === 'container_child' ? 'Container Contents' : 'Loose / Manual';
    };

    const fmtDate = (iso: string) =>
      new Date(iso).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });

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
          ${fmtDate(event.startAt)} – ${fmtDate(event.endAt)}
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
      ${orderedGroups.map(
        ({ heading, rows }) => html`
          <h2 style="margin:0.65rem 0 0.35rem;font-size:0.98rem">${heading}</h2>
          <table>
            <thead>
              <tr>
                <th class="chk">Out</th>
                <th class="chk">In</th>
                <th>Tag</th>
                <th>Model / Name</th>
                <th>Serial</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((a) => {
                const u = unitById.get(a.unitId);
                const m = u ? modelById.get(u.modelId) : null;
                return html`
                  <tr>
                    <td class="chk">${a.packedAt ? '☑' : '☐'}</td>
                    <td class="chk">${a.returnedAt ? '☑' : '☐'}</td>
                    <td class="mono">${u?.assetTag ?? a.unitId}</td>
                    <td>${m?.name ?? ''}${u?.name ? ` · ${u.name}` : ''}</td>
                    <td class="mono">${u?.serial ?? '—'}</td>
                  </tr>
                `;
              })}
            </tbody>
          </table>
        `,
      )}
      ${
        unassignedLines.length > 0
          ? html`
              <h2 style="margin:0.65rem 0 0.35rem;font-size:0.98rem">Unassigned Serialized Gear</h2>
              <table>
                <thead>
                  <tr>
                    <th class="chk">Out</th>
                    <th class="chk">In</th>
                    <th>Model</th>
                    <th>Needed</th>
                    <th>Tag Written In</th>
                  </tr>
                </thead>
                <tbody>
                  ${unassignedLines.map(
                    ({ item, model, missing }) => html`
                      <tr>
                        <td class="chk">☐</td>
                        <td class="chk">☐</td>
                        <td>${model?.name ?? item.modelId}</td>
                        <td class="tabular">Needs ${missing} unit${missing === 1 ? '' : 's'}</td>
                        <td>____________</td>
                      </tr>
                    `,
                  )}
                </tbody>
              </table>
            `
          : ''
      }

      <h2 style="margin:0.65rem 0 0.35rem;font-size:0.98rem">
        All Planned &amp; Bulk Gear Summary
      </h2>
      <table>
        <thead>
          <tr>
            <th class="chk">Out</th>
            <th class="chk">In</th>
            <th>Model / Source</th>
            <th>Tracking</th>
            <th>Qty</th>
            <th>Packed / Ret</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((it) => {
            const m = modelById.get(it.modelId);
            const isSerialized = !m || m.trackingMode === 'serialized';
            const lineAssignments = isSerialized
              ? assignments.filter((a) => a.eventItemId === it.id)
              : [];
            const packed = isSerialized
              ? lineAssignments.filter((a) => a.packedAt !== null).length
              : it.packedQuantity;
            const returned = isSerialized
              ? lineAssignments.filter((a) => a.returnedAt !== null).length
              : it.returnedQuantity;
            const outChecked = packed >= it.quantity && it.quantity > 0;
            const inChecked = m?.trackingMode !== 'consumable' && packed > 0 && returned >= packed;
            return html`
              <tr>
                <td class="chk">${outChecked ? '☑' : '☐'}</td>
                <td class="chk">${inChecked ? '☑' : '☐'}</td>
                <td>
                  ${m?.name ?? it.modelId}
                  ${!isSerialized ? html`<span class="sub"> · ${bulkSourceLabel(it)}</span>` : ''}
                </td>
                <td>${formatTrackingMode(m?.trackingMode ?? 'serialized')}</td>
                <td class="tabular">${it.quantity}</td>
                <td class="tabular">${packed} / ${returned}</td>
              </tr>
            `;
          })}
        </tbody>
      </table>

      <div
        style="display:flex;justify-content:space-between;font-size:0.85rem;border-top:1.5px solid #000;padding-top:0.45rem"
      >
        <span>Total Est. Weight: <strong>${formatWeight(totalGrams, s.unitSystem)}</strong></span>
        ${
          isAdmin
            ? html`<span
                >Est. Replacement Value:
                <strong>${formatCents(totalValueCents, s.instanceCurrency)}</strong></span
              >`
            : ''
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-event-pack-sheet')) {
  customElements.define('sm-event-pack-sheet', SmEventPackSheet);
}
