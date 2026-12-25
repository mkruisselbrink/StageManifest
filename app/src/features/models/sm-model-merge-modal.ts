// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Transactional Model Merge modal (`<sm-model-merge-modal>`) allowing admins to
 * pick a compatible target model, inspect exact repointed counts and blank spec
 * fills, and atomically merge & delete the duplicate source model.
 */

import { formatWeight, type Category, type ItemModel } from '@stagemanifest/core';
import {
  ApiError,
  type AppStateSnapshot,
  type AppStateStore,
  type ModelMergePreview,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement, type TemplateResult } from 'lit';
import { formatTrackingMode } from '../../lib/format/status.js';
import { emitToast } from '../../lib/toast.js';
import { handleSpaLinkClick, navigateTo } from '../../routing/router.js';
import { modelMergeModalStyles } from './sm-model-merge-modal.css.js';
import '@stagemanifest/ui/define/sm-model-picker';
import '@stagemanifest/ui/define/sm-modal';
import '@stagemanifest/ui/define/sm-thumbnail';

/** Admin modal for previewing and executing a transactional model merge. */
export class SmModelMergeModal extends LitElement {
  public static override styles = [baseControlStyles, modelMergeModalStyles];

  public static override properties = {
    open: { type: Boolean },
    store: { attribute: false },
    state: { attribute: false },
    sourceModel: { attribute: false },
    targetModelId: { state: true },
    fillBlankSpecs: { state: true },
    loadingPreview: { state: true },
    preview: { state: true },
    previewError: { state: true },
    busy: { state: true },
  };

  public open = false;
  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public sourceModel: ItemModel | null = null;

