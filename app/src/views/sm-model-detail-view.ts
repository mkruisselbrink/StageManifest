// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Full Model Detail & Editor page (`/models/:id`, `<sm-model-detail-view>`) with
 * Overview editing, Units/Bulk stock list, AV Specs & Readiness tab, Files &
 * Acoustics manager, and Archive/Delete confirmation.
 */

import {
  formatWeight,
  type AcousticProfileSummary,
  type Attachment,
  type AttachmentKind,
} from '@stagemanifest/core';
import {
  ApiError,
  type AppStateSnapshot,
  type AppStateStore,
  type ModelDetailResponse,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { formatTrackingMode } from '../formatters.js';
import { navigateTo } from '../router.js';
import './sm-catalog-modals.js';
import { duplicateCatalogModel, renderModelDetailDialogs } from './sm-inventory-helpers.js';
import './sm-model-overview-tab.js';
import './sm-model-specs-tab.js';
import './sm-model-units-tab.js';
import { modelDetailViewStyles } from './sm-model-detail-view.css.js';

/** Full tabbed Model Detail & Editor workspace (`<sm-model-detail-view>`). */
export class SmModelDetailView extends LitElement {
  public static override styles = [baseControlStyles, modelDetailViewStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    modelId: { type: String },
    initialTab: { type: String },
    initialEdit: { type: Boolean },
    detail: { state: true },
    loadError: { state: true },
    tab: { state: true },
    editing: { state: true },
    isDirty: { state: true },
    pendingDiscardAction: { state: true },
    showAddUnit: { state: true },
    uploading: { state: true },
    confirmDelete: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public modelId = '';
  public initialTab: 'overview' | 'units' | 'specs' | 'files' = 'overview';
  public initialEdit = false;

  private detail: ModelDetailResponse | null = null;
  private loadError = '';
  private tab: 'overview' | 'units' | 'specs' | 'files' = 'overview';
  private editing = false;
  private isDirty = false;
  private pendingDiscardAction: (() => void) | null = null;
  private showAddUnit = false;
  private uploading = false;
  private confirmDelete = false;
  private loadSeq = 0;
  private wasOffline = false;

  protected override updated(changed: Map<string, unknown>): void {
    const nowOffline = Boolean(this.state?.offlineMode);
    const reconnected = this.wasOffline && !nowOffline;
    this.wasOffline = nowOffline;
    if (changed.has('modelId') && this.modelId) {
      this.detail = null;
      this.loadError = '';
      this.tab = this.initialTab || 'overview';
      this.editing = this.initialEdit && this.isAdmin;
      this.isDirty = false;
      this.pendingDiscardAction = null;
      this.showAddUnit = false;
      this.confirmDelete = false;
      void this.loadModel();
    } else if (reconnected && this.modelId) {
      void this.loadModel();
    }
  }

  private guardDiscard(action: () => void): void {
    if (this.editing && this.isDirty) this.pendingDiscardAction = action;
    else action();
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
    const m = this.state.allModels.find((x) => x.id === this.modelId);
    if (!m) return false;
    const bundles = await this.store.offline.loadAllEventBundles();
    if (seq !== this.loadSeq) return true;
    const attMap = new Map<string, Attachment>();
    for (const b of bundles) {
      for (const att of b.attachments) {
        if (att.entityType === 'model' && att.entityId === m.id) attMap.set(att.id, att);
      }
    }
    this.detail = {
      model: m,
      units: this.state.units.filter((u) => u.modelId === m.id),
      attachments: Array.from(attMap.values()),
    };
    return true;
  }

  private async loadModel(): Promise<void> {
    const seq = ++this.loadSeq;
    this.loadError = '';
    if (this.state.offlineMode) {
      const ok = await this.buildOfflineDetail(seq);
      if (seq === this.loadSeq && !ok) {
        this.detail = null;
        this.loadError = 'Model not found in offline cache.';
      }
      return;
    }
    try {
      const res = await this.store.client.getModel(this.modelId);
      if (seq !== this.loadSeq) return;
      this.detail = res;
    } catch (err) {
      if (seq !== this.loadSeq) return;
      if (!(err instanceof ApiError) && (await this.buildOfflineDetail(seq))) return;
      if (seq !== this.loadSeq) return;
      this.detail = null;
      this.loadError = err instanceof Error ? err.message : 'Failed to load model.';
      this.emitToast(this.loadError, 'error');
    }
  }

  private async handleUpload(
    e: CustomEvent<{
      kind: AttachmentKind;
      filename: string;
      contentType: string;
      data: Uint8Array;
    }>,
  ): Promise<void> {
    if (!this.detail) return;
    this.uploading = true;
    try {
      await this.store.client.uploadAttachment(
        'model',
        this.detail.model.id,
        e.detail.kind,
        e.detail.filename,
        e.detail.data,
        e.detail.contentType,
      );
      await this.store.refreshAll();
      await this.loadModel();
      this.emitToast(`Uploaded ${e.detail.filename}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      this.uploading = false;
    }
  }

  private async handleDeleteAttachment(e: CustomEvent<{ attachmentId: string }>): Promise<void> {
    try {
      await this.store.client.deleteAttachment(e.detail.attachmentId);
      await this.store.refreshAll();
      await this.loadModel();
      this.emitToast('Attachment removed', 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to remove attachment', 'error');
    }
  }

  private async handleDuplicateModel(): Promise<void> {
    if (!this.detail) return;
    try {
      const model = await duplicateCatalogModel(this.store, this.detail.model);
      this.emitToast(`Duplicated model as "${model.name}"`, 'success');
      navigateTo(`/models/${encodeURIComponent(model.id)}`);
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to duplicate model', 'error');
    }
  }

  private async handleDeleteModel(): Promise<void> {
    if (!this.detail) return;
    try {
      await this.store.client.deleteModel(this.detail.model.id);
      await this.store.refreshAll();
      this.emitToast('Model archived/deleted', 'info');
      navigateTo('/catalog');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  protected override render() {
    if (!this.detail) {
      return this.loadError
        ? html`<div class="card">
            <p style="margin:0 0 0.75rem">${this.loadError}</p>
            <button type="button" class="btn btn-sm" @click=${() => navigateTo('/catalog')}>
              ← Back to Catalog
            </button>
          </div>`
        : html`<div class="card">Loading model…</div>`;
    }
    const { model, units, attachments } = this.detail;
    const s = this.state;
    const cat = s.categories.find((c) => c.id === model.categoryId) ?? null;
    const bulkPools = s.bulkStock.filter((b) => b.modelId === model.id);
    const acousticAtt = attachments.find(
      (a) => a.kind === 'wss_speaker' && a.metadata?.acousticSummary,
    );
    const acousticSummary =
      (acousticAtt?.metadata?.acousticSummary as AcousticProfileSummary | undefined) ?? null;

    return html`
      <div style="margin-bottom:0.5rem">
        <button
          type="button"
          class="btn btn-sm"
          @click=${() => this.guardDiscard(() => navigateTo('/catalog'))}
        >
          ← Back to Catalog
        </button>
      </div>

      <div class="hero">
        <div class="hero-left">
          <sm-thumbnail
            attachment-id=${model.imageAttachmentId ?? ''}
            label=${model.name}
            size="lg"
          ></sm-thumbnail>
          <div>
            <h1 style="margin:0;font-size:1.4rem">${model.name}</h1>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.35rem">
              <span class="badge">${cat?.name ?? 'Uncategorized'}</span>
              <span class="badge">${formatTrackingMode(model.trackingMode)}</span>
              ${model.archivedAt ? html`<span class="badge badge-warn">Archived</span>` : ''}
              ${model.isContainer ? html`<span class="badge">Container</span>` : ''}
              ${
                model.weightGrams !== null
                  ? html`<span class="badge tabular"
                      >${formatWeight(model.weightGrams, s.unitSystem)}</span
                    >`
                  : ''
              }
            </div>
          </div>
        </div>
        ${
          this.isAdmin
            ? html`
                <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => void this.handleDuplicateModel()}
                  >
                    Duplicate Model
                  </button>
                  ${
                    !model.archivedAt && model.trackingMode === 'serialized'
                      ? html`<button
                          type="button"
                          class="btn btn-sm"
                          @click=${() => (this.showAddUnit = true)}
                        >
                          + Add Unit
                        </button>`
                      : ''
                  }
                  <button
                    type="button"
                    class="btn btn-danger btn-sm"
                    @click=${() => (this.confirmDelete = true)}
                  >
                    ${
                      units.length > 0 ||
                      bulkPools.length > 0 ||
                      s.kitItems.some((k) => k.modelId === model.id)
                        ? 'Archive Model'
                        : 'Delete Model'
                    }
                  </button>
                </div>
              `
            : ''
        }
      </div>

      <div class="tabs">
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'overview' ? 'btn-primary' : ''}"
          @click=${() =>
            this.guardDiscard(() => {
              this.tab = 'overview';
              this.isDirty = false;
            })}
        >
          Overview
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'units' ? 'btn-primary' : ''}"
          @click=${() =>
            this.guardDiscard(() => {
              this.tab = 'units';
              this.editing = false;
              this.isDirty = false;
            })}
        >
          ${
            model.trackingMode === 'serialized'
              ? `Units (${units.length})`
              : `Bulk Stock (${bulkPools.reduce((a, b) => a + b.quantity, 0)})`
          }
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'specs' ? 'btn-primary' : ''}"
          @click=${() =>
            this.guardDiscard(() => {
              this.tab = 'specs';
              this.isDirty = false;
            })}
        >
          AV Specs &amp; Readiness
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'files' ? 'btn-primary' : ''}"
          @click=${() =>
            this.guardDiscard(() => {
              this.tab = 'files';
              this.editing = false;
              this.isDirty = false;
            })}
        >
          Files &amp; Acoustics (${attachments.length})
        </button>
      </div>

      ${
        this.tab === 'overview'
          ? html`
              <sm-model-overview-tab
                .store=${this.store}
                .state=${s}
                .model=${model}
                .attachments=${attachments}
                ?canEdit=${this.isAdmin}
                ?editing=${this.editing}
                @sm-start-edit=${() => {
                  this.editing = true;
                  this.isDirty = false;
                }}
                @sm-dirty=${() => (this.isDirty = true)}
                @sm-cancel-edit=${() =>
                  this.guardDiscard(() => {
                    this.editing = false;
                    this.isDirty = false;
                  })}
                @sm-open-tab=${(
                  e: CustomEvent<{ tab: 'overview' | 'units' | 'specs' | 'files' }>,
                ) =>
                  this.guardDiscard(() => {
                    this.tab = e.detail.tab;
                    this.isDirty = false;
                  })}
                @sm-model-saved=${async () => {
                  await this.store.refreshAll();
                  await this.loadModel();
                  this.editing = false;
                  this.isDirty = false;
                }}
              ></sm-model-overview-tab>
            `
          : this.tab === 'units'
            ? html`
                <sm-model-units-tab
                  .store=${this.store}
                  .state=${s}
                  .model=${model}
                  .units=${units}
                  ?isAdmin=${this.isAdmin}
                  @sm-request-add-unit=${() => (this.showAddUnit = true)}
                ></sm-model-units-tab>
              `
            : this.tab === 'specs'
              ? html`
                  <sm-model-specs-tab
                    .store=${this.store}
                    .state=${s}
                    .model=${model}
                    .category=${cat}
                    ?canEdit=${this.isAdmin}
                    ?editing=${this.editing}
                    @sm-start-edit=${() => {
                      this.editing = true;
                      this.isDirty = false;
                    }}
                    @sm-dirty=${() => (this.isDirty = true)}
                    @sm-cancel-edit=${() =>
                      this.guardDiscard(() => {
                        this.editing = false;
                        this.isDirty = false;
                      })}
                    @sm-model-saved=${async () => {
                      await this.store.refreshAll();
                      await this.loadModel();
                      this.editing = false;
                      this.isDirty = false;
                    }}
                  ></sm-model-specs-tab>
                `
              : html`
                  <div style="display:flex;flex-direction:column;gap:1rem">
                    <div class="card">
                      <sm-attachment-manager
                        .attachments=${attachments}
                        ?can-upload=${this.isAdmin}
                        ?can-delete=${this.isAdmin}
                        ?uploading=${this.uploading}
                        @sm-upload=${(
                          e: CustomEvent<{
                            kind: AttachmentKind;
                            filename: string;
                            contentType: string;
                            data: Uint8Array;
                          }>,
                        ) => void this.handleUpload(e)}
                        @sm-delete=${(e: CustomEvent<{ attachmentId: string }>) =>
                          void this.handleDeleteAttachment(e)}
                      ></sm-attachment-manager>
                    </div>
                    ${
                      acousticSummary
                        ? html`
                            <sm-speaker-acoustics-card
                              .summary=${acousticSummary}
                              ?can-apply=${this.isAdmin}
                              @sm-apply-specs=${async (e: CustomEvent<AcousticProfileSummary>) => {
                                const sum = e.detail;
                                try {
                                  await this.store.client.updateModel(model.id, {
                                    specs: {
                                      ...model.specs,
                                      maxSplDb: Math.round(sum.maxContinuousSpl1mDb),
                                      coverage: `${Math.round(sum.nominalDispersionDeg.horizontal)}° × ${Math.round(sum.nominalDispersionDeg.vertical)}°`,
                                      frequencyRange: `${Math.round(sum.passbandHz.low3dB)}–${Math.round(sum.passbandHz.high3dB)} Hz`,
                                    },
                                  });
                                  await this.store.refreshAll();
                                  await this.loadModel();
                                  this.emitToast('Applied acoustic specs to model', 'success');
                                } catch (err) {
                                  this.emitToast(
                                    err instanceof Error
                                      ? err.message
                                      : 'Failed to apply acoustic specs',
                                    'error',
                                  );
                                }
                              }}
                            ></sm-speaker-acoustics-card>
                          `
                        : ''
                    }
                  </div>
                `
      }

      <sm-catalog-modals
        .store=${this.store}
        .state=${s}
        ?openUnit=${this.showAddUnit}
        defaultUnitModelId=${model.id}
        @sm-modals-close=${() => (this.showAddUnit = false)}
        @sm-unit-created=${() => void this.loadModel()}
      ></sm-catalog-modals>

      ${renderModelDetailDialogs({
        modelName: model.name,
        isReferenced:
          units.length > 0 ||
          bulkPools.length > 0 ||
          s.kitItems.some((k) => k.modelId === model.id),
        discardOpen: this.pendingDiscardAction !== null,
        deleteOpen: this.confirmDelete,
        onCancelDiscard: () => (this.pendingDiscardAction = null),
        onConfirmDiscard: () => {
          const fn = this.pendingDiscardAction;
          this.pendingDiscardAction = null;
          this.editing = false;
          this.isDirty = false;
          fn?.();
        },
        onCancelDelete: () => (this.confirmDelete = false),
        onConfirmDelete: () => {
          this.confirmDelete = false;
          void this.handleDeleteModel();
        },
      })}
    `;
  }
}

if (!customElements.get('sm-model-detail-view')) {
  customElements.define('sm-model-detail-view', SmModelDetailView);
}
