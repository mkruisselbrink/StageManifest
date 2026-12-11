// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Events list view (`<sm-events-view>`) for gigs, loans, and repairs, with
 * Create Event and Duplicate Event modals and offline-pin badges.
 */

import { todayIsoDate, type EventKind, type StageEvent } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { formatEventStatus } from '../formatters.js';

const eventsCss = css`
  .event-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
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
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 0.75rem;
  }
`;

function statusBadgeClass(status: StageEvent['status']): string {
  if (status === 'packed' || status === 'returned') return 'badge-success';
  if (status === 'packing' || status === 'on_site') return 'badge-warning';
  if (status === 'cancelled') return 'badge-danger';
  return '';
}

/** Event list and creation view (`<sm-events-view>`). */
export class SmEventsView extends LitElement {
  public static override styles = [baseControlStyles, eventsCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    kindFilter: { state: true },
    showCreate: { state: true },
    draftName: { state: true },
    draftKind: { state: true },
    draftVenue: { state: true },
    draftClient: { state: true },
    draftStart: { state: true },
    draftEnd: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;

  private kindFilter = '';
  private showCreate = false;
  private draftName = '';
  private draftKind: EventKind = 'gig';
  private draftVenue = '';
  private draftClient = '';
  private draftStart = `${todayIsoDate()}T18:00`;
  private draftEnd = `${todayIsoDate()}T22:00`;

  private get isAdmin(): boolean {
    return this.state.user?.role === 'admin' && !this.state.offlineMode;
  }

  private async handleCreate(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.draftName.trim()) return;
    const res = await this.store.client.createEvent({
      name: this.draftName.trim(),
      eventKind: this.draftKind,
      venue: this.draftVenue.trim(),
      client: this.draftClient.trim(),
      startAt: new Date(this.draftStart).toISOString(),
      endAt: new Date(this.draftEnd).toISOString(),
    });
    this.showCreate = false;
    this.draftName = '';
    await this.store.refreshAll();
    this.dispatchEvent(
      new CustomEvent('sm-open-event', {
        detail: { eventId: res.event.id },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private async handleDuplicate(e: Event, ev: StageEvent): Promise<void> {
    e.stopPropagation();
    const res = await this.store.client.duplicateEvent(ev.id);
    await this.store.refreshAll();
    this.dispatchEvent(
      new CustomEvent('sm-open-event', {
        detail: { eventId: res.event.id },
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected override render() {
    const s = this.state;
    const pinnedSet = new Set(s.pinnedEventIds);
    const filtered = this.kindFilter
      ? s.events.filter((e) => e.eventKind === this.kindFilter)
      : s.events;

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

      <div class="event-grid">
        ${filtered.map(
          (ev) => html`
            <article
              class="card event-card"
              @click=${() =>
                this.dispatchEvent(
                  new CustomEvent('sm-open-event', {
                    detail: { eventId: ev.id },
                    bubbles: true,
                    composed: true,
                  }),
                )}
            >
              <div style="display:flex;justify-content:space-between;align-items:start;gap:0.5rem">
                <strong>${ev.name}</strong>
                <span class="badge ${statusBadgeClass(ev.status)}">
                  ${formatEventStatus(ev.status)}
                </span>
              </div>
              <div style="font-size:0.85rem;color:var(--sm-text-muted)">
                ${ev.venue || 'No venue'} ${ev.client ? `· ${ev.client}` : ''}
              </div>
              <div class="tabular" style="font-size:0.82rem;color:var(--sm-text-muted)">
                ${new Date(ev.startAt).toLocaleString()}
              </div>
              <div
                style="display:flex;justify-content:space-between;align-items:center;margin-top:0.25rem"
              >
                <div style="display:flex;gap:0.4rem">
                  <span class="badge">
                    ${ev.eventKind.charAt(0).toUpperCase() + ev.eventKind.slice(1)}
                  </span>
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
          `,
        )}
        ${
          filtered.length === 0
            ? html`<div class="card" style="color:var(--sm-text-muted)">No events scheduled.</div>`
            : ''
        }
      </div>

      <sm-modal
        heading="New Event"
        ?open=${this.showCreate}
        @sm-close=${() => (this.showCreate = false)}
      >
        <form id="new-event-form" class="form-grid" @submit=${this.handleCreate}>
          <div class="field">
            <label for="ev-name">Event Name</label>
            <input
              id="ev-name"
              class="input"
              required
              .value=${this.draftName}
              @input=${(e: Event) => {
                this.draftName = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div class="field">
            <label for="ev-kind">Kind</label>
            <select
              id="ev-kind"
              class="select"
              .value=${this.draftKind}
              @change=${(e: Event) => {
                this.draftKind = (e.target as HTMLSelectElement).value as EventKind;
              }}
            >
              <option value="gig">Gig</option>
              <option value="loan">Loan</option>
              <option value="repair">Repair</option>
            </select>
          </div>
          <div class="field">
            <label for="ev-venue">Venue</label>
            <input
              id="ev-venue"
              class="input"
              .value=${this.draftVenue}
              @input=${(e: Event) => {
                this.draftVenue = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div class="field">
            <label for="ev-client">Client</label>
            <input
              id="ev-client"
              class="input"
              .value=${this.draftClient}
              @input=${(e: Event) => {
                this.draftClient = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div class="field">
            <label for="ev-start">Start</label>
            <input
              id="ev-start"
              class="input"
              type="datetime-local"
              required
              .value=${this.draftStart}
              @input=${(e: Event) => {
                this.draftStart = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div class="field">
            <label for="ev-end">End</label>
            <input
              id="ev-end"
              class="input"
              type="datetime-local"
              required
              .value=${this.draftEnd}
              @input=${(e: Event) => {
                this.draftEnd = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${() => (this.showCreate = false)}>
            Cancel
          </button>
          <button type="submit" form="new-event-form" class="btn btn-primary">Create Event</button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-events-view')) {
  customElements.define('sm-events-view', SmEventsView);
}
