// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event Plan Gear List panel (`<sm-event-gear-list>`) with equipment picker,
 * empty-default Apply Kit control, inline quantity adjustment, confirmed removal,
 * and expandable inline Container Child Exclusion disclosures directly beneath
 * pinned rack/container items.
 */

import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { formatItemSource, formatUnitStatus } from '../formatters.js';
import { navigateTo } from '../router.js';

const gearListCss = css`
  .item-row {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.55rem 0;
    border-bottom: 1px solid var(--sm-border);
  }
  .item-row:last-child {
    border-bottom: none;
  }
  .item-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .link-btn {
    background: none;
    border: none;
    padding: 0;
    color: var(--sm-accent);
    cursor: pointer;
    font: inherit;
    font-weight: 500;
    text-align: left;
  }
  .link-btn:hover {
    text-decoration: underline;
  }
  details.child-box {
    margin-left: 0.45rem;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
  details.child-box summary {
    cursor: pointer;
    font-weight: 500;
  }
  .child-list {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    margin-top: 0.35rem;
    padding-left: 0.55rem;
    border-left: 2px solid var(--sm-border);
  }
  .child-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.45rem;
    color: var(--sm-text);
  }
`;

/** Event Gear List card with inline container child exclusions (`<sm-event-gear-list>`). */
export class SmEventGearList extends LitElement {
  public static override styles = [baseControlStyles, gearListCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    detail: { attribute: false },
    isAdmin: { type: Boolean },
    pickModelId: { state: true },
    pickQty: { state: true },
    pickKitId: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public detail!: EventDetailResponse;
  public isAdmin = false;

  private pickModelId = '';
  private pickQty = 1;
  private pickKitId = '';

  private emitRefresh(): void {
    this.dispatchEvent(new CustomEvent('sm-event-refresh', { bubbles: true, composed: true }));
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async handleAddItem(): Promise<void> {
    if (!this.pickModelId) return;
    try {
      await this.store.client.addEventItem(this.detail.event.id, {
        modelId: this.pickModelId,
        quantity: this.pickQty,
      });
      this.pickModelId = '';
      this.pickQty = 1;
      this.emitRefresh();
      this.emitToast('Added item to event', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to add item', 'error');
    }
  }

  private async handleApplyKit(): Promise<void> {
    if (!this.pickKitId) return;
    const kitName = this.state.kits.find((k) => k.id === this.pickKitId)?.name ?? 'kit';
    try {
      const res = await this.store.client.applyKitToEvent(this.detail.event.id, this.pickKitId);
      this.pickKitId = '';
      this.emitRefresh();
      this.emitToast(
        `Applied "${kitName}" (${res.appliedCount} ${res.appliedCount === 1 ? 'item' : 'items'})`,
        'success',
      );
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to apply kit', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const { event, items, assignments, containerOverrides } = this.detail;
    const modelById = new Map(s.models.map((m) => [m.id, m]));

    return html`
      <div class="card">
        <h2 style="margin:0 0 0.75rem;font-size:1.05rem">Gear List (${items.length})</h2>
        ${
          this.isAdmin
            ? html`
                <div
                  style="display:grid;grid-template-columns:1fr 72px auto;gap:0.45rem;margin-bottom:0.75rem;align-items:end"
                >
                  <sm-model-picker
                    .models=${s.models}
                    .value=${this.pickModelId}
                    placeholder="Choose equipment model…"
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      this.pickModelId = e.detail.value ?? '';
                    }}
                  ></sm-model-picker>
                  <input
                    class="input tabular"
                    type="number"
                    min="1"
                    aria-label="Quantity"
                    .value=${String(this.pickQty)}
                    @input=${(e: Event) => {
                      this.pickQty = Math.max(1, Number((e.target as HTMLInputElement).value) || 1);
                    }}
                  />
                  <button
                    type="button"
                    class="btn btn-primary"
                    ?disabled=${!this.pickModelId}
                    @click=${() => void this.handleAddItem()}
                  >
                    Add
                  </button>
                </div>
                ${
                  s.kits.length > 0
                    ? html`
                        <div style="display:flex;gap:0.45rem;margin-bottom:0.75rem">
                          <select
                            class="select"
                            aria-label="Apply kit"
                            .value=${this.pickKitId}
                            @change=${(e: Event) => {
                              this.pickKitId = (e.target as HTMLSelectElement).value;
                            }}
                          >
                            <option value="">— Apply a gear kit… —</option>
                            ${s.kits.map(
                              (k) =>
                                html`<option value=${k.id} ?selected=${k.id === this.pickKitId}>
                                  ${k.name}
                                </option>`,
                            )}
                          </select>
                          <button
                            type="button"
                            class="btn"
                            style="white-space:nowrap"
                            ?disabled=${!this.pickKitId}
                            @click=${() => void this.handleApplyKit()}
                          >
                            Apply Kit
                          </button>
                        </div>
                      `
                    : ''
                }
              `
            : ''
        }
        ${items.map((it) => {
          const m = modelById.get(it.modelId);
          const pinnedUnitIds = assignments
            .filter((a) => a.eventItemId === it.id)
            .map((a) => a.unitId);
          const inlineChildren = s.units.filter(
            (u) => u.parentUnitId && pinnedUnitIds.includes(u.parentUnitId),
          );
          const excludedCount = inlineChildren.filter((cu) =>
            containerOverrides.some((o) => o.action === 'exclude' && o.targetUnitId === cu.id),
          ).length;

          return html`
            <div class="item-row">
              <div class="item-top">
                <div style="display:flex;align-items:center;gap:0.35rem;flex-wrap:wrap">
                  <button
                    type="button"
                    class="link-btn"
                    @click=${() => navigateTo(`/models/${encodeURIComponent(it.modelId)}`)}
                  >
                    ${m?.name ?? it.modelId}
                  </button>
                  <span class="badge">${formatItemSource(it.source)}</span>
                </div>
                <div style="display:flex;align-items:center;gap:0.35rem">
                  ${
                    this.isAdmin
                      ? html`
                          <button
                            type="button"
                            class="btn btn-sm"
                            aria-label="Decrease quantity of ${m?.name ?? it.modelId}"
                            ?disabled=${it.quantity <= 1}
                            @click=${async () => {
                              await this.store.client.updateEventItem(event.id, it.id, {
                                quantity: Math.max(1, it.quantity - 1),
                              });
                              this.emitRefresh();
                            }}
                          >
                            −
                          </button>
                          <span class="tabular" style="min-width:26px;text-align:center">
                            ×${it.quantity}
                          </span>
                          <button
                            type="button"
                            class="btn btn-sm"
                            aria-label="Increase quantity of ${m?.name ?? it.modelId}"
                            @click=${async () => {
                              await this.store.client.updateEventItem(event.id, it.id, {
                                quantity: it.quantity + 1,
                              });
                              this.emitRefresh();
                            }}
                          >
                            +
                          </button>
                          <button
                            type="button"
                            class="btn btn-sm"
                            aria-label="Remove ${m?.name ?? it.modelId} from event"
                            @click=${() =>
                              this.dispatchEvent(
                                new CustomEvent('sm-request-remove-item', {
                                  detail: { itemId: it.id },
                                  bubbles: true,
                                  composed: true,
                                }),
                              )}
                          >
                            ✕
                          </button>
                        `
                      : html`<span class="tabular">×${it.quantity}</span>`
                  }
                </div>
              </div>
              ${
                inlineChildren.length > 0
                  ? html`
                      <details class="child-box">
                        <summary>
                          Contains ${inlineChildren.length}
                          unit${inlineChildren.length === 1 ? '' : 's'}
                          ${excludedCount > 0 ? ` (${excludedCount} excluded)` : ''}
                        </summary>
                        <div class="child-list">
                          ${inlineChildren.map((cu) => {
                            const ov = containerOverrides.find(
                              (o) => o.action === 'exclude' && o.targetUnitId === cu.id,
                            );
                            return html`
                              <div class="child-row">
                                <span>
                                  <strong class="mono">${cu.assetTag}</strong>
                                  ${cu.name ?? modelById.get(cu.modelId)?.name ?? ''}
                                  ${
                                    cu.status !== 'available'
                                      ? html`<span class="badge badge-warning">
                                          ${formatUnitStatus(cu.status)}
                                        </span>`
                                      : ''
                                  }
                                  ${ov ? html`<span class="badge badge-warning">Excluded</span>` : ''}
                                </span>
                                ${
                                  this.isAdmin
                                    ? html`<button
                                        type="button"
                                        class="btn btn-sm"
                                        style="padding:0.12rem 0.45rem;font-size:0.76rem"
                                        @click=${async () => {
                                          if (ov) {
                                            await this.store.client.deleteContainerOverride(
                                              event.id,
                                              ov.id,
                                            );
                                            this.emitToast(
                                              `Included ${cu.assetTag} in pack list`,
                                              'info',
                                            );
                                          } else {
                                            await this.store.client.setContainerOverride(event.id, {
                                              targetUnitId: cu.id,
                                              action: 'exclude',
                                              reason: 'Excluded for this event',
                                            });
                                            this.emitToast(
                                              `Excluded ${cu.assetTag} for this event`,
                                              'info',
                                            );
                                          }
                                          this.emitRefresh();
                                        }}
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
                    `
                  : ''
              }
            </div>
          `;
        })}
      </div>
    `;
  }
}

if (!customElements.get('sm-event-gear-list')) {
  customElements.define('sm-event-gear-list', SmEventGearList);
}
