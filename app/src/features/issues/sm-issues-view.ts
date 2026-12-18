// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Maintenance & repair issues tracker view (`<sm-issues-view>`) with Open/Resolved/All
 * filters, clickable unit/model labels, and affected upcoming events.
 */

import type { IssueSeverity, UnitIssue } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import { formatShortDate } from '../../lib/formatters.js';
import { navigateTo } from '../../routing/router.js';
import '../../shared/sm-issue-resolve-modal.js';
import { emitToast } from '../../lib/toast.js';
import '@stagemanifest/ui/define/sm-unit-picker';
import '@stagemanifest/ui/define/sm-modal';

interface AffectedEventRef {
  readonly id: string;
  readonly name: string;
  readonly startAt: string;
  readonly status: string;
}

const issuesCss = css`
  .filter-bar {
    display: flex;
    gap: 0.45rem;
    margin-bottom: 0.85rem;
    flex-wrap: wrap;
    align-items: center;
  }
  .filter-bar .select,
  .filter-bar .input {
    min-height: 30px;
    padding-top: 0.2rem;
    padding-bottom: 0.2rem;
  }
  @media (max-width: 640px) {
    .issues-table thead {
      display: none;
    }
    .issues-table tr {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.65rem;
      border-bottom: 1px solid var(--sm-border);
    }
    .issues-table td {
      border: none;
      padding: 0.1rem 0;
    }
  }
`;

