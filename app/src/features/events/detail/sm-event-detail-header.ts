// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Autonomous Event Detail summary header, lifecycle stepper, action bar, and
 * workspace tablist component (`<sm-event-detail-header>`).
 */

import type { StageEvent } from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import '@stagemanifest/ui/define/sm-tabs';
import { html, LitElement, type TemplateResult } from 'lit';
import { emitSmEvent } from '../../../lib/events.js';
import { formatDateRange } from '../../../lib/format/datetime.js';
import { formatEventKind } from '../../../lib/format/status.js';
import { eventDetailStyles } from './sm-event-detail-view.css.js';

/** Workspace tab identifier within `<sm-event-detail-view>`. */
export type EventHeaderTab = 'plan' | 'stage-plot' | 'pack';

/** Capability & UI flags controlling actions shown in `<sm-event-detail-header>`. */
export interface EventDetailHeaderFlags {
  readonly isAdmin: boolean;
  readonly isClosed: boolean;
  readonly canEditPlan: boolean;
  readonly offlineMode: boolean;
  readonly isPinned: boolean;
  readonly isCompactMobile: boolean;
  readonly printDisabled: boolean;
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

/**
 * Event Detail summary header, lifecycle stepper, action bar, and tabs (`<sm-event-detail-header>`).
 *
 * @fires sm-back
 * @fires sm-edit
 * @fires sm-import-wss
 * @fires sm-export-wss
 * @fires sm-toggle-pin
 * @fires sm-refresh-pin
 * @fires sm-print
 * @fires sm-open-advancing
 * @fires sm-open-share
 * @fires sm-tab-change
 */
export class SmEventDetailHeader extends LitElement {
  public static override styles = [baseControlStyles, eventDetailStyles];

  public static override properties = {
    event: { attribute: false },
    instanceTimezone: { type: String },
    tab: { type: String },
    flags: { attribute: false },
  };

  public event!: StageEvent;
  public instanceTimezone = 'UTC';
  public tab: EventHeaderTab = 'plan';
  public flags: EventDetailHeaderFlags = {
    isAdmin: false,
    isClosed: false,
    canEditPlan: false,
    offlineMode: false,
    isPinned: false,
    isCompactMobile: false,
    printDisabled: false,
  };

