// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Full Model Detail & Editor page (`/models/:id`, `<sm-model-detail-view>`) with
 * Overview editing, Units/Bulk stock list, AV Specs & Readiness tab, Files &
 * Acoustics manager, and Archive/Delete confirmation.
 */

import {
  formatCents,
  formatWeight,
  type AcousticProfileSummary,
  type AttachmentKind,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, ModelDetailResponse } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { navigateTo } from '../router.js';
import './sm-model-overview-tab.js';
import './sm-model-specs-tab.js';

const detailCss = css`
  .hero {
    display: flex;
    gap: 1rem;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }
  .hero-left {
    display: flex;
    gap: 1rem;
    align-items: center;
    min-width: 0;
  }
  .tabs {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0.55rem;
    margin-bottom: 1rem;
  }
`;

/** Full tabbed Model Detail & Editor workspace (`<sm-model-detail-view>`). */
export class SmModelDetailView extends LitElement {
  public static override styles = [baseControlStyles, detailCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    modelId: { type: String },
    detail: { state: true },
    tab: { state: true },
    editing: { state: true },
    uploading: { state: true },
    confirmDelete: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public modelId = '';

  private detail: ModelDetailResponse | null = null;
  private tab: 'overview' | 'units' | 'specs' | 'files' = 'overview';
  private editing = false;
  private uploading = false;
  private confirmDelete = false;

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('modelId') && this.modelId) {
      this.editing = false;
      void this.loadModel();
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

  private async loadModel(): Promise<void> {
    if (this.state.offlineMode) {
      const m = this.state.models.find((x) => x.id === this.modelId);
      if (m) {
        this.detail = {
          model: m,
          units: this.state.units.filter((u) => u.modelId === m.id),
          attachments: [],
        };
      }
      return;
    }
    try {
      this.detail = await this.store.client.getModel(this.modelId);
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to load model', 'error');
    }
  }

  private async handleQuickAddUnit(): Promise<void> {
    if (!this.detail) return;
    try {
      const res = await this.store.client.createUnit({ modelId: this.detail.model.id });
      await this.store.refreshAll();
      await this.loadModel();
      this.emitToast(`Created unit ${res.unit.assetTag}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to create unit', 'error');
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
    if (!this.detail) return html`<div class="card">Loading model…</div>`;
    const { model, units, attachments } = this.detail;
    const s = this.state;
    const cat = s.categories.find((c) => c.id === model.categoryId) ?? null;
    const locById = new Map(s.locations.map((l) => [l.id, l.name]));
    const bulkPools = s.bulkStock.filter((b) => b.modelId === model.id);
    const acousticAtt = attachments.find(
      (a) => a.kind === 'wss_speaker' && a.metadata?.acousticSummary,
    );
    const acousticSummary =
      (acousticAtt?.metadata?.acousticSummary as AcousticProfileSummary | undefined) ?? null;

    return html`
      <div style="margin-bottom:0.5rem">
        <button type="button" class="btn btn-sm" @click=${() => navigateTo('/catalog')}>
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
              <span class="badge">${model.trackingMode}</span>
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
                    class="btn btn-sm ${this.editing ? '' : 'btn-primary'}"
                    @click=${() => (this.editing = !this.editing)}
                  >
                    ${this.editing ? 'Done Editing' : 'Edit Model'}
                  </button>
                  ${
                    model.trackingMode === 'serialized'
                      ? html`<button
                          type="button"
                          class="btn btn-sm"
                          @click=${() => void this.handleQuickAddUnit()}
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
                    Archive / Delete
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
          @click=${() => (this.tab = 'overview')}
        >
          Overview
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'units' ? 'btn-primary' : ''}"
          @click=${() => (this.tab = 'units')}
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
          @click=${() => (this.tab = 'specs')}
        >
          AV Specs &amp; Readiness
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'files' ? 'btn-primary' : ''}"
          @click=${() => (this.tab = 'files')}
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
                @sm-cancel-edit=${() => (this.editing = false)}
                @sm-open-tab=${(
                  e: CustomEvent<{ tab: 'overview' | 'units' | 'specs' | 'files' }>,
                ) => (this.tab = e.detail.tab)}
                @sm-model-saved=${async () => {
                  this.editing = false;
                  await this.store.refreshAll();
                  await this.loadModel();
                }}
              ></sm-model-overview-tab>
            `
          : this.tab === 'units'
            ? model.trackingMode === 'serialized'
              ? html`
                  <div class="table-wrap" tabindex="0">
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Asset Tag</th>
                          <th scope="col">Name</th>
                          <th scope="col">Serial</th>
                          <th scope="col">Status</th>
                          <th scope="col">Home Location</th>
                          ${this.isAdmin ? html`<th scope="col">Purchase Cost</th>` : ''}
                        </tr>
                      </thead>
                      <tbody>
                        ${units.map(
                          (u) => html`
                            <tr
                              style="cursor:pointer"
                              @click=${() => navigateTo(`/u/${encodeURIComponent(u.assetTag)}`)}
                            >
                              <td class="mono"><strong>${u.assetTag}</strong></td>
                              <td>${u.name ?? '—'}</td>
                              <td class="mono">${u.serial ?? '—'}</td>
                              <td>
                                <span
                                  class="badge ${
                                    u.status === 'available'
                                      ? 'badge-success'
                                      : u.status === 'needs_repair'
                                        ? 'badge-warning'
                                        : 'badge-danger'
                                  }"
                                  >${u.status}</span
                                >
                              </td>
                              <td>
                                ${u.homeLocationId ? (locById.get(u.homeLocationId) ?? '—') : '—'}
                              </td>
                              ${
                                this.isAdmin
                                  ? html`<td class="tabular">
                                      ${
                                        u.purchaseCostCents !== null
                                          ? formatCents(u.purchaseCostCents, s.instanceCurrency)
                                          : '—'
                                      }
                                    </td>`
                                  : ''
                              }
                            </tr>
                          `,
                        )}
                        ${
                          units.length === 0
                            ? html`<tr>
                                <td
                                  colspan="6"
                                  style="text-align:center;color:var(--sm-text-muted)"
                                >
                                  No serialized units for this model yet.
                                </td>
                              </tr>`
                            : ''
                        }
                      </tbody>
                    </table>
                  </div>
                `
              : html`
                  <div class="card">
                    <div
                      style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem"
                    >
                      <strong>Bulk Stock Pools</strong>
                      <button type="button" class="btn btn-sm" @click=${() => navigateTo('/bulk')}>
                        Manage in Bulk Stock →
                      </button>
                    </div>
                    ${bulkPools.map(
                      (b) => html`
                        <div
                          style="display:flex;justify-content:space-between;padding:0.45rem 0;border-bottom:1px solid var(--sm-border)"
                        >
                          <span>
                            ${
                              b.locationId
                                ? locById.get(b.locationId)
                                : b.containerUnitId
                                  ? `Container ${b.containerUnitId}`
                                  : 'Unassigned'
                            }
                          </span>
                          <strong class="tabular">${b.quantity} qty</strong>
                        </div>
                      `,
                    )}
                  </div>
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
                    @sm-start-edit=${() => (this.editing = true)}
                    @sm-cancel-edit=${() => (this.editing = false)}
                    @sm-model-saved=${async () => {
                      this.editing = false;
                      await this.store.refreshAll();
                      await this.loadModel();
                    }}
                  ></sm-model-specs-tab>
                `
              : html`
                  <div style="display:flex;flex-direction:column;gap:1rem">
                    ${
                      acousticSummary
                        ? html`
                            <sm-speaker-acoustics-card
                              .summary=${acousticSummary}
                              ?can-apply=${this.isAdmin}
                              @sm-apply-specs=${async (e: CustomEvent<AcousticProfileSummary>) => {
                                const sum = e.detail;
                                await this.store.client.updateModel(model.id, {
                                  specs: {
                                    ...model.specs,
                                    maxSplDb: sum.maxContinuousSpl1mDb,
                                    coverageH: sum.nominalDispersionDeg.horizontal,
                                    coverageV: sum.nominalDispersionDeg.vertical,
                                  },
                                });
                                await this.store.refreshAll();
                                await this.loadModel();
                                this.emitToast('Applied acoustic specs to model', 'success');
                              }}
                            ></sm-speaker-acoustics-card>
                          `
                        : ''
                    }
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
                  </div>
                `
      }

      <sm-confirm-dialog
        heading="Archive or Delete Model?"
        message="Referenced models are safely archived; unreferenced models are permanently deleted."
        confirm-label="Archive / Delete"
        danger
        ?open=${this.confirmDelete}
        @sm-cancel=${() => (this.confirmDelete = false)}
        @sm-confirm=${() => {
          this.confirmDelete = false;
          void this.handleDeleteModel();
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-model-detail-view')) {
  customElements.define('sm-model-detail-view', SmModelDetailView);
}
