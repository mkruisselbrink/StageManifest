// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Cross-Act Peak Inventory Rollup & Pack List Sync preview modal
 * (`<sm-event-patch-rollup-modal>`): shows peak gear, unified stand demand, and
 * length-verified cable/trunk runs with per-row checkboxes for safe additive sync.
 */

import type { EventPatchRollup, StageEvent } from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import { formatEventStatus } from '../../../lib/format/status.js';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';
import { eventPatchTableStyles } from './sm-event-patch-table.css.js';
import '@stagemanifest/ui/define/sm-modal';

const rollupModalStyles = css`
  sm-modal {
    --sm-modal-max-width: 780px;
  }
`;

/** Cross-act peak gear, stand, and cable rollup preview + pack-list sync modal. */
export class SmEventPatchRollupModal extends LitElement {
  public static override styles = [
    baseControlStyles,
    eventPatchStyles,
    eventPatchTableStyles,
    rollupModalStyles,
  ];

  public static override properties = {
    open: { type: Boolean },
    event: { attribute: false },
    rollup: { attribute: false },
    canSyncPackList: { type: Boolean },
    offlineMode: { type: Boolean },
    isAdmin: { type: Boolean },
    syncing: { type: Boolean },
    checkedGear: { state: true },
    checkedStands: { state: true },
    selectedStandModel: { state: true },
    checkedCables: { state: true },
  };

  public open = false;
  public event: StageEvent | null = null;
  public rollup: EventPatchRollup | null = null;
  public canSyncPackList = false;
  public offlineMode = false;
  public isAdmin = false;
  public syncing = false;

  private checkedGear = new Set<string>();
  private checkedStands = new Set<string>();
  private selectedStandModel = new Map<string, string>();
  private checkedCables = new Set<string>();

  protected override updated(changed: Map<string, unknown>): void {
    if ((changed.has('open') || changed.has('rollup')) && this.open && this.rollup) {
      const nextGear = new Set<string>();
      for (const g of this.rollup.gearDemand) {
        if (g.deltaToAdd > 0) nextGear.add(g.modelId);
      }
      this.checkedGear = nextGear;

      const nextStands = new Set<string>();
      const nextStandMod = new Map<string, string>();
      for (const s of this.rollup.standDemand) {
        const best = s.candidateStandModels.find((c) => c.exactMatch) ?? s.candidateStandModels[0];
        if (best) nextStandMod.set(s.standType, best.modelId);
        // Only auto-check stand rows when an exact catalog standType match exists
        if (s.deltaToAdd > 0 && best?.exactMatch) nextStands.add(s.standType);
      }
      this.checkedStands = nextStands;
      this.selectedStandModel = nextStandMod;

      const nextCables = new Set<string>();
      for (const sug of this.rollup.cableDemand ?? []) {
        nextCables.add(sug.modelId);
      }
      this.checkedCables = nextCables;
    }
  }

  private collectSyncPayload(): Array<{
    readonly modelId: string;
    readonly quantityToAdd: number;
    readonly notes: string;
  }> {
    if (!this.rollup) return [];
    const totals = new Map<string, { qty: number; reasons: string[] }>();
    const add = (modelId: string, qty: number, reason: string) => {
      if (qty <= 0 || !modelId) return;
      const cur = totals.get(modelId) ?? { qty: 0, reasons: [] };
      cur.qty += qty;
      cur.reasons.push(reason);
      totals.set(modelId, cur);
    };

    for (const g of this.rollup.gearDemand) {
      if (g.deltaToAdd > 0 && this.checkedGear.has(g.modelId)) {
        add(g.modelId, g.deltaToAdd, 'From Patch List gear rollup');
      }
    }
    for (const s of this.rollup.standDemand) {
      if (s.deltaToAdd > 0 && this.checkedStands.has(s.standType)) {
        const modId = this.selectedStandModel.get(s.standType);
        if (modId) add(modId, s.deltaToAdd, `From Patch List stands (${s.label})`);
      }
    }
    for (const c of this.rollup.cableDemand ?? []) {
      if (this.checkedCables.has(c.modelId)) {
        add(c.modelId, c.quantityToAdd, 'From Patch List cable runs');
      }
    }

    return [...totals.entries()].map(([modelId, v]) => ({
      modelId,
      quantityToAdd: v.qty,
      notes: v.reasons.join('; '),
    }));
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
  }

