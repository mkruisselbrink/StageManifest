// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helpers for `<sm-event-detail-view>` tab panels,
 * `@media print` overlays, and confirmation/edit dialogs.
 */

import type { EventPatchSheetPayload, ItemModel, StageEvent } from '@stagemanifest/core';
import type {
  AppStateSnapshot,
  EventDetailResponse,
  EventStagePlotsResponse,
} from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import '@stagemanifest/ui/define/sm-confirm-dialog';

/** Renders the three `@media print` sheet components for Pack, Patch, and Advancing Packet. */
export function renderEventPrintOverlays(p: {
  readonly printTarget: 'pack' | 'patch' | 'stage-plot' | 'advancing';
  readonly state: AppStateSnapshot;
  readonly detail: EventDetailResponse;
  readonly event: StageEvent;
  readonly models: readonly ItemModel[];
  readonly patchSheet: EventPatchSheetPayload | null;
  readonly stagePlotsData: EventStagePlotsResponse | null;
  readonly selectedActId: string;
  readonly patchPrintView?: string;
  readonly advOpts: {
    readonly plot: boolean;
    readonly backbone: boolean;
    readonly power: boolean;
    readonly patch: boolean;
  };
}): TemplateResult {
  return html`
    <sm-event-pack-sheet
      ?hidden=${p.printTarget !== 'pack'}
      .state=${p.state}
      .detail=${p.detail}
    ></sm-event-pack-sheet>
    <sm-event-patch-sheet
      ?active=${p.printTarget === 'patch'}
      .state=${p.state}
      .models=${p.models}
      .event=${p.event}
      .sheet=${p.patchSheet}
      .selectedActId=${p.patchPrintView || p.selectedActId}
    ></sm-event-patch-sheet>
    <sm-event-advancing-packet
      ?active=${p.printTarget === 'stage-plot' || p.printTarget === 'advancing'}
      .state=${p.state}
      .event=${p.event}
      .models=${p.models}
      .stagePlotsData=${p.stagePlotsData}
      .patchSheet=${p.patchSheet}
      .selectedActId=${p.selectedActId}
      ?includeStagePlot=${p.printTarget === 'stage-plot' ? true : p.advOpts.plot}
      ?includeBackbonePlot=${p.printTarget === 'stage-plot' ? false : p.advOpts.backbone}
      ?includePowerSchedule=${p.printTarget === 'stage-plot' ? true : p.advOpts.power}
      ?includePatchSheet=${p.printTarget === 'stage-plot' ? false : p.advOpts.patch}
    ></sm-event-advancing-packet>
  `;
}

/** Renders the Advancing Packet modal, Edit Event modal, and tab/remove confirm dialogs. */
export function renderEventDetailDialogs(p: {
  readonly store: unknown;
  readonly event: StageEvent;
  readonly showAdvancingModal: boolean;
  readonly advOpts: {
    readonly plot: boolean;
    readonly backbone: boolean;
    readonly power: boolean;
    readonly patch: boolean;
  };
  readonly acts: readonly { readonly id: string; readonly name: string }[];
  readonly selectedActId: string;
  readonly showEditEvent: boolean;
  readonly pendingTabSwitchOpen: boolean;
  readonly pendingLeave?: boolean;
  readonly confirmRemoveOpen: boolean;
  readonly onCloseAdvancing: () => void;
  readonly onPrintAdvancing: (d: {
    includePlot: boolean;
    includeBackbonePlot: boolean;
    includePower: boolean;
    includePatch: boolean;
    actId?: string;
  }) => void;
  readonly onCloseEdit: () => void;
  readonly onEventUpdated: () => void;
  readonly onCancelTabSwitch: () => void;
  readonly onConfirmTabSwitch: () => void;
  readonly onCancelRemove: () => void;
  readonly onConfirmRemove: () => void;
}): TemplateResult {
  return html`
    <sm-advancing-packet-modal
      ?open=${p.showAdvancingModal}
      ?includePlot=${p.advOpts.plot}
      ?includeBackbonePlot=${p.advOpts.backbone}
      ?includePower=${p.advOpts.power}
      ?includePatch=${p.advOpts.patch}
      .acts=${p.acts}
      .selectedActId=${p.selectedActId}
      @sm-close=${p.onCloseAdvancing}
      @sm-print-advancing=${(e: CustomEvent) => p.onPrintAdvancing(e.detail)}
    ></sm-advancing-packet-modal>

    <sm-event-edit-modal
      .store=${p.store}
      .event=${p.event}
      ?open=${p.showEditEvent}
      @sm-close=${p.onCloseEdit}
      @sm-event-updated=${p.onEventUpdated}
    ></sm-event-edit-modal>

    <sm-confirm-dialog
      heading="Discard Unsaved Stage Plot Changes?"
      message=${
        p.pendingLeave
          ? 'You have unsaved edits on the Stage Plot. Discard them and leave this event?'
          : 'You have unsaved edits on the Stage Plot. Discard them and switch tabs?'
      }
      confirm-label=${p.pendingLeave ? 'Discard & Leave' : 'Discard & Switch'}
      danger
      ?open=${p.pendingTabSwitchOpen}
      @sm-cancel=${p.onCancelTabSwitch}
      @sm-confirm=${p.onConfirmTabSwitch}
    ></sm-confirm-dialog>

    <sm-confirm-dialog
      heading="Remove Item from Event?"
      message="Remove this gear line and any linked assignments from the event?"
      confirm-label="Remove"
      danger
      ?open=${p.confirmRemoveOpen}
      @sm-cancel=${p.onCancelRemove}
      @sm-confirm=${p.onConfirmRemove}
    ></sm-confirm-dialog>
  `;
}

