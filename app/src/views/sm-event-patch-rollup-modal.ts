// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Cross-Act Peak Inventory Rollup & Pack List Sync preview modal
 * (`<sm-event-patch-rollup-modal>`): shows peak gear, unified stand demand, and
 * length-verified cable/trunk runs with per-row checkboxes for safe additive sync.
 */

import type { EventPatchRollup, StageEvent } from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';

/** Cross-act peak gear, stand, and cable rollup preview + pack-list sync modal. */
export class SmEventPatchRollupModal extends LitElement {
  public static override styles = [baseControlStyles, eventPatchStyles];

  public static override properties = {
    open: { type: Boolean },
    event: { attribute: false },
    rollup: { attribute: false },
    canSyncPackList: { type: Boolean },
    checkedGear: { state: true },
    checkedStands: { state: true },
    selectedStandModel: { state: true },
    checkedCables: { state: true },
    syncing: { state: true },
  };

  public open = false;
  public event: StageEvent | null = null;
  public rollup: EventPatchRollup | null = null;
  public canSyncPackList = false;

  private checkedGear = new Set<string>();
  private checkedStands = new Set<string>();
  private selectedStandModel = new Map<string, string>();
  private checkedCables = new Set<string>();
  private syncing = false;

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
        if (s.deltaToAdd > 0 && best) nextStands.add(s.standType);
      }
      this.checkedStands = nextStands;
      this.selectedStandModel = nextStandMod;

      const nextCables = new Set<string>();
      for (const sug of this.getCableSuggestions()) {
        nextCables.add(sug.modelId);
      }
      this.checkedCables = nextCables;
      this.syncing = false;
    }
  }

  private getCableSuggestions(): Array<{
    readonly modelId: string;
    readonly modelName: string;
    readonly quantityToAdd: number;
    readonly runs: readonly string[];
  }> {
    if (!this.rollup) return [];
    const byModel = new Map<string, { modelName: string; quantityToAdd: number; runs: string[] }>();
    for (const run of this.rollup.cableRuns) {
      if (run.packedMatch.status === 'ok' || run.packedMatch.status === 'oversized_warning') {
        continue;
      }
      const fb = run.warehouseFallback;
      if (!fb?.matchedModelId) continue;
      const entry = byModel.get(fb.matchedModelId) ?? {
        modelName: fb.matchedModelName ?? fb.matchedModelId,
        quantityToAdd: 0,
        runs: [],
      };
      entry.quantityToAdd += 1;
      entry.runs.push(`${run.label} (${run.requiredLengthFt} ft)`);
      byModel.set(fb.matchedModelId, entry);
    }
    return [...byModel.entries()].map(([modelId, v]) => ({ modelId, ...v }));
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
    for (const c of this.getCableSuggestions()) {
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

  protected override render() {
    const r = this.rollup;
    const cableSuggestions = this.getCableSuggestions();
    const payload = this.collectSyncPayload();

    return html`
      <sm-modal
        heading="Cross-Act Peak Rollup &amp; Pack List Sync"
        ?open=${this.open}
        @sm-close=${() => this.close()}
      >
        ${
          !r
            ? html`<div>Loading rollup…</div>`
            : html`
                <div class="patch-stack">
                  <div style="font-size:0.84rem;color:var(--sm-text-muted)">
                    Aggregates peak concurrent demand across all acts (<code
                      >devices + shared house + sum(dedicated) + max(reusable)</code
                    >). Syncing is strictly additive and never reduces manually packed lines.
                  </div>

                  ${
                    !this.canSyncPackList
                      ? html`<div class="val-banner has-warnings" style="font-size:0.82rem">
                          Pack List Sync is available while the event is <strong>Planned</strong> or
                          <strong>Packing</strong> (current status:
                          <strong>${this.event?.status ?? 'locked'}</strong>).
                        </div>`
                      : ''
                  }

                  <div>
                    <h3 style="margin:0 0 0.4rem;font-size:0.94rem">
                      Gear &amp; Patch Devices (${r.gearDemand.length})
                    </h3>
                    ${
                      r.gearDemand.length === 0
                        ? html`<div style="font-size:0.82rem;color:var(--sm-text-muted)">
                            No company-owned gear assigned to patch rows yet.
                          </div>`
                        : html`<div class="table-wrap">
                            <table class="patch-table" style="min-width:520px">
                              <thead>
                                <tr>
                                  <th style="width:34px">Sync</th>
                                  <th>Model</th>
                                  <th style="text-align:right">Peak Needed</th>
                                  <th style="text-align:right">On Pack List</th>
                                  <th style="text-align:right">Delta</th>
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
                        : html`<div class="table-wrap">
                            <table class="patch-table" style="min-width:520px">
                              <thead>
                                <tr>
                                  <th style="width:34px">Sync</th>
                                  <th>Stand Type &amp; Notes</th>
                                  <th>Catalog Model to Add</th>
                                  <th style="text-align:right">Peak</th>
                                  <th style="text-align:right">Packed</th>
                                  <th style="text-align:right">Delta</th>
                                </tr>
                              </thead>
                              <tbody>
                                ${r.standDemand.map((s) => {
                                  const selectedMod =
                                    this.selectedStandModel.get(s.standType) ?? '';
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
                                              </select>`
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
                  </div>

                  <div>
                    <h3 style="margin:0 0 0.4rem;font-size:0.94rem">
                      Cable &amp; Trunk Runs (${r.cableRuns.length} verified runs)
                    </h3>
                    ${
                      cableSuggestions.length > 0
                        ? html`<div class="table-wrap">
                            <table class="patch-table" style="min-width:480px">
                              <thead>
                                <tr>
                                  <th style="width:34px">Sync</th>
                                  <th>Suggested Warehouse Cable</th>
                                  <th>Covers Unmet Runs</th>
                                  <th style="text-align:right">Add Qty</th>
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

                  <div class="toolbar-row" style="justify-content:flex-end">
                    <button type="button" class="btn btn-sm" @click=${() => this.close()}>
                      Close
                    </button>
                    ${
                      this.canSyncPackList
                        ? html`<button
                            type="button"
                            class="btn btn-primary btn-sm"
                            ?disabled=${payload.length === 0 || this.syncing}
                            @click=${() => {
                              this.syncing = true;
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
                                : `Sync Selected to Event Pack List (${payload.length})`
                            }
                          </button>`
                        : ''
                    }
                  </div>
                </div>
              `
        }
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-event-patch-rollup-modal')) {
  customElements.define('sm-event-patch-rollup-modal', SmEventPatchRollupModal);
}
