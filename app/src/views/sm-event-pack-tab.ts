// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event Pack & Return tab (`<sm-event-pack-tab>`) coordinating lifecycle
 * transitions, `409` confirmation & assignment-override gates, barcode scan
 * check-offs, serialized units checklist (`<sm-event-pack-units>`), and
 * bulk/consumable check-off (`<sm-event-pack-bulk>`).
 */

import {
  canWritePackedCheckoffs,
  canWriteReturnCheckoffs,
  type EventStatus,
  type EventUnitAssignment,
  type IncompleteCheckoffItem,
  type ParsedScannedCode,
} from '@stagemanifest/core';
import {
  ApiError,
  type AppStateSnapshot,
  type AppStateStore,
  type EventDetailResponse,
} from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { formatEventStatus } from '../formatters.js';
import './sm-event-pack-bulk.js';
import {
  playScanFeedback,
  renderPackTransitionHeader,
  renderQuickIssueModal,
  resolvePackScanDecision,
} from './sm-event-pack-feedback.js';
import './sm-event-pack-modals.js';
import type { PendingPackOverride } from './sm-event-pack-modals.js';
import { renderPlannedPackPreview } from './sm-event-pack-planned.js';
import {
  executeReturnBatch,
  packBatchBulkItems,
  parsePackOverrideError,
  renderPackActiveChecklist,
  renderPackModalsOverlay,
  resolveSnipeitHardwareTag,
  sendPackAssignment,
  submitQuickPackIssue,
} from './sm-event-pack-sections.js';
import { eventPackTabStyles } from './sm-event-pack-tab.css.js';
import './sm-event-pack-units.js';

