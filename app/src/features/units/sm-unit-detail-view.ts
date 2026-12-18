// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Full Unit Detail page (`/u/:tag`, `<sm-unit-detail-view>`) opening in a clean
 * read-only view by default (derived "Where is it now?", inline Code128 barcode,
 * effective specs, contained children, issues, photos) with an Edit Unit toggle.
 */

import {
  deriveUnitLocation,
  renderCode128Svg,
  type AssetUnit,
  type Attachment,
  type EventUnitAssignment,
  type StageEvent,
} from '@stagemanifest/core';
import {
  ApiError,
  type AppStateSnapshot,
  type AppStateStore,
  type UnitDetailResponse,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import {
  formatLocationState,
  formatParentRelationPrefix,
  formatUnitStatus,
  unitStatusBadgeClass,
} from '../../lib/formatters.js';
import { formatLocationPath } from '../../lib/location-helpers.js';
import { handleSpaLinkClick, navigateTo } from '../../routing/router.js';
import { unitDetailStyles } from './sm-unit-detail-view.css.js';
import './sm-unit-edit-form.js';
import './sm-unit-readonly-card.js';
import './sm-unit-sidebar.js';

/** Serialized Asset Unit Detail & Editor (`<sm-unit-detail-view>`). */
export class SmUnitDetailView extends LitElement {
  public static override styles = [baseControlStyles, unitDetailStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    idOrTag: { type: String },
    detail: { state: true },
    loadError: { state: true },
    editing: { state: true },
    isDirty: { state: true },
    pendingDiscardAction: { state: true },
    confirmDelete: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public idOrTag = '';

  private detail: UnitDetailResponse | null = null;
  private loadError = '';
  private editing = false;
  private isDirty = false;
  private pendingDiscardAction: (() => void) | null = null;
  private confirmDelete = false;
  private loadSeq = 0;
  private wasOffline = false;

  protected override updated(changed: Map<string, unknown>): void {
    const nowOffline = Boolean(this.state?.offlineMode);
    const reconnected = this.wasOffline && !nowOffline;
    this.wasOffline = nowOffline;
    if (changed.has('idOrTag') && this.idOrTag) {
      this.detail = null;
      this.loadError = '';
      this.editing = false;
      this.isDirty = false;
      this.pendingDiscardAction = null;
      this.confirmDelete = false;
      void this.loadUnit();
    } else if (reconnected && this.idOrTag) {
      void this.loadUnit();
    }
  }

  private guardDiscard(action: () => void): void {
    if (this.editing && this.isDirty) {
      this.pendingDiscardAction = action;
    } else {
      action();
    }
  }

  private requestCancelEdit(): void {
    this.guardDiscard(() => {
      this.editing = false;
      this.isDirty = false;
    });
  }

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async buildOfflineDetail(seq: number): Promise<boolean> {
    const target = this.idOrTag.toLowerCase();
    const found = this.state.units.find(
      (u) => u.id === this.idOrTag || u.assetTag.toLowerCase() === target,
    );
    if (!found) return false;
    const bundles = await this.store.offline.loadAllEventBundles();
    if (seq !== this.loadSeq) return true;
    const eventsById = new Map<string, StageEvent>(this.state.events.map((e) => [e.id, e]));
    const assignmentsMap = new Map<string, EventUnitAssignment>();
    const attachmentsMap = new Map<string, Attachment>();
    for (const b of bundles) {
      eventsById.set(b.event.id, b.event);
      for (const a of b.assignments) {
        if (a.unitId === found.id) assignmentsMap.set(a.id, a);
      }
      for (const att of b.attachments) {
        if (att.entityType === 'unit' && att.entityId === found.id) {
          attachmentsMap.set(att.id, att);
        }
      }
    }
    const assignments = Array.from(assignmentsMap.values());
    const locationState = deriveUnitLocation(found, {
      unitsById: new Map(this.state.units.map((u) => [u.id, u])),
      locationsById: new Map(this.state.locations.map((l) => [l.id, l])),
      eventsById,
      assignments,
    });
    this.detail = {
      unit: found,
      locationState,
      children: this.state.units.filter((u) => u.parentUnitId === found.id),
      issues: this.state.issues.filter((i) => i.unitId === found.id),
      attachments: Array.from(attachmentsMap.values()),
      assignments,
    };
    return true;
  }

  private async loadUnit(): Promise<void> {
    const seq = ++this.loadSeq;
    this.loadError = '';
    if (this.state.offlineMode) {
      const ok = await this.buildOfflineDetail(seq);
      if (seq === this.loadSeq && !ok) {
        this.detail = null;
        this.loadError = 'Unit not found in offline cache.';
      }
      return;
    }
    try {
      const res = await this.store.client.getUnit(this.idOrTag);
      if (seq !== this.loadSeq) return;
      this.detail = res;
    } catch (err) {
      if (seq !== this.loadSeq) return;
      if (!(err instanceof ApiError) && (await this.buildOfflineDetail(seq))) {
        return;
      }
      if (seq !== this.loadSeq) return;
      this.detail = null;
      this.loadError = err instanceof Error ? err.message : 'Unit not found.';
      this.emitToast(this.loadError, 'error');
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
    if (!this.detail) {
      return this.loadError
        ? html`<div class="card">
            <p style="margin:0 0 0.75rem">${this.loadError}</p>
            <button type="button" class="btn btn-sm" @click=${() => navigateTo('/assets')}>
              ← All Assets
            </button>
          </div>`
        : html`<div class="card">Loading unit…</div>`;
    }
    const { unit, locationState, children, issues, attachments } = this.detail;
    const s = this.state;
    const model = s.allModels.find((m) => m.id === unit.modelId) ?? null;
    const barcodeSvg = renderCode128Svg(unit.assetTag, {
      barHeightPx: 34,
      moduleWidthPx: 1.4,
      showText: false,
    });

    return html`
      <div style="display:flex;gap:0.5rem;margin-bottom:0.6rem;flex-wrap:wrap">
        <button
          type="button"
          class="btn btn-sm"
          @click=${() =>
            this.guardDiscard(() => {
              if (window.history.length > 1) window.history.back();
              else navigateTo('/assets');
            })}
        >
          ← Back
        </button>
        <button
          type="button"
          class="btn btn-sm"
          @click=${() => this.guardDiscard(() => navigateTo('/assets'))}
        >
          All Assets
        </button>
        ${
          model
            ? html`<button
                type="button"
                class="btn btn-sm"
                @click=${() =>
                  this.guardDiscard(() => navigateTo(`/models/${encodeURIComponent(model.id)}`))}
              >
                View Model: ${model.name}
              </button>`
            : ''
        }
      </div>

      <div class="hero">
        <div style="display:flex;gap:0.9rem;align-items:center">
          ${
            model?.imageAttachmentId
              ? html`<a
                  href="/api/attachments/${encodeURIComponent(model.imageAttachmentId)}/file"
                  target="_blank"
                  rel="noopener"
                  title="Open full-size photo"
                  style="display:inline-flex;border-radius:var(--sm-radius-sm,6px)"
                >
                  <sm-thumbnail
                    attachment-id=${model.imageAttachmentId}
                    label=${model.name}
                    size="md"
                  ></sm-thumbnail>
                </a>`
              : html`<sm-thumbnail
                  attachment-id=""
                  label=${model?.name ?? unit.assetTag}
                  size="md"
                ></sm-thumbnail>`
          }
          <div>
            <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap">
              <h1 style="margin:0;font-size:1.35rem" class="mono">${unit.assetTag}</h1>
              <span
                class="badge ${unitStatusBadgeClass(unit.status)}"
                title="Stored operational condition"
                >${formatUnitStatus(unit.status)}</span
              >
            </div>
            <div style="color:var(--sm-text-muted);font-size:0.9rem">
              ${
                model
                  ? html`<a
                      class="entity-link"
                      href="/models/${encodeURIComponent(model.id)}"
                      @click=${(e: MouseEvent) =>
                        handleSpaLinkClick(e, `/models/${encodeURIComponent(model.id)}`, (fn) =>
                          this.guardDiscard(fn),
                        )}
                      >${model.name}</a
                    >`
                  : 'Unknown Model'
              }${unit.name ? ` · ${unit.name}` : ''}
            </div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap">
          <div class="barcode-box">
            <div>${unsafeHTML(barcodeSvg)}</div>
            <span class="mono" style="font-size:0.72rem;font-weight:700">${unit.assetTag}</span>
          </div>
          <button
            type="button"
            class="btn btn-sm"
            @click=${() =>
              this.guardDiscard(() => navigateTo(`/labels?units=${encodeURIComponent(unit.id)}`))}
          >
            Print Label
          </button>
          ${
            this.isAdmin
              ? html`
                  ${
                    !this.editing
                      ? html`<button
                          type="button"
                          class="btn btn-primary btn-sm"
                          @click=${() => {
                            this.editing = true;
                            this.isDirty = false;
                          }}
                        >
                          Edit Unit
                        </button>`
                      : ''
                  }
                  <button
                    type="button"
                    class="btn btn-danger btn-sm"
                    @click=${() => (this.confirmDelete = true)}
                  >
                    Delete Unit
                  </button>
                `
              : ''
          }
        </div>
      </div>

      <div class="where-card">
        <div>
          <div
            style="font-size:0.76rem;font-weight:700;text-transform:uppercase;color:var(--sm-text-muted)"
          >
            Current Location
          </div>
          <div
            style="margin-top:0.2rem;font-weight:600;display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center"
          >
            <span class="badge">${formatLocationState(locationState.state, unit.mountKind)}</span>
            ${
              locationState.activeEvent
                ? html`<span>
                    Active on
                    <button
                      type="button"
                      class="link-btn"
                      @click=${() =>
                        navigateTo(`/events/${encodeURIComponent(locationState.activeEvent!.id)}`)}
                    >
                      ${locationState.activeEvent.name}
                    </button>
                  </span>`
                : ''
            }
            ${
              locationState.containerChain.length > 0
                ? html`<span>
                    ${formatParentRelationPrefix(unit.mountKind)}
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
                    )}
                  </span>`
                : ''
            }
            ${
              locationState.homeLocation
                ? html`<span>
                    ${locationState.activeEvent || locationState.containerChain.length > 0 ? '· ' : ''}Home:
                    <a
                      class="entity-link"
                      href="/assets?location=${encodeURIComponent(locationState.homeLocation.id)}"
                      @click=${(e: MouseEvent) =>
                        handleSpaLinkClick(
                          e,
                          `/assets?location=${encodeURIComponent(locationState.homeLocation!.id)}`,
                          (fn) => this.guardDiscard(fn),
                        )}
                      ><strong
                        >${formatLocationPath(locationState.homeLocation.id, s.locations)}</strong
                      ></a
                    >
                  </span>`
                : !locationState.activeEvent && locationState.containerChain.length === 0
                  ? html`<span style="color:var(--sm-text-muted)">No home location assigned</span>`
                  : ''
            }
          </div>
        </div>
      </div>

      <div class="layout">
        ${
          !this.editing || !this.isAdmin
            ? html`
                <sm-unit-readonly-card
                  .state=${s}
                  .unit=${unit}
                  .model=${model}
                  ?isAdmin=${this.isAdmin}
                ></sm-unit-readonly-card>
              `
            : html`
                <sm-unit-edit-form
                  .store=${this.store}
                  .state=${s}
                  .unit=${unit}
                  .model=${model}
                  @sm-dirty=${() => (this.isDirty = true)}
                  @sm-cancel-edit=${() => this.requestCancelEdit()}
                  @sm-unit-saved=${async (e: CustomEvent<{ unit?: AssetUnit }>) => {
                    this.editing = false;
                    this.isDirty = false;
                    await this.store.refreshAll();
                    const nextTag = e.detail?.unit?.assetTag;
                    if (nextTag && nextTag !== this.idOrTag) {
                      navigateTo(`/u/${encodeURIComponent(nextTag)}`);
                    } else {
                      await this.loadUnit();
                    }
                  }}
                ></sm-unit-edit-form>
              `
        }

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
        heading="Discard unsaved changes?"
        message="You have unsaved edits on this unit. Leaving edit mode will discard them."
        confirm-label="Discard"
        danger
        ?open=${this.pendingDiscardAction !== null}
        @sm-cancel=${() => (this.pendingDiscardAction = null)}
        @sm-confirm=${() => {
          const fn = this.pendingDiscardAction;
          this.pendingDiscardAction = null;
          this.editing = false;
          this.isDirty = false;
          fn?.();
        }}
      ></sm-confirm-dialog>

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
