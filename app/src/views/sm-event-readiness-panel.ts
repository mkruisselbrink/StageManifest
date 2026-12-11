// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Actionable Cable & RF Readiness, Availability & Conflicts, and Container Child
 * Overrides panel (`<sm-event-readiness-panel>`) for the Event Plan tab.
 */

import type { EventConflict, EventReadinessReport } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { formatUnitStatus } from '../formatters.js';
import { navigateTo } from '../router.js';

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
  .link-btn {
    background: none;
    border: none;
    padding: 0;
    color: var(--sm-accent);
    cursor: pointer;
    font: inherit;
    font-weight: 600;
    text-decoration: underline;
  }
`;

function conflictBadgeLabel(kind: EventConflict['kind'], hasOverlaps = true): string {
  switch (kind) {
    case 'unit_double_booked':
      return 'Overbooked';
    case 'model_stock_shortfall':
      return hasOverlaps ? 'Overbooked' : 'Shortage';
    case 'unit_unavailable_status':
      return 'Unavailable';
    case 'unit_open_issue':
      return 'Blocking Issue';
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

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private requirementSources(kind: string): string[] {
    const modelById = new Map(this.state.models.map((m) => [m.id, m]));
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
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const eventById = new Map(s.events.map((e) => [e.id, e]));

    // Find container children present on this event (via pinned/container models)
    const eventModelIds = new Set(this.detail.items.map((i) => i.modelId));
    const containerUnitsOnEvent = s.units.filter(
      (u) => eventModelIds.has(u.modelId) && modelById.get(u.modelId)?.isContainer,
    );
    const containerChildUnits = s.units.filter(
      (u) => u.parentUnitId && containerUnitsOnEvent.some((c) => c.id === u.parentUnitId),
    );
    const overrideByUnitId = new Map(
      this.detail.containerOverrides.filter((o) => o.targetUnitId).map((o) => [o.targetUnitId!, o]),
    );

    return html`
      <div style="display:flex;flex-direction:column;gap:1rem">
        <section class="card">
          <div
            style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem"
          >
            <h2 style="margin:0;font-size:1.05rem">Cable &amp; RF Readiness</h2>
            ${
              this.readiness
                ? html`<span
                    class="badge ${this.readiness.isReady ? 'badge-success' : 'badge-warning'}"
                  >
                    ${this.readiness.isReady ? 'Ready' : 'Shortfalls'}
                  </span>`
                : ''
            }
          </div>
          ${
            this.readiness && this.readiness.items.length > 0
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
                                          await this.store.client.addEventItem(eventId, {
                                            modelId: sug.modelId,
                                            quantity: Math.min(
                                              ri.shortfall,
                                              sug.availableQuantity || ri.shortfall,
                                            ),
                                            source: 'requirement',
                                          });
                                          this.emitRefresh();
                                          this.emitToast(`Added ${sug.modelName}`, 'success');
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
                        <span
                          class="badge ${ri.shortfall === 0 ? 'badge-success' : 'badge-danger'}"
                        >
                          ${ri.shortfall === 0 ? 'OK' : `Short ${ri.shortfall}`}
                        </span>
                        ${
                          this.isAdmin && ri.shortfall > 0
                            ? html`<button
                                type="button"
                                class="btn btn-sm no-print"
                                @click=${async () => {
                                  await this.store.client.setWaiver(
                                    eventId,
                                    ri.kind,
                                    ri.waived + ri.shortfall,
                                    'House / venue provided',
                                  );
                                  this.emitRefresh();
                                  this.emitToast(`Waived ${ri.label} (house provided)`, 'info');
                                }}
                              >
                                Waive (House)
                              </button>`
                            : this.isAdmin && ri.waived > 0
                              ? html`<button
                                  type="button"
                                  class="btn btn-sm no-print"
                                  @click=${async () => {
                                    await this.store.client.deleteWaiver(eventId, ri.kind);
                                    this.emitRefresh();
                                    this.emitToast(`Cleared waiver for ${ri.label}`, 'info');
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
            Availability &amp; Conflicts (${this.conflicts.length})
          </h2>
          ${
            this.conflicts.length === 0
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
                        <div>${c.message}</div>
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
                        class="badge ${c.severity === 'error' ? 'badge-danger' : 'badge-warning'}"
                      >
                        ${conflictBadgeLabel(c.kind, otherEvents.length > 0)}
                      </span>
                    </div>
                  `;
                })
          }
        </section>

        ${
          this.isAdmin && containerChildUnits.length > 0
            ? html`
                <section class="card no-print">
                  <h2 style="margin:0 0 0.5rem;font-size:1rem">
                    Container Children &amp; Exclusions (${containerChildUnits.length})
                  </h2>
                  <p style="margin:0 0 0.5rem;font-size:0.8rem;color:var(--sm-text-muted)">
                    Exclude specific mounted/stored children from this event's pack list without
                    unmounting them from the rack.
                  </p>
                  ${containerChildUnits.map((u) => {
                    const ov = overrideByUnitId.get(u.id);
                    const m = modelById.get(u.modelId);
                    const parent = u.parentUnitId
                      ? s.units.find((p) => p.id === u.parentUnitId)
                      : null;
                    const hasBlocking = s.issues.some(
                      (i) => i.unitId === u.id && i.status === 'open' && i.severity === 'blocking',
                    );
                    return html`
                      <div class="item-row">
                        <div>
                          <div style="display:flex;align-items:center;gap:0.35rem;flex-wrap:wrap">
                            <strong class="mono">${u.assetTag}</strong>
                            <span>${u.name ?? m?.name ?? ''}</span>
                            ${ov ? html`<span class="badge badge-warning">Excluded</span>` : ''}
                            ${
                              u.status !== 'available'
                                ? html`<span class="badge badge-warning">
                                    ${formatUnitStatus(u.status)}
                                  </span>`
                                : ''
                            }
                            ${
                              hasBlocking
                                ? html`<span class="badge badge-danger">Blocking Issue</span>`
                                : ''
                            }
                          </div>
                          ${
                            parent
                              ? html`<div style="font-size:0.78rem;color:var(--sm-text-muted)">
                                  In ${parent.assetTag}${parent.name ? ` · ${parent.name}` : ''}
                                </div>`
                              : ''
                          }
                        </div>
                        <button
                          type="button"
                          class="btn btn-sm"
                          @click=${async () => {
                            if (ov) {
                              await this.store.client.deleteContainerOverride(eventId, ov.id);
                              this.emitToast(`Included ${u.assetTag} in pack list`, 'info');
                            } else {
                              await this.store.client.setContainerOverride(eventId, {
                                targetUnitId: u.id,
                                action: 'exclude',
                                reason: 'Excluded for this event',
                              });
                              this.emitToast(`Excluded ${u.assetTag} for this event`, 'info');
                            }
                            this.emitRefresh();
                          }}
                        >
                          ${ov ? 'Restore' : 'Exclude'}
                        </button>
                      </div>
                    `;
                  })}
                </section>
              `
            : ''
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-event-readiness-panel')) {
  customElements.define('sm-event-readiness-panel', SmEventReadinessPanel);
}
