// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for the `<sm-event-detail-view>` event summary header,
 * action buttons (Edit, WSS, Offline Pin/Refresh, Print), and accessible tablist.
 */

import type { EventPatchSheetPayload, ItemModel, StageEvent } from '@stagemanifest/core';
import type {
  AppStateSnapshot,
  AppStateStore,
  EventDetailResponse,
  EventStagePlotsResponse,
} from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import { formatDateRange, formatEventKind } from '../formatters.js';

/** Props and callbacks required to render the Event Detail header and workspace tablist. */
export interface EventDetailHeaderProps {
  readonly event: StageEvent;
  readonly instanceTimezone: string;
  readonly tab: 'plan' | 'patch' | 'stage-plot' | 'pack';
  readonly isAdmin: boolean;
  readonly isClosed: boolean;
  readonly canEditPlan: boolean;
  readonly offlineMode: boolean;
  readonly isPinned: boolean;
  readonly isCompactMobile?: boolean;
  readonly printDisabled?: boolean;
  readonly onBack: () => void;
  readonly onEdit: () => void;
  readonly onImportWss: (e: Event) => void;
  readonly onExportWss: () => void;
  readonly onTogglePin: () => void;
  readonly onRefreshPin: () => void;
  readonly onPrint: () => void;
  readonly onOpenAdvancing: () => void;
  readonly onOpenShare?: () => void;
  readonly onSelectTab: (tab: 'plan' | 'patch' | 'stage-plot' | 'pack') => void;
  readonly onTabKeydown: (e: KeyboardEvent, idx: number) => void;
}

const LIFECYCLE_STEPS: ReadonlyArray<{
  readonly key: StageEvent['status'];
  readonly label: string;
}> = [
  { key: 'planned', label: 'Planned' },
  { key: 'packing', label: 'Packing' },
  { key: 'packed', label: 'Packed' },
  { key: 'on_site', label: 'On Site' },
  { key: 'returned', label: 'Returned' },
];

function renderLifecycleStepper(status: StageEvent['status']): TemplateResult {
  if (status === 'cancelled') {
    return html`<div class="lifecycle-stepper" aria-label="Event lifecycle">
      <span class="badge badge-danger">Cancelled</span>
    </div>`;
  }
  const activeIdx = LIFECYCLE_STEPS.findIndex((s) => s.key === status);
  return html`
    <div class="lifecycle-stepper" role="list" aria-label="Event lifecycle progress">
      ${LIFECYCLE_STEPS.map(
        (step, idx) => html`
          ${idx > 0 ? html`<span class="lc-arrow" aria-hidden="true">→</span>` : ''}
          <span
            role="listitem"
            class="lc-step ${idx < activeIdx ? 'done' : idx === activeIdx ? 'active' : ''}"
            aria-current=${idx === activeIdx ? 'step' : 'false'}
          >
            ${idx < activeIdx ? '✓ ' : ''}${step.label}
          </span>
        `,
      )}
    </div>
  `;
}

