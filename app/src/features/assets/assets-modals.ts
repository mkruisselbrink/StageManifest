// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit modal/dialog cluster renderer for `<sm-assets-view>`: Share Link,
 * Bulk Edit, Add Unit, Batch Move, and Batch Retire confirmation dialogs.
 */

import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import { renderAssetsBatchMoveModal } from './assets-batch-bar.js';
import '@stagemanifest/ui/define/sm-confirm-dialog';

/** Renders all overlays/dialogs owned by `<sm-assets-view>`. */
export function renderAssetsModals(p: {
  readonly store: AppStateStore;
  readonly state: AppStateSnapshot;
  readonly selectedIds: ReadonlySet<string>;
  readonly categoryFilter: string;
  readonly statusFilter: string;
  readonly locationFilter: string;
  readonly searchQuery: string;
  readonly showShareModal: boolean;
  readonly batchEditOpen: boolean;
  readonly showAddUnit: boolean;
  readonly batchMoveOpen: boolean;
  readonly batchMoveMode: 'location' | 'container';
  readonly batchMoveTargetId: string;
  readonly confirmBatchRetire: boolean;
  readonly onCloseShare: () => void;
  readonly onClearSelection: () => void;
  readonly onCloseBatchEdit: () => void;
  readonly onCloseAddUnit: () => void;
  readonly onBatchMoveModeChange: (mode: 'location' | 'container') => void;
  readonly onBatchMoveTargetChange: (id: string) => void;
  readonly onCloseBatchMove: () => void;
  readonly onSubmitBatchMove: (e: Event) => void;
  readonly onCancelRetire: () => void;
  readonly onConfirmRetire: () => void;
}): TemplateResult {
  return html`
    <sm-share-link-modal
      ?open=${p.showShareModal}
      .store=${p.store}
      targetKind="filtered_assets"
      defaultLabel="Shared Assets List"
      .initialScope=${{
        categoryId: p.categoryFilter || null,
        status: p.statusFilter || null,
        locationId: p.locationFilter || null,
        q: p.searchQuery || null,
      }}
      @sm-close=${p.onCloseShare}
    ></sm-share-link-modal>

    <sm-assets-bulk-edit-modal
      ?open=${p.batchEditOpen}
      .store=${p.store}
      .unitIds=${[...p.selectedIds]}
      .selectedTags=${p.state.units
        .filter((u) => p.selectedIds.has(u.id))
        .map((u) => (u.name ? `${u.assetTag} (${u.name})` : u.assetTag))}
      @sm-applied=${p.onClearSelection}
      @sm-close=${p.onCloseBatchEdit}
    ></sm-assets-bulk-edit-modal>

    <sm-catalog-modals
      .store=${p.store}
      .state=${p.state}
      ?openUnit=${p.showAddUnit}
      @sm-modals-close=${p.onCloseAddUnit}
    ></sm-catalog-modals>

    ${renderAssetsBatchMoveModal({
      state: p.state,
      open: p.batchMoveOpen,
      selectedCount: p.selectedIds.size,
      mode: p.batchMoveMode,
      targetId: p.batchMoveTargetId,
      onModeChange: p.onBatchMoveModeChange,
      onTargetChange: p.onBatchMoveTargetChange,
      onClose: p.onCloseBatchMove,
      onSubmit: p.onSubmitBatchMove,
    })}

    <sm-confirm-dialog
      heading="Retire Selected Assets?"
      message=${`Mark ${p.selectedIds.size} selected unit(s) as Retired? Retired assets are hidden from active event pickers and printable label sheets.`}
      confirm-label="Retire Assets"
      danger
      ?open=${p.confirmBatchRetire}
      @sm-cancel=${p.onCancelRetire}
      @sm-confirm=${p.onConfirmRetire}
    ></sm-confirm-dialog>
  `;
}
