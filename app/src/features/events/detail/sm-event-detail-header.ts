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
import { formatDateRange } from '../../../lib/format/datetime.js';
import { formatEventKind } from '../../../lib/format/status.js';
import { eventDetailStyles } from './sm-event-detail-view.css.js';

/** Workspace tab identifier within `<sm-event-detail-view>`. */
export type EventHeaderTab = 'plan' | 'patch' | 'stage-plot' | 'pack';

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

/** Event Detail summary header, lifecycle stepper, action bar, and tabs (`<sm-event-detail-header>`). */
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

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected override render() {
    const { event, flags } = this;
    if (!event) return html``;

    const secondaryActions = html`
      ${
        flags.isAdmin && event.eventKind === 'gig'
          ? html`
              ${
                flags.canEditPlan
                  ? html`<label class="btn btn-sm file-trigger">
                      Import WSS
                      <input
                        type="file"
                        accept=".json"
                        class="sr-only"
                        @change=${(e: Event) => this.emit('sm-import-wss', { event: e })}
                      />
                    </label>`
                  : ''
              }
              <button type="button" class="btn btn-sm" @click=${() => this.emit('sm-export-wss')}>
                Export WSS
              </button>
            `
          : ''
      }
      ${
        !flags.offlineMode
          ? html`<button
                type="button"
                class="btn btn-sm"
                @click=${() => this.emit('sm-toggle-pin')}
              >
                ${flags.isPinned ? '✓ Pinned Offline' : 'Pin Offline'}
              </button>
              ${
                flags.isPinned
                  ? html`<button
                      type="button"
                      class="btn btn-sm"
                      @click=${() => this.emit('sm-refresh-pin')}
                    >
                      Refresh Offline
                    </button>`
                  : ''
              }`
          : ''
      }
      <button type="button" class="btn btn-sm" @click=${() => this.emit('sm-open-advancing')}>
        Advancing Packet
      </button>
      ${
        flags.isAdmin
          ? html`<button
              type="button"
              class="btn btn-sm"
              @click=${() => this.emit('sm-open-share')}
            >
              Share Link
            </button>`
          : ''
      }
    `;

    return html`
      <div class="header-row">
        <div>
          <button
            type="button"
            class="btn btn-sm"
            style="margin-bottom:0.4rem"
            @click=${() => this.emit('sm-back')}
          >
            ← All Events
          </button>
          <h1 style="margin:0;font-size:1.35rem">${event.name}</h1>
          <div
            style="display:flex;gap:0.5rem;align-items:center;margin-top:0.3rem;flex-wrap:wrap;font-size:0.88rem"
          >
            <span class="badge">${formatEventKind(event.eventKind)}</span>
            <span class="tabular" style="color:var(--sm-text-muted)">
              ${formatDateRange(event.startAt, event.endAt, this.instanceTimezone)}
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
            flags.isAdmin
              ? html`
                  <button type="button" class="btn btn-sm" @click=${() => this.emit('sm-edit')}>
                    ${flags.isClosed ? 'Edit Notes' : 'Edit Event'}
                  </button>
                `
              : ''
          }
          <button
            type="button"
            class="btn btn-sm"
            ?disabled=${flags.printDisabled}
            @click=${() => this.emit('sm-print')}
          >
            ${
              this.tab === 'patch'
                ? 'Print Patch Sheet'
                : this.tab === 'stage-plot'
                  ? 'Print Stage Plot'
                  : 'Print Pack Sheet'
            }
          </button>
          ${
            flags.isCompactMobile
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

      <sm-tabs
        label="Event workspace tabs"
        variant="underline"
        active-tab=${this.tab}
        .tabs=${[
          { id: 'plan', label: 'Plan & Readiness', tabId: 'ev-tab-plan', controls: 'ev-tabpanel' },
          { id: 'patch', label: 'Patch List', tabId: 'ev-tab-patch', controls: 'ev-tabpanel' },
          {
            id: 'stage-plot',
            label: 'Stage Plot',
            tabId: 'ev-tab-stage-plot',
            controls: 'ev-tabpanel',
          },
          { id: 'pack', label: 'Pack & Return', tabId: 'ev-tab-pack', controls: 'ev-tabpanel' },
        ]}
        @sm-tab-change=${(e: CustomEvent<{ tab: EventHeaderTab }>) => {
          e.stopPropagation();
          this.emit('sm-tab-change', e.detail);
        }}
      ></sm-tabs>
    `;
  }
}

if (!customElements.get('sm-event-detail-header')) {
  customElements.define('sm-event-detail-header', SmEventDetailHeader);
}
