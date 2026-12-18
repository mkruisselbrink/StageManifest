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
import { cacheManualUrls } from '@stagemanifest/pwa/client';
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
  executePatchDelete,
  quickImportPatchDevice,
  saveEventAct,
  savePatchDevice,
  savePatchRowDetails,
  type PendingPatchDelete,
} from './sm-event-patch-actions.js';
import './sm-event-patch-device-modal.js';
import { renderPatchTabDialogs } from './sm-event-patch-dialogs.js';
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
    rollupSyncing: { state: true },
    pendingDelete: { state: true },
    resolvedOfflineBundle: { state: true },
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
  private rollupSyncing = false;
  private pendingDelete: PendingPatchDelete | null = null;
  private resolvedOfflineBundle: OfflineEventBundle | null = null;
  private loadedEventId = '';
  private loadSeq = 0;

  protected override updated(changed: Map<string, unknown>): void {
    if (this.state?.offlineMode) {
      if (this.deviceModalOpen) this.deviceModalOpen = false;
      if (this.rowModalOpen) this.rowModalOpen = false;
      if (this.modalMode !== 'none') this.modalMode = 'none';
      if (this.pendingDelete) this.pendingDelete = null;
    }
    const evId = this.detail?.event?.id ?? '';
    if (evId && evId !== this.loadedEventId) {
      this.loadedEventId = evId;
      this.sheet = null;
      this.selectedView = '';
      this.resolvedOfflineBundle = null;
      void this.loadSheet();
    } else if (evId && (changed.has('offlineBundle') || changed.has('detail'))) {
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
      const evId = this.detail?.event?.id;
      if (evId && !this.state.offlineMode && this.state.pinnedEventIds.includes(evId)) {
        void this.store.refreshPinnedEvent(evId, async (urls) => {
          await cacheManualUrls(urls);
        });
      }
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : fallbackErr, 'error');
    }
  }

  private async loadSheet(): Promise<void> {
    if (!this.detail?.event) return;
    const seq = ++this.loadSeq;
    const evId = this.detail.event.id;
    if (this.state.offlineMode || this.offlineBundle) {
      const bundle = this.offlineBundle ?? (await this.store.offline.loadEventBundle(evId));
      if (seq !== this.loadSeq) return;
      this.resolvedOfflineBundle = bundle;
      this.applyLoadedSheet(buildOfflinePatchSheet(this.detail, this.state, bundle));
      return;
    }
    this.loading = !this.sheet;
    try {
      const data = await this.store.client.getEventPatchSheet(evId);
      if (seq !== this.loadSeq) return;
      this.resolvedOfflineBundle = null;
      this.applyLoadedSheet(data);
    } catch (err) {
      if (seq !== this.loadSeq) return;
      if (err instanceof TypeError) {
        const cached = await this.store.offline.loadEventBundle(evId);
        if (seq !== this.loadSeq) return;
        if (cached) {
          this.resolvedOfflineBundle = cached;
          this.applyLoadedSheet(buildOfflinePatchSheet(this.detail, this.state, cached));
          this.emitToast('Server unreachable — displaying pinned offline patch sheet', 'info');
          return;
        }
      }
      this.emitToast(err instanceof Error ? err.message : 'Failed to load patch list', 'error');
    } finally {
      if (seq === this.loadSeq) this.loading = false;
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
    void this.runAction(async () => {
      const res = await executePatchDelete(this.store.client, this.detail.event.id, target);
      if (res.clearedAct) this.selectedView = '';
      if (res.toast) this.emitToast(res.toast, 'info');
    }, `Failed to remove ${target.kind}`);
  }

  private handleDeleteRow(
    kind: 'input' | 'output',
    actId: string,
    detail: {
      readonly patchId: string;
      readonly confirmRequired?: boolean;
      readonly label?: string;
    },
  ): void {
    if (detail.confirmRequired) {
      this.pendingDelete = { kind, id: detail.patchId, actId, label: detail.label };
      return;
    }
    const evId = this.detail.event.id;
    const c = this.store.client;
    void this.runAction(
      () =>
        kind === 'input'
          ? c.deleteInputPatch(evId, actId, detail.patchId)
          : c.deleteOutputPatch(evId, actId, detail.patchId),
      `Failed to remove ${kind}`,
    );
  }

  private renderActTables(
    sheet: EventPatchSheetPayload,
    active: ResolvedActPatches,
    canEditPatch: boolean,
    eventModelIds: ReadonlySet<string>,
    models: readonly ItemModel[],
  ) {
    const evId = this.detail.event.id;
    const actId = active.act.id;
    const c = this.store.client;
    const mixerId = sheet.devices.find((d) => d.role === 'mixer')?.id ?? null;
    const categories = this.resolvedOfflineBundle?.categories ?? this.state.categories;
    const run = (fn: () => Promise<unknown>, err: string) => void this.runAction(fn, err);
    const hasMainPa = active.outputs.some((o) =>
      o.patch.busName.toLowerCase().startsWith('main pa'),
    );
    const nextStereoOutName = hasMainPa ? 'Stereo Out' : 'Main PA';

    return html`
      <sm-event-patch-inputs
        .act=${active.act}
        .effectiveInputs=${active.inputs}
        .devices=${sheet.devices}
        .models=${models}
        .categories=${categories}
        .eventModelIds=${eventModelIds}
        .issues=${sheet.validation}
        .standTypes=${this.state.standTypes}
        ?canEdit=${canEditPatch}
        @sm-add-input=${() => run(() => c.createInputPatch(evId, actId, { sourceName: '', cableLengthFt: 25 }), 'Failed to add channel')}
        @sm-add-blank-inputs=${(e: CustomEvent<{ count: number }>) => run(() => c.createInputPatch(evId, actId, { count: e.detail.count, cableLengthFt: 25 }), 'Failed to add channels')}
        @sm-open-stereo-input=${() => (this.modalMode = 'stereo-input')}
        @sm-update-input=${(e: CustomEvent<{ patchId: string; body: Record<string, unknown> }>) => run(() => c.updateInputPatch(evId, actId, e.detail.patchId, e.detail.body), 'Failed to update channel')}
        @sm-override-input=${(e: CustomEvent<{ basePatch: EventInputPatch; action: 'replace' | 'unused' }>) => run(() => c.createInputPatch(evId, actId, buildBaseOverrideBody(e.detail.basePatch, e.detail.action)), 'Failed to override channel')}
        @sm-delete-input=${(e: CustomEvent<{ patchId: string; confirmRequired?: boolean; label?: string }>) => this.handleDeleteRow('input', actId, e.detail)}
        @sm-edit-input-details=${(e: CustomEvent<{ patch: EventInputPatch }>) => this.openRowModal('input', e.detail.patch)}
      ></sm-event-patch-inputs>

      <sm-event-patch-outputs
        .act=${active.act}
        .effectiveOutputs=${active.outputs}
        .devices=${sheet.devices}
        .models=${models}
        .categories=${categories}
        .eventModelIds=${eventModelIds}
        .issues=${sheet.validation}
        ?canEdit=${canEditPatch}
        @sm-add-output=${() => run(() => c.createOutputPatch(evId, actId, { busName: '', mixerDeviceId: mixerId, cableLengthFt: 25 }), 'Failed to add output')}
        @sm-add-stereo-output=${() => run(() => c.createOutputPatch(evId, actId, { busName: nextStereoOutName, mixerDeviceId: mixerId, cableLengthFt: 25, stereoPair: true }), 'Failed to add stereo output')}
        @sm-update-output=${(e: CustomEvent<{ patchId: string; body: Record<string, unknown> }>) => run(() => c.updateOutputPatch(evId, actId, e.detail.patchId, e.detail.body), 'Failed to update output')}
        @sm-override-output=${(e: CustomEvent<{ basePatch: EventOutputPatch; action: 'replace' | 'unused' }>) => run(() => c.createOutputPatch(evId, actId, buildBaseOverrideBody(e.detail.basePatch, e.detail.action)), 'Failed to override output')}
        @sm-delete-output=${(e: CustomEvent<{ patchId: string; confirmRequired?: boolean; label?: string }>) => this.handleDeleteRow('output', actId, e.detail)}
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
    const effectiveOffline =
      s.offlineMode || this.offlineBundle !== null || this.resolvedOfflineBundle !== null;
    const isAdmin = s.user?.role === 'admin' && !effectiveOffline;
    const canEditPatch = isAdmin && ev.status !== 'returned' && ev.status !== 'cancelled';
    const canSyncPackList = isAdmin && (ev.status === 'planned' || ev.status === 'packing');
    const cachedBundle = this.resolvedOfflineBundle ?? this.offlineBundle;
    const models = cachedBundle?.models ?? s.allModels;
    const units = cachedBundle?.units ?? s.units;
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
    const panelLabel =
      this.selectedView === '__matrix__'
        ? 'Festival Changeover Matrix'
        : (activeResolved?.act.name ?? 'Event Patch List');

    return html`
      <div class="patch-stack">
        ${
          effectiveOffline && !s.offlineMode
            ? html`<div class="val-banner has-warnings" role="status" style="font-size:0.84rem">
                <strong>Offline Cached Patch Sheet</strong> — Server unreachable; viewing pinned
                read-only venue bundle until reconnected.
              </div>`
            : ''
        }
        ${activeResolved?.act.actKind === 'festival_base' && canEditPatch ? html`<div class="val-banner all-clear" role="status" style="font-size:0.82rem;padding:0.45rem 0.7rem"><strong>★ Editing Festival House Base</strong> — Shared house channels &amp; outputs cascade automatically to every act unless overridden.</div>` : ''}
        <sm-event-patch-header
          .sheet=${sheet}
          .resolvedAll=${resolvedAll}
          .activeResolved=${activeResolved}
          .models=${models}
          .quickImport=${quickImport}
          .selectedView=${this.selectedView}
          ?canEditPatch=${canEditPatch}
          ?canSyncPackList=${canSyncPackList}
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
              await quickImportPatchDevice(c, ev.id, sheet.devices, e.detail, s.allModels);
              this.emitToast(`Added ${e.detail.model.name} as patch device`, 'success');
            }, 'Failed to add patch device')}
          @sm-open-rollup=${() => (this.showRollupModal = true)}
        ></sm-event-patch-header>

        <div
          id="patch-act-panel"
          role=${resolvedAll.length > 0 ? 'tabpanel' : 'region'}
          aria-label=${panelLabel}
          class="patch-stack"
        >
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
                    .models=${models}
                  ></sm-event-patch-matrix>`
                : activeResolved
                  ? this.renderActTables(sheet, activeResolved, canEditPatch, eventModelIds, models)
                  : ''
          }
        </div>
      </div>

      ${renderPatchTabDialogs({
        event: ev,
        sheet,
        activeResolved,
        models,
        categories: cachedBundle?.categories ?? s.categories,
        units,
        kits: s.kits,
        kitItems: s.kitItems,
        signalTypes: s.signalTypes,
        standTypes: s.standTypes,
        nextChannel,
        canSyncPackList,
        offlineMode: effectiveOffline,
        isAdmin: s.user?.role === 'admin',
        deviceModalOpen: this.deviceModalOpen,
        editingDevice: this.editingDevice,
        modalMode: this.modalMode,
        editingAct: this.editingAct,
        cloningAct: this.cloningAct,
        rowModalOpen: this.rowModalOpen,
        rowModalKind: this.rowModalKind,
        editingInputPatch: this.editingInputPatch,
        editingOutputPatch: this.editingOutputPatch,
        showRollupModal: this.showRollupModal,
        rollupSyncing: this.rollupSyncing,
        pendingDelete: this.pendingDelete,
        onCloseDevice: () => (this.deviceModalOpen = false),
        onSaveDevice: (deviceId, body, companionTailsBody) =>
          void this.runAction(async () => {
            const msg = await savePatchDevice(c, ev.id, deviceId, body, companionTailsBody);
            this.deviceModalOpen = false;
            this.emitToast(msg, 'success');
          }, 'Failed to save device'),
        onCloseModal: () => (this.modalMode = 'none'),
        onSaveStereoInput: (body) =>
          void this.runAction(async () => {
            const actId = await this.ensureActiveAct();
            await c.createInputPatch(ev.id, actId, body);
            this.modalMode = 'none';
            this.emitToast('Added stereo input pair', 'success');
          }, 'Failed to add stereo pair'),
        onSaveAct: (editingActId, cloningActId, body) =>
          void this.runAction(async () => {
            const res = await saveEventAct(c, ev.id, editingActId, cloningActId, body);
            if (res.selectedActId) this.selectedView = res.selectedActId;
            this.modalMode = 'none';
            this.emitToast(res.toast, 'success');
          }, 'Failed to save act'),
        onCloseRow: () => (this.rowModalOpen = false),
        onSaveRow: (kind, patchId, body) => {
          if (!activeResolved) return;
          void this.runAction(async () => {
            await savePatchRowDetails(c, ev.id, activeResolved.act.id, kind, patchId, body);
            this.rowModalOpen = false;
            this.emitToast('Saved patch row details', 'success');
          }, 'Failed to save details');
        },
        onCloseRollup: () => (this.showRollupModal = false),
        onSyncRollup: (items) => {
          this.rollupSyncing = true;
          void this.runAction(async () => {
            const res = await c.syncEventPatchRollup(ev.id, items);
            this.showRollupModal = false;
            this.emitToast(`Synced ${res.syncedCount} line(s) to Event Pack List`, 'success');
            this.dispatchEvent(
              new CustomEvent('sm-event-refresh', { bubbles: true, composed: true }),
            );
          }, 'Failed to sync pack list').finally(() => (this.rollupSyncing = false));
        },
        onCancelDelete: () => (this.pendingDelete = null),
        onConfirmDelete: () => this.confirmPendingDelete(),
      })}
    `;
  }
}

if (!customElements.get('sm-event-patch-tab')) {
  customElements.define('sm-event-patch-tab', SmEventPatchTab);
}
