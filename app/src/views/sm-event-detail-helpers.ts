// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for the `<sm-event-detail-view>` event summary header,
 * action buttons (Edit, WSS, Offline Pin/Refresh, Print), and accessible tablist.
 */

import type { EventPatchSheetPayload, ItemModel, StageEvent } from '@stagemanifest/core';
import type {
  AppStateSnapshot,
  EventDetailResponse,
  EventStagePlotsResponse,
} from '@stagemanifest/state';
import { html, type TemplateResult } from 'lit';
import {
  eventStatusBadgeClass,
  formatDateRange,
  formatEventKind,
  formatEventStatus,
} from '../formatters.js';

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
  readonly printDisabled?: boolean;
  readonly onBack: () => void;
  readonly onEdit: () => void;
  readonly onImportWss: (e: Event) => void;
  readonly onExportWss: () => void;
  readonly onTogglePin: () => void;
  readonly onRefreshPin: () => void;
  readonly onPrint: () => void;
  readonly onOpenAdvancing: () => void;
  readonly onSelectTab: (tab: 'plan' | 'patch' | 'stage-plot' | 'pack') => void;
  readonly onTabKeydown: (e: KeyboardEvent, idx: number) => void;
}

/** Renders the event header metadata, actions, and WAI-ARIA workspace tablist. */
export function renderEventDetailHeader(p: EventDetailHeaderProps): TemplateResult {
  const { event } = p;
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
          <span class="badge ${eventStatusBadgeClass(event.status)}"
            >${formatEventStatus(event.status)}</span
          >
          <span class="badge">${formatEventKind(event.eventKind)}</span>
          <span class="tabular" style="color:var(--sm-text-muted)">
            ${formatDateRange(event.startAt, event.endAt, p.instanceTimezone)}
          </span>
        </div>
        <div style="font-size:0.86rem;color:var(--sm-text-muted);margin-top:0.2rem">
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

      <div style="display:flex;gap:0.45rem;flex-wrap:wrap">
        ${
          p.isAdmin
            ? html`
                <button type="button" class="btn btn-primary btn-sm" @click=${p.onEdit}>
                  ${p.isClosed ? 'Edit Notes' : 'Edit Event'}
                </button>
                ${
                  event.eventKind === 'gig'
                    ? html`
                        ${
                          p.canEditPlan
                            ? html`<label class="btn btn-sm file-trigger">
                                Import WSS
                                <input
                                  type="file"
                                  accept=".json"
                                  class="sr-only"
                                  @change=${p.onImportWss}
                                />
                              </label>`
                            : ''
                        }
                        <button type="button" class="btn btn-sm" @click=${p.onExportWss}>
                          Export WSS
                        </button>
                      `
                    : ''
                }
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
        <button type="button" class="btn btn-sm" @click=${p.onOpenAdvancing}>
          Advancing Packet
        </button>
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
            class="btn btn-sm ${p.tab === key ? 'btn-primary' : ''}"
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
  readonly advIncludePlot: boolean;
  readonly advIncludePower: boolean;
  readonly advIncludePatch: boolean;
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
      .selectedActId=${p.selectedActId}
    ></sm-event-patch-sheet>
    <sm-event-advancing-packet
      ?active=${p.printTarget === 'stage-plot' || p.printTarget === 'advancing'}
      .state=${p.state}
      .event=${p.event}
      .models=${p.models}
      .stagePlotsData=${p.stagePlotsData}
      .patchSheet=${p.patchSheet}
      .selectedActId=${p.selectedActId}
      ?includeStagePlot=${p.printTarget === 'stage-plot' ? true : p.advIncludePlot}
      ?includePowerSchedule=${p.printTarget === 'stage-plot' ? true : p.advIncludePower}
      ?includePatchSheet=${p.printTarget === 'stage-plot' ? false : p.advIncludePatch}
    ></sm-event-advancing-packet>
  `;
}
