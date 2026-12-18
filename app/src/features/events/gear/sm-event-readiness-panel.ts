// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Actionable Cable & RF Readiness, Availability & Conflicts, and Container Child
 * Overrides panel (`<sm-event-readiness-panel>`) for the Event Plan tab.
 */

import {
  getRequirementLabel,
  type EventConflict,
  type EventReadinessReport,
} from '@stagemanifest/core';
import type {
  AppStateSnapshot,
  AppStateStore,
  EventDetailResponse,
  EventReadinessPatchSummary,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import { formatDateTime } from '../../../lib/formatters.js';
import { navigateTo } from '../../../routing/router.js';
import { emitToast } from '../../../lib/toast.js';

const panelCss = css`
  .item-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.6rem;
    padding: 0.55rem 0.65rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .item-row:last-child {
    border-bottom: none;
  }
`;

function conflictBadgeLabel(
  kind: EventConflict['kind'],
  hasOverlaps = true,
  severity: EventConflict['severity'] = 'error',
): string {
  switch (kind) {
    case 'unit_double_booked':
      return 'Overbooked';
    case 'model_stock_shortfall':
      return hasOverlaps ? 'Overbooked' : 'Shortage';
    case 'unit_unavailable_status':
      return 'Unavailable';
    case 'unit_open_issue':
      return severity === 'error' ? 'Blocking Issue' : 'Open Issue';
    case 'event_overdue':
      return 'Overdue';
    case 'loose_bulk_requires_trunk':
      return 'Warning';
  }
}

/** Readiness (with provenance, house waivers, quick-add suggestions), conflicts & container overrides. */
export class SmEventReadinessPanel extends LitElement {
  public static override styles = [baseControlStyles, panelCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    detail: { attribute: false },
    readiness: { attribute: false },
    patchSummary: { attribute: false },
    conflicts: { attribute: false },
    isAdmin: { type: Boolean },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public detail!: EventDetailResponse;
  public readiness: EventReadinessReport | null = null;
  public patchSummary: EventReadinessPatchSummary | null = null;
  public conflicts: readonly EventConflict[] = [];
  public isAdmin = false;

  private emitRefresh(): void {
    this.dispatchEvent(new CustomEvent('sm-event-refresh', { bubbles: true, composed: true }));
  }

  private requirementSources(kind: string): string[] {
    const modelById = new Map(this.state.allModels.map((m) => [m.id, m]));
    const sources: string[] = [];
    for (const it of this.detail.items) {
      const m = modelById.get(it.modelId);
      if (!m) continue;
      for (const r of m.requirements.items) {
        if (r.kind === kind) {
          sources.push(`${m.name} ×${it.quantity}`);
        }
      }
    }
    return sources;
  }

  protected override render() {
    const s = this.state;
    const eventId = this.detail.event.id;
    const eventById = new Map(s.events.map((e) => [e.id, e]));

    return html`
      <div style="display:flex;flex-direction:column;gap:1rem">
        <section class="card">
          <div
            style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem"
          >
            <h2 style="margin:0;font-size:1.05rem">Cable &amp; RF Readiness</h2>
            ${
              !s.offlineMode && this.readiness
                ? html`<span class="badge ${this.readiness.isReady ? 'badge-ok' : 'badge-warn'}">
                    ${this.readiness.isReady ? 'Ready' : 'Shortfalls'}
                  </span>`
                : ''
            }
          </div>
          ${
            !s.offlineMode &&
            this.patchSummary &&
            (this.patchSummary.supersededCableKinds.length > 0 ||
              this.patchSummary.errorCount > 0 ||
              this.patchSummary.warningCount > 0)
              ? html`<div
                  class="item-row"
                  style="background:color-mix(in srgb, var(--sm-accent) 7%, var(--sm-surface));border-radius:6px;margin-bottom:0.5rem"
                >
                  <div style="min-width:0;flex:1">
                    <strong>Length-Verified in Patch List</strong>
                    <div style="font-size:0.8rem;color:var(--sm-text-muted);margin-top:0.15rem">
                      ${
                        this.patchSummary.supersededCableKinds.length > 0
                          ? html`${this.patchSummary.supersededCableKinds
                              .map((k) => getRequirementLabel(k))
                              .join(', ')}
                            (${this.patchSummary.totalCableRuns}
                            run${this.patchSummary.totalCableRuns === 1 ? '' : 's'}) are verified by
                            exact connector &amp; length in the Patch List (not double-counted
                            here).`
                          : html`${this.patchSummary.totalCableRuns} cable
                            run${this.patchSummary.totalCableRuns === 1 ? '' : 's'} checked in the
                            Patch List.`
                      }
                    </div>
                  </div>
                  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:0.3rem">
                    <span
                      class="badge ${this.patchSummary.errorCount > 0 ? 'badge-danger' : this.patchSummary.warningCount > 0 ? 'badge-warn' : 'badge-ok'}"
                    >
                      ${
                        this.patchSummary.errorCount > 0
                          ? `${this.patchSummary.errorCount} error${this.patchSummary.errorCount === 1 ? '' : 's'}`
                          : this.patchSummary.warningCount > 0
                            ? `${this.patchSummary.warningCount} warning${this.patchSummary.warningCount === 1 ? '' : 's'}`
                            : 'Verified'
                      }
                    </span>
                    <button
                      type="button"
                      class="btn btn-sm no-print"
                      @click=${() =>
                        this.dispatchEvent(
                          new CustomEvent('sm-open-patch-tab', { bubbles: true, composed: true }),
                        )}
                    >
                      Open Patch List →
                    </button>
                  </div>
                </div>`
              : ''
          }
          ${
            s.offlineMode
              ? html`<div style="color:var(--sm-text-muted);font-size:0.88rem">
                  Offline — live cable &amp; RF readiness checks are unavailable until reconnected.
                </div>`
              : this.readiness && this.readiness.items.length > 0
                ? this.readiness.items.map((ri) => {
                    const sources = this.requirementSources(ri.kind);
                    return html`
                      <div class="item-row">
                        <div style="min-width:0;flex:1">
                          <strong>${ri.label}</strong>
                          <div class="tabular" style="font-size:0.8rem;color:var(--sm-text-muted)">
                            ${
                              ri.waived > 0
                                ? html`${ri.netNeeded + ri.waived} needed · ${ri.waived} waived
                                  (house)${ri.covered > 0 ? ` · ${ri.covered} covered` : ''}`
                                : html`Covered ${ri.covered} / ${ri.netNeeded}`
                            }
                          </div>
                          ${
                            sources.length > 0
                              ? html`<div style="font-size:0.78rem;color:var(--sm-text-muted)">
                                  Required by: ${sources.join(', ')}
                                </div>`
                              : ''
                          }
                          ${
                            this.isAdmin && ri.shortfall > 0 && ri.candidateModels.length > 0
                              ? html`
                                  <div
                                    class="no-print"
                                    style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-top:0.35rem"
                                  >
                                    ${ri.candidateModels.slice(0, 2).map(
                                      (sug) => html`
                                        <button
                                          type="button"
                                          class="btn btn-sm"
                                          @click=${async () => {
                                            try {
                                              const cap = Math.max(1, sug.capacityPerUnit);
                                              const unitsNeeded = Math.ceil(ri.shortfall / cap);
                                              await this.store.client.events.addEventItem(eventId, {
                                                modelId: sug.modelId,
                                                quantity: Math.max(
                                                  1,
                                                  Math.min(
                                                    unitsNeeded,
                                                    sug.availableQuantity || unitsNeeded,
                                                  ),
                                                ),
                                                source: 'requirement',
                                              });
                                              this.emitRefresh();
                                              emitToast(this, `Added ${sug.modelName}`, 'success');
                                            } catch (err) {
                                              emitToast(
                                                this,
                                                err instanceof Error
                                                  ? err.message
                                                  : 'Failed to add item',
                                                'error',
                                              );
                                            }
                                          }}
                                        >
                                          + Add ${sug.modelName}
                                          ${
                                            sug.introducesRequirements.length > 0
                                              ? ` (+needs ${sug.introducesRequirements.map((r) => r.label).join(', ')})`
                                              : ''
                                          }
                                        </button>
                                      `,
                                    )}
                                  </div>
                                `
                              : ''
                          }
                        </div>
                        <div
                          style="display:flex;flex-direction:column;align-items:flex-end;gap:0.35rem"
                        >
                          <span class="badge ${ri.shortfall === 0 ? 'badge-ok' : 'badge-danger'}">
                            ${ri.shortfall === 0 ? 'OK' : `Short ${ri.shortfall}`}
                          </span>
                          ${
                            this.isAdmin && ri.shortfall > 0
                              ? html`<button
                                  type="button"
                                  class="btn btn-sm no-print"
                                  @click=${async () => {
                                    try {
                                      await this.store.client.events.setWaiver(
                                        eventId,
                                        ri.kind,
                                        ri.waived + ri.shortfall,
                                        'House / venue provided',
                                      );
                                      this.emitRefresh();
                                      emitToast(
                                        this,
                                        `Waived ${ri.label} (house provided)`,
                                        'info',
                                      );
                                    } catch (err) {
                                      emitToast(
                                        this,
                                        err instanceof Error ? err.message : 'Failed to waive',
                                        'error',
                                      );
                                    }
                                  }}
                                >
                                  Waive (House)
                                </button>`
                              : this.isAdmin && ri.waived > 0
                                ? html`<button
                                    type="button"
                                    class="btn btn-sm no-print"
                                    @click=${async () => {
                                      try {
                                        await this.store.client.events.deleteWaiver(
                                          eventId,
                                          ri.kind,
                                        );
                                        this.emitRefresh();
                                        emitToast(this, `Cleared waiver for ${ri.label}`, 'info');
                                      } catch (err) {
                                        emitToast(
                                          this,
                                          err instanceof Error
                                            ? err.message
                                            : 'Failed to clear waiver',
                                          'error',
                                        );
                                      }
                                    }}
                                  >
                                    Clear Waiver
                                  </button>`
                                : ''
                          }
                        </div>
                      </div>
                    `;
                  })
                : html`<div style="color:var(--sm-text-muted);font-size:0.88rem">
                    No cable or wireless requirements on this event yet.
                  </div>`
          }
        </section>

        <section class="card">
          <h2 style="margin:0 0 0.6rem;font-size:1.05rem">
            Availability &amp; Conflicts${s.offlineMode ? '' : ` (${this.conflicts.length})`}
          </h2>
          ${
            s.offlineMode
              ? html`<div style="color:var(--sm-text-muted);font-size:0.88rem">
                  Offline — live scheduling conflict checks are unavailable until reconnected.
                </div>`
              : this.conflicts.length === 0
                ? html`<div style="color:var(--sm-success);font-size:0.88rem">
                    No scheduling conflicts or blocking unit issues.
                  </div>`
                : this.conflicts.map((c) => {
                    const otherEvents = (c.conflictingEventIds ?? [])
                      .filter((id) => id !== eventId)
                      .map((id) => eventById.get(id))
                      .filter((e): e is NonNullable<typeof e> => Boolean(e));
                    return html`
                      <div class="item-row">
                        <div>
                          <div>
                            ${c.message}${
                              c.overdueSince
                                ? ` (ended ${formatDateTime(c.overdueSince, s.instanceTimezone)})`
                                : ''
                            }
                          </div>
                          ${
                            otherEvents.length > 0
                              ? html`<div style="font-size:0.8rem;margin-top:0.2rem">
                                  Overlaps with:
                                  ${otherEvents.map(
                                    (ev, idx) => html`
                                      ${idx > 0 ? ', ' : ''}
                                      <button
                                        type="button"
                                        class="link-btn"
                                        @click=${() =>
                                          navigateTo(`/events/${encodeURIComponent(ev.id)}`)}
                                      >
                                        ${ev.name}
                                      </button>
                                    `,
                                  )}
                                </div>`
                              : ''
                          }
                        </div>
                        <span
                          class="badge ${c.severity === 'error' ? 'badge-danger' : 'badge-warn'}"
                        >
                          ${conflictBadgeLabel(c.kind, otherEvents.length > 0, c.severity)}
                        </span>
                      </div>
                    `;
                  })
          }
        </section>
      </div>
    `;
  }
}

if (!customElements.get('sm-event-readiness-panel')) {
  customElements.define('sm-event-readiness-panel', SmEventReadinessPanel);
}
