// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Full Unit Detail & Editor page (`/u/:tag`, `<sm-unit-detail-view>`) showing
 * derived "Where is it now?", inline Code128 barcode, full metadata editing,
 * contained children, unit issues, and photo/attachment uploads.
 */

import { renderCode128Svg, type MountKind, type UnitStatus } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, UnitDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { navigateTo } from '../router.js';
import { unitDetailStyles } from './sm-unit-detail-view.css.js';
import './sm-unit-sidebar.js';

/** Serialized Asset Unit Detail & Editor (`<sm-unit-detail-view>`). */
export class SmUnitDetailView extends LitElement {
  public static override styles = [baseControlStyles, unitDetailStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    idOrTag: { type: String },
    detail: { state: true },
    saving: { state: true },
    confirmDelete: { state: true },
    draftTag: { state: true },
    draftName: { state: true },
    draftSerial: { state: true },
    draftOrderNumber: { state: true },
    draftStatus: { state: true },
    draftLocationId: { state: true },
    draftParentUnitId: { state: true },
    draftMountKind: { state: true },
    draftSupplierId: { state: true },
    draftPurchaseDate: { state: true },
    draftPurchaseCostCents: { state: true },
    draftWarrantyMonths: { state: true },
    draftWeightOverride: { state: true },
    draftNotes: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public idOrTag = '';

  private detail: UnitDetailResponse | null = null;
  private saving = false;
  private confirmDelete = false;

  private draftTag = '';
  private draftName = '';
  private draftSerial = '';
  private draftOrderNumber = '';
  private draftStatus: UnitStatus = 'available';
  private draftLocationId = '';
  private draftParentUnitId = '';
  private draftMountKind: MountKind = 'stored';
  private draftSupplierId = '';
  private draftPurchaseDate = '';
  private draftPurchaseCostCents: number | null = null;
  private draftWarrantyMonths = '';
  private draftWeightOverride: number | null = null;
  private draftNotes = '';

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('idOrTag') && this.idOrTag) {
      void this.loadUnit();
    }
  }

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private syncDrafts(d: UnitDetailResponse): void {
    const u = d.unit;
    this.draftTag = u.assetTag;
    this.draftName = u.name ?? '';
    this.draftSerial = u.serial ?? '';
    this.draftOrderNumber = u.orderNumber ?? '';
    this.draftStatus = u.status;
    this.draftLocationId = u.homeLocationId ?? '';
    this.draftParentUnitId = u.parentUnitId ?? '';
    this.draftMountKind = u.mountKind ?? 'stored';
    this.draftSupplierId = u.supplierId ?? '';
    this.draftPurchaseDate = u.purchaseDate ?? '';
    this.draftPurchaseCostCents = u.purchaseCostCents;
    this.draftWarrantyMonths = u.warrantyMonths !== null ? String(u.warrantyMonths) : '';
    this.draftWeightOverride = u.weightGramsOverride;
    this.draftNotes = u.notes;
  }

  private async loadUnit(): Promise<void> {
    try {
      this.detail = await this.store.client.getUnit(this.idOrTag);
      this.syncDrafts(this.detail);
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Unit not found', 'error');
    }
  }

  private async handleSave(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.detail) return;
    this.saving = true;
    try {
      await this.store.client.updateUnit(this.detail.unit.id, {
        assetTag: this.draftTag.trim(),
        name: this.draftName.trim() || null,
        serial: this.draftSerial.trim() || null,
        orderNumber: this.draftOrderNumber.trim() || null,
        status: this.draftStatus,
        homeLocationId: this.draftLocationId || null,
        parentUnitId: this.draftParentUnitId || null,
        mountKind: this.draftParentUnitId ? this.draftMountKind : null,
        supplierId: this.draftSupplierId || null,
        purchaseDate: this.draftPurchaseDate.trim() || null,
        purchaseCostCents: this.draftPurchaseCostCents,
        warrantyMonths: this.draftWarrantyMonths ? Number(this.draftWarrantyMonths) : null,
        weightGramsOverride: this.draftWeightOverride,
        notes: this.draftNotes,
      });
      await this.store.refreshAll();
      await this.loadUnit();
      this.emitToast('Unit updated', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to update unit', 'error');
    } finally {
      this.saving = false;
    }
  }

  private async handleDelete(): Promise<void> {
    if (!this.detail) return;
    try {
      await this.store.client.deleteUnit(this.detail.unit.id);
      await this.store.refreshAll();
      this.emitToast('Unit deleted', 'info');
      navigateTo('/assets');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Cannot delete unit', 'error');
    }
  }

  protected override render() {
    if (!this.detail) return html`<div class="card">Loading unit…</div>`;
    const { unit, locationState, children, issues, attachments } = this.detail;
    const s = this.state;
    const model = s.models.find((m) => m.id === unit.modelId) ?? null;
    const modelNamesById = new Map(s.models.map((m) => [m.id, m.name]));
    const barcodeSvg = renderCode128Svg(unit.assetTag, {
      barHeightPx: 34,
      moduleWidthPx: 1.4,
      showText: false,
    });

    return html`
      <div style="display:flex;gap:0.5rem;margin-bottom:0.6rem;flex-wrap:wrap">
        <button type="button" class="btn btn-sm" @click=${() => navigateTo('/assets')}>
          ← All Assets
        </button>
        ${
          model
            ? html`<button
                type="button"
                class="btn btn-sm"
                @click=${() => navigateTo(`/models/${encodeURIComponent(model.id)}`)}
              >
                View Model: ${model.name}
              </button>`
            : ''
        }
      </div>

      <div class="hero">
        <div style="display:flex;gap:0.9rem;align-items:center">
          <sm-thumbnail
            attachment-id=${model?.imageAttachmentId ?? ''}
            label=${model?.name ?? unit.assetTag}
            size="md"
          ></sm-thumbnail>
          <div>
            <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap">
              <h1 style="margin:0;font-size:1.35rem" class="mono">${unit.assetTag}</h1>
              <span
                class="badge ${
                  unit.status === 'available'
                    ? 'badge-success'
                    : unit.status === 'needs_repair'
                      ? 'badge-warning'
                      : 'badge-danger'
                }"
                >${unit.status}</span
              >
            </div>
            <div style="color:var(--sm-text-muted);font-size:0.9rem">
              ${model?.name ?? 'Unknown Model'}${unit.name ? ` · ${unit.name}` : ''}
            </div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap">
          <div class="barcode-box">
            <div>${unsafeHTML(barcodeSvg)}</div>
            <span class="mono" style="font-size:0.72rem;font-weight:700">${unit.assetTag}</span>
          </div>
          ${
            this.isAdmin
              ? html`<button
                  type="button"
                  class="btn btn-danger btn-sm"
                  @click=${() => (this.confirmDelete = true)}
                >
                  Delete Unit
                </button>`
              : ''
          }
        </div>
      </div>

      <div class="where-card">
        <div>
          <div
            style="font-size:0.76rem;font-weight:700;text-transform:uppercase;color:var(--sm-text-muted)"
          >
            Where is it now?
          </div>
          <div style="margin-top:0.2rem;font-weight:600">
            <span class="badge">${locationState.state}</span>
            ${
              locationState.activeEvent
                ? html` Active on
                    <button
                      type="button"
                      class="link-btn"
                      @click=${() =>
                        navigateTo(`/events/${encodeURIComponent(locationState.activeEvent!.id)}`)}
                    >
                      ${locationState.activeEvent.name}
                    </button>`
                : ''
            }
            ${
              locationState.containerChain.length > 0
                ? html` Inside
                  ${locationState.containerChain.map(
                    (c, idx) => html`
                      ${idx > 0 ? ' → ' : ''}
                      <button
                        type="button"
                        class="link-btn"
                        @click=${() => navigateTo(`/u/${encodeURIComponent(c.assetTag)}`)}
                      >
                        ${c.name ?? c.assetTag}
                      </button>
                    `,
                  )}`
                : ''
            }
            ${
              locationState.homeLocation
                ? html` · Home: <strong>${locationState.homeLocation.name}</strong>`
                : ''
            }
          </div>
        </div>
      </div>

      <div class="layout">
        <form class="card" @submit=${this.handleSave}>
          <h2 style="margin:0 0 0.8rem;font-size:1.05rem">Unit Details</h2>
          <div class="form-grid">
            <div class="field">
              <label for="u-tag">Asset Tag</label>
              <input
                id="u-tag"
                class="input mono"
                required
                ?disabled=${!this.isAdmin}
                .value=${this.draftTag}
                @input=${(e: Event) => (this.draftTag = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="u-name">Custom Name / Label</label>
              <input
                id="u-name"
                class="input"
                ?disabled=${!this.isAdmin}
                .value=${this.draftName}
                @input=${(e: Event) => (this.draftName = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="u-serial">Serial Number</label>
              <input
                id="u-serial"
                class="input mono"
                ?disabled=${!this.isAdmin}
                .value=${this.draftSerial}
                @input=${(e: Event) => (this.draftSerial = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="u-status">Status</label>
              <select
                id="u-status"
                class="select"
                ?disabled=${!this.isAdmin}
                .value=${this.draftStatus}
                @change=${(e: Event) =>
                  (this.draftStatus = (e.target as HTMLSelectElement).value as UnitStatus)}
              >
                <option value="available" ?selected=${this.draftStatus === 'available'}>
                  Available
                </option>
                <option value="needs_repair" ?selected=${this.draftStatus === 'needs_repair'}>
                  Needs repair
                </option>
                <option value="missing" ?selected=${this.draftStatus === 'missing'}>Missing</option>
                <option value="retired" ?selected=${this.draftStatus === 'retired'}>Retired</option>
              </select>
            </div>
            <sm-location-picker
              label="Home Location"
              .locations=${s.locations}
              .value=${this.draftLocationId}
              ?disabled=${!this.isAdmin}
              @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                this.draftLocationId = e.detail.value ?? '';
              }}
            ></sm-location-picker>
            <sm-unit-picker
              label="Parent Container"
              .units=${s.units.filter((x) => x.id !== unit.id)}
              .modelNamesById=${modelNamesById}
              .value=${this.draftParentUnitId}
              ?disabled=${!this.isAdmin}
              @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                this.draftParentUnitId = e.detail.value ?? '';
              }}
            ></sm-unit-picker>
            ${
              this.draftParentUnitId
                ? html`
                    <div class="field">
                      <label for="u-mount">Mount Kind</label>
                      <select
                        id="u-mount"
                        class="select"
                        ?disabled=${!this.isAdmin}
                        .value=${this.draftMountKind}
                        @change=${(e: Event) =>
                          (this.draftMountKind = (e.target as HTMLSelectElement)
                            .value as MountKind)}
                      >
                        <option value="mounted" ?selected=${this.draftMountKind === 'mounted'}>
                          Mounted (racked)
                        </option>
                        <option value="stored" ?selected=${this.draftMountKind === 'stored'}>
                          Stored (in case/bag)
                        </option>
                        <option value="attached" ?selected=${this.draftMountKind === 'attached'}>
                          Attached (accessory/bag)
                        </option>
                      </select>
                    </div>
                  `
                : ''
            }
            <div class="field">
              <label for="u-sup">Supplier</label>
              <select
                id="u-sup"
                class="select"
                ?disabled=${!this.isAdmin}
                .value=${this.draftSupplierId}
                @change=${(e: Event) =>
                  (this.draftSupplierId = (e.target as HTMLSelectElement).value)}
              >
                <option value="" ?selected=${this.draftSupplierId === ''}>— None —</option>
                ${s.suppliers.map(
                  (sup) =>
                    html`<option value=${sup.id} ?selected=${sup.id === this.draftSupplierId}>
                      ${sup.name}
                    </option>`,
                )}
              </select>
            </div>
            <div class="field">
              <label for="u-order">Order Number</label>
              <input
                id="u-order"
                class="input"
                ?disabled=${!this.isAdmin}
                .value=${this.draftOrderNumber}
                @input=${(e: Event) =>
                  (this.draftOrderNumber = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="u-pdate">Purchase Date</label>
              <input
                id="u-pdate"
                class="input"
                type="date"
                ?disabled=${!this.isAdmin}
                .value=${this.draftPurchaseDate}
                @input=${(e: Event) =>
                  (this.draftPurchaseDate = (e.target as HTMLInputElement).value)}
              />
            </div>
            ${
              this.isAdmin
                ? html`
                    <sm-money-input
                      label="Purchase Cost"
                      currency=${s.instanceCurrency}
                      .valueCents=${this.draftPurchaseCostCents}
                      @sm-change=${(e: CustomEvent<{ valueCents: number | null }>) => {
                        this.draftPurchaseCostCents = e.detail.valueCents;
                      }}
                    ></sm-money-input>
                  `
                : ''
            }
            <sm-weight-input
              label="Weight Override"
              .weightGrams=${this.draftWeightOverride}
              ?disabled=${!this.isAdmin}
              @sm-change=${(e: CustomEvent<{ weightGrams: number | null }>) => {
                this.draftWeightOverride = e.detail.weightGrams;
              }}
            ></sm-weight-input>
          </div>
          <div class="field" style="margin-top:0.8rem">
            <label for="u-notes">Notes</label>
            <textarea
              id="u-notes"
              class="textarea"
              rows="3"
              ?disabled=${!this.isAdmin}
              .value=${this.draftNotes}
              @input=${(e: Event) => (this.draftNotes = (e.target as HTMLTextAreaElement).value)}
            ></textarea>
          </div>
          ${
            this.isAdmin
              ? html`
                  <div style="display:flex;justify-content:flex-end;margin-top:0.85rem">
                    <button type="submit" class="btn btn-primary" ?disabled=${this.saving}>
                      ${this.saving ? 'Saving…' : 'Save Unit'}
                    </button>
                  </div>
                `
              : ''
          }
        </form>

        <sm-unit-sidebar
          .store=${this.store}
          .state=${s}
          unitId=${unit.id}
          .childUnits=${children}
          .issues=${issues}
          .attachments=${attachments}
          ?isAdmin=${this.isAdmin}
          @sm-unit-refresh=${() => void this.loadUnit()}
        ></sm-unit-sidebar>
      </div>

      <sm-confirm-dialog
        heading="Delete Unit?"
        message="Units with children or event history cannot be deleted; mark them retired instead."
        confirm-label="Delete"
        danger
        ?open=${this.confirmDelete}
        @sm-cancel=${() => (this.confirmDelete = false)}
        @sm-confirm=${() => {
          this.confirmDelete = false;
          void this.handleDelete();
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-unit-detail-view')) {
  customElements.define('sm-unit-detail-view', SmUnitDetailView);
}
