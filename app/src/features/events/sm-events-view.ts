// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Events list view (`<sm-events-view>`) for gigs, loans, and repairs, grouped
 * into Upcoming/Active vs Past/Closed, surfacing overlapping-window warnings,
 * full instance-timezone date ranges, unified `<sm-event-edit-modal>` creation,
 * Duplicate Event, and offline-pin badges.
 */

import type { StageEvent } from '@stagemanifest/core';
import { cacheManualUrls, requestPersistentStorage } from '@stagemanifest/pwa/client';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import {
  eventStatusBadgeClass,
  formatEventKind,
  formatEventStatus,
} from '../../lib/format/status.js';
import { formatDateRange } from '../../lib/format/datetime.js';
import { emitToast } from '../../lib/toast.js';
import { UrlQuerySyncController } from '../../routing/url-query-sync.js';
import './sm-event-edit-modal.js';
import { eventsViewStyles } from './sm-events-view.css.js';

function isActiveStatus(status: StageEvent['status']): boolean {
  return status !== 'returned' && status !== 'cancelled';
}

/** Event list and creation view (`<sm-events-view>`). */
export class SmEventsView extends LitElement {
  public static override styles = [baseControlStyles, eventsViewStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    initialKind: { type: String },
    initialQuery: { type: String },
    kindFilter: { state: true },
    searchQuery: { state: true },
    pinningAll: { state: true },
    showCreate: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public initialKind = '';
  public initialQuery = '';

  private kindFilter = '';
  private searchQuery = '';
  private pinningAll = false;
  private showCreate = false;
  private readonly urlSync = new UrlQuerySyncController(this, '/events', () => ({
    kind: this.kindFilter,
    q: this.searchQuery.trim(),
  }));

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('initialKind')) this.kindFilter = this.initialKind;
    if (changed.has('initialQuery')) this.searchQuery = this.initialQuery;
  }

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
      const res = await this.store.events.duplicateEvent(ev.id);
      this.openEvent(res.event.id);
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to duplicate event', 'error');
    }
  }

  private async handleTogglePin(e: Event, ev: StageEvent, isPinned: boolean): Promise<void> {
    e.stopPropagation();
    try {
      if (isPinned) {
        await this.store.unpinEventOffline(ev.id);
      } else {
        await requestPersistentStorage();
        await this.store.pinEventOffline(ev.id, async (urls) => {
          await cacheManualUrls(urls);
        });
      }
    } catch {
      // Best-effort offline pin toggle
    }
  }

  private async handlePinAllUpcoming(upcoming: readonly StageEvent[]): Promise<void> {
    if (this.pinningAll || upcoming.length === 0) return;
    this.pinningAll = true;
    try {
      await requestPersistentStorage();
      let count = 0;
      for (const ev of upcoming) {
        if (this.state.pinnedEventIds.includes(ev.id)) continue;
        await this.store.pinEventOffline(ev.id, async (urls) => {
          await cacheManualUrls(urls);
        });
        count += 1;
      }
      emitToast(
        this,
        count > 0
          ? `Pinned ${count} upcoming event${count === 1 ? '' : 's'} offline`
          : 'All upcoming events are already pinned offline',
        'success',
      );
    } finally {
      this.pinningAll = false;
    }
  }

  private renderCard(
    ev: StageEvent,
    pinnedSet: ReadonlySet<string>,
    overlapsById: ReadonlyMap<string, readonly string[]>,
  ) {
    const overlaps = overlapsById.get(ev.id) ?? [];
    const tz = this.state.instanceTimezone;
    const isPinned = pinnedSet.has(ev.id);
    const unavailableOffline = this.state.offlineMode && !isPinned;
    return html`
      <article
        class="card event-card ${unavailableOffline ? 'offline-unavailable' : ''}"
        @click=${() => this.openEvent(ev.id)}
      >
        <div class="events-card-head">
          <button
            type="button"
            class="link-btn events-card-title"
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
        <div class="sm-muted-sm">
          ${ev.venue || 'No venue'} ${ev.client ? `· ${ev.client}` : ''}
        </div>
        <div class="tabular sm-muted-sm">${formatDateRange(ev.startAt, ev.endAt, tz)}</div>
        ${
          overlaps.length > 0
            ? html`<div class="sm-row-sm sm-row-wrap">
                <span class="badge badge-warning" title=${`Overlaps with: ${overlaps.join(', ')}`}>
                  Overlaps: ${overlaps[0]}${overlaps.length > 1 ? ` +${overlaps.length - 1}` : ''}
                </span>
              </div>`
            : ''
        }
        <div class="events-card-footer">
          <div class="events-badges-row">
            <span class="badge">${formatEventKind(ev.eventKind)}</span>
            ${
              isPinned
                ? html`<span class="badge badge-success">Pinned Offline</span>`
                : unavailableOffline
                  ? html`<span class="badge">Not cached offline</span>`
                  : ''
            }
          </div>
          <div class="sm-row-sm">
            ${
              !this.state.offlineMode
                ? html`<button
                    type="button"
                    class="btn btn-sm"
                    title=${isPinned ? 'Unpin from offline storage' : 'Pin for offline venue access'}
                    @click=${(e: Event) => void this.handleTogglePin(e, ev, isPinned)}
                  >
                    ${isPinned ? 'Unpin' : 'Pin'}
                  </button>`
                : ''
            }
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
        </div>
      </article>
    `;
  }

  protected override render() {
    const s = this.state;
    const pinnedSet = new Set(s.pinnedEventIds);
    const q = this.searchQuery.trim().toLowerCase();
    const filtered = s.events.filter((e) => {
      if (this.kindFilter && e.eventKind !== this.kindFilter) return false;
      if (q) {
        const hay = `${e.name} ${e.venue ?? ''} ${e.client ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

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
      <div class="events-toolbar">
        <div class="events-toolbar-group">
          <h1 class="events-page-title">Events &amp; Pack Lists</h1>
          <input
            type="search"
            class="input events-search"
            aria-label="Search events"
            placeholder="Search event, venue, client…"
            .value=${this.searchQuery}
            @input=${(e: Event) => {
              this.searchQuery = (e.target as HTMLInputElement).value;
              this.urlSync.syncDebounced();
            }}
          />
          <select
            class="select sm-w-auto"
            aria-label="Filter by event kind"
            .value=${this.kindFilter}
            @change=${(e: Event) => {
              this.kindFilter = (e.target as HTMLSelectElement).value;
              this.urlSync.syncNow();
            }}
          >
            <option value="">All kinds</option>
            <option value="gig">Gigs</option>
            <option value="loan">Loans</option>
            <option value="repair">Repairs</option>
          </select>
        </div>
        <div class="sm-row-wrap">
          ${
            !s.offlineMode && upcoming.length > 0
              ? html`<button
                  type="button"
                  class="btn btn-sm"
                  ?disabled=${this.pinningAll}
                  @click=${() => void this.handlePinAllUpcoming(upcoming)}
                >
                  ${this.pinningAll ? 'Pinning…' : 'Pin All Upcoming'}
                </button>`
              : ''
          }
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
          ? html`<div class="card sm-muted">No events match this filter yet.</div>`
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
