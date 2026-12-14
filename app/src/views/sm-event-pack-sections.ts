// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helpers for `<sm-event-pack-tab>` scanner bar, active checklists,
 * and confirmation/override modals.
 */

import type {
  EventItem,
  EventStatus,
  EventUnitAssignment,
  IncompleteCheckoffItem,
  ParsedScannedCode,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import { renderPackFilterBar } from './sm-event-pack-feedback.js';
import type { PendingPackOverride } from './sm-event-pack-modals.js';

/** Renders the barcode scanner, last-scan status pill, shared Remaining filter, and serialized checklist. */
export function renderPackActiveChecklist(p: {
  readonly state: AppStateSnapshot;
  readonly eventStatus: EventStatus;
  readonly serializedItems: readonly EventItem[];
  readonly bulkItems: readonly EventItem[];
  readonly assignments: readonly EventUnitAssignment[];
  readonly canPack: boolean;
  readonly canReturn: boolean;
  readonly isReturnPhase: boolean;
  readonly remainingOnly: boolean;
  readonly lastScanBanner: { readonly text: string; readonly kind: 'ok' | 'warn' | 'error' } | null;
  readonly onScan: (e: CustomEvent<ParsedScannedCode>) => void;
  readonly onToggleRemaining: (checked: boolean) => void;
  readonly onJumpBulk: () => void;
  readonly onPackAssign: (unitId: string, eventItemId: string) => void;
  readonly onPackToggle: (opts: { unitId: string; assignmentId: string; packed: boolean }) => void;
  readonly onReturnToggle: (assignmentId: string, returned: boolean) => void;
  readonly onPackBatch: (
    assignments: readonly EventUnitAssignment[],
    containerUnitId?: string,
  ) => void;
  readonly onReturnBatch: (
    assignments: readonly EventUnitAssignment[],
    containerUnitId?: string,
  ) => void;
  readonly onUnassign: (assignmentId: string) => void;
  readonly onReportIssue: (target: { unitId: string; label: string }) => void;
}): TemplateResult {
  const unassignedTotal = p.serializedItems.reduce((sum, it) => {
    const assigned = p.assignments.filter((a) => a.eventItemId === it.id).length;
    return sum + Math.max(0, it.quantity - assigned);
  }, 0);
  const packedUnits = p.assignments.filter((a) => a.packedAt !== null).length;
  const returnedUnits = p.assignments.filter(
    (a) => a.packedAt !== null && a.returnedAt !== null,
  ).length;
  const unitsDone = p.isReturnPhase ? returnedUnits : packedUnits;
  const unitsTotal = p.isReturnPhase ? packedUnits : p.assignments.length + unassignedTotal;
  const bulkDone = p.bulkItems.filter((it) =>
    p.isReturnPhase
      ? it.packedQuantity > 0 && it.returnedQuantity >= it.packedQuantity
      : it.packedQuantity >= it.quantity,
  ).length;

  return html`
    ${
      p.canPack || p.canReturn
        ? html`
            <div class="no-print" style="margin-bottom:0.65rem">
              <sm-tag-scanner-input
                retain-focus
                placeholder=${
                  p.canPack
                    ? 'Scan barcode or tag to pack…'
                    : 'Scan barcode or enter asset tag to return…'
                }
                button-label=${p.canPack ? 'Pack Tag' : 'Return Tag'}
                @sm-scan=${p.onScan}
              ></sm-tag-scanner-input>
              ${
                p.lastScanBanner
                  ? html`<div style="margin-top:0.35rem;font-size:0.82rem">
                      <span
                        class="badge ${
                          p.lastScanBanner.kind === 'ok'
                            ? 'badge-ok'
                            : p.lastScanBanner.kind === 'warn'
                              ? 'badge-warn'
                              : 'badge-danger'
                        }"
                        >${p.lastScanBanner.text}</span
                      >
                    </div>`
                  : ''
              }
            </div>
          `
        : ''
    }
    ${renderPackFilterBar({
      remainingOnly: p.remainingOnly,
      unitsDone,
      unitsTotal,
      bulkDone,
      bulkTotal: p.bulkItems.length,
      phaseLabel: p.isReturnPhase ? 'returned' : 'packed',
      hasBulk: p.bulkItems.length > 0,
      onToggleRemaining: p.onToggleRemaining,
      onJumpBulk: p.onJumpBulk,
    })}
    <sm-event-pack-units
      .state=${p.state}
      .serializedItems=${p.serializedItems}
      .assignments=${p.assignments}
      ?canPack=${p.canPack}
      ?canReturn=${p.canReturn}
      ?isPackingPhase=${p.eventStatus === 'packing'}
      ?isReturnPhase=${p.isReturnPhase}
      ?remainingOnly=${p.remainingOnly}
      ?canReportIssue=${!p.state.offlineMode && Boolean(p.state.user)}
      @sm-pack-assign=${(e: CustomEvent<{ unitId: string; eventItemId: string }>) =>
        p.onPackAssign(e.detail.unitId, e.detail.eventItemId)}
      @sm-pack-toggle=${(
        e: CustomEvent<{ unitId: string; assignmentId: string; packed: boolean }>,
      ) => p.onPackToggle(e.detail)}
      @sm-return-toggle=${(e: CustomEvent<{ assignmentId: string; returned: boolean }>) =>
        p.onReturnToggle(e.detail.assignmentId, e.detail.returned)}
      @sm-pack-batch=${(
        e: CustomEvent<{ assignments: readonly EventUnitAssignment[]; containerUnitId?: string }>,
      ) => p.onPackBatch(e.detail.assignments, e.detail.containerUnitId)}
      @sm-return-batch=${(
        e: CustomEvent<{ assignments: readonly EventUnitAssignment[]; containerUnitId?: string }>,
      ) => p.onReturnBatch(e.detail.assignments, e.detail.containerUnitId)}
      @sm-unassign=${(e: CustomEvent<{ assignmentId: string }>) => p.onUnassign(e.detail.assignmentId)}
      @sm-report-unit-issue=${(e: CustomEvent<{ unitId: string; label: string }>) =>
        p.onReportIssue(e.detail)}
    ></sm-event-pack-units>
  `;
}

/** Renders the `<sm-event-pack-modals>` confirmation & override gates. */
export function renderPackModalsOverlay(p: {
  readonly state: AppStateSnapshot;
  readonly detail: EventDetailResponse;
  readonly store: AppStateStore;
  readonly pendingTransition: EventStatus | null;
  readonly incompleteItems: readonly IncompleteCheckoffItem[];
  readonly confirmReason: string;
  readonly pendingOverride: PendingPackOverride | null;
  readonly confirmRevertPlanned: boolean;
  readonly confirmCancelEvent: boolean;
  readonly busy: boolean;
  readonly onCloseTransition: () => void;
  readonly onConfirmTransition: (d: {
    targetStatus: EventStatus;
    markUnreturnedMissing: boolean;
    deductUnreturnedBulk: boolean;
  }) => void;
  readonly onCloseOverride: () => void;
  readonly onConfirmOverride: (ov: PendingPackOverride) => void;
  readonly onCloseRevert: () => void;
  readonly onConfirmRevert: () => void;
  readonly onCloseCancel: () => void;
  readonly onConfirmCancel: () => void;
}): TemplateResult {
  return html`
    <sm-event-pack-modals
      .state=${p.state}
      .detail=${p.detail}
      .pendingTransition=${p.pendingTransition}
      .incompleteItems=${p.incompleteItems}
      .confirmReason=${p.confirmReason}
      .pendingOverride=${p.pendingOverride}
      ?confirmRevertPlanned=${p.confirmRevertPlanned}
      ?confirmCancelEvent=${p.confirmCancelEvent}
      ?busy=${p.busy}
      @sm-close-transition=${p.onCloseTransition}
      @sm-confirm-transition=${(
        e: CustomEvent<{
          targetStatus: EventStatus;
          markUnreturnedMissing: boolean;
          deductUnreturnedBulk: boolean;
        }>,
      ) => p.onConfirmTransition(e.detail)}
      @sm-close-override=${p.onCloseOverride}
      @sm-confirm-override=${(e: CustomEvent<PendingPackOverride>) => p.onConfirmOverride(e.detail)}
      @sm-close-revert=${p.onCloseRevert}
      @sm-confirm-revert=${p.onConfirmRevert}
      @sm-close-cancel-event=${p.onCloseCancel}
      @sm-confirm-cancel-event=${p.onConfirmCancel}
    ></sm-event-pack-modals>
  `;
}

/** Returns container assignments and container-child bulk items in one batch pass. */
export async function executeReturnBatch(opts: {
  readonly store: AppStateStore;
  readonly eventId: string;
  readonly items: readonly EventItem[];
  readonly assignments: readonly EventUnitAssignment[];
  readonly containerUnitId?: string;
  readonly onError: (msg: string) => void;
}): Promise<number> {
  let count = 0;
  for (const a of opts.assignments) {
    try {
      await opts.store.client.updateEventAssignment(opts.eventId, a.id, { returned: true });
      count += 1;
    } catch (err) {
      opts.onError(err instanceof Error ? err.message : 'Return check-off failed');
      break;
    }
  }
  if (opts.containerUnitId) {
    for (const it of opts.items) {
      if (
        it.packContainerUnitId === opts.containerUnitId &&
        it.packedQuantity > 0 &&
        it.returnedQuantity < it.packedQuantity
      ) {
        try {
          await opts.store.client.updateEventItem(opts.eventId, it.id, {
            returnedQuantity: it.packedQuantity,
          });
          count += 1;
        } catch {
          // Continue returning remaining items
        }
      }
    }
  }
  return count;
}

/** Submits a quick unit issue from Pack & Return without leaving the tab. */
export async function submitQuickPackIssue(opts: {
  readonly store: AppStateStore;
  readonly unitId: string;
  readonly title: string;
  readonly severity: 'warning' | 'blocking';
  readonly description: string;
}): Promise<void> {
  await opts.store.client.createIssue({
    unitId: opts.unitId,
    title: opts.title.trim(),
    severity: opts.severity,
    description: opts.description.trim(),
  });
  await opts.store.refreshAll();
}

/** Marks container-child bulk items packed as part of a `Pack + Contents` batch. */
export async function packBatchBulkItems(opts: {
  readonly store: AppStateStore;
  readonly eventId: string;
  readonly items: readonly EventItem[];
  readonly bulkItemIds: readonly string[];
}): Promise<number> {
  let bulkPacked = 0;
  for (const itemId of opts.bulkItemIds) {
    const item = opts.items.find((it) => it.id === itemId);
    if (!item || item.packedQuantity >= item.quantity) continue;
    try {
      await opts.store.client.updateEventItem(opts.eventId, item.id, {
        packedQuantity: item.quantity,
      });
      bulkPacked += 1;
    } catch {
      // Continue packing remaining items
    }
  }
  return bulkPacked;
}

/** Calls the REST API to pack/unpack or add a unit assignment on an event. */
export async function sendPackAssignment(
  store: AppStateStore,
  eventId: string,
  opts: {
    readonly unitId: string;
    readonly assignmentId?: string;
    readonly eventItemId?: string;
    readonly packed: boolean;
    readonly overrideBlockingIssue?: boolean;
    readonly overrideConflict?: boolean;
    readonly allowAutoGrow?: boolean;
  },
): Promise<void> {
  if (opts.assignmentId) {
    await store.client.updateEventAssignment(eventId, opts.assignmentId, {
      packed: opts.packed,
      overrideBlockingIssue: opts.overrideBlockingIssue,
      overrideConflict: opts.overrideConflict,
    });
  } else {
    await store.client.addEventAssignment(eventId, {
      unitId: opts.unitId,
      eventItemId: opts.eventItemId,
      packed: opts.packed,
      overrideBlockingIssue: opts.overrideBlockingIssue,
      overrideConflict: opts.overrideConflict,
      allowAutoGrow: opts.allowAutoGrow,
    });
  }
}

/** Resolves a legacy Snipe-IT `/hardware/:id` redirect to its StageManifest asset tag. */
export async function resolveSnipeitHardwareTag(snipeitId: string): Promise<string | null> {
  try {
    const res = await fetch(`/hardware/${encodeURIComponent(snipeitId)}`, {
      credentials: 'include',
    });
    const match = /\/u\/([^/?#]+)/.exec(res.url);
    return match ? decodeURIComponent(match[1]!) : null;
  } catch {
    return null;
  }
}

/** Parses a `409` override error from a pack assignment into `PendingPackOverride`. */
export function parsePackOverrideError(
  err: unknown,
  opts: {
    readonly unitId: string;
    readonly assignmentId?: string;
    readonly eventItemId?: string;
    readonly overrideBlockingIssue?: boolean;
    readonly overrideConflict?: boolean;
    readonly allowAutoGrow?: boolean;
  },
): PendingPackOverride | null {
  if (
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    (err as { status: unknown }).status === 409 &&
    'code' in err
  ) {
    const code = (err as { code: string }).code;
    if (
      code === 'blocking_issue_override_required' ||
      code === 'conflict_override_required' ||
      code === 'unplanned_unit_scan'
    ) {
      return {
        code,
        message: err instanceof Error ? err.message : 'Override required',
        unitId: opts.unitId,
        assignmentId: opts.assignmentId,
        eventItemId: opts.eventItemId,
        overrideBlockingIssue:
          opts.overrideBlockingIssue || code === 'blocking_issue_override_required',
        overrideConflict: opts.overrideConflict || code === 'conflict_override_required',
        allowAutoGrow: opts.allowAutoGrow || code === 'unplanned_unit_scan',
      };
    }
  }
  return null;
}
