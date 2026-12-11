// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Modal dialog for editing an existing `StageEvent` (`<sm-event-edit-modal>`). */

import type { EventKind, StageEvent } from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';

const modalCss = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.75rem;
  }
`;

function toLocalDatetimeInput(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Editable modal for updating event details, dates, contact, and crew notes. */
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

  protected override willUpdate(changed: Map<string, unknown>): void {
    if ((changed.has('open') || changed.has('event')) && this.open && this.event) {
      const ev = this.event;
      this.draftName = ev.name;
      this.draftKind = ev.eventKind;
      this.draftVenue = ev.venue;
      this.draftAddress = ev.address;
      this.draftClient = ev.client;
      this.draftContactName = ev.contactName;
      this.draftContactPhone = ev.contactPhone;
      this.draftStart = toLocalDatetimeInput(ev.startAt);
      this.draftEnd = toLocalDatetimeInput(ev.endAt);
      this.draftNotes = ev.notes;
      this.draftCrewNotes = ev.crewNotes;
    }
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
  }

  private async handleSave(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.event || !this.draftName.trim()) return;
    this.saving = true;
    try {
      await this.store.client.updateEvent(this.event.id, {
        name: this.draftName.trim(),
        eventKind: this.draftKind,
        venue: this.draftVenue.trim(),
        address: this.draftAddress.trim(),
        client: this.draftClient.trim(),
        contactName: this.draftContactName.trim(),
        contactPhone: this.draftContactPhone.trim(),
        startAt: this.draftStart ? new Date(this.draftStart).toISOString() : this.event.startAt,
        endAt: this.draftEnd ? new Date(this.draftEnd).toISOString() : this.event.endAt,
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
    } catch (err) {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: err instanceof Error ? err.message : 'Failed to update event',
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
    return html`
      <sm-modal heading="Edit Event" ?open=${this.open} @sm-close=${this.close}>
        <form id="edit-event-form" @submit=${this.handleSave}>
          <div class="form-grid">
            <div class="field">
              <label for="ev-name">Event Name</label>
              <input
                id="ev-name"
                class="input"
                required
                .value=${this.draftName}
                @input=${(e: Event) => (this.draftName = (e.target as HTMLInputElement).value)}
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
                <option value="repair" ?selected=${this.draftKind === 'repair'}>Repair</option>
              </select>
            </div>
            <div class="field">
              <label for="ev-start">Start</label>
              <input
                id="ev-start"
                class="input"
                type="datetime-local"
                required
                .value=${this.draftStart}
                @input=${(e: Event) => (this.draftStart = (e.target as HTMLInputElement).value)}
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
                @input=${(e: Event) => (this.draftEnd = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="ev-venue">Venue</label>
              <input
                id="ev-venue"
                class="input"
                .value=${this.draftVenue}
                @input=${(e: Event) => (this.draftVenue = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="ev-addr">Address</label>
              <input
                id="ev-addr"
                class="input"
                .value=${this.draftAddress}
                @input=${(e: Event) => (this.draftAddress = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="ev-client">Client</label>
              <input
                id="ev-client"
                class="input"
                .value=${this.draftClient}
                @input=${(e: Event) => (this.draftClient = (e.target as HTMLInputElement).value)}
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
          <div class="field" style="margin-top:0.75rem">
            <label for="ev-crew">Crew Notes (shown on Pack Sheet)</label>
            <textarea
              id="ev-crew"
              class="textarea"
              rows="2"
              .value=${this.draftCrewNotes}
              @input=${(e: Event) => (this.draftCrewNotes = (e.target as HTMLTextAreaElement).value)}
            ></textarea>
          </div>
          <div class="field" style="margin-top:0.65rem">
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
            ${this.saving ? 'Saving…' : 'Save Event'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-event-edit-modal')) {
  customElements.define('sm-event-edit-modal', SmEventEditModal);
}
