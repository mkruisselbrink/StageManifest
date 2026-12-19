// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Autonomous overlay/dialog cluster component (`<sm-assets-modals>`) for
 * `<sm-assets-view>`: Share Link, Bulk Edit, Add Unit, Batch Move, and Batch
 * Retire confirmation dialogs.
 */

import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import '@stagemanifest/ui/define/sm-confirm-dialog';
import { html, LitElement } from 'lit';
import { emitSmEvent } from '../../lib/events.js';
import '../../shared/sm-catalog-modals.js';
import '../../shared/sm-share-link-modal.js';
import { renderAssetsBatchMoveModal } from './assets-batch-bar.js';
import './sm-assets-bulk-edit-modal.js';

/** Active dialog kind inside `<sm-assets-modals>`. */
export type AssetsModalKind = 'none' | 'share' | 'bulk-edit' | 'add-unit' | 'batch-move' | 'retire';

/** Filter snapshot passed to the Shared Assets List modal. */
export interface AssetsModalFilters {
  readonly categoryId: string;
  readonly status: string;
  readonly locationId: string;
  readonly q: string;
}

/**
 * Modal cluster for `<sm-assets-view>` (`<sm-assets-modals>`).
 *
 * @fires sm-close
 * @fires sm-clear-selection
 * @fires sm-batch-move
 * @fires sm-confirm-retire
 */
export class SmAssetsModals extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    selectedIds: { attribute: false },
    filters: { attribute: false },
    activeModal: { type: String },
    batchMoveMode: { state: true },
    batchMoveTargetId: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public selectedIds: ReadonlySet<string> = new Set();
  public filters: AssetsModalFilters = { categoryId: '', status: '', locationId: '', q: '' };
  public activeModal: AssetsModalKind = 'none';

  private batchMoveMode: 'location' | 'container' = 'location';
  private batchMoveTargetId = '';

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('activeModal') && this.activeModal === 'batch-move') {
      this.batchMoveMode = 'location';
      this.batchMoveTargetId = '';
    }
  }

  protected override render() {
    const s = this.state;
    if (!s) return html``;

    return html`
      <sm-share-link-modal
        ?open=${this.activeModal === 'share'}
        .store=${this.store}
        targetKind="filtered_assets"
        defaultLabel="Shared Assets List"
        .initialScope=${{
          categoryId: this.filters.categoryId || null,
          status: this.filters.status || null,
          locationId: this.filters.locationId || null,
          q: this.filters.q || null,
        }}
        @sm-close=${() => emitSmEvent(this, 'sm-close')}
      ></sm-share-link-modal>

      <sm-assets-bulk-edit-modal
        ?open=${this.activeModal === 'bulk-edit'}
        .store=${this.store}
        .unitIds=${[...this.selectedIds]}
        .selectedTags=${s.units
          .filter((u) => this.selectedIds.has(u.id))
          .map((u) => (u.name ? `${u.assetTag} (${u.name})` : u.assetTag))}
        @sm-applied=${() => emitSmEvent(this, 'sm-clear-selection')}
        @sm-close=${() => emitSmEvent(this, 'sm-close')}
      ></sm-assets-bulk-edit-modal>

      <sm-catalog-modals
        .store=${this.store}
        .state=${s}
        ?openUnit=${this.activeModal === 'add-unit'}
        @sm-modals-close=${() => emitSmEvent(this, 'sm-close')}
      ></sm-catalog-modals>

      ${renderAssetsBatchMoveModal({
        state: s,
        open: this.activeModal === 'batch-move',
        selectedCount: this.selectedIds.size,
        mode: this.batchMoveMode,
        targetId: this.batchMoveTargetId,
        onModeChange: (mode) => {
          this.batchMoveMode = mode;
          this.batchMoveTargetId = '';
        },
        onTargetChange: (id) => (this.batchMoveTargetId = id),
        onClose: () => emitSmEvent(this, 'sm-close'),
        onSubmit: (e: Event) => {
          e.preventDefault();
          if (!this.batchMoveTargetId) return;
          emitSmEvent(this, 'sm-batch-move', {
            mode: this.batchMoveMode,
            targetId: this.batchMoveTargetId,
          });
        },
      })}

      <sm-confirm-dialog
        heading="Retire Selected Assets?"
        message=${`Mark ${this.selectedIds.size} selected unit(s) as Retired? Retired assets are hidden from active event pickers and printable label sheets.`}
        confirm-label="Retire Assets"
        danger
        ?open=${this.activeModal === 'retire'}
        @sm-cancel=${() => emitSmEvent(this, 'sm-close')}
        @sm-confirm=${() => emitSmEvent(this, 'sm-confirm-retire')}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-assets-modals')) {
  customElements.define('sm-assets-modals', SmAssetsModals);
}
