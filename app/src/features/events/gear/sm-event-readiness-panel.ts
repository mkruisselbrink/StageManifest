// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Actionable Cable & RF Readiness, Availability & Conflicts, and Container Child
 * Overrides panel (`<sm-event-readiness-panel>`) for the Event Plan tab.
 */

import {
  type EmbeddedModelDemandStatus,
  type EventConflict,
  type EventReadinessReport,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { formatDateTime } from '../../../lib/format/datetime.js';
import { navigateTo } from '../../../routing/router.js';
import { emitToast } from '../../../lib/toast.js';
import {
  renderEmbeddedPreflightRow,
  renderEmbeddedReadinessSections,
} from './readiness-embedded.js';
import { eventReadinessPanelStyles } from './sm-event-readiness-panel.css.js';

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
  public static override styles = [baseControlStyles, eventReadinessPanelStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    detail: { attribute: false },
    readiness: { attribute: false },
    conflicts: { attribute: false },
    isAdmin: { type: Boolean },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public detail!: EventDetailResponse;
  public readiness: EventReadinessReport | null = null;
  public conflicts: readonly EventConflict[] = [];
  public isAdmin = false;

  private emitRefresh(): void {
    this.dispatchEvent(new CustomEvent('sm-event-refresh', { bubbles: true, composed: true }));
  }

  private async addEmbeddedModelShortfall(demand: EmbeddedModelDemandStatus): Promise<void> {
    if (demand.shortfall <= 0) return;
    try {
      await this.store.events.addEventItem(this.detail.event.id, {
        modelId: demand.modelId,
        quantity: demand.shortfall,
        source: 'requirement',
      });
      this.emitRefresh();
      emitToast(this, `Added ${demand.shortfall}× ${demand.modelName}`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to add item', 'error');
    }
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
      <div class="readiness-stack">
        <section class="card">
          <div class="readiness-head">
            <h2 class="sm-card-title">Event &amp; Stage Plot Readiness</h2>
            ${
              !s.offlineMode && this.readiness
                ? html`<span class="badge ${this.readiness.isReady ? 'badge-ok' : 'badge-warn'}">
                    ${this.readiness.isReady ? 'Ready' : 'Shortfalls'}
                  </span>`
                : ''
            }
          </div>
          ${
            !s.offlineMode && this.readiness
              ? renderEmbeddedPreflightRow(this.readiness, () =>
                  this.dispatchEvent(
                    new CustomEvent('sm-open-stage-plot-tab', {
                      bubbles: true,
                      composed: true,
                    }),
                  ),
                )
              : ''
          }
          ${
            s.offlineMode
              ? html`<div class="readiness-note-muted">
                  Offline — live cable &amp; RF readiness checks are unavailable until reconnected.
                </div>`
              : this.readiness && this.readiness.items.length > 0
                ? html`
                    ${
                      this.readiness.embeddedModelDemands?.length ||
                      this.readiness.embeddedCableRuns?.length ||
                      this.readiness.embeddedAdvisories?.length
                        ? html`<h3 class="embedded-subhead">Model &amp; Cable Requirements</h3>`
                        : ''
                    }
                    ${this.readiness.items.map((ri) => {
                      const sources = this.requirementSources(ri.kind);
                      return html`
                        <div class="item-row">
                          <div class="sm-min-w-0 sm-flex-1">
                            <strong>${ri.label}</strong>
                            <div class="tabular sm-muted-xs">
                              ${
                                ri.waived > 0
                                  ? html`${ri.netNeeded + ri.waived} needed · ${ri.waived} waived
                                    (house)${ri.covered > 0 ? ` · ${ri.covered} covered` : ''}`
                                  : html`Covered ${ri.covered} / ${ri.netNeeded}`
                              }
                            </div>
                            ${
                              sources.length > 0
                                ? html`<div class="sm-muted-xs">
                                    Required by: ${sources.join(', ')}
                                  </div>`
                                : ''
                            }
                          </div>
                          <div class="readiness-badge-col">
                            <span class="badge ${ri.shortfall === 0 ? 'badge-ok' : 'badge-danger'}">
                              ${ri.shortfall === 0 ? 'OK' : `Short ${ri.shortfall}`}
                            </span>
                            ${
                              this.isAdmin && ri.shortfall > 0
                                ? html`
                                    <div class="no-print readiness-action-row">
                                      ${
                                        ri.candidateModels.length > 0
                                          ? ri.candidateModels.slice(0, 2).map(
                                              (sug) => html`
                                                <button
                                                  type="button"
                                                  class="btn btn-sm"
                                                  @click=${async () => {
                                                    try {
                                                      const cap = Math.max(1, sug.capacityPerUnit);
                                                      const unitsNeeded = Math.ceil(
                                                        ri.shortfall / cap,
                                                      );
                                                      await this.store.events.addEventItem(
                                                        eventId,
                                                        {
                                                          modelId: sug.modelId,
                                                          quantity: Math.max(
                                                            1,
                                                            Math.min(
                                                              unitsNeeded,
                                                              sug.availableQuantity || unitsNeeded,
                                                            ),
                                                          ),
                                                          source: 'requirement',
                                                        },
                                                      );
                                                      this.emitRefresh();
                                                      emitToast(
                                                        this,
                                                        `Added ${sug.modelName}`,
                                                        'success',
                                                      );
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
                                            )
                                          : html`
                                              <button
                                                type="button"
                                                class="link-btn sm-text-xs"
                                                @click=${() => navigateTo('/catalog')}
                                              >
                                                Find in Catalog →
                                              </button>
                                            `
                                      }
                                      <button
                                        type="button"
                                        class="btn btn-sm"
                                        @click=${async () => {
                                          try {
                                            await this.store.events.setWaiver(
                                              eventId,
                                              ri.kind,
                                              ri.waived + ri.shortfall,
                                              'House / venue provided',
                                            );
                                            this.emitRefresh();
                                            emitToast(
                                              this,
                                              `Marked ${ri.label} house-supplied`,
                                              'info',
                                            );
                                          } catch (err) {
                                            emitToast(
                                              this,
                                              err instanceof Error
                                                ? err.message
                                                : 'Failed to waive',
                                              'error',
                                            );
                                          }
                                        }}
                                      >
                                        House-Supplied
                                      </button>
                                    </div>
                                  `
                                : this.isAdmin && ri.waived > 0
                                  ? html`<button
                                      type="button"
                                      class="btn btn-sm no-print"
                                      @click=${async () => {
                                        try {
                                          await this.store.events.deleteWaiver(eventId, ri.kind);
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
                    })}
                  `
                : !this.readiness?.embeddedModelDemands?.length &&
                    !this.readiness?.embeddedCableRuns?.length &&
                    !this.readiness?.embeddedAdvisories?.length
                  ? html`<div class="readiness-note-muted">
                      No cable or wireless requirements on this event yet.
                    </div>`
                  : ''
          }
          ${
            !s.offlineMode && this.readiness
              ? renderEmbeddedReadinessSections({
                  readiness: this.readiness,
                  isAdmin: this.isAdmin,
                  onAddModelShortfall: (m) => void this.addEmbeddedModelShortfall(m),
                  onOpenStagePlot: () =>
                    this.dispatchEvent(
                      new CustomEvent('sm-open-stage-plot-tab', {
                        bubbles: true,
                        composed: true,
                      }),
                    ),
                })
              : ''
          }
        </section>

        <section class="card">
          <h2 class="readiness-section-title">
            Availability &amp; Conflicts${s.offlineMode ? '' : ` (${this.conflicts.length})`}
          </h2>
          ${
            s.offlineMode
              ? html`<div class="readiness-note-muted">
                  Offline — live scheduling conflict checks are unavailable until reconnected.
                </div>`
              : this.conflicts.length === 0
                ? html`<div class="readiness-note-ok">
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
                              ? html`<div class="overlap-line">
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