/** Renders the active Event Detail tab panel (Plan, Patch, Stage Plot, or Pack). */
export function renderEventTabPanel(p: {
  readonly tab: 'plan' | 'patch' | 'stage-plot' | 'pack';
  readonly store: unknown;
  readonly state: AppStateSnapshot;
  readonly detail: EventDetailResponse;
  readonly eventId: string;
  readonly canEditPlan: boolean;
  readonly canEditPlot: boolean;
  readonly readiness: unknown;
  readonly patchSummary: unknown;
  readonly conflicts: readonly unknown[];
  readonly offlineBundle: unknown;
  readonly patchSheet: EventPatchSheetPayload | null;
  readonly stagePlotsData: EventStagePlotsResponse | null;
  readonly selectedActId: string;
  readonly onRefresh: (packOnly?: boolean) => void;
  readonly onRemoveItem: (itemId: string) => void;
  readonly onOpenPatchTab: () => void;
  readonly onPatchSheetLoaded: (sheet: EventPatchSheetPayload, selectedActId: string) => void;
  readonly onSelectAct: (actId: string) => void;
  readonly onStagePlotSaved: (data: EventStagePlotsResponse) => void;
  readonly onOpenAdvancing: () => void;
}): TemplateResult {
  if (p.tab === 'plan') {
    return html`
      <div class="split">
        <sm-event-gear-list
          .store=${p.store}
          .state=${p.state}
          .detail=${p.detail}
          ?isAdmin=${p.canEditPlan}
          @sm-event-refresh=${() => p.onRefresh()}
          @sm-request-remove-item=${(e: CustomEvent<{ itemId: string }>) =>
            p.onRemoveItem(e.detail.itemId)}
        ></sm-event-gear-list>
        <sm-event-readiness-panel
          .store=${p.store}
          .state=${p.state}
          .detail=${p.detail}
          .readiness=${p.readiness}
          .patchSummary=${p.patchSummary}
          .conflicts=${p.conflicts}
          ?isAdmin=${p.canEditPlan}
          @sm-event-refresh=${() => p.onRefresh()}
          @sm-open-patch-tab=${p.onOpenPatchTab}
        ></sm-event-readiness-panel>
      </div>
    `;
  }
  if (p.tab === 'patch') {
    return html`
      <sm-event-patch-tab
        .store=${p.store}
        .state=${p.state}
        .detail=${p.detail}
        .offlineBundle=${p.offlineBundle}
        @sm-event-refresh=${() => p.onRefresh()}
        @sm-patch-sheet-loaded=${(
          e: CustomEvent<{ sheet: EventPatchSheetPayload; selectedActId: string }>,
        ) => p.onPatchSheetLoaded(e.detail.sheet, e.detail.selectedActId)}
      ></sm-event-patch-tab>
    `;
  }
  if (p.tab === 'stage-plot') {
    return html`
      <sm-event-stage-plot-tab
        .store=${p.store}
        .state=${p.state}
        .eventId=${p.eventId}
        ?canEdit=${p.canEditPlot}
        .eventItems=${p.detail.items}
        .patchSheet=${p.patchSheet}
        .stagePlotsData=${p.stagePlotsData}
        .selectedActId=${p.selectedActId}
        @sm-select-act=${(e: CustomEvent<{ actId: string }>) => p.onSelectAct(e.detail.actId)}
        @sm-stage-plot-saved=${(e: CustomEvent<EventStagePlotsResponse>) =>
          p.onStagePlotSaved(e.detail)}
        @sm-stage-plot-reload=${() => p.onRefresh()}
      ></sm-event-stage-plot-tab>
    `;
  }
  return html`
    <sm-event-pack-tab
      .store=${p.store}
      .state=${p.state}
      .detail=${p.detail}
      @sm-event-refresh=${(e: CustomEvent<{ packOnly?: boolean }>) =>
        p.onRefresh(Boolean(e.detail?.packOnly))}
    ></sm-event-pack-tab>
  `;
}
