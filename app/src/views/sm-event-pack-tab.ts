// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event Pack & Return tab (`<sm-event-pack-tab>`) coordinating lifecycle
 * transitions, `409` confirmation & assignment-override gates, barcode scan
 * check-offs, serialized units checklist (`<sm-event-pack-units>`), and
 * bulk/consumable check-off (`<sm-event-pack-bulk>`).
 */

import {
  ALLOWED_EVENT_TRANSITIONS,
  canWritePackedCheckoffs,
  canWriteReturnCheckoffs,
  type EventStatus,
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
import { formatTrackingMode } from '../formatters.js';
import './sm-event-pack-bulk.js';
import './sm-event-pack-modals.js';
import type { PendingPackOverride } from './sm-event-pack-modals.js';
import { eventPackTabStyles } from './sm-event-pack-tab.css.js';
import './sm-event-pack-units.js';

function transitionLabel(from: EventStatus, to: EventStatus): string {
  if (to === 'planned') return 'Back to Planned';
  if (to === 'packing') return from === 'planned' ? 'Start Packing' : 'Reopen Packing';
  if (to === 'packed') return 'Mark Packed';
  if (to === 'on_site') return 'Load Out (On Site)';
  if (to === 'returned') return 'Mark Returned';
  if (to === 'cancelled') return 'Cancel Event';
  return to;
}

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

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private emitRefresh(): void {
    this.dispatchEvent(new CustomEvent('sm-event-refresh', { bubbles: true, composed: true }));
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
      this.emitToast(`Event moved to ${targetStatus.replace('_', ' ')}`, 'success');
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
  }): Promise<void> {
    const eventId = this.detail.event.id;
    const unit = this.state.units.find((u) => u.id === opts.unitId);
    try {
      if (opts.assignmentId) {
        await this.store.client.updateEventAssignment(eventId, opts.assignmentId, {
          packed: opts.packed,
          overrideBlockingIssue: opts.overrideBlockingIssue,
          overrideConflict: opts.overrideConflict,
        });
      } else {
        await this.store.client.addEventAssignment(eventId, {
          unitId: opts.unitId,
          eventItemId: opts.eventItemId,
          packed: opts.packed,
          overrideBlockingIssue: opts.overrideBlockingIssue,
          overrideConflict: opts.overrideConflict,
          allowAutoGrow: opts.allowAutoGrow,
        });
      }
      this.pendingOverride = null;
      this.emitRefresh();
      if (opts.packed && unit) {
        this.emitToast(`Packed ${unit.assetTag}`, 'success');
      }
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.status === 409 &&
        (err.code === 'blocking_issue_override_required' ||
          err.code === 'conflict_override_required' ||
          err.code === 'unplanned_unit_scan')
      ) {
        this.pendingOverride = {
          code: err.code,
          message: err.message,
          unitId: opts.unitId,
          assignmentId: opts.assignmentId,
          eventItemId: opts.eventItemId,
          overrideBlockingIssue:
            opts.overrideBlockingIssue || err.code === 'blocking_issue_override_required',
          overrideConflict: opts.overrideConflict || err.code === 'conflict_override_required',
          allowAutoGrow: opts.allowAutoGrow || err.code === 'unplanned_unit_scan',
        };
        return;
      }
      this.emitToast(err instanceof Error ? err.message : 'Pack check-off failed', 'error');
    }
  }

  private async handleScan(e: CustomEvent<ParsedScannedCode>): Promise<void> {
    if (e.detail.kind !== 'asset_tag') return;
    const tag = e.detail.assetTag;
    const unit = this.state.units.find((u) => u.assetTag.toLowerCase() === tag.toLowerCase());
    if (!unit) {
      this.emitToast(`Unknown asset tag "${tag}"`, 'error');
      return;
    }
    const existing = this.detail.assignments.find((a) => a.unitId === unit.id);
    const status = this.detail.event.status;
    if (canWritePackedCheckoffs(status)) {
      await this.runPackAction({ unitId: unit.id, assignmentId: existing?.id, packed: true });
      return;
    }
    if (canWriteReturnCheckoffs(status)) {
      if (!existing) {
        this.emitToast(`Unit ${unit.assetTag} is not assigned to this event`, 'error');
        return;
      }
      if (!existing.packedAt) {
        this.emitToast(`Unit ${unit.assetTag} was never packed for this event`, 'error');
        return;
      }
      await this.handleReturnToggle(existing.id, true, unit.assetTag);
      return;
    }
    this.emitToast(`Cannot check off in "${status}" status`, 'error');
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
      if (toastTag && returned) this.emitToast(`Returned ${toastTag}`, 'success');
      this.emitRefresh();
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Return check-off failed', 'error');
    }
  }

  protected override render() {
    const { event, items, assignments, containerOverrides } = this.detail;
    const s = this.state;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const modelById = new Map(s.models.map((m) => [m.id, m]));
    const canPack = !s.offlineMode && canWritePackedCheckoffs(event.status);
    const canReturn = !s.offlineMode && canWriteReturnCheckoffs(event.status);
    const isReturnPhase =
      event.status === 'packed' || event.status === 'on_site' || event.status === 'returned';

    const nextTransitions = ALLOWED_EVENT_TRANSITIONS[event.status].filter(
      (t) => (t !== 'cancelled' && t !== 'planned') || isAdmin,
    );
    const isDestructiveOrRevert = (next: EventStatus) =>
      next === 'cancelled' ||
      next === 'planned' ||
      (next === 'packing' && event.status !== 'planned');
    const primaryTransitions = nextTransitions.filter((t) => !isDestructiveOrRevert(t));
    const secondaryTransitions = nextTransitions.filter((t) => isDestructiveOrRevert(t));

    const bulkItems = items.filter((it) => {
      const m = modelById.get(it.modelId);
      return m && m.trackingMode !== 'serialized';
    });
    const serializedItems = items.filter((it) => {
      const m = modelById.get(it.modelId);
      return !m || m.trackingMode === 'serialized';
    });
    const excludedUnitIds = new Set(
      containerOverrides
        .filter((o) => o.action === 'exclude' && o.targetUnitId)
        .map((o) => o.targetUnitId!),
    );

    return html`
      <div style="display:flex;flex-direction:column;gap:1rem">
        <div class="card">
          <div class="no-print transition-bar">
            ${
              !s.offlineMode
                ? html`
                    <div class="transition-group">
                      ${primaryTransitions.map(
                        (next) => html`
                          <button
                            type="button"
                            class="btn btn-primary btn-sm"
                            ?disabled=${this.transitioning}
                            @click=${() => void this.handleTransition(next, false)}
                          >
                            ${transitionLabel(event.status, next)}
                          </button>
                        `,
                      )}
                    </div>
                    ${
                      secondaryTransitions.length > 0
                        ? html`<div class="transition-group">
                            ${secondaryTransitions.map(
                              (next) => html`
                                <button
                                  type="button"
                                  class="btn ${next === 'cancelled' ? 'btn-danger' : ''} btn-sm"
                                  ?disabled=${this.transitioning}
                                  @click=${() => {
                                    if (next === 'planned') this.confirmRevertPlanned = true;
                                    else if (next === 'cancelled') this.confirmCancelEvent = true;
                                    else void this.handleTransition(next, false);
                                  }}
                                >
                                  ${transitionLabel(event.status, next)}
                                </button>
                              `,
                            )}
                          </div>`
                        : ''
                    }
                  `
                : ''
            }
          </div>

          ${
            event.status === 'planned'
              ? html`
                  <div class="callout">
                    <strong>Event is still in Planned status.</strong> Click
                    <strong>Start Packing</strong> above to lock in a pack snapshot and expand
                    racked/contained gear for barcode and bulk check-off.
                  </div>
                  <h2 style="margin:0 0 0.5rem;font-size:1rem">
                    Planned Gear Preview (${items.length})
                  </h2>
                  ${items.map((it) => {
                    const m = modelById.get(it.modelId);
                    const pinnedUnits = assignments
                      .filter((a) => a.eventItemId === it.id)
                      .map((a) => a.unitId);
                    const childUnits = s.units.filter(
                      (u) => u.parentUnitId && pinnedUnits.includes(u.parentUnitId),
                    );
                    const childBulk = s.bulkStock.filter(
                      (b) =>
                        b.containerUnitId &&
                        pinnedUnits.includes(b.containerUnitId) &&
                        b.quantity > 0,
                    );
                    return html`
                      <div class="item-row">
                        <div>
                          <strong>${m?.name ?? it.modelId}</strong>
                          <span class="badge">
                            ${formatTrackingMode(m?.trackingMode ?? 'serialized')}
                          </span>
                        </div>
                        <span class="tabular">×${it.quantity}</span>
                      </div>
                      ${childUnits.map((cu) => {
                        const excluded = excludedUnitIds.has(cu.id);
                        return html`
                          <div class="item-row nested">
                            <span>
                              ↳ <span class="mono">${cu.assetTag}</span>
                              ${modelById.get(cu.modelId)?.name ?? ''}${cu.name ? ` · ${cu.name}` : ''}
                              ${excluded ? html`<span class="badge badge-warn">Excluded</span>` : ''}
                            </span>
                            <span class="tabular">${excluded ? '—' : '×1'}</span>
                          </div>
                        `;
                      })}
                      ${childBulk.map(
                        (cb) => html`
                          <div class="item-row nested">
                            <span>
                              ↳ ${modelById.get(cb.modelId)?.name ?? cb.modelId}
                              <span class="badge">Container Bulk</span>
                            </span>
                            <span class="tabular">×${cb.quantity}</span>
                          </div>
                        `,
                      )}
                    `;
                  })}
                  ${
                    items.length === 0
                      ? html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.86rem">
                          Add gear on the Plan &amp; Readiness tab first.
                        </p>`
                      : ''
                  }
                `
              : html`
                  ${
                    canPack || canReturn
                      ? html`
                          <div class="no-print" style="margin-bottom:0.85rem">
                            <sm-tag-scanner-input
                              placeholder="Scan barcode or enter asset tag to check off…"
                              @sm-scan=${this.handleScan}
                            ></sm-tag-scanner-input>
                          </div>
                        `
                      : ''
                  }
                  <sm-event-pack-units
                    .state=${s}
                    .serializedItems=${serializedItems}
                    .assignments=${assignments}
                    ?canPack=${canPack}
                    ?canReturn=${canReturn}
                    ?isPackingPhase=${event.status === 'packing'}
                    ?isReturnPhase=${isReturnPhase}
                    @sm-pack-assign=${(e: CustomEvent<{ unitId: string; eventItemId: string }>) =>
                      void this.runPackAction({
                        unitId: e.detail.unitId,
                        eventItemId: e.detail.eventItemId,
                        packed: true,
                      })}
                    @sm-pack-toggle=${(
                      e: CustomEvent<{ unitId: string; assignmentId: string; packed: boolean }>,
                    ) => void this.runPackAction(e.detail)}
                    @sm-return-toggle=${(
                      e: CustomEvent<{ assignmentId: string; returned: boolean }>,
                    ) => void this.handleReturnToggle(e.detail.assignmentId, e.detail.returned)}
                  ></sm-event-pack-units>
                `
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
                ></sm-event-pack-bulk>
              `
            : ''
        }
      </div>

      <sm-event-pack-modals
        .state=${s}
        .detail=${this.detail}
        .pendingTransition=${this.pendingTransition}
        .incompleteItems=${this.incompleteItems}
        .confirmReason=${this.confirmReason}
        .pendingOverride=${this.pendingOverride}
        ?confirmRevertPlanned=${this.confirmRevertPlanned}
        ?confirmCancelEvent=${this.confirmCancelEvent}
        ?busy=${this.transitioning}
        @sm-close-transition=${() => {
          this.pendingTransition = null;
          this.incompleteItems = [];
        }}
        @sm-confirm-transition=${(
          e: CustomEvent<{
            targetStatus: EventStatus;
            markUnreturnedMissing: boolean;
            deductUnreturnedBulk: boolean;
          }>,
        ) => {
          if (e.detail.targetStatus) {
            void this.handleTransition(
              e.detail.targetStatus,
              true,
              e.detail.markUnreturnedMissing,
              e.detail.deductUnreturnedBulk,
            );
          }
        }}
        @sm-close-override=${() => {
          this.pendingOverride = null;
        }}
        @sm-confirm-override=${(e: CustomEvent<PendingPackOverride>) => {
          const ov = e.detail;
          if (!ov) return;
          void this.runPackAction({
            unitId: ov.unitId,
            assignmentId: ov.assignmentId,
            eventItemId: ov.eventItemId,
            packed: true,
            overrideBlockingIssue: ov.overrideBlockingIssue,
            overrideConflict: ov.overrideConflict,
            allowAutoGrow: ov.allowAutoGrow,
          });
        }}
        @sm-close-revert=${() => {
          this.confirmRevertPlanned = false;
        }}
        @sm-confirm-revert=${() => {
          void this.handleTransition('planned', true);
        }}
        @sm-close-cancel-event=${() => {
          this.confirmCancelEvent = false;
        }}
        @sm-confirm-cancel-event=${() => {
          void this.handleTransition('cancelled', true);
        }}
      ></sm-event-pack-modals>
    `;
  }
}

if (!customElements.get('sm-event-pack-tab')) {
  customElements.define('sm-event-pack-tab', SmEventPackTab);
}
