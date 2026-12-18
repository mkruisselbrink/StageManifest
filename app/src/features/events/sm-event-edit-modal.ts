// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unified modal dialog (`<sm-event-edit-modal>`) for both creating a new
 * `StageEvent` (`event = null`) and editing an existing event, keeping venue
 * address, client/contact info, and crew notes accessible in both workflows.
 */

import type { EventKind, StageEvent } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import { formatEventStatus } from '../../lib/format/status.js';
import {
  formatIsoForDatetimeInput,
  formatTimezoneShort,
  parseDatetimeInputInTimezone,
  todayDateInTimeZone,
} from '../../lib/format/datetime.js';
import '@stagemanifest/ui/define/sm-modal';

const modalCss = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.75rem;
  }
  .inline-error {
    color: var(--sm-danger);
    font-size: 0.82rem;
    margin-top: 0.45rem;
  }
  .locked-note {
    padding: 0.65rem 0.8rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    font-size: 0.85rem;
    color: var(--sm-text-muted);
    margin-bottom: 0.75rem;
  }
`;

/** Unified create/edit modal for `StageEvent` metadata, window, contact, and crew notes. */
export class SmEventEditModal extends LitElement {
  public static override styles = [baseControlStyles, modalCss];

  public static override properties = {
    store: { attribute: false },
    event: { attribute: false },
    open: { type: Boolean },
    saving: { state: true },
    draftName: { state: true },
    draftKind: { state: true },
    draftVenue: { state: true },
    draftAddress: { state: true },
    draftClient: { state: true },
    draftContactName: { state: true },
    draftContactPhone: { state: true },
    draftStart: { state: true },
    draftEnd: { state: true },
    draftNotes: { state: true },
    draftCrewNotes: { state: true },
    validationError: { state: true },
  };

  public store!: AppStateStore;
  public event: StageEvent | null = null;
  public open = false;

  private saving = false;
  private draftName = '';
  private draftKind: EventKind = 'gig';
  private draftVenue = '';
  private draftAddress = '';
  private draftClient = '';
  private draftContactName = '';
  private draftContactPhone = '';
  private draftStart = '';
  private draftEnd = '';
  private draftNotes = '';
  private draftCrewNotes = '';
  private validationError = '';

  private get activeTimeZone(): string {
    return this.store?.getSnapshot().instanceTimezone || 'UTC';
  }

  private get isClosedEvent(): boolean {
    return this.event?.status === 'returned' || this.event?.status === 'cancelled';
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    const justOpened = changed.has('open') && this.open && !changed.get('open');
    const switchedEventWhileClosed = changed.has('event') && !this.open;
    if (justOpened || (switchedEventWhileClosed && this.open)) {
      this.validationError = '';
      const tz = this.activeTimeZone;
      if (this.event) {
        const ev = this.event;
        this.draftName = ev.name;
        this.draftKind = ev.eventKind;
        this.draftVenue = ev.venue;
        this.draftAddress = ev.address;
        this.draftClient = ev.client;
        this.draftContactName = ev.contactName;
        this.draftContactPhone = ev.contactPhone;
        this.draftStart = formatIsoForDatetimeInput(ev.startAt, tz);
        this.draftEnd = formatIsoForDatetimeInput(ev.endAt, tz);
        this.draftNotes = ev.notes;
        this.draftCrewNotes = ev.crewNotes;
      } else {
        const today = todayDateInTimeZone(tz);
        this.draftName = '';
        this.draftKind = 'gig';
        this.draftVenue = '';
        this.draftAddress = '';
        this.draftClient = '';
        this.draftContactName = '';
        this.draftContactPhone = '';
        this.draftStart = `${today}T18:00`;
        this.draftEnd = `${today}T22:00`;
        this.draftNotes = '';
        this.draftCrewNotes = '';
      }
    }
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
  }

  private async handleSave(e: Event): Promise<void> {
    e.preventDefault();
    if (this.saving) return;
    if (!this.isClosedEvent && !this.draftName.trim()) return;
    this.validationError = '';

    const tz = this.activeTimeZone;
    let startIso = this.event?.startAt ?? new Date().toISOString();
    let endIso = this.event?.endAt ?? new Date().toISOString();
    if (!this.isClosedEvent) {
      if (this.draftStart) startIso = parseDatetimeInputInTimezone(this.draftStart, tz);
      if (this.draftEnd) endIso = parseDatetimeInputInTimezone(this.draftEnd, tz);
      if (Date.parse(endIso) <= Date.parse(startIso)) {
        this.validationError = 'End time must be after start time.';
        return;
      }
    }

    this.saving = true;
    try {
      if (this.event && this.isClosedEvent) {
        await this.store.events.updateEvent(this.event.id, {
          notes: this.draftNotes,
          crewNotes: this.draftCrewNotes,
        });
        this.close();
        this.dispatchEvent(new CustomEvent('sm-event-updated', { bubbles: true, composed: true }));
        this.dispatchEvent(
          new CustomEvent('sm-toast', {
            detail: { message: 'Event notes updated', variant: 'success' },
            bubbles: true,
            composed: true,
          }),
        );
      } else if (this.event) {
        await this.store.events.updateEvent(this.event.id, {
          name: this.draftName.trim(),
          eventKind: this.draftKind,
          venue: this.draftVenue.trim(),
          address: this.draftAddress.trim(),
          client: this.draftClient.trim(),
          contactName: this.draftContactName.trim(),
          contactPhone: this.draftContactPhone.trim(),
          startAt: startIso,
          endAt: endIso,
          notes: this.draftNotes,
          crewNotes: this.draftCrewNotes,
        });
        this.close();
        this.dispatchEvent(new CustomEvent('sm-event-updated', { bubbles: true, composed: true }));
        this.dispatchEvent(
          new CustomEvent('sm-toast', {
            detail: { message: 'Event updated', variant: 'success' },
            bubbles: true,
            composed: true,
          }),
        );
      } else {
        const res = await this.store.events.createEvent({
          name: this.draftName.trim(),
          eventKind: this.draftKind,
          venue: this.draftVenue.trim(),
          address: this.draftAddress.trim(),
          client: this.draftClient.trim(),
          contactName: this.draftContactName.trim(),
          contactPhone: this.draftContactPhone.trim(),
          startAt: startIso,
          endAt: endIso,
          notes: this.draftNotes,
          crewNotes: this.draftCrewNotes,
        });
        this.close();
        await this.store.refresh('events');
        this.dispatchEvent(
          new CustomEvent('sm-event-created', {
            detail: { eventId: res.event.id },
            bubbles: true,
            composed: true,
          }),
        );
        this.dispatchEvent(
          new CustomEvent('sm-toast', {
            detail: { message: `Created "${res.event.name}"`, variant: 'success' },
            bubbles: true,
            composed: true,
          }),
        );
      }
    } catch (err) {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: err instanceof Error ? err.message : 'Failed to save event',
            variant: 'error',
          },
          bubbles: true,
          composed: true,
        }),
      );
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    const isEdit = this.event !== null;
    const closed = this.isClosedEvent;
    const tz = this.activeTimeZone;
    const refDateFor = (localVal: string, fallbackIso?: string): Date => {
      if (localVal) {
        const parsed = new Date(parseDatetimeInputInTimezone(localVal, tz));
        if (!Number.isNaN(parsed.getTime())) return parsed;
      }
      return fallbackIso ? new Date(fallbackIso) : new Date();
    };
    const startTzShort = formatTimezoneShort(tz, refDateFor(this.draftStart, this.event?.startAt));
    const endTzShort = formatTimezoneShort(tz, refDateFor(this.draftEnd, this.event?.endAt));
    const heading = !isEdit ? 'New Event' : closed ? 'Edit Event Notes' : 'Edit Event';

    return html`
      <sm-modal heading=${heading} ?open=${this.open} @sm-close=${this.close}>
        <form id="edit-event-form" @submit=${this.handleSave}>
          ${
            closed && this.event
              ? html`<div class="locked-note">
                  This event is <strong>${formatEventStatus(this.event.status)}</strong>. Schedule,
                  venue, and gear list are locked; you can still update post-show notes.
                </div>`
              : html`
                  <div class="form-grid">
                    <div class="field">
                      <label for="ev-name">Event Name</label>
                      <input
                        id="ev-name"
                        class="input"
                        required
                        .value=${this.draftName}
                        @input=${(e: Event) =>
                          (this.draftName = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                    <div class="field">
                      <label for="ev-kind">Kind</label>
                      <select
                        id="ev-kind"
                        class="select"
                        .value=${this.draftKind}
                        @change=${(e: Event) =>
                          (this.draftKind = (e.target as HTMLSelectElement).value as EventKind)}
                      >
                        <option value="gig" ?selected=${this.draftKind === 'gig'}>Gig</option>
                        <option value="loan" ?selected=${this.draftKind === 'loan'}>Loan</option>
                        <option value="repair" ?selected=${this.draftKind === 'repair'}>
                          Repair
                        </option>
                      </select>
                    </div>
                    <div class="field">
                      <label for="ev-start">Start (${startTzShort})</label>
                      <input
                        id="ev-start"
                        class="input"
                        type="datetime-local"
                        required
                        .value=${this.draftStart}
                        @input=${(e: Event) => {
                          this.draftStart = (e.target as HTMLInputElement).value;
                          this.validationError = '';
                        }}
                      />
                    </div>
                    <div class="field">
                      <label for="ev-end">End (${endTzShort})</label>
                      <input
                        id="ev-end"
                        class="input"
                        type="datetime-local"
                        required
                        .value=${this.draftEnd}
                        @input=${(e: Event) => {
                          this.draftEnd = (e.target as HTMLInputElement).value;
                          this.validationError = '';
                        }}
                      />
                    </div>
                    <div class="field">
                      <label for="ev-venue">Venue</label>
                      <input
                        id="ev-venue"
                        class="input"
                        .value=${this.draftVenue}
                        @input=${(e: Event) =>
                          (this.draftVenue = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                    <div class="field">
                      <label for="ev-addr">Address</label>
                      <input
                        id="ev-addr"
                        class="input"
                        .value=${this.draftAddress}
                        @input=${(e: Event) =>
                          (this.draftAddress = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                    <div class="field">
                      <label for="ev-client">Client</label>
                      <input
                        id="ev-client"
                        class="input"
                        .value=${this.draftClient}
                        @input=${(e: Event) =>
                          (this.draftClient = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                    <div class="field">
                      <label for="ev-cname">Contact Name</label>
                      <input
                        id="ev-cname"
                        class="input"
                        .value=${this.draftContactName}
                        @input=${(e: Event) =>
                          (this.draftContactName = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                    <div class="field">
                      <label for="ev-cphone">Contact Phone</label>
                      <input
                        id="ev-cphone"
                        class="input"
                        .value=${this.draftContactPhone}
                        @input=${(e: Event) =>
                          (this.draftContactPhone = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                  </div>
                  ${
                    this.validationError
                      ? html`<div class="inline-error" role="alert">${this.validationError}</div>`
                      : ''
                  }
                `
          }
          <div class="field" style="margin-top:0.75rem">
            <label for="ev-cnotes">Crew Notes (shown on Pack Sheet)</label>
            <textarea
              id="ev-cnotes"
              class="textarea"
              rows="2"
              .value=${this.draftCrewNotes}
              @input=${(e: Event) =>
                (this.draftCrewNotes = (e.target as HTMLTextAreaElement).value)}
            ></textarea>
          </div>
          <div class="field" style="margin-top:0.6rem">
            <label for="ev-notes">Internal Notes</label>
            <textarea
              id="ev-notes"
              class="textarea"
              rows="2"
              .value=${this.draftNotes}
              @input=${(e: Event) => (this.draftNotes = (e.target as HTMLTextAreaElement).value)}
            ></textarea>
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${this.close}>Cancel</button>
          <button
            type="submit"
            form="edit-event-form"
            class="btn btn-primary"
            ?disabled=${this.saving}
          >
            ${this.saving ? 'Saving…' : closed ? 'Save Notes' : isEdit ? 'Save Event' : 'Create Event'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-event-edit-modal')) {
  customElements.define('sm-event-edit-modal', SmEventEditModal);
}
