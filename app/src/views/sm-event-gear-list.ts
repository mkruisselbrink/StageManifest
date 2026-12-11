// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event Plan Gear List panel (`<sm-event-gear-list>`) with equipment picker,
 * searchable Apply Kit picker, inline quantity & notes editing, specific unit
 * pinning, and unified inline Container Child (units + bulk) Exclusions.
 */

import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { formatItemSource } from '../formatters.js';
import { navigateTo } from '../router.js';
import { renderGearContainerChildren } from './sm-event-gear-children.js';
import { gearListStyles } from './sm-event-gear-list.css.js';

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

  private async updateQty(itemId: string, quantity: number): Promise<void> {
    try {
      await this.store.client.updateEventItem(this.detail.event.id, itemId, { quantity });
      this.emitRefresh();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to update quantity', 'error');
    }
  }

  private async saveNote(itemId: string): Promise<void> {
    try {
      await this.store.client.updateEventItem(this.detail.event.id, itemId, {
        notes: this.draftNote.trim(),
      });
      this.editingNoteItemId = null;
      this.emitRefresh();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to save note', 'error');
    }
  }

  private async pinUnit(itemId: string, unitId: string): Promise<void> {
    if (!unitId) return;
    try {
      await this.store.client.addEventAssignment(this.detail.event.id, {
        unitId,
        eventItemId: itemId,
        bindingMode: 'pinned',
      });
      this.pinningItemId = null;
      this.emitRefresh();
      this.emitToast('Pinned unit to gear line', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to pin unit', 'error');
    }
  }

  private async unpinAssignment(assignmentId: string): Promise<void> {
    try {
      await this.store.client.deleteEventAssignment(this.detail.event.id, assignmentId);
      this.emitRefresh();
      this.emitToast('Unpinned unit', 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to unpin unit', 'error');
    }
  }

  private async toggleUnitExclusion(
    unitId: string,
    assetTag: string,
    existingOvId?: string,
  ): Promise<void> {
    try {
      if (existingOvId) {
        await this.store.client.deleteContainerOverride(this.detail.event.id, existingOvId);
        this.emitToast(`Included ${assetTag} in pack list`, 'info');
      } else {
        await this.store.client.setContainerOverride(this.detail.event.id, {
          targetUnitId: unitId,
          action: 'exclude',
          reason: 'Excluded for this event',
        });
        this.emitToast(`Excluded ${assetTag} for this event`, 'info');
      }
      this.emitRefresh();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to update exclusion', 'error');
    }
  }

  private async toggleBulkExclusion(
    bulkId: string,
    label: string,
    existingOvId?: string,
  ): Promise<void> {
    try {
      if (existingOvId) {
        await this.store.client.deleteContainerOverride(this.detail.event.id, existingOvId);
        this.emitToast(`Included ${label} in pack list`, 'info');
      } else {
        await this.store.client.setContainerOverride(this.detail.event.id, {
          targetBulkStockId: bulkId,
          action: 'exclude',
          reason: 'Excluded for this event',
        });
        this.emitToast(`Excluded ${label} for this event`, 'info');
      }
      this.emitRefresh();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to update exclusion', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const { items, assignments, containerOverrides } = this.detail;
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const assignedUnitIds = new Set(assignments.map((a) => a.unitId));
    const blockingUnitIds = new Set(
      s.issues.filter((i) => i.status === 'open' && i.severity === 'blocking').map((i) => i.unitId),
    );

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
        ${items.map((it) => {
          const m = modelById.get(it.modelId);
          const isSerialized = !m || m.trackingMode === 'serialized';
          const lineAssignments = assignments.filter((a) => a.eventItemId === it.id);
          const pinnedUnitIds = lineAssignments.map((a) => a.unitId);

          // For single-unit container models not yet pinned, preview its contents too
          const modelUnits = s.units.filter(
            (u) => u.modelId === it.modelId && u.status !== 'retired',
          );
          const effectiveContainerIds =
            pinnedUnitIds.length > 0
              ? pinnedUnitIds
              : m?.isContainer && modelUnits.length === 1
                ? [modelUnits[0]!.id]
                : [];
          const inlineChildren = s.units.filter(
            (u) => u.parentUnitId && effectiveContainerIds.includes(u.parentUnitId),
          );
          const inlineChildBulk = s.bulkStock.filter(
            (b) =>
              b.containerUnitId &&
              effectiveContainerIds.includes(b.containerUnitId) &&
              b.quantity > 0,
          );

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
                            ?disabled=${it.quantity <= 1}
                            @click=${() => void this.updateQty(it.id, Math.max(1, it.quantity - 1))}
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
                isSerialized &&
                (lineAssignments.length > 0 || (this.isAdmin && pinCandidates.length > 0))
                  ? html`
                      <div class="pin-bar">
                        ${lineAssignments.map((a) => {
                          const u = unitById.get(a.unitId);
                          return html`
                            <span class="pin-chip">
                              <button
                                type="button"
                                class="link-btn mono"
                                @click=${() =>
                                  navigateTo(`/u/${encodeURIComponent(u?.assetTag ?? a.unitId)}`)}
                              >
                                ${u?.assetTag ?? a.unitId}
                              </button>
                              ${u?.name ? html`<span>· ${u.name}</span>` : ''}
                              ${
                                this.isAdmin && !a.packedAt
                                  ? html`<button
                                      type="button"
                                      class="x-btn"
                                      aria-label="Unpin ${u?.assetTag ?? a.unitId}"
                                      @click=${() => void this.unpinAssignment(a.id)}
                                    >
                                      ✕
                                    </button>`
                                  : ''
                              }
                            </span>
                          `;
                        })}
                        ${
                          this.isAdmin &&
                          lineAssignments.length < it.quantity &&
                          pinCandidates.length > 0
                            ? this.pinningItemId === it.id
                              ? html`
                                  <div style="min-width:220px;flex:0 1 260px">
                                    <sm-unit-picker
                                      .units=${pinCandidates}
                                      .models=${s.models}
                                      placeholder="Select unit to pin…"
                                      @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                                        if (e.detail.value)
                                          void this.pinUnit(it.id, e.detail.value);
                                      }}
                                    ></sm-unit-picker>
                                  </div>
                                  <button
                                    type="button"
                                    class="btn btn-sm"
                                    @click=${() => (this.pinningItemId = null)}
                                  >
                                    Cancel
                                  </button>
                                `
                              : html`<button
                                  type="button"
                                  class="link-btn"
                                  style="font-size:0.78rem"
                                  @click=${() => (this.pinningItemId = it.id)}
                                >
                                  + Pin unit
                                </button>`
                            : ''
                        }
                      </div>
                    `
                  : ''
              }
              ${
                this.editingNoteItemId === it.id
                  ? html`
                      <div class="note-editor">
                        <input
                          class="input"
                          style="min-height:30px;padding:0.2rem 0.5rem;font-size:0.82rem"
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
    `;
  }
}

if (!customElements.get('sm-event-gear-list')) {
  customElements.define('sm-event-gear-list', SmEventGearList);
}
