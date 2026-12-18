// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event Plan Gear List panel (`<sm-event-gear-list>`) with equipment picker,
 * searchable Apply Kit picker, inline quantity & notes editing, specific unit
 * pinning, and unified inline Container Child (units + bulk) Exclusions.
 */

import {
  ApiError,
  type AppStateSnapshot,
  type AppStateStore,
  type EventDetailResponse,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { formatItemSource } from '../../../lib/formatters.js';
import { navigateTo } from '../../../routing/router.js';
import {
  collectContainerDescendants,
  renderGearContainerChildren,
  renderGearPinBar,
  resolvePreviewContainerIds,
} from './event-gear-children.js';
import { gearListStyles } from './sm-event-gear-list.css.js';
import { emitToast } from '../../../lib/toast.js';
import '@stagemanifest/ui/define/sm-model-picker';
import '@stagemanifest/ui/define/sm-kit-picker';
import '@stagemanifest/ui/define/sm-confirm-dialog';

/** Event Gear List card with unit pinning, notes, and inline container exclusions. */
export class SmEventGearList extends LitElement {
  public static override styles = [baseControlStyles, gearListStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    detail: { attribute: false },
    isAdmin: { type: Boolean },
    pickModelId: { state: true },
    pickQty: { state: true },
    pickKitId: { state: true },
    pinningItemId: { state: true },
    editingNoteItemId: { state: true },
    draftNote: { state: true },
    pendingPinOverride: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public detail!: EventDetailResponse;
  public isAdmin = false;

  private pickModelId = '';
  private pickQty = 1;
  private pickKitId = '';
  private pinningItemId: string | null = null;
  private editingNoteItemId: string | null = null;
  private draftNote = '';
  private pendingPinOverride: {
    readonly itemId: string;
    readonly unitId: string;
    readonly message: string;
    readonly overrideBlockingIssue: boolean;
    readonly overrideConflict: boolean;
  } | null = null;

  private emitRefresh(): void {
    this.dispatchEvent(new CustomEvent('sm-event-refresh', { bubbles: true, composed: true }));
  }

  private async handleAddItem(): Promise<void> {
    if (!this.pickModelId) return;
    try {
      await this.store.client.events.addEventItem(this.detail.event.id, {
        modelId: this.pickModelId,
        quantity: this.pickQty,
      });
      this.pickModelId = '';
      this.pickQty = 1;
      this.emitRefresh();
      emitToast(this, 'Added item to event', 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to add item', 'error');
    }
  }

  private async handleApplyKit(): Promise<void> {
    if (!this.pickKitId) return;
    const kitName = this.state.kits.find((k) => k.id === this.pickKitId)?.name ?? 'kit';
    try {
      const res = await this.store.client.events.applyKitToEvent(
        this.detail.event.id,
        this.pickKitId,
      );
      this.pickKitId = '';
      this.emitRefresh();
      emitToast(
        this,
        `Applied "${kitName}" (${res.appliedCount} ${res.appliedCount === 1 ? 'item' : 'items'})`,
        'success',
      );
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to apply kit', 'error');
    }
  }

  private async updateQty(itemId: string, quantity: number): Promise<void> {
    try {
      await this.store.client.events.updateEventItem(this.detail.event.id, itemId, { quantity });
      this.emitRefresh();
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to update quantity', 'error');
    }
  }

  private async saveNote(itemId: string): Promise<void> {
    try {
      await this.store.client.events.updateEventItem(this.detail.event.id, itemId, {
        notes: this.draftNote.trim(),
      });
      this.editingNoteItemId = null;
      this.emitRefresh();
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to save note', 'error');
    }
  }

  private async pinUnit(
    itemId: string,
    unitId: string,
    overrides: { overrideBlockingIssue?: boolean; overrideConflict?: boolean } = {},
  ): Promise<void> {
    if (!unitId) return;
    try {
      await this.store.client.events.addEventAssignment(this.detail.event.id, {
        unitId,
        eventItemId: itemId,
        bindingMode: 'pinned',
        ...overrides,
      });
      this.pinningItemId = null;
      this.pendingPinOverride = null;
      this.emitRefresh();
      emitToast(this, 'Pinned unit to gear line', 'success');
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.status === 409 &&
        (err.code === 'blocking_issue_override_required' ||
          err.code === 'conflict_override_required')
      ) {
        this.pendingPinOverride = {
          itemId,
          unitId,
          message: err.message,
          overrideBlockingIssue:
            Boolean(overrides.overrideBlockingIssue) ||
            err.code === 'blocking_issue_override_required',
          overrideConflict:
            Boolean(overrides.overrideConflict) || err.code === 'conflict_override_required',
        };
        return;
      }
      emitToast(this, err instanceof Error ? err.message : 'Failed to pin unit', 'error');
    }
  }

  private async unpinAssignment(assignmentId: string): Promise<void> {
    try {
      await this.store.client.events.deleteEventAssignment(this.detail.event.id, assignmentId);
      this.emitRefresh();
      emitToast(this, 'Unpinned unit', 'info');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to unpin unit', 'error');
    }
  }

  private async toggleUnitExclusion(
    unitId: string,
    assetTag: string,
    existingOvId?: string,
  ): Promise<void> {
    try {
      if (existingOvId) {
        await this.store.client.events.deleteContainerOverride(this.detail.event.id, existingOvId);
        emitToast(this, `Included ${assetTag} in pack list`, 'info');
      } else {
        await this.store.client.events.setContainerOverride(this.detail.event.id, {
          targetUnitId: unitId,
          action: 'exclude',
          reason: 'Excluded for this event',
        });
        emitToast(this, `Excluded ${assetTag} for this event`, 'info');
      }
      this.emitRefresh();
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to update exclusion', 'error');
    }
  }

  private async toggleBulkExclusion(
    bulkId: string,
    label: string,
    existingOvId?: string,
  ): Promise<void> {
    try {
      if (existingOvId) {
        await this.store.client.events.deleteContainerOverride(this.detail.event.id, existingOvId);
        emitToast(this, `Included ${label} in pack list`, 'info');
      } else {
        await this.store.client.events.setContainerOverride(this.detail.event.id, {
          targetBulkStockId: bulkId,
          action: 'exclude',
          reason: 'Excluded for this event',
        });
        emitToast(this, `Excluded ${label} for this event`, 'info');
      }
      this.emitRefresh();
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to update exclusion', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const { items, assignments, containerOverrides } = this.detail;
    const planItems = items.filter((it) => it.source !== 'container_child');
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const assignedUnitIds = new Set(assignments.map((a) => a.unitId));
    const blockingUnitIds = new Set(
      s.issues.filter((i) => i.status === 'open' && i.severity === 'blocking').map((i) => i.unitId),
    );

    return html`
      <div class="card">
        <h2 style="margin:0 0 0.75rem;font-size:1.05rem">Gear List (${planItems.length})</h2>
        ${
          this.isAdmin
            ? html`
                <div
                  style="display:grid;grid-template-columns:1fr 72px auto;gap:0.45rem;margin-bottom:0.75rem;align-items:end"
                >
                  <sm-model-picker
                    accessible-label="Choose equipment model"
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
                        <div
                          style="display:grid;grid-template-columns:1fr auto;gap:0.45rem;margin-bottom:0.75rem;align-items:end"
                        >
                          <sm-kit-picker
                            accessible-label="Apply kit"
                            .kits=${s.kits}
                            .value=${this.pickKitId}
                            placeholder="Apply a gear kit…"
                            empty-label="— Select kit —"
                            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                              this.pickKitId = e.detail.value ?? '';
                            }}
                          ></sm-kit-picker>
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
        ${planItems.map((it) => {
          const m = modelById.get(it.modelId);
          const isSerialized = !m || m.trackingMode === 'serialized';
          const lineAssignments = assignments.filter((a) => a.eventItemId === it.id);
          const pinnedUnitIds = lineAssignments.map((a) => a.unitId);

          const effectiveContainerIds = resolvePreviewContainerIds(m, pinnedUnitIds, s.units);
          const { childUnits: inlineChildren, childBulk: inlineChildBulk } =
            collectContainerDescendants(effectiveContainerIds, s.units, s.bulkStock);

          const pinCandidates = isSerialized
            ? s.units.filter(
                (u) =>
                  u.modelId === it.modelId && u.status !== 'retired' && !assignedUnitIds.has(u.id),
              )
            : [];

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
                            aria-label="Edit note for ${m?.name ?? it.modelId}"
                            @click=${() => {
                              this.editingNoteItemId =
                                this.editingNoteItemId === it.id ? null : it.id;
                              this.draftNote = it.notes ?? '';
                            }}
                          >
                            Note
                          </button>
                          <button
                            type="button"
                            class="btn btn-sm"
                            aria-label="Decrease quantity of ${m?.name ?? it.modelId}"
                            title=${
                              it.quantity <= Math.max(1, lineAssignments.length, it.packedQuantity)
                                ? it.packedQuantity >= it.quantity
                                  ? `Cannot reduce below ${it.packedQuantity} already packed`
                                  : lineAssignments.length >= it.quantity
                                    ? `Unpin units first (${lineAssignments.length} pinned)`
                                    : 'Minimum quantity is 1 (use ✕ to remove)'
                                : 'Decrease quantity'
                            }
                            ?disabled=${it.quantity <= Math.max(1, lineAssignments.length, it.packedQuantity)}
                            @click=${() =>
                              void this.updateQty(
                                it.id,
                                Math.max(
                                  1,
                                  lineAssignments.length,
                                  it.packedQuantity,
                                  it.quantity - 1,
                                ),
                              )}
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
                            @click=${() => void this.updateQty(it.id, it.quantity + 1)}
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
                isSerialized
                  ? renderGearPinBar({
                      item: it,
                      lineAssignments,
                      pinCandidates,
                      unitById,
                      models: s.allModels,
                      isAdmin: this.isAdmin,
                      isPinning: this.pinningItemId === it.id,
                      onStartPin: () => {
                        this.pinningItemId = it.id;
                      },
                      onCancelPin: () => {
                        this.pinningItemId = null;
                      },
                      onPinUnit: (uid) => void this.pinUnit(it.id, uid),
                      onUnpin: (aid) => void this.unpinAssignment(aid),
                    })
                  : ''
              }
              ${
                this.editingNoteItemId === it.id
                  ? html`
                      <div class="note-editor">
                        <input
                          class="input"
                          aria-label="Line note for ${m?.name ?? it.modelId}"
                          placeholder="Line note (e.g. stage left, backup)…"
                          .value=${this.draftNote}
                          @input=${(e: Event) =>
                            (this.draftNote = (e.target as HTMLInputElement).value)}
                          @keydown=${(e: KeyboardEvent) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void this.saveNote(it.id);
                            }
                          }}
                        />
                        <button
                          type="button"
                          class="btn btn-primary btn-sm"
                          @click=${() => void this.saveNote(it.id)}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm"
                          @click=${() => (this.editingNoteItemId = null)}
                        >
                          Cancel
                        </button>
                      </div>
                    `
                  : it.notes
                    ? html`<div class="item-note">Note: ${it.notes}</div>`
                    : ''
              }
              ${renderGearContainerChildren({
                inlineChildren,
                inlineChildBulk,
                containerOverrides,
                blockingUnitIds,
                modelById,
                isAdmin: this.isAdmin,
                onToggleUnitExclusion: (uid, tag, ovId) =>
                  void this.toggleUnitExclusion(uid, tag, ovId),
                onToggleBulkExclusion: (bid, lbl, ovId) =>
                  void this.toggleBulkExclusion(bid, lbl, ovId),
              })}
            </div>
          `;
        })}
      </div>
      <sm-confirm-dialog
        heading="Override Warning &amp; Pin Unit?"
        message=${this.pendingPinOverride?.message ?? ''}
        confirm-label="Override & Pin"
        danger
        ?open=${this.pendingPinOverride !== null}
        @sm-cancel=${() => (this.pendingPinOverride = null)}
        @sm-confirm=${() => {
          const p = this.pendingPinOverride;
          this.pendingPinOverride = null;
          if (p) {
            void this.pinUnit(p.itemId, p.unitId, {
              overrideBlockingIssue: p.overrideBlockingIssue,
              overrideConflict: p.overrideConflict,
            });
          }
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-event-gear-list')) {
  customElements.define('sm-event-gear-list', SmEventGearList);
}