/** Unit maintenance issue list and reporting dialog (`<sm-issues-view>`). */
export class SmIssuesView extends LitElement {
  public static override styles = [baseControlStyles, issuesCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    statusFilter: { state: true },
    severityFilter: { state: true },
    searchQuery: { state: true },
    affectedEventsByUnitId: { state: true },
    showCreate: { state: true },
    resolvingIssue: { state: true },
    draftUnitId: { state: true },
    draftTitle: { state: true },
    draftSeverity: { state: true },
    draftDescription: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  private statusFilter: 'open' | 'resolved' | 'all' = 'open';
  private severityFilter: '' | IssueSeverity = '';
  private searchQuery = '';
  private affectedEventsByUnitId: Readonly<Record<string, readonly AffectedEventRef[]>> = {};
  private showCreate = false;
  private resolvingIssue: UnitIssue | null = null;
  private draftUnitId = '';
  private draftTitle = '';
  private draftSeverity: IssueSeverity = 'warning';
  private draftDescription = '';
  private wasOffline = false;

  public override connectedCallback(): void {
    super.connectedCallback();
    this.wasOffline = Boolean(this.state?.offlineMode);
    void this.loadAffectedEvents();
  }

  protected override updated(): void {
    const nowOffline = Boolean(this.state?.offlineMode);
    if (this.wasOffline && !nowOffline) {
      this.wasOffline = false;
      void this.loadAffectedEvents();
    } else {
      this.wasOffline = nowOffline;
    }
  }

  private async loadAffectedEvents(): Promise<void> {
    if (this.state?.offlineMode) return;
    try {
      const res = await this.store.client.units.listIssues();
      this.affectedEventsByUnitId = res.affectedEventsByUnitId ?? {};
    } catch {
      this.affectedEventsByUnitId = {};
    }
  }

  private async handleCreate(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.draftUnitId || !this.draftTitle.trim()) return;
    try {
      await this.store.client.units.createIssue({
        unitId: this.draftUnitId,
        title: this.draftTitle.trim(),
        severity: this.draftSeverity,
        description: this.draftDescription.trim(),
        markNeedsRepair: this.draftSeverity === 'blocking',
      });
      this.showCreate = false;
      this.draftTitle = '';
      this.draftDescription = '';
      await this.store.refresh('issues', 'units');
      await this.loadAffectedEvents();
      emitToast(this, 'Issue reported', 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Failed to report issue', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const modelNamesById = new Map(s.allModels.map((m) => [m.id, m.name]));

    const openCount = s.issues.filter((i) => i.status === 'open').length;
    const resolvedCount = s.issues.filter((i) => i.status === 'resolved').length;
    const q = this.searchQuery.trim().toLowerCase();
    const filtered = s.issues.filter((i) => {
      if (this.statusFilter !== 'all' && i.status !== this.statusFilter) return false;
      if (this.severityFilter && i.severity !== this.severityFilter) return false;
      if (q) {
        const u = unitById.get(i.unitId);
        const mName = u ? (modelNamesById.get(u.modelId) ?? '') : '';
        const hay =
          `${i.title} ${i.description} ${u?.assetTag ?? ''} ${u?.name ?? ''} ${mName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return html`
      <div
        style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;flex-wrap:wrap;gap:0.5rem"
      >
        <h1 style="margin:0;font-size:1.35rem">Maintenance &amp; Issues</h1>
        ${
          !s.offlineMode
            ? html`<button
                type="button"
                class="btn btn-primary"
                @click=${() => {
                  this.draftUnitId = '';
                  this.draftTitle = '';
                  this.draftSeverity = 'warning';
                  this.draftDescription = '';
                  this.showCreate = true;
                }}
              >
                + Report Issue
              </button>`
            : ''
        }
      </div>

      <div class="filter-bar">
        <button
          type="button"
          class="btn btn-sm ${this.statusFilter === 'open' ? 'btn-primary' : ''}"
          @click=${() => (this.statusFilter = 'open')}
        >
          Open (${openCount})
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.statusFilter === 'resolved' ? 'btn-primary' : ''}"
          @click=${() => (this.statusFilter = 'resolved')}
        >
          Resolved (${resolvedCount})
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.statusFilter === 'all' ? 'btn-primary' : ''}"
          @click=${() => (this.statusFilter = 'all')}
        >
          All (${s.issues.length})
        </button>
        <select
          class="select"
          style="width:auto"
          aria-label="Filter by severity"
          .value=${this.severityFilter}
          @change=${(e: Event) => {
            this.severityFilter = (e.target as HTMLSelectElement).value as '' | IssueSeverity;
          }}
        >
          <option value="">All severities</option>
          <option value="blocking">Blocking</option>
          <option value="warning">Warning</option>
          <option value="info">Info</option>
        </select>
        <input
          type="search"
          class="input"
          style="min-width:240px;max-width:280px"
          aria-label="Search issues"
          placeholder="Search tag, model, or issue…"
          .value=${this.searchQuery}
          @input=${(e: Event) => {
            this.searchQuery = (e.target as HTMLInputElement).value;
          }}
        />
      </div>

      <div class="table-wrap" tabindex="0">
        <table class="issues-table">
          <thead>
            <tr>
              <th scope="col">Unit / Model</th>
              <th scope="col">Title</th>
              <th scope="col">Severity</th>
              <th scope="col">Status</th>
              <th scope="col">Affected Upcoming Events</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map((iss) => {
              const u = unitById.get(iss.unitId);
              const modelName = u ? modelNamesById.get(u.modelId) : null;
              const affected = this.affectedEventsByUnitId[iss.unitId] ?? [];
              return html`
                <tr>
                  <td>
                    ${
                      u
                        ? html`
                            <button
                              type="button"
                              class="link-btn mono"
                              @click=${() => navigateTo(`/u/${encodeURIComponent(u.assetTag)}`)}
                            >
                              ${u.assetTag}
                            </button>
                            <div style="font-size:0.82rem;color:var(--sm-text-muted)">
                              ${u.name ? `${modelName ?? ''} · ${u.name}` : (modelName ?? '')}
                            </div>
                          `
                        : html`<span class="mono">${iss.unitId}</span>`
                    }
                  </td>
                  <td>
                    <strong>${iss.title}</strong>
                    ${
                      iss.description
                        ? html`<div style="font-size:0.82rem;color:var(--sm-text-muted)">
                            ${iss.description}
                          </div>`
                        : ''
                    }
                    ${
                      iss.resolutionNotes
                        ? html`<div style="font-size:0.8rem;color:var(--sm-success)">
                            Resolution: ${iss.resolutionNotes}
                          </div>`
                        : ''
                    }
                  </td>
                  <td>
                    <span
                      class="badge ${
                        iss.severity === 'blocking'
                          ? 'badge-danger'
                          : iss.severity === 'warning'
                            ? 'badge-warn'
                            : ''
                      }"
                    >
                      ${
                        iss.severity === 'blocking'
                          ? 'Blocking'
                          : iss.severity === 'warning'
                            ? 'Warning'
                            : 'Info'
                      }
                    </span>
                  </td>
                  <td>
                    <span class="badge ${iss.status === 'resolved' ? 'badge-ok' : 'badge-warn'}">
                      ${iss.status === 'resolved' ? 'Resolved' : 'Open'}
                    </span>
                  </td>
                  <td>
                    ${
                      affected.length === 0
                        ? html`<span style="color:var(--sm-text-muted)">None</span>`
                        : affected.map(
                            (ev) => html`
                              <div>
                                <button
                                  type="button"
                                  class="link-btn"
                                  style="font-size:0.84rem"
                                  @click=${() => navigateTo(`/events/${encodeURIComponent(ev.id)}`)}
                                >
                                  ${ev.name}
                                </button>
                                <span
                                  class="tabular"
                                  style="font-size:0.76rem;color:var(--sm-text-muted)"
                                >
                                  (${formatShortDate(ev.startAt, s.instanceTimezone)})
                                </span>
                              </div>
                            `,
                          )
                    }
                  </td>
                  <td>
                    ${
                      !s.offlineMode
                        ? iss.status === 'open'
                          ? html`<button
                              type="button"
                              class="btn btn-sm"
                              @click=${() => (this.resolvingIssue = iss)}
                            >
                              Resolve
                            </button>`
                          : html`<button
                              type="button"
                              class="btn btn-sm"
                              @click=${async () => {
                                try {
                                  await this.store.client.units.updateIssue(iss.id, {
                                    status: 'open',
                                  });
                                  await this.store.refresh('issues', 'units');
                                  await this.loadAffectedEvents();
                                  emitToast(this, 'Issue reopened', 'info');
                                } catch (err) {
                                  emitToast(
                                    this,
                                    err instanceof Error ? err.message : 'Failed to reopen issue',
                                    'error',
                                  );
                                }
                              }}
                            >
                              Reopen
                            </button>`
                        : '—'
                    }
                  </td>
                </tr>
              `;
            })}
            ${
              filtered.length === 0
                ? html`<tr>
                    <td colspan="6" style="text-align:center;color:var(--sm-text-muted)">
                      No matching issues.
                    </td>
                  </tr>`
                : ''
            }
          </tbody>
        </table>
      </div>

      <sm-modal
        heading="Report Unit Issue"
        ?open=${this.showCreate}
        @sm-close=${() => (this.showCreate = false)}
      >
        <form
          id="issue-form"
          style="display:flex;flex-direction:column;gap:0.75rem"
          @submit=${this.handleCreate}
        >
          <sm-unit-picker
            label="Unit"
            .units=${s.units}
            .modelNamesById=${modelNamesById}
            .value=${this.draftUnitId}
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              this.draftUnitId = e.detail.value ?? '';
            }}
          ></sm-unit-picker>
          <div class="field">
            <label for="iss-title">Issue Title</label>
            <input
              id="iss-title"
              class="input"
              required
              .value=${this.draftTitle}
              @input=${(e: Event) => {
                this.draftTitle = (e.target as HTMLInputElement).value;
              }}
            />
          </div>
          <div class="field">
            <label for="iss-sev">Severity</label>
            <select
              id="iss-sev"
              class="select"
              .value=${this.draftSeverity}
              @change=${(e: Event) => {
                this.draftSeverity = (e.target as HTMLSelectElement).value as IssueSeverity;
              }}
            >
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="blocking">Blocking (marks unit Needs Repair)</option>
            </select>
          </div>
          <div class="field">
            <label for="iss-desc">Details</label>
            <textarea
              id="iss-desc"
              class="textarea"
              rows="3"
              .value=${this.draftDescription}
              @input=${(e: Event) => {
                this.draftDescription = (e.target as HTMLTextAreaElement).value;
              }}
            ></textarea>
          </div>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${() => (this.showCreate = false)}>
            Cancel
          </button>
          <button
            type="submit"
            form="issue-form"
            class="btn btn-primary"
            ?disabled=${!this.draftUnitId || !this.draftTitle.trim()}
          >
            Submit Issue
          </button>
        </div>
      </sm-modal>
      <sm-issue-resolve-modal
        .store=${this.store}
        .state=${s}
        .issue=${this.resolvingIssue}
        @sm-close=${() => (this.resolvingIssue = null)}
        @sm-issue-resolved=${() => void this.loadAffectedEvents()}
      ></sm-issue-resolve-modal>
    `;
  }
}

if (!customElements.get('sm-issues-view')) {
  customElements.define('sm-issues-view', SmIssuesView);
}
