// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Compact Event Overview & Lifecycle summary card (`<sm-event-overview-card>`)
 * rendered at the top of the `Plan & Readiness` tab, plus the shared
 * `renderLifecycleStepper` helper reused by `<sm-event-detail-header>`.
 */

import type { StageEvent } from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement, type TemplateResult } from 'lit';
import { formatDateRange } from '../../../lib/format/datetime.js';
import { eventOverviewCardStyles, lifecycleStepperStyles } from './sm-event-overview-card.css.js';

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

/** Renders the 5-step event lifecycle progress pills (`Planned → Packing → Packed → On Site → Returned`). */
export function renderLifecycleStepper(status: StageEvent['status']): TemplateResult {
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

/** Compact summary card showing lifecycle progress, venue, contact, and crew notes on the Plan tab. */
export class SmEventOverviewCard extends LitElement {
  public static override styles = [
    baseControlStyles,
    lifecycleStepperStyles,
    eventOverviewCardStyles,
  ];

  public static override properties = {
    event: { attribute: false },
    instanceTimezone: { type: String },
  };

  public event!: StageEvent;
  public instanceTimezone = 'UTC';

  protected override render() {
    const { event } = this;
    if (!event) return html``;

    const venueParts = [event.venue, event.address].filter(Boolean).join(' · ');
    const contactText = event.contactName
      ? `${event.contactName}${event.contactPhone ? ` (${event.contactPhone})` : ''}`
      : event.contactPhone;
    const hasMetadata = Boolean(venueParts || event.client || contactText);

    return html`
      <section class="card overview-card" aria-label="Event Overview and Lifecycle">
        <div class="overview-head">
          <h2 class="overview-title">Event Overview &amp; Lifecycle</h2>
          ${renderLifecycleStepper(event.status)}
        </div>

        <div class="overview-meta">
          <span class="tabular">
            ${formatDateRange(event.startAt, event.endAt, this.instanceTimezone)}
          </span>
          ${venueParts ? html`<span>${venueParts}</span>` : ''}
          ${event.client ? html`<span><strong>Client:</strong> ${event.client}</span>` : ''}
          ${contactText ? html`<span><strong>Contact:</strong> ${contactText}</span>` : ''}
          ${
            !hasMetadata && !event.crewNotes
              ? html`<span class="sm-muted">No venue, contact, or crew notes recorded.</span>`
              : ''
          }
        </div>

        ${
          event.crewNotes
            ? html`<div class="overview-notes">
                <strong>Crew notes:</strong> ${event.crewNotes}
              </div>`
            : ''
        }
      </section>
    `;
  }
}

if (!customElements.get('sm-event-overview-card')) {
  customElements.define('sm-event-overview-card', SmEventOverviewCard);
}