  protected override render() {
    const { event, flags } = this;
    if (!event) return html``;

    const hasSecondaryActions = flags.isAdmin || !flags.offlineMode;

    const wssActions =
      flags.isAdmin && event.eventKind === 'gig'
        ? html`
            ${
              flags.canEditPlan
                ? html`<label
                    class="btn btn-sm file-trigger"
                    title="Import WebSpeakerSim project (.wss-project.json)"
                  >
                    Import .wss-project.json
                    <input
                      type="file"
                      accept=".json"
                      class="sr-only"
                      @change=${(e: Event) => emitSmEvent(this, 'sm-import-wss', { event: e })}
                    />
                  </label>`
                : ''
            }
            <button
              type="button"
              class="btn btn-sm"
              title="Export WebSpeakerSim project (.wss-project.json)"
              @click=${() => emitSmEvent(this, 'sm-export-wss')}
            >
              Export .wss-project.json
            </button>
          `
        : '';

    const secondaryActions = html`
      ${
        flags.isAdmin
          ? html`
              <button
                type="button"
                class="btn btn-sm ${flags.isCompactMobile ? '' : 'btn-quiet'}"
                @click=${() => emitSmEvent(this, 'sm-edit')}
              >
                ${flags.isClosed ? 'Edit Notes' : 'Edit Event'}
              </button>
            `
          : ''
      }
      ${
        flags.isCompactMobile
          ? wssActions
          : wssActions
            ? html`
                <details class="desktop-tools">
                  <summary
                    class="btn btn-sm btn-quiet"
                    title="Import or export WebSpeakerSim project (.wss-project.json)"
                  >
                    SpeakerSim (.wss) ▾
                  </summary>
                  <div
                    class="desktop-tools-menu"
                    @click=${(e: Event) => {
                      const details = (e.currentTarget as HTMLElement).closest('details');
                      if (details) details.open = false;
                    }}
                  >
                    ${wssActions}
                  </div>
                </details>
              `
            : ''
      }
      ${
        !flags.offlineMode
          ? html`<button
                type="button"
                class="btn btn-sm ${flags.isCompactMobile ? '' : 'btn-quiet'}"
                @click=${() => emitSmEvent(this, 'sm-toggle-pin')}
              >
                ${flags.isPinned ? '✓ Pinned Offline' : 'Pin Offline'}
              </button>
              ${
                flags.isPinned
                  ? html`<button
                      type="button"
                      class="btn btn-sm ${flags.isCompactMobile ? '' : 'btn-quiet'}"
                      @click=${() => emitSmEvent(this, 'sm-refresh-pin')}
                    >
                      Refresh Offline
                    </button>`
                  : ''
              }`
          : ''
      }
    `;

    const venueSummaryText = [
      event.venue,
      event.address,
      event.client ? `Client: ${event.client}` : '',
      event.contactName
        ? `Contact: ${event.contactName}${event.contactPhone ? ` (${event.contactPhone})` : ''}`
        : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return html`
      <div class="header-row">
        <div>
          <button
            type="button"
            class="btn btn-sm detail-back-btn"
            @click=${() => emitSmEvent(this, 'sm-back')}
          >
            ← All Events
          </button>
          <h1 class="detail-title">${event.name}</h1>
          <div class="detail-sub-row">
            <span class="badge">${formatEventKind(event.eventKind)}</span>
            <span class="tabular sm-muted">
              ${formatDateRange(event.startAt, event.endAt, this.instanceTimezone)}
            </span>
          </div>
          ${renderLifecycleStepper(event.status)}
          ${
            flags.isCompactMobile
              ? venueSummaryText || event.crewNotes
                ? html`
                    <details class="detail-mobile-meta">
                      <summary>${event.venue || 'Venue & crew notes'}</summary>
                      ${
                        venueSummaryText
                          ? html`<div class="detail-venue-line">${venueSummaryText}</div>`
                          : ''
                      }
                      ${
                        event.crewNotes
                          ? html`<div class="detail-crew-notes">
                              <strong>Crew notes:</strong> ${event.crewNotes}
                            </div>`
                          : ''
                      }
                    </details>
                  `
                : ''
              : html`
                  ${
                    venueSummaryText
                      ? html`<div class="detail-venue-line">${venueSummaryText}</div>`
                      : ''
                  }
                  ${
                    event.crewNotes
                      ? html`<div class="detail-crew-notes">
                          <strong>Crew notes:</strong> ${event.crewNotes}
                        </div>`
                      : ''
                  }
                `
          }
        </div>

        <div class="header-actions">
          <div class="header-actions-primary">
            ${
              this.tab !== 'stage-plot'
                ? html`
                    <button
                      type="button"
                      class="btn btn-sm"
                      ?disabled=${flags.printDisabled}
                      @click=${() => emitSmEvent(this, 'sm-print')}
                    >
                      Print Pack Sheet
                    </button>
                  `
                : ''
            }
            ${
              this.tab === 'stage-plot' || !flags.isCompactMobile || !hasSecondaryActions
                ? html`
                    <button
                      type="button"
                      class="btn btn-sm"
                      @click=${() => emitSmEvent(this, 'sm-open-advancing')}
                    >
                      Advancing Packet
                    </button>
                  `
                : ''
            }
            ${
              flags.isAdmin
                ? html`<button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => emitSmEvent(this, 'sm-open-share')}
                  >
                    Share Link
                  </button>`
                : ''
            }
          </div>
          ${
            flags.isCompactMobile && hasSecondaryActions
              ? html`<details class="mobile-more">
                  <summary class="btn btn-sm">Tools ▾</summary>
                  <div
                    class="mobile-more-menu"
                    @click=${(e: Event) => {
                      const details = (e.currentTarget as HTMLElement).closest('details');
                      if (details) details.open = false;
                    }}
                  >
                    ${
                      this.tab !== 'stage-plot'
                        ? html`
                            <button
                              type="button"
                              class="btn btn-sm"
                              @click=${() => emitSmEvent(this, 'sm-open-advancing')}
                            >
                              Advancing Packet
                            </button>
                          `
                        : ''
                    }
                    ${secondaryActions}
                  </div>
                </details>`
              : !flags.isCompactMobile && hasSecondaryActions
                ? html`<div class="header-actions-secondary">${secondaryActions}</div>`
                : ''
          }
        </div>
      </div>

      <sm-tabs
        label="Event workspace tabs"
        variant="underline"
        active-tab=${this.tab}
        .tabs=${[
          { id: 'plan', label: 'Plan & Readiness' },
          { id: 'stage-plot', label: 'Stage Plot & Patch' },
          { id: 'pack', label: 'Pack & Return' },
        ]}
        @sm-tab-change=${(e: CustomEvent<{ tab: EventHeaderTab }>) => {
          e.stopPropagation();
          emitSmEvent(this, 'sm-tab-change', e.detail);
        }}
      ></sm-tabs>
    `;
  }
}

if (!customElements.get('sm-event-detail-header')) {
  customElements.define('sm-event-detail-header', SmEventDetailHeader);
}
