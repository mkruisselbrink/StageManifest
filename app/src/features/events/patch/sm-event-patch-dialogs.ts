// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Autonomous overlay/dialog cluster component (`<sm-event-patch-dialogs>`)
 * composing Device, Stereo Pair / Act, Row Details, Cross-Act Rollup Sync, and
 * Delete Confirm dialogs for `<sm-event-patch-tab>`.
 */

import type {
  AssetUnit,
  Category,
  EventAct,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  EventPatchSheetPayload,
  ItemModel,
  Kit,
  KitItem,
  ResolvedActPatches,
  SignalTypeRecord,
  StageEvent,
  StandTypeRecord,
} from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import '@stagemanifest/ui/define/sm-confirm-dialog';
import { html, LitElement } from 'lit';
import { emitToast } from '../../../lib/toast.js';
import {
  getPatchDeleteDialogCopy,
  saveEventAct,
  savePatchDevice,
  savePatchRowDetails,
  type PendingPatchDelete,
} from './event-patch-actions.js';
import './sm-event-patch-device-modal.js';
import { type PatchModalMode } from './sm-event-patch-modals.js';
import './sm-event-patch-modals.js';
import './sm-event-patch-rollup-modal.js';
import './sm-event-patch-row-modal.js';

/** Reference catalog collections passed to patch modal pickers. */
export interface PatchDialogsCatalog {
  readonly models: readonly ItemModel[];
  readonly categories: readonly Category[];
  readonly units: readonly AssetUnit[];
  readonly kits: readonly Kit[];
  readonly kitItems: readonly KitItem[];
  readonly signalTypes: readonly SignalTypeRecord[];
  readonly standTypes: readonly StandTypeRecord[];
}

/** Capability and numeric options passed to `<sm-event-patch-dialogs>`. */
export interface PatchDialogsOptions {
  readonly nextChannel: number;
  readonly canSyncPackList: boolean;
  readonly offlineMode: boolean;
  readonly isAdmin: boolean;
}

/** Active modal state snapshot passed to `<sm-event-patch-dialogs>`. */
export interface PatchDialogsState {
  readonly deviceModalOpen: boolean;
  readonly editingDevice: EventPatchDevice | null;
  readonly modalMode: PatchModalMode;
  readonly editingAct: EventAct | null;
  readonly cloningAct: EventAct | null;
  readonly rowModalOpen: boolean;
  readonly rowModalKind: 'input' | 'output';
  readonly editingInputPatch: EventInputPatch | null;
  readonly editingOutputPatch: EventOutputPatch | null;
  readonly showRollupModal: boolean;
  readonly rollupSyncing: boolean;
  readonly pendingDelete: PendingPatchDelete | null;
}

