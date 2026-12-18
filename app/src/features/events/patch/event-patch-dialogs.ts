// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper composing all Event Patch List modal dialogs
 * (Device, Stereo Pair / Act, Row Details, Cross-Act Rollup Sync, and Delete Confirm).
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
import { html, type TemplateResult } from 'lit';
import { getPatchDeleteDialogCopy, type PendingPatchDelete } from './event-patch-actions.js';
import type { PatchModalMode } from './sm-event-patch-modals.js';
import '@stagemanifest/ui/define/sm-confirm-dialog';

/** Props and callbacks for rendering all patch workspace modal dialogs. */
export interface PatchDialogsProps {
  readonly event: StageEvent;
  readonly sheet: EventPatchSheetPayload;
  readonly activeResolved: ResolvedActPatches | null;
  readonly models: readonly ItemModel[];
  readonly categories: readonly Category[];
  readonly units: readonly AssetUnit[];
  readonly kits?: readonly Kit[];
  readonly kitItems?: readonly KitItem[];
  readonly signalTypes: readonly SignalTypeRecord[];
  readonly standTypes?: readonly StandTypeRecord[];
  readonly nextChannel: number;
  readonly canSyncPackList: boolean;
  readonly offlineMode: boolean;
  readonly isAdmin: boolean;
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
  readonly onCloseDevice: () => void;
  readonly onSaveDevice: (
    deviceId: string | null,
    body: Record<string, unknown>,
    companionTailsBody?: Record<string, unknown>,
  ) => void;
  readonly onCloseModal: () => void;
  readonly onSaveStereoInput: (body: Record<string, unknown>) => void;
  readonly onSaveAct: (
    editingActId: string | null,
    cloningActId: string | null,
    body: Record<string, unknown>,
  ) => void;
  readonly onCloseRow: () => void;
  readonly onSaveRow: (
    kind: 'input' | 'output',
    patchId: string,
    body: Record<string, unknown>,
  ) => void;
  readonly onCloseRollup: () => void;
  readonly onSyncRollup: (
    items: readonly { modelId: string; quantityToAdd: number; notes?: string }[],
  ) => void;
  readonly onCancelDelete: () => void;
  readonly onConfirmDelete: () => void;
}

/** Renders the Event Patch List workspace modals and delete confirmation dialog. */
export function renderPatchTabDialogs(p: PatchDialogsProps): TemplateResult {
  const deleteCopy = getPatchDeleteDialogCopy(p.pendingDelete);
  return html`
    <sm-event-patch-device-modal
      ?open=${p.deviceModalOpen}
      .editingDevice=${p.editingDevice}
      .devices=${p.sheet.devices}
      .models=${p.models}
      .categories=${p.categories}
      .units=${p.units}
      .kits=${p.kits ?? []}
      .kitItems=${p.kitItems ?? []}
      @sm-close=${p.onCloseDevice}
      @sm-save-device=${(
        e: CustomEvent<{
          deviceId: string | null;
          body: Record<string, unknown>;
          companionTailsBody?: Record<string, unknown>;
        }>,
      ) => p.onSaveDevice(e.detail.deviceId, e.detail.body, e.detail.companionTailsBody)}
    ></sm-event-patch-device-modal>

    <sm-event-patch-modals
      .mode=${p.modalMode}
      .editingAct=${p.editingAct}
      .cloningAct=${p.cloningAct}
      .nextChannel=${p.nextChannel}
      .devices=${p.sheet.devices}
      .models=${p.models}
      .categories=${p.categories}
      .standTypes=${p.standTypes ?? []}
      @sm-close=${p.onCloseModal}
      @sm-save-stereo-input=${(e: CustomEvent<Record<string, unknown>>) =>
        p.onSaveStereoInput(e.detail)}
      @sm-save-act=${(
        e: CustomEvent<{
          editingActId: string | null;
          cloningActId: string | null;
          body: Record<string, unknown>;
        }>,
      ) => p.onSaveAct(e.detail.editingActId, e.detail.cloningActId, e.detail.body)}
    ></sm-event-patch-modals>

    <sm-event-patch-row-modal
      ?open=${p.rowModalOpen}
      .kind=${p.rowModalKind}
      .inputPatch=${p.editingInputPatch}
      .outputPatch=${p.editingOutputPatch}
      .effectiveInputs=${p.activeResolved?.inputs ?? []}
      .devices=${p.sheet.devices}
      .models=${p.models}
      .signalTypes=${p.signalTypes}
      @sm-close=${p.onCloseRow}
      @sm-save-row-details=${(
        e: CustomEvent<{
          kind: 'input' | 'output';
          patchId: string;
          body: Record<string, unknown>;
        }>,
      ) => p.onSaveRow(e.detail.kind, e.detail.patchId, e.detail.body)}
    ></sm-event-patch-row-modal>

    <sm-event-patch-rollup-modal
      ?open=${p.showRollupModal}
      .event=${p.event}
      .rollup=${p.sheet.rollup}
      ?canSyncPackList=${p.canSyncPackList}
      ?offlineMode=${p.offlineMode}
      ?isAdmin=${p.isAdmin}
      ?syncing=${p.rollupSyncing}
      @sm-close=${p.onCloseRollup}
      @sm-sync-rollup=${(
        e: CustomEvent<{
          items: readonly { modelId: string; quantityToAdd: number; notes?: string }[];
        }>,
      ) => p.onSyncRollup(e.detail.items)}
    ></sm-event-patch-rollup-modal>

    <sm-confirm-dialog
      heading=${deleteCopy.heading}
      message=${deleteCopy.message}
      confirm-label=${deleteCopy.confirmLabel}
      danger
      ?open=${p.pendingDelete !== null}
      @sm-cancel=${p.onCancelDelete}
      @sm-confirm=${p.onConfirmDelete}
    ></sm-confirm-dialog>
  `;
}
