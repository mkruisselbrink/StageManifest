// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable gear kits view (`<sm-kits-view>`) for creating, editing, and deleting
 * kit templates with clickable model links and delete confirmations.
 */

import { formatWeight, type Kit } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { navigateTo } from '../../routing/router.js';
import { renderKitsConfirmDialogs } from './kits-confirm-dialogs.js';
import { kitsViewStyles } from './sm-kits-view.css.js';
import { emitToast } from '../../lib/toast.js';
import '@stagemanifest/ui/define/sm-model-picker';
import '@stagemanifest/ui/define/sm-unit-picker';
import '@stagemanifest/ui/define/sm-modal';

/** Kits management view (`<sm-kits-view>`). */
export class SmKitsView extends LitElement {
  public static override styles = [baseControlStyles, kitsViewStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    showModal: { state: true },
    editingKitId: { state: true },
    draftName: { state: true },
    draftDescription: { state: true },
    draftItems: { state: true },
    pickModelId: { state: true },
    pickQty: { state: true },
    confirmDeleteKit: { state: true },
    confirmDiscard: { state: true },
    saving: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;

  private showModal = false;
  private editingKitId: string | null = null;
  private draftName = '';
  private draftDescription = '';
  private draftItems: Array<{
    modelId: string;
    quantity: number;
    pinnedUnitId?: string | null;
    notes?: string;
  }> = [];
  private pickModelId = '';
  private pickQty = 1;
  private confirmDeleteKit: Kit | null = null;
  private confirmDiscard = false;
  private modalDirty = false;
  private saving = false;

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private mapKitItems(kitId: string) {
    return this.state.kitItems
      .filter((ki) => ki.kitId === kitId)
      .map((ki) => ({
        modelId: ki.modelId,
        quantity: ki.quantity,
        pinnedUnitId: ki.pinnedUnitId ?? null,
        notes: ki.notes ?? '',
      }));
  }

  private openEditor(kit: Kit | null): void {
    this.editingKitId = kit?.id ?? null;
    this.draftName = kit?.name ?? '';
    this.draftDescription = kit?.description ?? '';
    this.draftItems = kit ? this.mapKitItems(kit.id) : [];
    this.pickModelId = '';
    this.pickQty = 1;
    this.modalDirty = false;
    this.showModal = true;
  }

  private async handleDuplicate(kit: Kit): Promise<void> {
    try {
      await this.store.units.createKit({
        name: `${kit.name} (Copy)`,
        description: kit.description,
        items: this.mapKitItems(kit.id),
      });
      emitToast(this, `Duplicated "${kit.name}"`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to duplicate kit', 'error');
    }
  }

  private requestCloseModal(): void {
    if (this.modalDirty) this.confirmDiscard = true;
    else this.showModal = false;
  }

  private addDraftItem(): void {
    if (!this.pickModelId) return;
    this.modalDirty = true;
    const idx = this.draftItems.findIndex((r) => r.modelId === this.pickModelId && !r.pinnedUnitId);
    this.draftItems =
      idx >= 0
        ? this.draftItems.map((r, i) =>
            i === idx ? { ...r, quantity: r.quantity + this.pickQty } : r,
          )
        : [
            ...this.draftItems,
            { modelId: this.pickModelId, quantity: this.pickQty, pinnedUnitId: null, notes: '' },
          ];
    this.pickModelId = '';
    this.pickQty = 1;
  }

  private async handleSave(e: Event): Promise<void> {
    e.preventDefault();
    if (this.pickModelId) this.addDraftItem();
    if (!this.draftName.trim()) return;
    this.saving = true;
    try {
      const payload = {
        name: this.draftName.trim(),
        description: this.draftDescription.trim(),
        items: this.draftItems,
      };
      if (this.editingKitId) {
        await this.store.units.updateKit(this.editingKitId, payload);
        this.showModal = false;
        this.editingKitId = null;
        emitToast(this, `Updated kit "${payload.name}"`, 'success');
      } else {
        await this.store.units.createKit(payload);
        this.showModal = false;
        this.editingKitId = null;
        emitToast(this, `Created kit "${payload.name}"`, 'success');
      }
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to save kit', 'error');
    } finally {
      this.saving = false;
    }
  }

  private async handleDelete(id: string): Promise<void> {
    try {
      await this.store.units.deleteKit(id);
      emitToast(this, 'Deleted kit', 'info');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to delete kit', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const unitById = new Map(s.units.map((u) => [u.id, u]));

    return html`
      <div class="sm-page-head">
        <h1 class="sm-page-title">Reusable Gear Kits</h1>
        ${
          this.isAdmin
            ? html`<button
                type="button"
                class="btn btn-primary"
                @click=${() => this.openEditor(null)}
              >
                + New Kit
              </button>`
            : ''
        }
      </div>

      <div class="kit-grid">
        ${s.kits.map((kit) => {
          const items = s.kitItems.filter((ki) => ki.kitId === kit.id);
          const totalWeightGrams = items.reduce(
            (sum, ki) => sum + (modelById.get(ki.modelId)?.weightGrams ?? 0) * ki.quantity,
            0,
          );
          return html`
            <div class="card">
              <div class="sm-row-between">
                <div class="sm-row-sm sm-row-wrap sm-min-w-0">
                  <strong>${kit.name}</strong>
                  ${
                    totalWeightGrams > 0
                      ? html`<span class="badge tabular"
                          >${formatWeight(totalWeightGrams, s.unitSystem)}</span
                        >`
                      : ''
                  }
                </div>
                ${
                  this.isAdmin
                    ? html`<div class="sm-row-sm sm-shrink-0">
                        <button
                          type="button"
                          class="btn btn-sm"
                          @click=${() => this.openEditor(kit)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm"
                          @click=${() => void this.handleDuplicate(kit)}
                        >
                          Duplicate
                        </button>
                        <button
                          type="button"
                          class="btn btn-danger btn-sm"
                          @click=${() => (this.confirmDeleteKit = kit)}
                        >
                          Delete
                        </button>
                      </div>`
                    : ''
                }
              </div>
              ${kit.description ? html`<p class="kit-desc">${kit.description}</p>` : ''}
              <div class="sm-mt-md">
                ${items.map((ki) => {
                  const pinnedUnit = ki.pinnedUnitId ? unitById.get(ki.pinnedUnitId) : null;
                  return html`
                    <div class="item-row">
                      <div class="sm-min-w-0">
                        <div class="sm-row-sm sm-row-wrap">
                          <button
                            type="button"
                            class="link-btn"
                            @click=${() => navigateTo(`/models/${encodeURIComponent(ki.modelId)}`)}
                          >
                            ${modelById.get(ki.modelId)?.name ?? ki.modelId}
                          </button>
                          ${
                            pinnedUnit
                              ? html`<button
                                  type="button"
                                  class="badge mono sm-clickable"
                                  title="Open pinned unit"
                                  @click=${() =>
                                    navigateTo(`/u/${encodeURIComponent(pinnedUnit.assetTag)}`)}
                                >
                                  Pin: ${pinnedUnit.assetTag}
                                </button>`
                              : ''
                          }
                        </div>
                        ${ki.notes ? html`<div class="sm-muted-xs">${ki.notes}</div>` : ''}
                      </div>
                      <strong class="tabular">×${ki.quantity}</strong>
                    </div>
                  `;
                })}
                ${
                  items.length === 0
                    ? html`<div class="sm-muted-sm">No models in this kit yet.</div>`
                    : ''
                }
              </div>
            </div>
          `;
        })}
        ${s.kits.length === 0 ? html`<div class="card sm-muted">No kits defined yet.</div>` : ''}
      </div>

      <sm-modal
        heading=${this.editingKitId ? 'Edit Gear Kit' : 'Create Gear Kit'}
        ?open=${this.showModal}
        @sm-close=${() => this.requestCloseModal()}
      >
        <form
          id="kit-form"
          class="sm-stack"
          @input=${() => (this.modalDirty = true)}
          @submit=${this.handleSave}
        >
          <div class="field">
            <label for="kit-name">Kit Name</label>
            <input
              id="kit-name"
              class="input"
              required
              .value=${this.draftName}
              @input=${(e: Event) => {
                this.draftName = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div class="field">
            <label for="kit-desc">Description</label>
            <input
              id="kit-desc"
              class="input"
              .value=${this.draftDescription}
              @input=${(e: Event) => {
                this.draftDescription = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div class="kit-add-row">
            <sm-model-picker
              label="Add Model"
              .models=${s.models}
              .value=${this.pickModelId}
              @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                this.pickModelId = e.detail.value ?? '';
              }}
            ></sm-model-picker>
            <div class="field">
              <label for="kit-qty">Qty</label>
              <input
                id="kit-qty"
                class="input tabular"
                type="number"
                min="1"
                .value=${String(this.pickQty)}
                @keydown=${(e: KeyboardEvent) => {
                  if (e.key === 'Enter' && this.pickModelId) {
                    e.preventDefault();
                    this.addDraftItem();
                  }
                }}
                @input=${(e: Event) => {
                  this.pickQty = Math.max(1, Number((e.target as HTMLInputElement).value) || 1);
                }}
              />
            </div>
            <button type="button" class="btn" @click=${() => this.addDraftItem()}>Add</button>
          </div>
          <div>
            ${this.draftItems.map((di, idx) => {
              const m = modelById.get(di.modelId);
              const modelUnits =
                m?.trackingMode === 'serialized'
                  ? s.units.filter(
                      (u) =>
                        u.modelId === di.modelId &&
                        (u.status !== 'retired' || u.id === di.pinnedUnitId),
                    )
                  : [];
              return html`
                <div class="item-row draft-item-row">
                  <div class="sm-row-between">
                    <strong>${m?.name ?? di.modelId}</strong>
                    <div class="sm-row-sm">
                      <span class="tabular sm-muted-xs" title="Owned inventory">
                        (${
                          m?.trackingMode === 'serialized'
                            ? `${modelUnits.length} owned`
                            : `${s.bulkStock.filter((b) => b.modelId === di.modelId).reduce((a, b) => a + b.quantity, 0)} owned`
                        })
                      </span>
                      <input
                        type="number"
                        min="1"
                        class="input tabular draft-qty-input"
                        aria-label="Quantity for ${m?.name ?? di.modelId}"
                        ?disabled=${Boolean(di.pinnedUnitId)}
                        .value=${String(di.pinnedUnitId ? 1 : di.quantity)}
                        @input=${(e: Event) => {
                          const qty = Math.max(
                            1,
                            Number((e.target as HTMLInputElement).value) || 1,
                          );
                          this.draftItems = this.draftItems.map((row, i) =>
                            i === idx ? { ...row, quantity: qty } : row,
                          );
                        }}
                      />
                      <button
                        type="button"
                        class="btn btn-sm"
                        @click=${() => {
                          this.modalDirty = true;
                          this.draftItems = this.draftItems.filter((_, i) => i !== idx);
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <div class="sm-row-sm sm-row-wrap">
                    ${
                      modelUnits.length > 0
                        ? html`
                            <div class="draft-unit-col">
                              <sm-unit-picker
                                .units=${modelUnits}
                                .models=${s.allModels}
                                .value=${di.pinnedUnitId ?? ''}
                                empty-label="Any unit (unpinned)"
                                placeholder="Any unit (unpinned)"
                                @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                                  this.modalDirty = true;
                                  const uid = e.detail.value || null;
                                  this.draftItems = this.draftItems.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          pinnedUnitId: uid,
                                          quantity: uid ? 1 : row.quantity,
                                        }
                                      : row,
                                  );
                                }}
                              ></sm-unit-picker>
                            </div>
                          `
                        : ''
                    }
                    <input
                      class="input draft-notes-input"
                      placeholder="Item notes (e.g. Mains, FOH)…"
                      aria-label="Notes for ${m?.name ?? di.modelId}"
                      .value=${di.notes ?? ''}
                      @input=${(e: Event) => {
                        const notes = (e.target as HTMLInputElement).value;
                        this.draftItems = this.draftItems.map((row, i) =>
                          i === idx ? { ...row, notes } : row,
                        );
                      }}
                    />
                  </div>
                </div>
              `;
            })}
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${() => this.requestCloseModal()}>Cancel</button>
          <button type="submit" form="kit-form" class="btn btn-primary" ?disabled=${this.saving}>
            ${this.saving ? 'Saving…' : this.editingKitId ? 'Save Changes' : 'Create Kit'}
          </button>
        </div>
      </sm-modal>

      ${renderKitsConfirmDialogs({
        discardOpen: this.confirmDiscard,
        deleteName: this.confirmDeleteKit?.name ?? '',
        deleteOpen: this.confirmDeleteKit !== null,
        onCancelDiscard: () => (this.confirmDiscard = false),
        onConfirmDiscard: () => {
          this.confirmDiscard = false;
          this.modalDirty = false;
          this.showModal = false;
        },
        onCancelDelete: () => (this.confirmDeleteKit = null),
        onConfirmDelete: () => {
          const id = this.confirmDeleteKit?.id;
          this.confirmDeleteKit = null;
          if (id) void this.handleDelete(id);
        },
      })}
    `;
  }
}

if (!customElements.get('sm-kits-view')) {
  customElements.define('sm-kits-view', SmKitsView);
}
