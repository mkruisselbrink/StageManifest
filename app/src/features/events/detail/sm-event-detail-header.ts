// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Autonomous compact Event Detail header, status/details/overflow popovers,
 * and workspace tablist component (`<sm-event-detail-header>`).
 */

import type { StageEvent } from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import '@stagemanifest/ui/define/sm-tabs';
import { html, LitElement } from 'lit';
import {
  closePopoverById,
  syncAnchoredPopoverToggle,
  toggleAnchoredPopover,
} from 'stagebus/ui/popover';
import { sbusPopoverCss, sbusTokensCss } from 'stagebus/ui/styles';
import { emitSmEvent } from '../../../lib/events.js';
import { formatDateRange } from '../../../lib/format/datetime.js';
import {
  eventStatusBadgeClass,
  formatEventKind,
  formatEventStatus,
} from '../../../lib/format/status.js';
import { getBackTarget } from '../../../routing/router.js';
import { eventDetailHeaderStyles } from './sm-event-detail-header.css.js';
import { renderLifecycleStepper } from './sm-event-overview-card.js';
import { lifecycleStepperStyles } from './sm-event-overview-card.css.js';

/** Workspace tab identifier within `<sm-event-detail-view>`. */
export type EventHeaderTab = 'plan' | 'stage-plot' | 'speakersim' | 'pack';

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

/**
 * Compact responsive Event Detail header, lifecycle/details popovers,
 * overflow actions, and workspace tabs (`<sm-event-detail-header>`).
 *
 * @fires sm-back
 * @fires sm-edit
 * @fires sm-toggle-pin
 * @fires sm-refresh-pin
 * @fires sm-print
 * @fires sm-open-advancing
 * @fires sm-open-share
 * @fires sm-tab-change
 */
export class SmEventDetailHeader extends LitElement {
  public static override styles = [
    baseControlStyles,
    sbusTokensCss,
    sbusPopoverCss,
    lifecycleStepperStyles,
    eventDetailHeaderStyles,
  ];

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

  private handlePopoverTriggerClick(ev: Event, popoverId: string): void {
    const trigger = ev.currentTarget as HTMLElement;
    const popover = this.renderRoot.querySelector<HTMLElement>(`#${popoverId}`);
    if (popover && 'showPopover' in popover && typeof popover.showPopover === 'function') {
      return;
    }
    toggleAnchoredPopover(trigger, popover);
  }

  private handlePopoverToggle(ev: Event): void {
    syncAnchoredPopoverToggle(ev, this.renderRoot);
  }

  private closePopover(popoverId: string): void {
    closePopoverById(this.renderRoot, popoverId);
  }