/** Pack & Return checklist tab for an active event (`<sm-event-pack-tab>`). */
export class SmEventPackTab extends LitElement {
  public static override styles = [baseControlStyles, eventPackTabStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    detail: { attribute: false },
    pendingTransition: { state: true },
    incompleteItems: { state: true },
    confirmReason: { state: true },
    pendingOverride: { state: true },
    confirmRevertPlanned: { state: true },
    confirmCancelEvent: { state: true },
    transitioning: { state: true },
    remainingOnly: { state: true },
    earlyReturnUnlocked: { state: true },
    lastScanBanner: { state: true },
    issueDraft: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public detail!: EventDetailResponse;

  private pendingTransition: EventStatus | null = null;
  private incompleteItems: readonly IncompleteCheckoffItem[] = [];
  private confirmReason = '';
  private pendingOverride: PendingPackOverride | null = null;
  private confirmRevertPlanned = false;
  private confirmCancelEvent = false;
  private transitioning = false;
  private remainingOnly = false;
  private earlyReturnUnlocked = false;
  private lastScanBanner: { readonly text: string; readonly kind: 'ok' | 'warn' | 'error' } | null =
    null;
  private pendingBatchQueue: EventUnitAssignment[] = [];
  private pendingBatchBulkIds: string[] = [];
  private pendingBatchPackedCount = 0;
  private issueDraft: {
    readonly unitId: string;
    readonly label: string;
    readonly title: string;
    readonly severity: 'warning' | 'blocking';
    readonly desc: string;
    readonly saving: boolean;
  } | null = null;

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private emitRefresh(packOnly = false): void {
    this.dispatchEvent(
      new CustomEvent('sm-event-refresh', { detail: { packOnly }, bubbles: true, composed: true }),
    );
  }

  private refocusScanner(): void {
    (
      this.renderRoot.querySelector('sm-tag-scanner-input') as { focusInput?: () => void } | null
    )?.focusInput?.();
  }

  private setScanStatus(text: string, kind: 'ok' | 'warn' | 'error'): void {
    this.lastScanBanner = { text, kind };
    playScanFeedback(kind);
  }

  private async handleTransition(
    targetStatus: EventStatus,
    confirmIncomplete = false,
    markUnreturnedMissing = false,
    deductUnreturnedBulk = false,
  ): Promise<void> {
    if (this.transitioning) return;
    this.transitioning = true;
    try {
      await this.store.client.transitionEvent(this.detail.event.id, {
        targetStatus,
        confirmIncomplete,
        markUnreturnedMissing,
        deductUnreturnedBulk,
      });
      this.pendingTransition = null;
      this.incompleteItems = [];
      this.confirmRevertPlanned = false;
      this.confirmCancelEvent = false;
      await this.store.refreshAll();
      this.emitRefresh();
      this.emitToast(`Event moved to ${formatEventStatus(targetStatus)}`, 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.code === 'confirmation_required') {
        const details = err.details as { incompleteItems?: IncompleteCheckoffItem[] } | undefined;
        this.pendingTransition = targetStatus;
        this.incompleteItems = details?.incompleteItems ?? [];
        this.confirmReason = err.message;
        return;
      }
      this.emitToast(err instanceof Error ? err.message : 'Transition failed', 'error');
    } finally {
      this.transitioning = false;
    }
  }

  private async runPackAction(opts: {
    readonly unitId: string;
    readonly assignmentId?: string;
    readonly eventItemId?: string;
    readonly packed: boolean;
    readonly overrideBlockingIssue?: boolean;
    readonly overrideConflict?: boolean;
    readonly allowAutoGrow?: boolean;
    readonly deferRefresh?: boolean;
    readonly silentToast?: boolean;
  }): Promise<boolean> {
    const eventId = this.detail.event.id;
    const unit = this.state.units.find((u) => u.id === opts.unitId);
    try {
      await sendPackAssignment(this.store, eventId, opts);
      this.pendingOverride = null;
      if (!opts.deferRefresh) this.emitRefresh(true);
      if (opts.packed && unit && !opts.silentToast) {
        const model = this.state.allModels.find((m) => m.id === unit.modelId);
        this.setScanStatus(`✓ Packed ${unit.assetTag}${model ? ` · ${model.name}` : ''}`, 'ok');
        this.emitToast(`Packed ${unit.assetTag}`, 'success');
      }
      return true;
    } catch (err) {
      const ov = parsePackOverrideError(err, opts);
      if (ov) {
        this.pendingOverride = ov;
        playScanFeedback('warn');
        return false;
      }
      this.setScanStatus(err instanceof Error ? err.message : 'Pack check-off failed', 'error');
      this.emitToast(err instanceof Error ? err.message : 'Pack check-off failed', 'error');
      return false;
    }
  }

  private async drainPackBatchQueue(): Promise<void> {
    while (this.pendingBatchQueue.length > 0) {
      const next = this.pendingBatchQueue.shift()!;
      const ok = await this.runPackAction({
        unitId: next.unitId,
        assignmentId: next.id,
        packed: true,
        deferRefresh: true,
        silentToast: true,
      });
      if (!ok) return;
      this.pendingBatchPackedCount += 1;
    }
    const bulkIds = this.pendingBatchBulkIds.splice(0);
    const bulkPacked = await packBatchBulkItems({
      store: this.store,
      eventId: this.detail.event.id,
      items: this.detail.items,
      bulkItemIds: bulkIds,
    });
    const total = this.pendingBatchPackedCount + bulkPacked;
    this.pendingBatchPackedCount = 0;
    if (total > 0) {
      this.emitRefresh(true);
      this.setScanStatus(`✓ Packed ${total} items (container + contents)`, 'ok');
      this.emitToast(`Packed ${total} items (container + contents)`, 'success');
    }
  }

  private async handlePackBatch(
    assignments: readonly EventUnitAssignment[],
    containerUnitId?: string,
  ): Promise<void> {
    this.pendingBatchQueue = [...assignments];
    this.pendingBatchBulkIds = containerUnitId
      ? this.detail.items
          .filter(
            (it) => it.packContainerUnitId === containerUnitId && it.packedQuantity < it.quantity,
          )
          .map((it) => it.id)
      : [];
    this.pendingBatchPackedCount = 0;
    await this.drainPackBatchQueue();
  }

  private async handleReturnBatch(
    assignments: readonly EventUnitAssignment[],
    containerUnitId?: string,
  ): Promise<void> {
    const count = await executeReturnBatch({
      store: this.store,
      eventId: this.detail.event.id,
      items: this.detail.items,
      assignments,
      containerUnitId,
      onError: (msg) => this.emitToast(msg, 'error'),
    });
    if (count > 0) {
      this.emitRefresh(true);
      this.setScanStatus(`✓ Returned ${count} items (container + contents)`, 'ok');
      this.emitToast(`Returned ${count} items (container + contents)`, 'success');
    }
  }

  private async handleUnassign(assignmentId: string): Promise<void> {
    try {
      await this.store.client.deleteEventAssignment(this.detail.event.id, assignmentId);
      this.emitRefresh(true);
      this.emitToast('Unassigned unit', 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to unassign unit', 'error');
    }
  }

  private async handleQuickIssueSubmit(e: Event): Promise<void> {
    e.preventDefault();
    const d = this.issueDraft;
    if (!d || !d.title.trim()) return;
    this.issueDraft = { ...d, saving: true };
    try {
      await submitQuickPackIssue({
        store: this.store,
        unitId: d.unitId,
        title: d.title,
        severity: d.severity,
        description: d.desc,
      });
      this.emitToast(`Reported issue on ${d.label}`, 'success');
      this.issueDraft = null;
    } catch (err) {
      this.issueDraft = { ...d, saving: false };
      this.emitToast(err instanceof Error ? err.message : 'Failed to report issue', 'error');
    }
  }

  private async handleScan(e: CustomEvent<ParsedScannedCode>): Promise<void> {
    const decision = resolvePackScanDecision({
      code: e.detail,
      units: this.state.units,
      assignments: this.detail.assignments,
      status: this.detail.event.status,
      earlyReturnUnlocked: this.earlyReturnUnlocked,
    });
    if (decision.kind === 'ignore') return;
    if (decision.kind === 'error') {
      this.setScanStatus(decision.message, 'error');
      this.emitToast(decision.message, 'error');
      return;
    }
    if (decision.kind === 'warn') {
      this.setScanStatus(`⚠ ${decision.message}`, 'warn');
      this.emitToast(decision.message, 'info');
      return;
    }
    if (decision.kind === 'snipeit_lookup') {
      const tag = await resolveSnipeitHardwareTag(decision.snipeitId);
      if (tag) {
        await this.handleScan(
          new CustomEvent('sm-scan', { detail: { kind: 'asset_tag', assetTag: tag, raw: tag } }),
        );
        return;
      }
      const msg = `Could not resolve Snipe-IT hardware #${decision.snipeitId}`;
      this.setScanStatus(msg, 'error');
      this.emitToast(msg, 'error');
      return;
    }
    if (decision.kind === 'pack_batch') {
      await this.handlePackBatch(decision.assignments, decision.containerUnitId);
      return;
    }
    if (decision.kind === 'pack') {
      await this.runPackAction({
        unitId: decision.unitId,
        assignmentId: decision.assignmentId,
        packed: true,
      });
      return;
    }
    if (decision.kind === 'return') {
      await this.handleReturnToggle(decision.assignmentId, true, decision.assetTag);
    }
  }

  private async handleReturnToggle(
    assignmentId: string,
    returned: boolean,
    toastTag?: string,
  ): Promise<void> {
    try {
      await this.store.client.updateEventAssignment(this.detail.event.id, assignmentId, {
        returned,
      });
      if (toastTag && returned) {
        this.setScanStatus(`✓ Returned ${toastTag}`, 'ok');
        this.emitToast(`Returned ${toastTag}`, 'success');
      }
      this.emitRefresh(true);
    } catch (err) {
      this.setScanStatus(err instanceof Error ? err.message : 'Return check-off failed', 'error');
      this.emitToast(err instanceof Error ? err.message : 'Return check-off failed', 'error');
    }
  }

  protected override render() {
    const { event, items, assignments } = this.detail;
    const s = this.state;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const modelById = new Map(s.allModels.map((m) => [m.id, m]));
    const canPack = !s.offlineMode && canWritePackedCheckoffs(event.status);
    const canReturn =
      !s.offlineMode &&
      canWriteReturnCheckoffs(event.status) &&
      (event.status !== 'packed' || this.earlyReturnUnlocked);
    const isReturnPhase =
      event.status === 'packed' || event.status === 'on_site' || event.status === 'returned';

    const bulkItems = items.filter((it) => {
      const m = modelById.get(it.modelId);
      return m && m.trackingMode !== 'serialized';
    });
    const serializedItems = items.filter((it) => {
      const m = modelById.get(it.modelId);
      return !m || m.trackingMode === 'serialized';
    });

    return html`
      <div style="display:flex;flex-direction:column;gap:1rem">
        <div class="card">
          ${renderPackTransitionHeader({
            status: event.status,
            offlineMode: s.offlineMode,
            isAdmin,
            transitioning: this.transitioning,
            earlyReturnUnlocked: this.earlyReturnUnlocked,
            onTransition: (next) => void this.handleTransition(next, false),
            onRequestRevert: () => (this.confirmRevertPlanned = true),
            onRequestCancel: () => (this.confirmCancelEvent = true),
            onToggleEarlyReturn: () => (this.earlyReturnUnlocked = !this.earlyReturnUnlocked),
          })}
          ${
            event.status === 'planned'
              ? renderPlannedPackPreview(s, this.detail, modelById)
              : renderPackActiveChecklist({
                  state: s,
                  eventStatus: event.status,
                  serializedItems,
                  bulkItems,
                  assignments,
                  canPack,
                  canReturn,
                  isReturnPhase,
                  remainingOnly: this.remainingOnly,
                  lastScanBanner: this.lastScanBanner,
                  onScan: (e) => void this.handleScan(e),
                  onToggleRemaining: (checked) => (this.remainingOnly = checked),
                  onJumpBulk: () =>
                    this.renderRoot
                      .querySelector('sm-event-pack-bulk')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                  onPackAssign: (unitId, eventItemId) =>
                    void this.runPackAction({ unitId, eventItemId, packed: true }),
                  onPackToggle: (opts) => void this.runPackAction(opts),
                  onReturnToggle: (id, returned) => void this.handleReturnToggle(id, returned),
                  onPackBatch: (list, cid) => void this.handlePackBatch(list, cid),
                  onReturnBatch: (list, cid) => void this.handleReturnBatch(list, cid),
                  onUnassign: (id) => void this.handleUnassign(id),
                  onReportIssue: (target) =>
                    (this.issueDraft = {
                      ...target,
                      title: '',
                      desc: '',
                      severity: 'warning',
                      saving: false,
                    }),
                })
          }
        </div>

        ${
          event.status !== 'planned' && bulkItems.length > 0
            ? html`
                <sm-event-pack-bulk
                  .store=${this.store}
                  .state=${s}
                  eventId=${event.id}
                  .bulkItems=${bulkItems}
                  ?canPack=${canPack}
                  ?canReturn=${canReturn}
                  ?isReturnPhase=${isReturnPhase}
                  ?isClosed=${event.status === 'returned' || event.status === 'cancelled'}
                  ?remainingOnly=${this.remainingOnly}
                ></sm-event-pack-bulk>
              `
            : ''
        }
      </div>

      ${renderPackModalsOverlay({
        state: s,
        detail: this.detail,
        store: this.store,
        pendingTransition: this.pendingTransition,
        incompleteItems: this.incompleteItems,
        confirmReason: this.confirmReason,
        pendingOverride: this.pendingOverride,
        confirmRevertPlanned: this.confirmRevertPlanned,
        confirmCancelEvent: this.confirmCancelEvent,
        busy: this.transitioning,
        onCloseTransition: () => {
          this.pendingTransition = null;
          this.incompleteItems = [];
        },
        onConfirmTransition: (d) => {
          if (d.targetStatus) {
            void this.handleTransition(
              d.targetStatus,
              true,
              d.markUnreturnedMissing,
              d.deductUnreturnedBulk,
            );
          }
        },
        onCloseOverride: () => {
          this.pendingOverride = null;
          if (this.pendingBatchQueue.length > 0 || this.pendingBatchBulkIds.length > 0) {
            void this.drainPackBatchQueue();
          }
          this.refocusScanner();
        },
        onConfirmOverride: (ov) => {
          if (!ov) return;
          void (async () => {
            const hadQueue =
              this.pendingBatchQueue.length > 0 || this.pendingBatchBulkIds.length > 0;
            const ok = await this.runPackAction({
              unitId: ov.unitId,
              assignmentId: ov.assignmentId,
              eventItemId: ov.eventItemId,
              packed: true,
              overrideBlockingIssue: ov.overrideBlockingIssue,
              overrideConflict: ov.overrideConflict,
              allowAutoGrow: ov.allowAutoGrow,
              deferRefresh: hadQueue,
              silentToast: hadQueue,
            });
            if (ok && hadQueue) {
              this.pendingBatchPackedCount += 1;
              await this.drainPackBatchQueue();
            }
            this.refocusScanner();
          })();
        },
        onCloseRevert: () => (this.confirmRevertPlanned = false),
        onConfirmRevert: () => void this.handleTransition('planned', true),
        onCloseCancel: () => (this.confirmCancelEvent = false),
        onConfirmCancel: () => void this.handleTransition('cancelled', true),
      })}
      ${renderQuickIssueModal({
        open: this.issueDraft !== null,
        unitLabel: this.issueDraft?.label ?? '',
        title: this.issueDraft?.title ?? '',
        severity: this.issueDraft?.severity ?? 'warning',
        description: this.issueDraft?.desc ?? '',
        saving: Boolean(this.issueDraft?.saving),
        onTitle: (v) =>
          (this.issueDraft = this.issueDraft ? { ...this.issueDraft, title: v } : null),
        onSeverity: (v) =>
          (this.issueDraft = this.issueDraft ? { ...this.issueDraft, severity: v } : null),
        onDescription: (v) =>
          (this.issueDraft = this.issueDraft ? { ...this.issueDraft, desc: v } : null),
        onClose: () => (this.issueDraft = null),
        onSubmit: (e) => void this.handleQuickIssueSubmit(e),
      })}
    `;
  }
}

if (!customElements.get('sm-event-pack-tab')) {
  customElements.define('sm-event-pack-tab', SmEventPackTab);
}