  private targetModelId = '';
  private fillBlankSpecs = true;
  private loadingPreview = false;
  private preview: ModelMergePreview | null = null;
  private previewError = '';
  private busy = false;
  private reqSeq = 0;

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('open') && this.open) {
      this.targetModelId = '';
      this.fillBlankSpecs = true;
      this.preview = null;
      this.previewError = '';
      this.loadingPreview = false;
      this.busy = false;
    }
  }

  private get compatibleModels(): readonly ItemModel[] {
    if (!this.sourceModel || !this.state) return [];
    const srcSerialized = this.sourceModel.trackingMode === 'serialized';
    return this.state.models.filter(
      (m) =>
        m.id !== this.sourceModel!.id &&
        !m.archivedAt &&
        (m.trackingMode === 'serialized') === srcSerialized,
    );
  }

  private async handleSelectTarget(targetId: string): Promise<void> {
    this.targetModelId = targetId;
    this.preview = null;
    this.previewError = '';
    if (!targetId || !this.sourceModel) return;
    const seq = ++this.reqSeq;
    this.loadingPreview = true;
    try {
      const res = await this.store.catalog.previewModelMerge(this.sourceModel.id, targetId);
      if (seq !== this.reqSeq) return;
      this.preview = res.preview;
    } catch (err) {
      if (seq !== this.reqSeq) return;
      this.previewError = err instanceof ApiError ? err.message : String(err);
    } finally {
      if (seq === this.reqSeq) this.loadingPreview = false;
    }
  }

  private async handleMerge(): Promise<void> {
    if (!this.sourceModel || !this.targetModelId || !this.preview) return;
    this.busy = true;
    try {
      const res = await this.store.catalog.mergeModel(this.sourceModel.id, {
        targetModelId: this.targetModelId,
        fillBlankSpecs: this.fillBlankSpecs,
      });
      emitToast(
        this,
        `Merged "${this.sourceModel.name}" into "${res.targetModel.name}".`,
        'success',
      );
      this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
      navigateTo(`/models/${encodeURIComponent(res.targetModel.id)}`);
    } catch (err) {
      emitToast(this, err instanceof ApiError ? err.message : String(err), 'error');
    } finally {
      this.busy = false;
    }
  }

  private renderPreviewCard(p: ModelMergePreview) {
    const c = p.counts;
    const rows: [string, number][] = [
      ['Serialized Units', c.assetUnits],
      ['Bulk Stock Pools', c.bulkStockPools],
      ['Kit Items', c.kitItems],
      ['Event Line Items', c.eventItems],
      ['Stage Plot Refs', c.embeddedDocRefs],
      ['Attachments', c.attachments],
      ['AI Proposals', c.enrichmentProposals],
    ];
    return html`
      <div class="impact-card">
        <div class="impact-title">
          Impact Preview: "${p.sourceModel.name}" → "${p.targetModel.name}"
        </div>
        <div class="impact-grid">
          ${rows.map(
            ([label, count]) => html`
              <div class="impact-cell ${count > 0 ? 'nonzero' : ''}">
                <span>${label}</span>
                <strong class="tabular">${count}</strong>
              </div>
            `,
          )}
        </div>
        ${
          c.coLocatedBulkPools > 0
            ? html`<div class="sm-muted-sm">
                ${c.coLocatedBulkPools} co-located bulk pool${c.coLocatedBulkPools === 1 ? '' : 's'}
                will automatically sum quantities into the target model's existing pool.
              </div>`
            : ''
        }
        ${
          p.blankFieldsToFill.length > 0
            ? html`
                <label class="check-row">
                  <input
                    type="checkbox"
                    .checked=${this.fillBlankSpecs}
                    @change=${(e: Event) =>
                      (this.fillBlankSpecs = (e.target as HTMLInputElement).checked)}
                  />
                  <span>
                    Fill ${p.blankFieldsToFill.length} blank target
                    field${p.blankFieldsToFill.length === 1 ? '' : 's'} from source model
                  </span>
                </label>
                <ul class="blank-list ${this.fillBlankSpecs ? '' : 'dimmed'}">
                  ${p.blankFieldsToFill.map((f) => {
                    const displayVal =
                      f.field === 'weightGrams' && this.sourceModel?.weightGrams !== null
                        ? formatWeight(this.sourceModel!.weightGrams, this.state.unitSystem)
                        : f.valuePreview;
                    return html`<li><strong>${f.label}:</strong> ${displayVal}</li>`;
                  })}
                </ul>
              `
            : html`<div class="sm-muted-xs">
                Target model already has all specs & metadata populated from source.
              </div>`
        }
      </div>
    `;
  }

  protected override render() {
    if (!this.open || !this.sourceModel) return html``;
    const catNames = new Map(this.state.categories.map((c) => [c.id, c.name]));
    return html`
      <sm-modal
        ?open=${this.open}
        heading="Merge Model into Another Model"
        @sm-close=${() => {
          if (!this.busy) {
            this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
          }
        }}
      >
        <div class="stack">
          <div class="warn-box">
            <strong>Permanent merge:</strong> All units, bulk stock, kits, events, patch lists,
            stage plots, and attachments on <strong>${this.sourceModel.name}</strong> will be moved
            to the target model, and this source model will be permanently deleted. Existing target
            specs, I/O ports, and photos are preserved.
          </div>

          <sm-model-picker
            label="Target Model (Keep)"
            placeholder="Search compatible target model…"
            .models=${this.compatibleModels}
            .categoryNamesById=${catNames}
            .value=${this.targetModelId}
            @sm-change=${(e: CustomEvent<{ value: string }>) =>
              void this.handleSelectTarget(e.detail.value)}
          ></sm-model-picker>

          ${
            this.compatibleModels.length === 0
              ? html`<div class="sm-muted-xs">
                  No compatible active target models found (targets must share the same serialized
                  vs. bulk/consumable tracking mode).
                </div>`
              : ''
          }
          ${this.loadingPreview ? html`<div class="sm-text-sm">Calculating impact…</div>` : ''}
          ${this.previewError ? html`<div class="err-box">${this.previewError}</div>` : ''}
          ${this.preview ? this.renderPreviewCard(this.preview) : ''}
        </div>

        <div slot="footer" class="modal-footer-end">
          <button
            type="button"
            class="btn"
            ?disabled=${this.busy}
            @click=${() =>
              this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }))}
          >
            Cancel
          </button>
          <button
            type="button"
            class="btn btn-danger"
            ?disabled=${this.busy || !this.preview}
            @click=${() => void this.handleMerge()}
          >
            ${this.busy ? 'Merging…' : 'Merge & Delete Source'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-model-merge-modal')) {
  customElements.define('sm-model-merge-modal', SmModelMergeModal);
}

/** Renders the Model Detail hero header and admin action buttons. */
export function renderModelDetailHero(p: {
  readonly model: ItemModel;
  readonly category: Category | null | undefined;
  readonly connectorTypes: AppStateSnapshot['connectorTypes'];
  readonly unitSystem: AppStateSnapshot['unitSystem'];
  readonly isAdmin: boolean;
  readonly isReferenced: boolean;
  readonly onDuplicate: () => void;
  readonly onMerge: () => void;
  readonly onAddUnit: () => void;
  readonly onDelete: () => void;
}): TemplateResult {
  const { model, category: cat } = p;
  return html`
    <div class="hero">
      <div class="hero-left">
        ${
          model.imageAttachmentId
            ? html`<a
                href="/api/attachments/${encodeURIComponent(model.imageAttachmentId)}/file"
                target="_blank"
                rel="noopener"
                title="Open full-size photo"
                class="hero-photo-link"
              >
                <sm-thumbnail
                  attachment-id=${model.imageAttachmentId}
                  label=${model.name}
                  size="lg"
                  .interconnect=${model.specs.interconnect}
                  .connectorTypes=${p.connectorTypes}
                  .unitSystem=${p.unitSystem}
                ></sm-thumbnail>
              </a>`
            : html`<sm-thumbnail
                attachment-id=""
                label=${model.name}
                size="lg"
                .interconnect=${model.specs.interconnect}
                .connectorTypes=${p.connectorTypes}
                .unitSystem=${p.unitSystem}
              ></sm-thumbnail>`
        }
        <div>
          <h1 class="hero-title">${model.name}</h1>
          <div class="hero-badges">
            ${
              cat
                ? html`<a
                    class="badge badge-link"
                    href="/catalog?category=${encodeURIComponent(cat.id)}"
                    title="View models in ${cat.name}"
                    @click=${(e: MouseEvent) =>
                      handleSpaLinkClick(e, `/catalog?category=${encodeURIComponent(cat.id)}`)}
                    >${cat.name}</a
                  >`
                : html`<span class="badge">Uncategorized</span>`
            }
            <span class="badge">${formatTrackingMode(model.trackingMode)}</span>
            ${model.archivedAt ? html`<span class="badge badge-warn">Archived</span>` : ''}
            ${model.isContainer ? html`<span class="badge">Container</span>` : ''}
            ${
              model.weightGrams !== null
                ? html`<span class="badge tabular"
                    >${formatWeight(model.weightGrams, p.unitSystem)}</span
                  >`
                : ''
            }
          </div>
        </div>
      </div>
      ${
        p.isAdmin
          ? html`
              <div class="sm-row sm-row-wrap">
                <button type="button" class="btn btn-sm" @click=${p.onDuplicate}>
                  Duplicate Model
                </button>
                <button type="button" class="btn btn-sm" @click=${p.onMerge}>Merge…</button>
                ${
                  !model.archivedAt && model.trackingMode === 'serialized'
                    ? html`<button type="button" class="btn btn-sm" @click=${p.onAddUnit}>
                        + Add Unit
                      </button>`
                    : ''
                }
                ${
                  !model.archivedAt
                    ? html`<button type="button" class="btn btn-danger btn-sm" @click=${p.onDelete}>
                        ${p.isReferenced ? 'Archive Model' : 'Delete Model'}
                      </button>`
                    : ''
                }
              </div>
            `
          : ''
      }
    </div>
  `;
}
