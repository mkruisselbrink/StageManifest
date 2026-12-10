// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Maintenance & repair issues tracker view (`<sm-issues-view>`). */

import type { IssueSeverity } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';

/** Unit maintenance issue list and reporting dialog (`<sm-issues-view>`). */
export class SmIssuesView extends LitElement {
  public static override styles = [baseControlStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    showCreate: { state: true },
    draftUnitId: { state: true },
    draftTitle: { state: true },
    draftSeverity: { state: true },
    draftDescription: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  private showCreate = false;
  private draftUnitId = '';
  private draftTitle = '';
  private draftSeverity: IssueSeverity = 'warning';
  private draftDescription = '';

  private async handleCreate(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.draftUnitId || !this.draftTitle.trim()) return;
    await this.store.client.createIssue({
      unitId: this.draftUnitId,
      title: this.draftTitle.trim(),
      severity: this.draftSeverity,
      description: this.draftDescription.trim(),
    });
    this.showCreate = false;
    this.draftTitle = '';
    this.draftDescription = '';
    await this.store.refreshAll();
  }

  protected override render() {
    const s = this.state;
    const unitById = new Map(s.units.map((u) => [u.id, u]));
    const modelNamesById = new Map(s.models.map((m) => [m.id, m.name]));

    return html`
      <div
        style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;flex-wrap:wrap;gap:0.5rem"
      >
        <h1 style="margin:0;font-size:1.35rem">Maintenance &amp; Issues</h1>
        ${
          !s.offlineMode
            ? html`<button
                type="button"
                class="btn btn-primary"
                @click=${() => {
                  this.draftUnitId = s.units[0]?.id ?? '';
                  this.showCreate = true;
                }}
              >
                + Report Issue
              </button>`
            : ''
        }
      </div>

      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Unit</th>
              <th scope="col">Title</th>
              <th scope="col">Severity</th>
              <th scope="col">Status</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            ${s.issues.map((iss) => {
              const u = unitById.get(iss.unitId);
              return html`
                <tr>
                  <td class="mono">${u?.assetTag ?? iss.unitId}</td>
                  <td>
                    <strong>${iss.title}</strong>
                    ${
                      iss.description
                        ? html`<div style="font-size:0.82rem;color:var(--sm-text-muted)">
                            ${iss.description}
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
                            ? 'badge-warning'
                            : ''
                      }"
                      >${iss.severity}</span
                    >
                  </td>
                  <td>
                    <span
                      class="badge ${iss.status === 'resolved' ? 'badge-success' : 'badge-warning'}"
                      >${iss.status}</span
                    >
                  </td>
                  <td>
                    ${
                      iss.status === 'open' && !s.offlineMode
                        ? html`<button
                            type="button"
                            class="btn btn-sm"
                            @click=${async () => {
                              await this.store.client.updateIssue(iss.id, { status: 'resolved' });
                              await this.store.refreshAll();
                            }}
                          >
                            Resolve
                          </button>`
                        : '—'
                    }
                  </td>
                </tr>
              `;
            })}
            ${
              s.issues.length === 0
                ? html`<tr>
                    <td colspan="5" style="text-align:center;color:var(--sm-text-muted)">
                      No open or historical issues.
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
              <option value="blocking">Blocking (marks needs_repair)</option>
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
          <button type="submit" form="issue-form" class="btn btn-primary">Submit Issue</button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-issues-view')) {
  customElements.define('sm-issues-view', SmIssuesView);
}
