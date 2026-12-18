// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helpers for the `<sm-event-detail-view>` summary header,
 * lifecycle stepper, action bar, workspace tablist, and load-error fallback.
 */

import type { StageEvent } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { formatDateRange, formatEventKind } from '../../../lib/formatters.js';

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
