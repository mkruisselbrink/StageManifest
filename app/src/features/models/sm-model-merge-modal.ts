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
import { css, html, LitElement, type TemplateResult } from 'lit';
import { formatTrackingMode } from '../../lib/formatters.js';
import { handleSpaLinkClick, navigateTo } from '../../routing/router.js';
import '@stagemanifest/ui/define/sm-model-picker';
import '@stagemanifest/ui/define/sm-modal';
import '@stagemanifest/ui/define/sm-thumbnail';

const styles = css`
  .stack {
    display: grid;
    gap: 0.85rem;
  }
  .warn-box {
    padding: 0.7rem 0.85rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-warning);
    background: var(--sm-warning-bg);
    color: var(--sm-warning);
    font-size: 0.85rem;
    line-height: 1.45;
  }
  .err-box {
    padding: 0.7rem 0.85rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-danger);
    background: var(--sm-danger-bg);
    color: var(--sm-danger);
    font-size: 0.85rem;
  }
  .impact-card {
    padding: 0.85rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-2);
    display: grid;
    gap: 0.65rem;
  }
  .impact-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 0.45rem;
  }
  .impact-cell {
    padding: 0.45rem 0.6rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
  .impact-cell strong {
    font-weight: 500;
  }
  .impact-cell.nonzero {
    border-color: var(--sm-accent);
    color: var(--sm-text);
  }
  .impact-cell.nonzero strong {
    font-weight: 700;
    color: var(--sm-accent);
  }
  .blank-list {
    margin: 0.25rem 0 0;
    padding-left: 1.15rem;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
    display: grid;
    gap: 0.2rem;
    transition: opacity 0.15s ease;
  }
  .blank-list.dimmed {
    opacity: 0.4;
  }
  .check-row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    font-size: 0.86rem;
    cursor: pointer;
  }
`;

/** Admin modal for previewing and executing a transactional model merge. */
export class SmModelMergeModal extends LitElement {
  public static override styles = [baseControlStyles, styles];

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
      const res = await this.store.client.catalog.previewModelMerge(this.sourceModel.id, targetId);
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
      const res = await this.store.client.catalog.mergeModel(this.sourceModel.id, {
        targetModelId: this.targetModelId,
        fillBlankSpecs: this.fillBlankSpecs,
      });
      await this.store.refresh('models', 'units', 'bulkStock', 'kits');
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: `Merged "${this.sourceModel.name}" into "${res.targetModel.name}".`,
            variant: 'success',
          },
          bubbles: true,
          composed: true,
        }),
      );
      this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
      navigateTo(`/models/${encodeURIComponent(res.targetModel.id)}`);
    } catch (err) {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: err instanceof ApiError ? err.message : String(err),
            variant: 'error',
          },
          bubbles: true,
          composed: true,
        }),
      );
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
      ['Patch Devices', c.patchDevices],
      ['Patch Rows', c.inputPatches + c.outputPatches],
      ['Stage Plot Refs', c.stagePlotRefs],
      ['Attachments', c.attachments],
      ['AI Proposals', c.enrichmentProposals],
    ];
    return html`
      <div class="impact-card">
        <div style="font-weight:600;font-size:0.9rem">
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
            ? html`<div style="font-size:0.82rem;color:var(--sm-text-muted)">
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
            : html`<div style="font-size:0.82rem;color:var(--sm-text-muted)">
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
              ? html`<div style="font-size:0.82rem;color:var(--sm-text-muted)">
                  No compatible active target models found (targets must share the same serialized
                  vs. bulk/consumable tracking mode).
                </div>`
              : ''
          }
          ${this.loadingPreview ? html`<div style="font-size:0.85rem">Calculating impact…</div>` : ''}
          ${this.previewError ? html`<div class="err-box">${this.previewError}</div>` : ''}
          ${this.preview ? this.renderPreviewCard(this.preview) : ''}
        </div>

        <div slot="footer" style="display:flex;justify-content:flex-end;gap:0.5rem">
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
                style="display:inline-flex;border-radius:var(--sm-radius,10px)"
              >
                <sm-thumbnail
                  attachment-id=${model.imageAttachmentId}
                  label=${model.name}
                  size="lg"
                ></sm-thumbnail>
              </a>`
            : html`<sm-thumbnail attachment-id="" label=${model.name} size="lg"></sm-thumbnail>`
        }
        <div>
          <h1 style="margin:0;font-size:1.4rem">${model.name}</h1>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.35rem">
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
              <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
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