  protected override render() {
    const { event, flags } = this;
    if (!event) return html``;

    const isEmbeddedTab = this.tab === 'stage-plot' || this.tab === 'speakersim';
    const venueLine = [event.venue, event.address].filter(Boolean).join(' · ');
    const contactLine = event.contactName
      ? `${event.contactName}${event.contactPhone ? ` (${event.contactPhone})` : ''}`
      : event.contactPhone;
    const hasDetails = Boolean(venueLine || event.client || contactLine || event.crewNotes);

    const back = getBackTarget('/events', 'Events');

    return html`
      <div class="header-row">
        <div class="header-left">
          <button
            type="button"
            class="btn btn-sm btn-quiet detail-back-btn"
            aria-label=${back.label === 'Events' ? 'All Events' : `Back to ${back.label}`}
            @click=${() => emitSmEvent(this, 'sm-back')}
          >
            ← ${back.label}
          </button>
          <h1 class="detail-title">${event.name}</h1>
          <span class="badge">${formatEventKind(event.eventKind)}</span>
          <span class="tabular sm-muted detail-date-range">
            ${formatDateRange(event.startAt, event.endAt, this.instanceTimezone)}
          </span>

          <div class="header-popover-anchor">
            <button
              type="button"
              class="badge status-pill-btn ${eventStatusBadgeClass(event.status)}"
              data-popover-trigger="ev-status-popover"
              popovertarget="ev-status-popover"
              aria-expanded="false"
              aria-label=${`Event status: ${formatEventStatus(event.status)}. Show lifecycle`}
              @click=${(e: Event) => this.handlePopoverTriggerClick(e, 'ev-status-popover')}
            >
              ${formatEventStatus(event.status)} <span aria-hidden="true">▾</span>
            </button>
            <div
              id="ev-status-popover"
              popover="auto"
              class="sbus-popover ev-header-popover"
              @toggle=${(e: Event) => this.handlePopoverToggle(e)}
            >
              <div class="sbus-popover-title">Event Lifecycle</div>
              ${renderLifecycleStepper(event.status)}
              ${
                this.tab !== 'pack'
                  ? html`
                      <div class="ev-popover-footer">
                        <button
                          type="button"
                          class="btn btn-sm btn-quiet"
                          @click=${() => {
                            this.closePopover('ev-status-popover');
                            emitSmEvent(this, 'sm-tab-change', { tab: 'pack' });
                          }}
                        >
                          Open Pack &amp; Return →
                        </button>
                      </div>
                    `
                  : ''
              }
            </div>
          </div>

          <div class="header-popover-anchor">
            <button
              type="button"
              class="btn btn-sm btn-quiet detail-info-btn"
              data-popover-trigger="ev-details-popover"
              popovertarget="ev-details-popover"
              aria-expanded="false"
              @click=${(e: Event) => this.handlePopoverTriggerClick(e, 'ev-details-popover')}
            >
              <span aria-hidden="true">ℹ</span> Details
            </button>
            <div
              id="ev-details-popover"
              popover="auto"
              class="sbus-popover ev-header-popover"
              @toggle=${(e: Event) => this.handlePopoverToggle(e)}
            >
              <div class="sbus-popover-title">Venue &amp; Crew Notes</div>
              ${
                hasDetails
                  ? html`
                      <div class="ev-details-list">
                        ${venueLine ? html`<div class="ev-details-line">${venueLine}</div>` : ''}
                        ${
                          event.client
                            ? html`<div class="ev-details-line">
                                <strong>Client:</strong> ${event.client}
                              </div>`
                            : ''
                        }
                        ${
                          contactLine
                            ? html`<div class="ev-details-line">
                                <strong>Contact:</strong> ${contactLine}
                              </div>`
                            : ''
                        }
                        ${
                          event.crewNotes
                            ? html`<div class="ev-details-line ev-details-notes">
                                <strong>Crew notes:</strong> ${event.crewNotes}
                              </div>`
                            : ''
                        }
                      </div>
                    `
                  : html`<div class="sm-muted-sm">No venue, contact, or crew notes recorded.</div>`
              }
              ${
                flags.isAdmin
                  ? html`
                      <div class="ev-popover-footer">
                        <button
                          type="button"
                          class="btn btn-sm btn-quiet"
                          @click=${() => {
                            this.closePopover('ev-details-popover');
                            emitSmEvent(this, 'sm-edit');
                          }}
                        >
                          ${flags.isClosed ? 'Edit Notes…' : 'Edit Event…'}
                        </button>
                      </div>
                    `
                  : ''
              }
            </div>
          </div>
        </div>

        <div class="header-right">
          ${
            !isEmbeddedTab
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
              : html`
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => emitSmEvent(this, 'sm-open-advancing')}
                  >
                    Advancing Packet
                  </button>
                `
          }
          ${
            flags.isAdmin && !flags.isCompactMobile
              ? html`
                  <button
                    type="button"
                    class="btn btn-sm header-share-btn"
                    aria-label="Share Link"
                    @click=${() => emitSmEvent(this, 'sm-open-share')}
                  >
                    Share
                  </button>
                `
              : ''
          }
          <div class="header-popover-anchor">
            <button
              type="button"
              class="btn btn-sm btn-quiet ev-more-btn"
              data-popover-trigger="ev-more-popover"
              popovertarget="ev-more-popover"
              aria-expanded="false"
              aria-label="More event actions"
              title="More event actions"
              @click=${(e: Event) => this.handlePopoverTriggerClick(e, 'ev-more-popover')}
            >
              ⋯
            </button>
            <div
              id="ev-more-popover"
              popover="auto"
              class="sbus-popover ev-more-popover"
              @toggle=${(e: Event) => this.handlePopoverToggle(e)}
            >
              <div class="sbus-popover-title">Event Actions</div>
              <div class="ev-more-list">
                ${
                  !isEmbeddedTab
                    ? html`
                        <button
                          type="button"
                          class="btn btn-sm btn-quiet"
                          @click=${() => {
                            this.closePopover('ev-more-popover');
                            emitSmEvent(this, 'sm-open-advancing');
                          }}
                        >
                          Advancing Packet
                        </button>
                      `
                    : html`
                        <button
                          type="button"
                          class="btn btn-sm btn-quiet"
                          ?disabled=${flags.printDisabled}
                          @click=${() => {
                            this.closePopover('ev-more-popover');
                            emitSmEvent(this, 'sm-print');
                          }}
                        >
                          Print Pack Sheet
                        </button>
                      `
                }
                ${
                  flags.isCompactMobile && flags.isAdmin
                    ? html`
                        <button
                          type="button"
                          class="btn btn-sm btn-quiet"
                          @click=${() => {
                            this.closePopover('ev-more-popover');
                            emitSmEvent(this, 'sm-open-share');
                          }}
                        >
                          Share Link
                        </button>
                      `
                    : ''
                }
                ${
                  flags.isAdmin
                    ? html`
                        <button
                          type="button"
                          class="btn btn-sm btn-quiet"
                          @click=${() => {
                            this.closePopover('ev-more-popover');
                            emitSmEvent(this, 'sm-edit');
                          }}
                        >
                          ${flags.isClosed ? 'Edit Notes' : 'Edit Event'}
                        </button>
                      `
                    : ''
                }
                ${
                  !flags.offlineMode
                    ? html`
                        <button
                          type="button"
                          class="btn btn-sm btn-quiet"
                          @click=${() => {
                            this.closePopover('ev-more-popover');
                            emitSmEvent(this, 'sm-toggle-pin');
                          }}
                        >
                          ${flags.isPinned ? '✓ Pinned Offline' : 'Pin Offline'}
                        </button>
                        ${
                          flags.isPinned
                            ? html`
                                <button
                                  type="button"
                                  class="btn btn-sm btn-quiet"
                                  @click=${() => {
                                    this.closePopover('ev-more-popover');
                                    emitSmEvent(this, 'sm-refresh-pin');
                                  }}
                                >
                                  Refresh Offline
                                </button>
                              `
                            : ''
                        }
                      `
                    : ''
                }
              </div>
            </div>
          </div>
        </div>
      </div>

      <sm-tabs
        label="Event workspace tabs"
        variant="underline"
        active-tab=${this.tab}
        .tabs=${[
          { id: 'plan', label: 'Plan & Readiness' },
          { id: 'stage-plot', label: 'Stage Plot & Patch' },
          { id: 'speakersim', label: 'Acoustic Sim' },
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
