// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Events list view (`<sm-events-view>`) for gigs, loans, and repairs, grouped
 * into Upcoming/Active vs Past/Closed, surfacing overlapping-window warnings,
 * full instance-timezone date ranges, unified `<sm-event-edit-modal>` creation,
 * Duplicate Event, and offline-pin badges.
 */

import type { StageEvent } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import {
  eventStatusBadgeClass,
  formatDateRange,
  formatEventKind,
  formatEventStatus,
} from '../formatters.js';
import './sm-event-edit-modal.js';

const eventsCss = css`
  .event-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
    gap: 0.85rem;
  }
  .event-card {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    cursor: pointer;
  }
  .event-card:hover {
    border-color: var(--sm-accent);
  }
  .section-heading {
    margin: 1.25rem 0 0.65rem;
    font-size: 0.95rem;
    color: var(--sm-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .section-heading:first-of-type {
    margin-top: 0;
  }
`;

function isActiveStatus(status: StageEvent['status']): boolean {
  return status !== 'returned' && status !== 'cancelled';
}

/** Event list and creation view (`<sm-events-view>`). */
export class SmEventsView extends LitElement {
  public static override styles = [baseControlStyles, eventsCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    kindFilter: { state: true },
    showCreate: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;

  private kindFilter = '';
  private showCreate = false;

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private openEvent(eventId: string): void {
    this.dispatchEvent(
      new CustomEvent('sm-open-event', { detail: { eventId }, bubbles: true, composed: true }),
    );
  }

  private async handleDuplicate(e: Event, ev: StageEvent): Promise<void> {
    e.stopPropagation();
    try {
      const res = await this.store.client.duplicateEvent(ev.id);
      await this.store.refreshAll();
      this.openEvent(res.event.id);
    } catch (err) {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: err instanceof Error ? err.message : 'Failed to duplicate event',
            variant: 'error',
          },
          bubbles: true,
          composed: true,
        }),
      );
    }
  }

  private renderCard(
    ev: StageEvent,
    pinnedSet: ReadonlySet<string>,
    overlapsById: ReadonlyMap<string, readonly string[]>,
  ) {
    const overlaps = overlapsById.get(ev.id) ?? [];
    const tz = this.state.instanceTimezone;
    return html`
      <article class="card event-card" @click=${() => this.openEvent(ev.id)}>
        <div style="display:flex;justify-content:space-between;align-items:start;gap:0.5rem">
          <button
            type="button"
            class="link-btn"
            style="font-size:1rem"
            @click=${(e: Event) => {
              e.stopPropagation();
              this.openEvent(ev.id);
            }}
          >
            ${ev.name}
          </button>
          <span class="badge ${eventStatusBadgeClass(ev.status)}">
            ${formatEventStatus(ev.status)}
          </span>
        </div>
        <div style="font-size:0.85rem;color:var(--sm-text-muted)">
          ${ev.venue || 'No venue'} ${ev.client ? `· ${ev.client}` : ''}
        </div>
        <div class="tabular" style="font-size:0.82rem;color:var(--sm-text-muted)">
          ${formatDateRange(ev.startAt, ev.endAt, tz)}
        </div>
        ${
          overlaps.length > 0
            ? html`<div style="display:flex;gap:0.35rem;flex-wrap:wrap">
                <span class="badge badge-warning" title=${`Overlaps with: ${overlaps.join(', ')}`}>
                  Overlaps: ${overlaps[0]}${overlaps.length > 1 ? ` +${overlaps.length - 1}` : ''}
                </span>
              </div>`
            : ''
        }
        <div
          style="display:flex;justify-content:space-between;align-items:center;margin-top:0.25rem"
        >
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap">
            <span class="badge">${formatEventKind(ev.eventKind)}</span>
            ${
              pinnedSet.has(ev.id)
                ? html`<span class="badge badge-success">Pinned Offline</span>`
                : ''
            }
          </div>
          ${
            this.isAdmin
              ? html`<button
                  type="button"
                  class="btn btn-sm"
                  @click=${(e: Event) => void this.handleDuplicate(e, ev)}
                >
                  Duplicate
                </button>`
              : ''
          }
        </div>
      </article>
    `;
  }

  protected override render() {
    const s = this.state;
    const pinnedSet = new Set(s.pinnedEventIds);
    const filtered = this.kindFilter
      ? s.events.filter((e) => e.eventKind === this.kindFilter)
      : s.events;

    // Detect overlapping windows among active events
    const activeAll = s.events.filter((e) => isActiveStatus(e.status));
    const overlapsById = new Map<string, string[]>();
    for (const a of activeAll) {
      for (const b of activeAll) {
        if (a.id === b.id) continue;
        if (a.startAt < b.endAt && a.endAt > b.startAt) {
          const list = overlapsById.get(a.id) ?? [];
          list.push(b.name);
          overlapsById.set(a.id, list);
        }
      }
    }

    const upcoming = filtered
      .filter((e) => isActiveStatus(e.status))
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
    const past = filtered
      .filter((e) => !isActiveStatus(e.status))
      .sort((a, b) => b.startAt.localeCompare(a.startAt));

    return html`
      <div
        style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;margin-bottom:1rem;flex-wrap:wrap"
      >
        <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap">
          <h1 style="margin:0;font-size:1.35rem">Events &amp; Pack Lists</h1>
          <select
            class="select"
            style="width:auto"
            aria-label="Filter by event kind"
            .value=${this.kindFilter}
            @change=${(e: Event) => {
              this.kindFilter = (e.target as HTMLSelectElement).value;
            }}
          >
            <option value="">All kinds</option>
            <option value="gig">Gigs</option>
            <option value="loan">Loans</option>
            <option value="repair">Repairs</option>
          </select>
        </div>
        ${
          this.isAdmin
            ? html`<button
                type="button"
                class="btn btn-primary"
                @click=${() => (this.showCreate = true)}
              >
                + New Event
              </button>`
            : ''
        }
      </div>

      ${
        upcoming.length > 0
          ? html`
              <h2 class="section-heading">Upcoming &amp; Active (${upcoming.length})</h2>
              <div class="event-grid">
                ${upcoming.map((ev) => this.renderCard(ev, pinnedSet, overlapsById))}
              </div>
            `
          : ''
      }
      ${
        past.length > 0
          ? html`
              <h2 class="section-heading">Past &amp; Closed (${past.length})</h2>
              <div class="event-grid">
                ${past.map((ev) => this.renderCard(ev, pinnedSet, overlapsById))}
              </div>
            `
          : ''
      }
      ${
        filtered.length === 0
          ? html`<div class="card" style="color:var(--sm-text-muted)">
              No events match this filter yet.
            </div>`
          : ''
      }

      <sm-event-edit-modal
        .store=${this.store}
        .event=${null}
        ?open=${this.showCreate}
        @sm-close=${() => (this.showCreate = false)}
        @sm-event-created=${(e: CustomEvent<{ eventId: string }>) => {
          this.showCreate = false;
          this.openEvent(e.detail.eventId);
        }}
      ></sm-event-edit-modal>
    `;
  }
}

if (!customElements.get('sm-events-view')) {
  customElements.define('sm-events-view', SmEventsView);
}
