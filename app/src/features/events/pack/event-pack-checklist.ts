// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Pure Lit render helpers for `<sm-event-pack-tab>` scanner bar, active checklists, and modals. */

import type {
  EventItem,
  EventStatus,
  EventUnitAssignment,
  IncompleteCheckoffItem,
  ParsedScannedCode,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore, EventDetailResponse } from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import { renderPackFilterBar } from './event-pack-feedback.js';
import type { PendingPackOverride } from './sm-event-pack-modals.js';
import '@stagemanifest/ui/define/sm-tag-scanner-input';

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
                placeholder=${p.canPack ? 'Scan tag…' : 'Scan return tag…'}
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