/** Patch workspace modal cluster (`<sm-event-patch-dialogs>`). */
export class SmEventPatchDialogs extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    store: { attribute: false },
    event: { attribute: false },
    sheet: { attribute: false },
    activeResolved: { attribute: false },
    catalog: { attribute: false },
    options: { attribute: false },
    dialogState: { attribute: false },
    rollupSyncing: { state: true },
  };

  public store!: AppStateStore;
  public event!: StageEvent;
  public sheet!: EventPatchSheetPayload;
  public activeResolved: ResolvedActPatches | null = null;
  public catalog!: PatchDialogsCatalog;
  public options!: PatchDialogsOptions;
  public dialogState!: Omit<PatchDialogsState, 'rollupSyncing'>;
  private rollupSyncing = false;

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private async runDialogMutation(fn: () => Promise<void>, fallbackErr: string): Promise<void> {
    try {
      await fn();
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : fallbackErr, 'error');
    }
  }

  private handleSaveDevice(d: {
    deviceId: string | null;
    body: Record<string, unknown>;
    companionTailsBody?: Record<string, unknown>;
  }): void {
    void this.runDialogMutation(async () => {
      const msg = await savePatchDevice(
        this.store,
        this.event.id,
        d.deviceId,
        d.body,
        d.companionTailsBody,
      );
      emitToast(this, msg, 'success');
      this.emit('sm-close-device');
      this.emit('sm-patch-mutated');
    }, 'Failed to save device');
  }

  private handleSaveStereoInput(body: Record<string, unknown>): void {
    this.emit('sm-save-stereo-input', body);
  }

  private handleSaveAct(d: {
    editingActId: string | null;
    cloningActId: string | null;
    body: Record<string, unknown>;
  }): void {
    void this.runDialogMutation(async () => {
      const res = await saveEventAct(
        this.store,
        this.event.id,
        d.editingActId,
        d.cloningActId,
        d.body,
      );
      emitToast(this, res.toast, 'success');
      this.emit('sm-close-modal');
      this.emit('sm-patch-mutated', { selectedActId: res.selectedActId });
    }, 'Failed to save act');
  }

  private handleSaveRow(d: {
    kind: 'input' | 'output';
    patchId: string;
    body: Record<string, unknown>;
  }): void {
    if (!this.activeResolved) return;
    const actId = this.activeResolved.act.id;
    void this.runDialogMutation(async () => {
      await savePatchRowDetails(this.store, this.event.id, actId, d.kind, d.patchId, d.body);
      emitToast(this, 'Saved patch row details', 'success');
      this.emit('sm-close-row');
      this.emit('sm-patch-mutated');
    }, 'Failed to save details');
  }

  private handleSyncRollup(
    items: readonly { modelId: string; quantityToAdd: number; notes?: string }[],
  ): void {
    this.rollupSyncing = true;
    void this.runDialogMutation(async () => {
      const res = await this.store.patch.syncEventPatchRollup(this.event.id, items);
      emitToast(this, `Synced ${res.syncedCount} line(s) to Event Pack List`, 'success');
      this.emit('sm-close-rollup');
      this.emit('sm-patch-mutated', { refreshEvent: true });
    }, 'Failed to sync pack list').finally(() => {
      this.rollupSyncing = false;
    });
  }

  protected override render() {
    if (!this.event || !this.sheet || !this.catalog || !this.options || !this.dialogState) {
      return html``;
    }
    const d = this.dialogState;
    const cat = this.catalog;
    const opt = this.options;
    const deleteCopy = getPatchDeleteDialogCopy(d.pendingDelete);

    return html`
      <sm-event-patch-device-modal
        ?open=${d.deviceModalOpen}
        .editingDevice=${d.editingDevice}
        .devices=${this.sheet.devices}
        .models=${cat.models}
        .categories=${cat.categories}
        .units=${cat.units}
        .kits=${cat.kits}
        .kitItems=${cat.kitItems}
        @sm-close=${(e: Event) => {
          e.stopPropagation();
          this.emit('sm-close-device');
        }}
        @sm-save-device=${(
          e: CustomEvent<{
            deviceId: string | null;
            body: Record<string, unknown>;
            companionTailsBody?: Record<string, unknown>;
          }>,
        ) => {
          e.stopPropagation();
          this.handleSaveDevice(e.detail);
        }}
      ></sm-event-patch-device-modal>

      <sm-event-patch-modals
        .mode=${d.modalMode}
        .editingAct=${d.editingAct}
        .cloningAct=${d.cloningAct}
        .nextChannel=${opt.nextChannel}
        .devices=${this.sheet.devices}
        .models=${cat.models}
        .categories=${cat.categories}
        .standTypes=${cat.standTypes}
        @sm-close=${(e: Event) => {
          e.stopPropagation();
          this.emit('sm-close-modal');
        }}
        @sm-save-stereo-input=${(e: CustomEvent<Record<string, unknown>>) => {
          e.stopPropagation();
          this.handleSaveStereoInput(e.detail);
        }}
        @sm-save-act=${(
          e: CustomEvent<{
            editingActId: string | null;
            cloningActId: string | null;
            body: Record<string, unknown>;
          }>,
        ) => {
          e.stopPropagation();
          this.handleSaveAct(e.detail);
        }}
      ></sm-event-patch-modals>

      <sm-event-patch-row-modal
        ?open=${d.rowModalOpen}
        .kind=${d.rowModalKind}
        .inputPatch=${d.editingInputPatch}
        .outputPatch=${d.editingOutputPatch}
        .effectiveInputs=${this.activeResolved?.inputs ?? []}
        .devices=${this.sheet.devices}
        .models=${cat.models}
        .signalTypes=${cat.signalTypes}
        @sm-close=${(e: Event) => {
          e.stopPropagation();
          this.emit('sm-close-row');
        }}
        @sm-save-row-details=${(
          e: CustomEvent<{
            kind: 'input' | 'output';
            patchId: string;
            body: Record<string, unknown>;
          }>,
        ) => {
          e.stopPropagation();
          this.handleSaveRow(e.detail);
        }}
      ></sm-event-patch-row-modal>

      <sm-event-patch-rollup-modal
        ?open=${d.showRollupModal}
        .event=${this.event}
        .rollup=${this.sheet.rollup}
        ?canSyncPackList=${opt.canSyncPackList}
        ?offlineMode=${opt.offlineMode}
        ?isAdmin=${opt.isAdmin}
        ?syncing=${this.rollupSyncing}
        @sm-close=${(e: Event) => {
          e.stopPropagation();
          this.emit('sm-close-rollup');
        }}
        @sm-sync-rollup=${(
          e: CustomEvent<{
            items: readonly { modelId: string; quantityToAdd: number; notes?: string }[];
          }>,
        ) => {
          e.stopPropagation();
          this.handleSyncRollup(e.detail.items);
        }}
      ></sm-event-patch-rollup-modal>

      <sm-confirm-dialog
        heading=${deleteCopy.heading}
        message=${deleteCopy.message}
        confirm-label=${deleteCopy.confirmLabel}
        danger
        ?open=${d.pendingDelete !== null}
        @sm-cancel=${(e: Event) => {
          e.stopPropagation();
          this.emit('sm-cancel-delete');
        }}
        @sm-confirm=${(e: Event) => {
          e.stopPropagation();
          this.emit('sm-confirm-delete');
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-event-patch-dialogs')) {
  customElements.define('sm-event-patch-dialogs', SmEventPatchDialogs);
}
