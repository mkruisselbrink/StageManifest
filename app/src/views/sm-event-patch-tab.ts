// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event Patch List workspace (`<sm-event-patch-tab>`): coordinates data loading
 * (live REST + offline bundle synthesis), act/matrix switching, inline Input & Output
 * tables, multi-hop Device & Row Details modals, and Cross-Act Rollup Sync.
 */

import {
  resolveEffectiveActPatches,
  type EventAct,
  type EventInputPatch,
  type EventOutputPatch,
  type EventPatchDevice,
  type EventPatchDeviceRole,
  type EventPatchSheetPayload,
  type ItemModel,
  type ResolvedActPatches,
} from '@stagemanifest/core';
import type {
  AppStateSnapshot,
  AppStateStore,
  EventDetailResponse,
  OfflineEventBundle,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import {
  buildBaseOverrideBody,
  quickImportPatchDevice,
  saveEventAct,
  savePatchDevice,
  savePatchRowDetails,
} from './sm-event-patch-actions.js';
import './sm-event-patch-device-modal.js';
import './sm-event-patch-header.js';
import {
  buildOfflinePatchSheet,
  getQuickImportDeviceCandidates,
  renderPatchEmptyState,
} from './sm-event-patch-helpers.js';
import './sm-event-patch-inputs.js';
import './sm-event-patch-matrix.js';
import { type PatchModalMode } from './sm-event-patch-modals.js';
import './sm-event-patch-modals.js';
import './sm-event-patch-outputs.js';
import './sm-event-patch-rollup-modal.js';
import './sm-event-patch-row-modal.js';
import { eventPatchStyles } from './sm-event-patch-tab.css.js';

/** Full Event Patch List tab component (`<sm-event-patch-tab>`). */
export class SmEventPatchTab extends LitElement {
  public static override styles = [baseControlStyles, eventPatchStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    detail: { attribute: false },
    offlineBundle: { attribute: false },
    sheet: { state: true },
    loading: { state: true },
    selectedView: { state: true },
    modalMode: { state: true },
    deviceModalOpen: { state: true },
    editingDevice: { state: true },
    editingAct: { state: true },
    cloningAct: { state: true },
    rowModalOpen: { state: true },
    rowModalKind: { state: true },
    editingInputPatch: { state: true },
    editingOutputPatch: { state: true },
    showRollupModal: { state: true },
    pendingDelete: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public detail!: EventDetailResponse;
  public offlineBundle: OfflineEventBundle | null = null;

  private sheet: EventPatchSheetPayload | null = null;
  private loading = false;
  private selectedView = '';
  private modalMode: PatchModalMode = 'none';
  private deviceModalOpen = false;
  private editingDevice: EventPatchDevice | null = null;
  private editingAct: EventAct | null = null;
  private cloningAct: EventAct | null = null;
  private rowModalOpen = false;
  private rowModalKind: 'input' | 'output' = 'input';
  private editingInputPatch: EventInputPatch | null = null;
  private editingOutputPatch: EventOutputPatch | null = null;
  private showRollupModal = false;
  private pendingDelete: { readonly kind: 'act' | 'device'; readonly id: string } | null = null;
  private loadedEventId = '';

  protected override updated(changed: Map<string, unknown>): void {
    const evId = this.detail?.event?.id ?? '';
    if (
      evId &&
      (evId !== this.loadedEventId || changed.has('offlineBundle') || changed.has('detail'))
    ) {
      this.loadedEventId = evId;
      void this.loadSheet();
    }
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private emitSheetChanged(sheet: EventPatchSheetPayload): void {
    this.dispatchEvent(
      new CustomEvent('sm-patch-sheet-loaded', {
        detail: { sheet, selectedActId: this.selectedView },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private async runAction(fn: () => Promise<unknown>, fallbackErr: string): Promise<void> {
    try {
      await fn();
      await this.loadSheet();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : fallbackErr, 'error');
    }
  }

  private async loadSheet(): Promise<void> {
    if (!this.detail?.event) return;
    if (this.state.offlineMode) {
      const bundle =
        this.offlineBundle ?? (await this.store.offline.loadEventBundle(this.detail.event.id));
      this.applyLoadedSheet(buildOfflinePatchSheet(this.detail, this.state, bundle));
      return;
    }
    this.loading = !this.sheet;
    try {
      this.applyLoadedSheet(await this.store.client.getEventPatchSheet(this.detail.event.id));
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to load patch list', 'error');
    } finally {
      this.loading = false;
    }
  }

  private applyLoadedSheet(data: EventPatchSheetPayload): void {
    this.sheet = data;
    const validIds = new Set(data.acts.map((a) => a.id));
    if (
      this.selectedView !== '__matrix__' &&
      (!this.selectedView || !validIds.has(this.selectedView))
    ) {
      const firstRegular = data.acts.find((a) => a.actKind === 'act');
      this.selectedView = firstRegular?.id ?? data.acts[0]?.id ?? '';
    }
    this.emitSheetChanged(data);
  }

  private async ensureActiveAct(): Promise<string> {
    if (this.selectedView && this.selectedView !== '__matrix__') return this.selectedView;
    const existing = this.sheet?.acts.find((a) => a.actKind === 'act') ?? this.sheet?.acts[0];
    if (existing) {
      this.selectedView = existing.id;
      return existing.id;
    }
    const res = await this.store.client.createEventAct(this.detail.event.id, {
      name: 'Main Set',
      actKind: 'act',
    });
    this.selectedView = res.act.id;
    return res.act.id;
  }

  private enableBase(): void {
    void this.runAction(async () => {
      const res = await this.store.client.createEventAct(this.detail.event.id, {
        name: 'Festival House Base',
        actKind: 'festival_base',
      });
      this.selectedView = res.act.id;
      this.emitToast('Enabled Festival House Base layer', 'success');
    }, 'Failed to enable Festival Base');
  }

  private openActModal(editing: EventAct | null, cloning: EventAct | null): void {
    this.editingAct = editing;
    this.cloningAct = cloning;
    this.modalMode = 'act';
  }

  private openRowModal(kind: 'input' | 'output', patch: EventInputPatch | EventOutputPatch): void {
    this.rowModalKind = kind;
    this.editingInputPatch = kind === 'input' ? (patch as EventInputPatch) : null;
    this.editingOutputPatch = kind === 'output' ? (patch as EventOutputPatch) : null;
    this.rowModalOpen = true;
  }

  private confirmPendingDelete(): void {
    const target = this.pendingDelete;
    this.pendingDelete = null;
    if (!target) return;
    const evId = this.detail.event.id;
    void this.runAction(async () => {
      if (target.kind === 'act') {
        await this.store.client.deleteEventAct(evId, target.id);
        this.selectedView = '';
        this.emitToast('Deleted act', 'info');
      } else {
        await this.store.client.deletePatchDevice(evId, target.id);
        this.emitToast('Removed patch device', 'info');
      }
    }, `Failed to remove ${target.kind}`);
  }

  private renderActTables(
    sheet: EventPatchSheetPayload,
    active: ResolvedActPatches,
    canEditPatch: boolean,
    eventModelIds: ReadonlySet<string>,
  ) {
    const evId = this.detail.event.id;
    const actId = active.act.id;
    const c = this.store.client;
    const mixerId = sheet.devices.find((d) => d.role === 'mixer')?.id ?? null;
    const run = (fn: () => Promise<unknown>, err: string) => void this.runAction(fn, err);

    return html`
      <sm-event-patch-inputs
        .act=${active.act}
        .effectiveInputs=${active.inputs}
        .devices=${sheet.devices}
        .models=${this.state.allModels}
        .categories=${this.state.categories}
        .eventModelIds=${eventModelIds}
        .issues=${sheet.validation}
        ?canEdit=${canEditPatch}
        @sm-add-input=${() => run(() => c.createInputPatch(evId, actId, { sourceName: '', cableLengthFt: 25 }), 'Failed to add channel')}
        @sm-add-blank-inputs=${(e: CustomEvent<{ count: number }>) => run(() => c.createInputPatch(evId, actId, { count: e.detail.count, cableLengthFt: 25 }), 'Failed to add channels')}
        @sm-open-stereo-input=${() => (this.modalMode = 'stereo-input')}
        @sm-update-input=${(e: CustomEvent<{ patchId: string; body: Record<string, unknown> }>) => run(() => c.updateInputPatch(evId, actId, e.detail.patchId, e.detail.body), 'Failed to update channel')}
        @sm-override-input=${(e: CustomEvent<{ basePatch: EventInputPatch; action: 'replace' | 'unused' }>) => run(() => c.createInputPatch(evId, actId, buildBaseOverrideBody(e.detail.basePatch, e.detail.action)), 'Failed to override channel')}
        @sm-delete-input=${(e: CustomEvent<{ patchId: string }>) => run(() => c.deleteInputPatch(evId, actId, e.detail.patchId), 'Failed to remove channel')}
        @sm-edit-input-details=${(e: CustomEvent<{ patch: EventInputPatch }>) => this.openRowModal('input', e.detail.patch)}
      ></sm-event-patch-inputs>

      <sm-event-patch-outputs
        .act=${active.act}
        .effectiveOutputs=${active.outputs}
        .devices=${sheet.devices}
        .models=${this.state.allModels}
        .categories=${this.state.categories}
        .eventModelIds=${eventModelIds}
        .issues=${sheet.validation}
        ?canEdit=${canEditPatch}
        @sm-add-output=${() => run(() => c.createOutputPatch(evId, actId, { busName: '', mixerDeviceId: mixerId, cableLengthFt: 25 }), 'Failed to add output')}
        @sm-add-stereo-output=${() => run(() => c.createOutputPatch(evId, actId, { busName: 'Main PA', mixerDeviceId: mixerId, cableLengthFt: 25, stereoPair: true }), 'Failed to add stereo output')}
        @sm-update-output=${(e: CustomEvent<{ patchId: string; body: Record<string, unknown> }>) => run(() => c.updateOutputPatch(evId, actId, e.detail.patchId, e.detail.body), 'Failed to update output')}
        @sm-override-output=${(e: CustomEvent<{ basePatch: EventOutputPatch; action: 'replace' | 'unused' }>) => run(() => c.createOutputPatch(evId, actId, buildBaseOverrideBody(e.detail.basePatch, e.detail.action)), 'Failed to override output')}
        @sm-delete-output=${(e: CustomEvent<{ patchId: string }>) => run(() => c.deleteOutputPatch(evId, actId, e.detail.patchId), 'Failed to remove output')}
        @sm-edit-output-details=${(e: CustomEvent<{ patch: EventOutputPatch }>) => this.openRowModal('output', e.detail.patch)}
      ></sm-event-patch-outputs>
    `;
  }

  protected override render() {
    if (this.loading && !this.sheet) return html`<div class="card">Loading patch list…</div>`;
    const sheet = this.sheet;
    if (!sheet) return html`<div class="card">Patch list unavailable.</div>`;

    const ev = this.detail.event;
    const s = this.state;
    const c = this.store.client;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const canEditPatch = isAdmin && ev.status !== 'returned' && ev.status !== 'cancelled';
    const canSyncPackList = isAdmin && (ev.status === 'planned' || ev.status === 'packing');
    const eventModelIds = new Set(this.detail.items.map((i) => i.modelId));
    const resolvedAll = resolveEffectiveActPatches(
      sheet.acts,
      sheet.devices,
      sheet.inputPatches,
      sheet.outputPatches,
    );
    const activeResolved =
      this.selectedView === '__matrix__'
        ? null
        : (resolvedAll.find((r) => r.act.id === this.selectedView) ?? resolvedAll[0] ?? null);
    const quickImport = canEditPatch ? getQuickImportDeviceCandidates(this.detail, sheet, s) : [];
    const nextChannel = activeResolved
      ? activeResolved.inputs.reduce((m, e) => Math.max(m, e.patch.channelNumber), 0) + 1
      : 1;

    return html`
      <div class="patch-stack">
        <sm-event-patch-header
          .sheet=${sheet}
          .resolvedAll=${resolvedAll}
          .activeResolved=${activeResolved}
          .models=${s.allModels}
          .quickImport=${quickImport}
          .selectedView=${this.selectedView}
          ?canEditPatch=${canEditPatch}
          @sm-select-view=${(e: CustomEvent<{ view: string }>) => {
            this.selectedView = e.detail.view;
            this.emitSheetChanged(sheet);
          }}
          @sm-open-add-act=${() => this.openActModal(null, null)}
          @sm-open-clone-act=${(e: CustomEvent<{ act: EventAct }>) =>
            this.openActModal(null, e.detail.act)}
          @sm-open-rename-act=${(e: CustomEvent<{ act: EventAct }>) =>
            this.openActModal(e.detail.act, null)}
          @sm-request-delete-act=${(e: CustomEvent<{ actId: string }>) =>
            (this.pendingDelete = { kind: 'act', id: e.detail.actId })}
          @sm-enable-festival-base=${() => this.enableBase()}
          @sm-open-device-modal=${(e: CustomEvent<{ device: EventPatchDevice | null }>) => {
            this.editingDevice = e.detail.device;
            this.deviceModalOpen = true;
          }}
          @sm-request-delete-device=${(e: CustomEvent<{ deviceId: string }>) =>
            (this.pendingDelete = { kind: 'device', id: e.detail.deviceId })}
          @sm-quick-import-device=${(
            e: CustomEvent<{ model: ItemModel; role: EventPatchDeviceRole }>,
          ) =>
            void this.runAction(async () => {
              await quickImportPatchDevice(c, ev.id, sheet.devices, e.detail.model, e.detail.role);
              this.emitToast(`Added ${e.detail.model.name} as patch device`, 'success');
            }, 'Failed to add patch device')}
          @sm-open-rollup=${() => (this.showRollupModal = true)}
        ></sm-event-patch-header>

        ${
          sheet.acts.length === 0
            ? renderPatchEmptyState(canEditPatch, {
                onAddFirstChannel: () =>
                  void this.runAction(async () => {
                    const actId = await this.ensureActiveAct();
                    await c.createInputPatch(ev.id, actId, { sourceName: '', cableLengthFt: 25 });
                  }, 'Failed to add channel'),
                onAddStereoPair: () =>
                  void this.runAction(async () => {
                    await this.ensureActiveAct();
                    this.modalMode = 'stereo-input';
                  }, 'Failed to start act'),
                onEnableBase: () => this.enableBase(),
              })
            : this.selectedView === '__matrix__'
              ? html`<sm-event-patch-matrix
                  .acts=${sheet.acts}
                  .devices=${sheet.devices}
                  .inputPatches=${sheet.inputPatches}
                  .outputPatches=${sheet.outputPatches}
                  .models=${s.allModels}
                ></sm-event-patch-matrix>`
              : activeResolved
                ? this.renderActTables(sheet, activeResolved, canEditPatch, eventModelIds)
                : ''
        }
      </div>

      <sm-event-patch-device-modal
        ?open=${this.deviceModalOpen}
        .editingDevice=${this.editingDevice}
        .devices=${sheet.devices}
        .models=${s.allModels}
        .units=${s.units}
        @sm-close=${() => (this.deviceModalOpen = false)}
        @sm-save-device=${(
          e: CustomEvent<{ deviceId: string | null; body: Record<string, unknown> }>,
        ) =>
          void this.runAction(async () => {
            const msg = await savePatchDevice(c, ev.id, e.detail.deviceId, e.detail.body);
            this.deviceModalOpen = false;
            this.emitToast(msg, 'success');
          }, 'Failed to save device')}
      ></sm-event-patch-device-modal>

      <sm-event-patch-modals
        .mode=${this.modalMode}
        .editingAct=${this.editingAct}
        .cloningAct=${this.cloningAct}
        .nextChannel=${nextChannel}
        .devices=${sheet.devices}
        .models=${s.allModels}
        @sm-close=${() => (this.modalMode = 'none')}
        @sm-save-stereo-input=${(e: CustomEvent<Record<string, unknown>>) =>
          void this.runAction(async () => {
            const actId = await this.ensureActiveAct();
            await c.createInputPatch(ev.id, actId, e.detail);
            this.modalMode = 'none';
            this.emitToast('Added stereo input pair', 'success');
          }, 'Failed to add stereo pair')}
        @sm-save-act=${(
          e: CustomEvent<{
            editingActId: string | null;
            cloningActId: string | null;
            body: Record<string, unknown>;
          }>,
        ) =>
          void this.runAction(async () => {
            const res = await saveEventAct(
              c,
              ev.id,
              e.detail.editingActId,
              e.detail.cloningActId,
              e.detail.body,
            );
            if (res.selectedActId) this.selectedView = res.selectedActId;
            this.modalMode = 'none';
            this.emitToast(res.toast, 'success');
          }, 'Failed to save act')}
      ></sm-event-patch-modals>

      <sm-event-patch-row-modal
        ?open=${this.rowModalOpen}
        .kind=${this.rowModalKind}
        .inputPatch=${this.editingInputPatch}
        .outputPatch=${this.editingOutputPatch}
        .effectiveInputs=${activeResolved?.inputs ?? []}
        .devices=${sheet.devices}
        .models=${s.allModels}
        .signalTypes=${s.signalTypes}
        @sm-close=${() => (this.rowModalOpen = false)}
        @sm-save-row-details=${(
          e: CustomEvent<{
            kind: 'input' | 'output';
            patchId: string;
            body: Record<string, unknown>;
          }>,
        ) => {
          if (!activeResolved) return;
          void this.runAction(async () => {
            await savePatchRowDetails(
              c,
              ev.id,
              activeResolved.act.id,
              e.detail.kind,
              e.detail.patchId,
              e.detail.body,
            );
            this.rowModalOpen = false;
            this.emitToast('Saved patch row details', 'success');
          }, 'Failed to save details');
        }}
      ></sm-event-patch-row-modal>

      <sm-event-patch-rollup-modal
        ?open=${this.showRollupModal}
        .event=${ev}
        .rollup=${sheet.rollup}
        ?canSyncPackList=${canSyncPackList}
        @sm-close=${() => (this.showRollupModal = false)}
        @sm-sync-rollup=${(
          e: CustomEvent<{
            items: readonly { modelId: string; quantityToAdd: number; notes?: string }[];
          }>,
        ) =>
          void this.runAction(async () => {
            const res = await c.syncEventPatchRollup(ev.id, e.detail.items);
            this.showRollupModal = false;
            this.emitToast(`Synced ${res.syncedCount} line(s) to Event Pack List`, 'success');
            this.dispatchEvent(
              new CustomEvent('sm-event-refresh', { bubbles: true, composed: true }),
            );
          }, 'Failed to sync pack list')}
      ></sm-event-patch-rollup-modal>

      <sm-confirm-dialog
        heading=${this.pendingDelete?.kind === 'act' ? 'Delete Act?' : 'Remove Patch Device?'}
        message=${
          this.pendingDelete?.kind === 'act'
            ? 'Delete this act and all of its input and output patch rows?'
            : 'Remove this device from the event patch list? Channels routed to it will become unrouted.'
        }
        confirm-label=${this.pendingDelete?.kind === 'act' ? 'Delete Act' : 'Remove Device'}
        danger
        ?open=${this.pendingDelete !== null}
        @sm-cancel=${() => (this.pendingDelete = null)}
        @sm-confirm=${() => this.confirmPendingDelete()}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-event-patch-tab')) {
  customElements.define('sm-event-patch-tab', SmEventPatchTab);
}