/** Renders the event header metadata, actions, and WAI-ARIA workspace tablist. */
export function renderEventDetailHeader(p: EventDetailHeaderProps): TemplateResult {
  const { event } = p;
  const secondaryActions = html`
    ${
      p.isAdmin && event.eventKind === 'gig'
        ? html`
            ${
              p.canEditPlan
                ? html`<label class="btn btn-sm file-trigger">
                    Import WSS
                    <input type="file" accept=".json" class="sr-only" @change=${p.onImportWss} />
                  </label>`
                : ''
            }
            <button type="button" class="btn btn-sm" @click=${p.onExportWss}>Export WSS</button>
          `
        : ''
    }
    ${
      !p.offlineMode
        ? html`<button type="button" class="btn btn-sm" @click=${p.onTogglePin}>
              ${p.isPinned ? '✓ Pinned Offline' : 'Pin Offline'}
            </button>
            ${
              p.isPinned
                ? html`<button type="button" class="btn btn-sm" @click=${p.onRefreshPin}>
                    Refresh Offline
                  </button>`
                : ''
            }`
        : ''
    }
    <button type="button" class="btn btn-sm" @click=${p.onOpenAdvancing}>Advancing Packet</button>
    ${
      p.isAdmin && p.onOpenShare
        ? html`<button type="button" class="btn btn-sm" @click=${p.onOpenShare}>Share Link</button>`
        : ''
    }
  `;

  return html`
    <div class="header-row">
      <div>
        <button type="button" class="btn btn-sm" style="margin-bottom:0.4rem" @click=${p.onBack}>
          ← All Events
        </button>
        <h1 style="margin:0;font-size:1.35rem">${event.name}</h1>
        <div
          style="display:flex;gap:0.5rem;align-items:center;margin-top:0.3rem;flex-wrap:wrap;font-size:0.88rem"
        >
          <span class="badge">${formatEventKind(event.eventKind)}</span>
          <span class="tabular" style="color:var(--sm-text-muted)">
            ${formatDateRange(event.startAt, event.endAt, p.instanceTimezone)}
          </span>
        </div>
        ${renderLifecycleStepper(event.status)}
        <div style="font-size:0.86rem;color:var(--sm-text-muted);margin-top:0.25rem">
          ${[
            event.venue,
            event.address,
            event.client ? `Client: ${event.client}` : '',
            event.contactName
              ? `Contact: ${event.contactName}${event.contactPhone ? ` (${event.contactPhone})` : ''}`
              : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>
        ${
          event.crewNotes
            ? html`<div style="font-size:0.84rem;margin-top:0.3rem">
                <strong>Crew notes:</strong> ${event.crewNotes}
              </div>`
            : ''
        }
      </div>

      <div class="header-actions">
        ${
          p.isAdmin
            ? html`
                <button type="button" class="btn btn-sm" @click=${p.onEdit}>
                  ${p.isClosed ? 'Edit Notes' : 'Edit Event'}
                </button>
              `
            : ''
        }
        <button
          type="button"
          class="btn btn-sm"
          ?disabled=${Boolean(p.printDisabled)}
          @click=${p.onPrint}
        >
          ${
            p.tab === 'patch'
              ? 'Print Patch Sheet'
              : p.tab === 'stage-plot'
                ? 'Print Stage Plot'
                : 'Print Pack Sheet'
          }
        </button>
        ${
          p.isCompactMobile
            ? html`<details class="mobile-more">
                <summary class="btn btn-sm">More ▾</summary>
                <div
                  class="mobile-more-menu"
                  @click=${(e: Event) => {
                    const details = (e.currentTarget as HTMLElement).closest('details');
                    if (details) details.open = false;
                  }}
                >
                  ${secondaryActions}
                </div>
              </details>`
            : html`<div class="header-actions">${secondaryActions}</div>`
        }
      </div>
    </div>

    <div class="tabs" role="tablist" aria-label="Event workspace tabs">
      ${(
        [
          ['plan', 'Plan & Readiness'],
          ['patch', 'Patch List'],
          ['stage-plot', 'Stage Plot'],
          ['pack', 'Pack & Return'],
        ] as const
      ).map(
        ([key, label], idx) => html`
          <button
            type="button"
            role="tab"
            id="ev-tab-${key}"
            tabindex=${p.tab === key ? '0' : '-1'}
            aria-selected=${String(p.tab === key)}
            aria-controls="ev-tabpanel"
            class="btn btn-sm"
            @click=${() => p.onSelectTab(key)}
            @keydown=${(e: KeyboardEvent) => p.onTabKeydown(e, idx)}
          >
            ${label}
          </button>
        `,
      )}
    </div>
  `;
}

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
        @sm-open-advancing-print=${p.onOpenAdvancing}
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

/** Renders the event loading/error fallback card when `detail` is not yet available. */
export function renderEventLoadFallback(p: {
  readonly loadError: string;
  readonly offlineMode: boolean;
  readonly onBack: () => void;
  readonly onRetry: () => void;
}): TemplateResult {
  if (!p.loadError) return html`<div class="card">Loading event…</div>`;
  return html`<div class="card">
    <p style="margin:0 0 0.75rem">${p.loadError}</p>
    <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
      <button type="button" class="btn btn-sm" @click=${p.onBack}>← All Events</button>
      ${
        !p.offlineMode
          ? html`<button type="button" class="btn btn-primary btn-sm" @click=${p.onRetry}>
              Retry
            </button>`
          : ''
      }
    </div>
  </div>`;
}

/** Maps WAI-ARIA tablist arrow/Home/End keys to the next event workspace tab index. */
export function nextWorkspaceTabIndex(key: string, idx: number): number | undefined {
  if (key === 'ArrowRight') return (idx + 1) % 4;
  if (key === 'ArrowLeft') return (idx + 3) % 4;
  if (key === 'Home') return 0;
  if (key === 'End') return 3;
  return undefined;
}

/** Deletes an event line item and returns an error string on failure. */
export async function removeEventLineItem(
  store: AppStateStore,
  eventId: string,
  itemId: string,
): Promise<string | null> {
  try {
    await store.client.deleteEventItem(eventId, itemId);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : 'Failed to remove item';
  }
}

/** Downloads an event's `.wss-project.json` speaker projection file. */
export async function exportEventWssFile(
  store: AppStateStore,
  eventId: string,
  eventName: string,
): Promise<void> {
  const res = await store.client.exportWssProject(eventId);
  const blob = new Blob([res.json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${eventName.replace(/\s+/g, '-') || 'event'}.wss-project.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Imports speakers from a `.wss-project.json` file input into an event. */
export async function importEventWssFile(
  store: AppStateStore,
  eventId: string,
  e: Event,
): Promise<string | null> {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return null;
  await store.client.importWssProject(eventId, await file.text());
  return file.name;
}