  private renderLockBanner() {
    if (this.canSyncPackList) return '';
    if (this.offlineMode) {
      return html`<div class="val-banner has-warnings" style="font-size:0.82rem">
        <strong>Offline Venue Mode</strong> — Pack List Sync is unavailable until reconnected.
      </div>`;
    }
    if (!this.isAdmin) {
      return html`<div class="val-banner has-warnings" style="font-size:0.82rem">
        <strong>Read-Only Crew Access</strong> — Only Admins can sync rollup lines to the Event Pack
        List.
      </div>`;
    }
    const statusLabel = this.event ? formatEventStatus(this.event.status) : 'Locked';
    return html`<div class="val-banner has-warnings" style="font-size:0.82rem">
      Pack List Sync is available while the event is <strong>Planned</strong> or
      <strong>Packing</strong> (current status: <strong>${statusLabel}</strong>).
    </div>`;
  }

  protected override render() {
    const r = this.rollup;
    const cableSuggestions = r?.cableDemand ?? [];
    const payload = this.collectSyncPayload();
    const heading = this.canSyncPackList
      ? 'Cross-Act Peak Rollup & Pack List Sync'
      : 'Cross-Act Peak Rollup';

    return html`
      <sm-modal heading=${heading} ?open=${this.open} @sm-close=${() => this.close()}>
        ${
          !r
            ? html`<div>Loading rollup…</div>`
            : html`
                <div class="patch-stack">
                  <div style="font-size:0.84rem;color:var(--sm-text-muted)">
                    Calculates peak concurrent gear, stands, and cables across all acts (reusable
                    gear is pooled across acts, shared house gear is counted once, and dedicated
                    pre-wired rigs are summed). Syncing is strictly additive and never removes
                    packed lines.
                  </div>

                  ${this.renderLockBanner()}

                  <div>
                    <h3 style="margin:0 0 0.4rem;font-size:0.94rem">
                      Gear &amp; Patch Devices (${r.gearDemand.length})
                    </h3>
                    ${
                      r.gearDemand.length === 0
                        ? html`<div style="font-size:0.82rem;color:var(--sm-text-muted)">
                            No company-owned gear assigned to patch rows yet.
                          </div>`
                        : html`<div
                            class="table-wrap"
                            tabindex="0"
                            role="region"
                            aria-label="Peak Gear Rollup Table"
                          >
                            <table class="patch-table patch-table-compact">
                              <thead>
                                <tr>
                                  <th scope="col" style="width:38px">Sync</th>
                                  <th scope="col">Model</th>
                                  <th scope="col" style="text-align:right">Peak Needed</th>
                                  <th scope="col" style="text-align:right">On Pack List</th>
                                  <th scope="col" style="text-align:right">Delta</th>
                                </tr>
                              </thead>
                              <tbody>
                                ${r.gearDemand.map(
                                  (g) => html`
                                    <tr>
                                      <td>
                                        ${
                                          g.deltaToAdd > 0
                                            ? html`<input
                                                type="checkbox"
                                                aria-label="Sync ${g.modelName}"
                                                ?disabled=${!this.canSyncPackList}
                                                .checked=${this.checkedGear.has(g.modelId)}
                                                @change=${(e: Event) => {
                                                  const next = new Set(this.checkedGear);
                                                  if ((e.target as HTMLInputElement).checked) {
                                                    next.add(g.modelId);
                                                  } else {
                                                    next.delete(g.modelId);
                                                  }
                                                  this.checkedGear = next;
                                                }}
                                              />`
                                            : html`<span class="badge badge-ok">OK</span>`
                                        }
                                      </td>
                                      <td>
                                        <strong>${g.modelName}</strong>
                                        <div class="cell-sub">${g.reason}</div>
                                      </td>
                                      <td class="tabular" style="text-align:right">
                                        ${g.peakNeededQty}
                                      </td>
                                      <td class="tabular" style="text-align:right">
                                        ${g.packedQty}
                                      </td>
                                      <td class="tabular" style="text-align:right;font-weight:600">
                                        ${g.deltaToAdd > 0 ? `+${g.deltaToAdd}` : '0'}
                                      </td>
                                    </tr>
                                  `,
                                )}
                              </tbody>
                            </table>
                          </div>`
                    }
                  </div>

                  <div>
                    <h3 style="margin:0 0 0.4rem;font-size:0.94rem">
                      Stands &amp; Mounting (${r.standDemand.length} types — shared stands counted
                      once)
                    </h3>
                    ${
                      r.standDemand.length === 0
                        ? html`<div style="font-size:0.82rem;color:var(--sm-text-muted)">
                            No company-owned stands required yet.
                          </div>`
                        : html`<div
                            class="table-wrap"
                            tabindex="0"
                            role="region"
                            aria-label="Peak Stands Rollup Table"
                          >
                            <table class="patch-table patch-table-compact">
                              <thead>
                                <tr>
                                  <th scope="col" style="width:38px">Sync</th>
                                  <th scope="col">Stand Type &amp; Notes</th>
                                  <th scope="col">Catalog Model to Add</th>
                                  <th scope="col" style="text-align:right">Peak</th>
                                  <th scope="col" style="text-align:right">Packed</th>
                                  <th scope="col" style="text-align:right">Delta</th>
                                </tr>
                              </thead>
                              <tbody>
                                ${r.standDemand.map((s) => {
                                  const selectedMod =
                                    this.selectedStandModel.get(s.standType) ?? '';
                                  const hasExact = s.candidateStandModels.some((c) => c.exactMatch);
                                  return html`
                                    <tr>
                                      <td>
                                        ${
                                          s.deltaToAdd > 0 && s.candidateStandModels.length > 0
                                            ? html`<input
                                                type="checkbox"
                                                aria-label="Sync ${s.label} stands"
                                                ?disabled=${!this.canSyncPackList}
                                                .checked=${this.checkedStands.has(s.standType)}
                                                @change=${(e: Event) => {
                                                  const next = new Set(this.checkedStands);
                                                  if ((e.target as HTMLInputElement).checked) {
                                                    next.add(s.standType);
                                                  } else {
                                                    next.delete(s.standType);
                                                  }
                                                  this.checkedStands = next;
                                                }}
                                              />`
                                            : html`<span
                                                class="badge ${s.deltaToAdd === 0 ? 'badge-ok' : ''}"
                                              >
                                                ${s.standType === 'custom' ? 'Note' : s.deltaToAdd === 0 ? 'OK' : '—'}
                                              </span>`
                                        }
                                      </td>
                                      <td>
                                        <strong>${s.label}</strong>
                                        ${
                                          s.notes.length > 0
                                            ? html`<div class="cell-sub">
                                                Rigging: ${s.notes.join(' · ')}
                                              </div>`
                                            : ''
                                        }
                                      </td>
                                      <td>
                                        ${
                                          s.candidateStandModels.length > 0
                                            ? html`<select
                                                  class="cell-select"
                                                  aria-label="Catalog stand model for ${s.label}"
                                                  ?disabled=${!this.canSyncPackList}
                                                  .value=${selectedMod}
                                                  @change=${(e: Event) => {
                                                    const next = new Map(this.selectedStandModel);
                                                    next.set(
                                                      s.standType,
                                                      (e.target as HTMLSelectElement).value,
                                                    );
                                                    this.selectedStandModel = next;
                                                  }}
                                                >
                                                  ${s.candidateStandModels.map(
                                                    (c) =>
                                                      html`<option
                                                        value=${c.modelId}
                                                        ?selected=${selectedMod === c.modelId}
                                                      >
                                                        ${c.modelName} (${c.availableQty}
                                                        avail${c.exactMatch ? '' : ', alt'})
                                                      </option>`,
                                                  )}
                                                </select>
                                                ${
                                                  !hasExact && s.deltaToAdd > 0
                                                    ? html`<div class="cell-sub">
                                                        No exact catalog match — check to add
                                                        substitute
                                                      </div>`
                                                    : ''
                                                }`
                                            : html`<span
                                                style="color:var(--sm-text-muted);font-size:0.78rem"
                                                >No catalog stand models</span
                                              >`
                                        }
                                      </td>
                                      <td class="tabular" style="text-align:right">
                                        ${s.peakNeededQty}
                                      </td>
                                      <td class="tabular" style="text-align:right">
                                        ${s.packedMatchingQty}
                                      </td>
                                      <td class="tabular" style="text-align:right;font-weight:600">
                                        ${s.deltaToAdd > 0 ? `+${s.deltaToAdd}` : '0'}
                                      </td>
                                    </tr>
                                  `;
                                })}
                              </tbody>
                            </table>
                          </div>`
                    }
                    ${
                      (r.externalStandSummary?.length ?? 0) > 0
                        ? html`<div
                            style="margin-top:0.4rem;font-size:0.78rem;color:var(--sm-text-muted)"
                          >
                            <strong>Venue / Artist provided (not synced to Pack List):</strong>
                            ${r.externalStandSummary
                              .map((s) => {
                                const who = s.owner === 'venue' ? 'Venue' : 'Artist';
                                const note = s.notes.length > 0 ? ` — ${s.notes.join(' · ')}` : '';
                                return `${s.peakNeededQty}× ${s.label} (${who}${note})`;
                              })
                              .join(', ')}
                          </div>`
                        : ''
                    }
                  </div>

                  <div>
                    <h3 style="margin:0 0 0.4rem;font-size:0.94rem">
                      Cable &amp; Trunk Runs (${r.cableRuns.length} verified runs)
                    </h3>
                    ${
                      cableSuggestions.length > 0
                        ? html`<div
                            class="table-wrap"
                            tabindex="0"
                            role="region"
                            aria-label="Peak Cable Runs Rollup Table"
                          >
                            <table class="patch-table patch-table-compact">
                              <thead>
                                <tr>
                                  <th scope="col" style="width:38px">Sync</th>
                                  <th scope="col">Suggested Warehouse Cable</th>
                                  <th scope="col">Covers Peak Unmet Runs</th>
                                  <th scope="col" style="text-align:right">Add Qty</th>
                                </tr>
                              </thead>
                              <tbody>
                                ${cableSuggestions.map(
                                  (cs) => html`
                                    <tr>
                                      <td>
                                        <input
                                          type="checkbox"
                                          aria-label="Sync ${cs.modelName}"
                                          ?disabled=${!this.canSyncPackList}
                                          .checked=${this.checkedCables.has(cs.modelId)}
                                          @change=${(e: Event) => {
                                            const next = new Set(this.checkedCables);
                                            if ((e.target as HTMLInputElement).checked) {
                                              next.add(cs.modelId);
                                            } else {
                                              next.delete(cs.modelId);
                                            }
                                            this.checkedCables = next;
                                          }}
                                        />
                                      </td>
                                      <td><strong>${cs.modelName}</strong></td>
                                      <td style="font-size:0.78rem;color:var(--sm-text-muted)">
                                        ${cs.runs.slice(0, 3).join(', ')}${
                                          cs.runs.length > 3 ? ` +${cs.runs.length - 3} more` : ''
                                        }
                                      </td>
                                      <td class="tabular" style="text-align:right;font-weight:600">
                                        +${cs.quantityToAdd}
                                      </td>
                                    </tr>
                                  `,
                                )}
                              </tbody>
                            </table>
                          </div>`
                        : html`<div style="font-size:0.82rem;color:var(--sm-text-muted)">
                            ${
                              r.cableRuns.every(
                                (c) =>
                                  c.packedMatch.status === 'ok' ||
                                  c.packedMatch.status === 'oversized_warning',
                              )
                                ? 'All patch cable and trunk runs are covered by cables currently on the Event Pack List.'
                                : 'Some cable runs are missing or too short with no matching warehouse cable stock available to auto-add.'
                            }
                          </div>`
                    }
                  </div>
                </div>
              `
        }
        <div slot="footer">
          <button type="button" class="btn btn-sm" @click=${() => this.close()}>Close</button>
          ${
            r && this.canSyncPackList
              ? html`<button
                  type="button"
                  class="btn btn-primary btn-sm"
                  ?disabled=${payload.length === 0 || this.syncing}
                  @click=${() => {
                    this.dispatchEvent(
                      new CustomEvent('sm-sync-rollup', {
                        detail: { items: payload },
                        bubbles: true,
                        composed: true,
                      }),
                    );
                  }}
                >
                  ${
                    this.syncing
                      ? 'Syncing…'
                      : `Sync Selected to Event Pack List (${payload.length} ${payload.length === 1 ? 'line' : 'lines'})`
                  }
                </button>`
              : ''
          }
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-event-patch-rollup-modal')) {
  customElements.define('sm-event-patch-rollup-modal', SmEventPatchRollupModal);
}
