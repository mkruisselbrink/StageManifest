// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable Admin "Share Read-Only Link" modal (`<sm-share-link-modal>`) opened
 * from `/events/:id`, `/catalog`, and `/assets` with pre-filled scope, redaction
 * checkboxes (off by default), expiry presets, and one-click Create & Copy URL.
 */

import type {
  EventAct,
  ShareLinkRecord,
  ShareLinkScope,
  ShareLinkTargetKind,
} from '@stagemanifest/core';
import { ApiError, type AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { shareLinkModalStyles } from './sm-share-link-modal.css.js';
import '@stagemanifest/ui/define/sm-modal';

/** Admin modal to create and copy a revocable read-only share link. */
export class SmShareLinkModal extends LitElement {
  public static override styles = [baseControlStyles, shareLinkModalStyles];

  public static override properties = {
    open: { type: Boolean },
    store: { attribute: false },
    targetKind: { type: String },
    defaultLabel: { type: String },
    eventId: { type: String },
    eventEndAt: { type: String },
    acts: { attribute: false },
    initialScope: { attribute: false },
    label: { state: true },
    selectedActId: { state: true },
    detailLevel: { state: true },
    expiryPreset: { state: true },
    includeCosts: { state: true },
    includeSerials: { state: true },
    includeNotes: { state: true },
    includeStagePlot: { state: true },
    includePowerSchedule: { state: true },
    includePatchList: { state: true },
    includePackList: { state: true },
    busy: { state: true },
    createdLink: { state: true },
  };

  public open = false;
  public store!: AppStateStore;
  public targetKind: ShareLinkTargetKind = 'filtered_catalog';
  public defaultLabel = '';
  public eventId = '';
  public eventEndAt = '';
  public acts: readonly EventAct[] = [];
  public initialScope: ShareLinkScope = {};

  private label = '';
  private labelDirty = false;
  private selectedActId = '';
  private detailLevel: 'models' | 'units' = 'models';
  private expiryPreset: '7d' | '30d' | 'event_end' | 'none' = '30d';
  private includeCosts = false;
  private includeSerials = false;
  private includeNotes = false;
  private includeStagePlot = true;
  private includePowerSchedule = true;
  private includePatchList = true;
  private includePackList = false;
  private busy = false;
  private createdLink: ShareLinkRecord | null = null;

  private hasFutureEventEnd(): boolean {
    if (!this.eventEndAt) return false;
    const ms = new Date(this.eventEndAt).getTime();
    return Number.isFinite(ms) && ms + 86400_000 > Date.now();
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('open') && this.open) {
      this.label = this.defaultLabel || 'Shared View';
      this.labelDirty = false;
      this.selectedActId = '';
      this.detailLevel = this.targetKind === 'filtered_assets' ? 'units' : 'models';
      this.expiryPreset = this.hasFutureEventEnd() ? 'event_end' : '30d';
      this.includeCosts = false;
      this.includeSerials = false;
      this.includeNotes = false;
      this.includeStagePlot = true;
      this.includePowerSchedule = true;
      this.includePatchList = true;
      this.includePackList = false;
      this.busy = false;
      this.createdLink = null;
    }
  }

  private computeExpiresAt(): string | null {
    const now = Date.now();
    if (this.expiryPreset === '7d') return new Date(now + 7 * 86400_000).toISOString();
    if (this.expiryPreset === '30d') return new Date(now + 30 * 86400_000).toISOString();
    if (this.expiryPreset === 'event_end' && this.eventEndAt) {
      return new Date(new Date(this.eventEndAt).getTime() + 86400_000).toISOString();
    }
    return null;
  }

  private shareUrl(token: string): string {
    return `${window.location.origin}/share/${encodeURIComponent(token)}`;
  }

  private async copyUrl(url: string): Promise<void> {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: { message: 'Copied share link to clipboard.', variant: 'success' },
          bubbles: true,
          composed: true,
        }),
      );
    } catch {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: { message: 'Share link ready to copy.', variant: 'info' },
          bubbles: true,
          composed: true,
        }),
      );
    }
  }

  private scopeSummary(): string[] {
    const s = this.initialScope ?? {};
    const snap = this.store?.getSnapshot();
    const out: string[] = [];
    if (s.categoryId) {
      const c = snap?.categories.find((x) => x.id === s.categoryId);
      out.push(`Category: ${c?.name ?? s.categoryId}`);
    }
    if (s.manufacturerId) {
      const m = snap?.manufacturers.find((x) => x.id === s.manufacturerId);
      out.push(`Manufacturer: ${m?.name ?? s.manufacturerId}`);
    }
    if (s.locationId) {
      const l = snap?.locations.find((x) => x.id === s.locationId);
      out.push(`Location: ${l?.name ?? s.locationId}`);
    }
    if (s.status) out.push(`Status: ${s.status}`);
    if (s.trackingMode) out.push(`Tracking: ${s.trackingMode}`);
    if (s.q) out.push(`Search: "${s.q}"`);
    return out;
  }

  private async handleCreate(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.label.trim()) return;
    this.busy = true;
    try {
      const scope: ShareLinkScope =
        this.targetKind === 'event_advancing'
          ? {
              includeStagePlot: this.includeStagePlot,
              includePowerSchedule: this.includePowerSchedule,
              includePatchList: this.includePatchList,
              includePackList: this.includePackList,
              includeNotes: this.includeNotes,
            }
          : {
              ...this.initialScope,
              detailLevel: this.detailLevel,
              includeCosts: this.includeCosts,
              includeSerials: this.includeSerials,
              includeNotes: this.includeNotes,
            };
      const res = await this.store.client.shares.createShareLink({
        label: this.label.trim(),
        targetKind: this.targetKind,
        eventId: this.targetKind === 'event_advancing' ? this.eventId : null,
        actId:
          this.targetKind === 'event_advancing' && this.selectedActId ? this.selectedActId : null,
        scope,
        expiresAt: this.computeExpiresAt(),
      });
      this.createdLink = res.shareLink;
      await this.copyUrl(this.shareUrl(res.shareLink.token));
    } catch (err) {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: err instanceof ApiError ? err.message : String(err),
            variant: 'error',
          },
          bubbles: true,
          composed: true,
        }),
      );
    } finally {
      this.busy = false;
    }
  }

  protected override render() {
    if (!this.open) return html``;
    const isEvent = this.targetKind === 'event_advancing';
    const selectableActs = this.acts.filter((a) => a.actKind !== 'festival_base');
    const url = this.createdLink ? this.shareUrl(this.createdLink.token) : '';

    return html`
      <sm-modal
        ?open=${this.open}
        heading="Share Read-Only Link"
        @sm-close=${() => {
          if (!this.busy) {
            this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }));
          }
        }}
      >
        ${
          this.createdLink
            ? html`
                <div class="stack">
                  <div class="url-box">
                    <strong style="font-size:0.9rem">Live Read-Only Link Created</strong>
                    <input class="input mono" readonly .value=${url} />
                    <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
                      <button
                        type="button"
                        class="btn btn-primary btn-sm"
                        @click=${() => void this.copyUrl(url)}
                      >
                        Copy URL
                      </button>
                      <a
                        class="btn btn-sm"
                        href=${url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style="text-decoration:none"
                      >
                        Open Shared View ↗
                      </a>
                    </div>
                  </div>
                  <div style="font-size:0.82rem;color:var(--sm-text-muted)">
                    Manage usage logs or revoke this link at any time in
                    <strong>Settings → Share Links</strong>.
                  </div>
                </div>
              `
            : html`
                <form
                  id="share-link-form"
                  class="stack"
                  @submit=${(e: Event) => this.handleCreate(e)}
                >
                  <div class="field">
                    <label for="sl-label">Link Label</label>
                    <input
                      id="sl-label"
                      class="input"
                      required
                      .value=${this.label}
                      @input=${(e: Event) => {
                        this.label = (e.target as HTMLInputElement).value;
                        this.labelDirty = true;
                      }}
                    />
                  </div>

                  ${
                    !isEvent && this.scopeSummary().length > 0
                      ? html`
                          <div class="field">
                            <label>Active Filters Captured in Link</label>
                            <div class="scope-chips">
                              ${this.scopeSummary().map(
                                (chip) => html`<span class="badge">${chip}</span>`,
                              )}
                            </div>
                          </div>
                        `
                      : ''
                  }
                  ${
                    isEvent && selectableActs.length > 0
                      ? html`
                          <div class="field">
                            <label for="sl-act">Scope (Full Event or Single Act)</label>
                            <select
                              id="sl-act"
                              class="select"
                              .value=${this.selectedActId}
                              @change=${(e: Event) => {
                                this.selectedActId = (e.target as HTMLSelectElement).value;
                                if (!this.labelDirty) {
                                  const act = selectableActs.find(
                                    (a) => a.id === this.selectedActId,
                                  );
                                  const base = (this.defaultLabel || 'Shared View').replace(
                                    /\s*—\s*Advancing$/,
                                    '',
                                  );
                                  this.label = act
                                    ? `${base} — ${act.name}`
                                    : this.defaultLabel || 'Shared View';
                                }
                              }}
                            >
                              <option value="">Full Event (All Acts)</option>
                              ${selectableActs.map(
                                (a) => html`<option value=${a.id}>Single Act — ${a.name}</option>`,
                              )}
                            </select>
                          </div>
                        `
                      : ''
                  }
                  ${
                    !isEvent
                      ? html`
                          <div class="field">
                            <label for="sl-detail">View Format</label>
                            <select
                              id="sl-detail"
                              class="select"
                              .value=${this.detailLevel}
                              @change=${(e: Event) =>
                                (this.detailLevel = (e.target as HTMLSelectElement).value as
                                  'models' | 'units')}
                            >
                              <option value="models">Model Summary (quantities & specs)</option>
                              <option value="units">
                                Unit List (individual asset tags & locations)
                              </option>
                            </select>
                          </div>
                        `
                      : html`
                          <div class="field">
                            <label>Included Sections</label>
                            <div class="check-grid">
                              <label class="check-row">
                                <input
                                  type="checkbox"
                                  .checked=${this.includeStagePlot}
                                  @change=${(e: Event) =>
                                    (this.includeStagePlot = (
                                      e.target as HTMLInputElement
                                    ).checked)}
                                />
                                Stage Plot & SVG
                              </label>
                              <label class="check-row">
                                <input
                                  type="checkbox"
                                  .checked=${this.includePowerSchedule}
                                  @change=${(e: Event) =>
                                    (this.includePowerSchedule = (
                                      e.target as HTMLInputElement
                                    ).checked)}
                                />
                                AC Power Schedule
                              </label>
                              <label class="check-row">
                                <input
                                  type="checkbox"
                                  .checked=${this.includePatchList}
                                  @change=${(e: Event) =>
                                    (this.includePatchList = (
                                      e.target as HTMLInputElement
                                    ).checked)}
                                />
                                Patch List
                              </label>
                              <label class="check-row">
                                <input
                                  type="checkbox"
                                  .checked=${this.includePackList}
                                  @change=${(e: Event) =>
                                    (this.includePackList = (e.target as HTMLInputElement).checked)}
                                />
                                Event Pack List
                              </label>
                            </div>
                          </div>
                        `
                  }

                  <div class="field">
                    <label for="sl-expiry">Expiration</label>
                    <select
                      id="sl-expiry"
                      class="select"
                      .value=${this.expiryPreset}
                      @change=${(e: Event) =>
                        (this.expiryPreset = (e.target as HTMLSelectElement).value as
                          '7d' | '30d' | 'event_end' | 'none')}
                    >
                      ${
                        this.hasFutureEventEnd()
                          ? html`<option value="event_end">After event ends (+24h)</option>`
                          : ''
                      }
                      <option value="7d">7 days</option>
                      <option value="30d">30 days</option>
                      <option value="none">No expiry (manual revoke)</option>
                    </select>
                  </div>

                  <div class="field">
                    <label>
                      ${
                        isEvent
                          ? 'Internal Notes (redacted by default)'
                          : 'Sensitive Fields (redacted by default)'
                      }
                    </label>
                    <div class="check-grid">
                      ${
                        !isEvent
                          ? html`
                              <label class="check-row">
                                <input
                                  type="checkbox"
                                  .checked=${this.includeCosts}
                                  @change=${(e: Event) =>
                                    (this.includeCosts = (e.target as HTMLInputElement).checked)}
                                />
                                Include Costs
                              </label>
                              <label class="check-row">
                                <input
                                  type="checkbox"
                                  .checked=${this.includeSerials}
                                  @change=${(e: Event) =>
                                    (this.includeSerials = (e.target as HTMLInputElement).checked)}
                                />
                                Include Serial Numbers
                              </label>
                            `
                          : ''
                      }
                      <label class="check-row">
                        <input
                          type="checkbox"
                          .checked=${this.includeNotes}
                          @change=${(e: Event) =>
                            (this.includeNotes = (e.target as HTMLInputElement).checked)}
                        />
                        Include Internal Notes
                      </label>
                    </div>
                  </div>
                </form>
              `
        }

        <div slot="footer" style="display:flex;justify-content:flex-end;gap:0.5rem">
          <button
            type="button"
            class="btn"
            ?disabled=${this.busy}
            @click=${() =>
              this.dispatchEvent(new CustomEvent('sm-close', { bubbles: true, composed: true }))}
          >
            ${this.createdLink ? 'Done' : 'Cancel'}
          </button>
          ${
            !this.createdLink
              ? html`<button
                  type="submit"
                  form="share-link-form"
                  class="btn btn-primary"
                  ?disabled=${
                    this.busy ||
                    !this.label.trim() ||
                    (isEvent &&
                      !this.includeStagePlot &&
                      !this.includePowerSchedule &&
                      !this.includePatchList &&
                      !this.includePackList)
                  }
                >
                  ${this.busy ? 'Creating…' : 'Create & Copy Link'}
                </button>`
              : ''
          }
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-share-link-modal')) {
  customElements.define('sm-share-link-modal', SmShareLinkModal);
}

/** Renders `<sm-share-link-modal>` configured for an event advancing link. */
export function renderEventShareModal(p: {
  readonly open: boolean;
  readonly store: AppStateStore;
  readonly event: { readonly id: string; readonly name: string; readonly endAt: string };
  readonly acts: readonly EventAct[];
  readonly onClose: () => void;
}) {
  return html`
    <sm-share-link-modal
      ?open=${p.open}
      .store=${p.store}
      targetKind="event_advancing"
      defaultLabel="${p.event.name} — Advancing"
      eventId=${p.event.id}
      eventEndAt=${p.event.endAt}
      .acts=${p.acts}
      @sm-close=${p.onClose}
    ></sm-share-link-modal>
  `;
}
