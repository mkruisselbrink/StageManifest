// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Signal Types & Connector Types management panel (`<sm-taxonomy-interconnect>`)
 * embedded inside `/taxonomy`, with search/group filters, shared multi-select
 * connector pickers (`<sm-connector-multi-picker>`), Edit modals, warn-mate
 * explanations, and confirmed deletions.
 */

import type { ConnectorGender, ConnectorTypeRecord, SignalTypeRecord } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import { formatConnectorGender } from '../../lib/formatters.js';
import { handleSpaLinkClick } from '../../routing/router.js';
import './sm-taxonomy-interconnect-modals.js';
import { emitToast } from '../../lib/toast.js';
import '@stagemanifest/ui/define/sm-confirm-dialog';
import '@stagemanifest/ui/define/sm-connector-multi-picker';

const icCss = css`
  .inline-form {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
    align-items: end;
    margin-bottom: 1rem;
  }
  .filter-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin-bottom: 0.75rem;
  }
`;

/** CRUD UI for Signal Types and Connector Types (`<sm-taxonomy-interconnect>`). */
export class SmTaxonomyInterconnect extends LitElement {
  public static override styles = [baseControlStyles, icCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    mode: { type: String },
    isAdmin: { type: Boolean },
    searchQuery: { state: true },
    groupFilter: { state: true },
    draftId: { state: true },
    draftLabel: { state: true },
    draftGroup: { state: true },
    draftNotes: { state: true },
    draftGender: { state: true },
    draftMates: { state: true },
    draftWarnMates: { state: true },
    editSignal: { state: true },
    editConnector: { state: true },
    confirmDeleteId: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public mode: 'signal_types' | 'connector_types' = 'signal_types';
  public isAdmin = false;

  private searchQuery = '';
  private groupFilter = '';
  private draftId = '';
  private draftLabel = '';
  private draftGroup = '';
  private draftNotes = '';
  private draftGender: ConnectorGender = 'male';
  private draftMates: readonly string[] = [];
  private draftWarnMates: readonly string[] = [];
  private editSignal: SignalTypeRecord | null = null;
  private editConnector: ConnectorTypeRecord | null = null;
  private confirmDeleteId: string | null = null;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('mode')) {
      this.searchQuery = '';
      this.groupFilter = '';
    }
  }

  private async handleCreate(e: Event): Promise<void> {
    e.preventDefault();
    const label = this.draftLabel.trim();
    if (!label) return;
    try {
      if (this.mode === 'signal_types') {
        await this.store.client.taxonomy.createSignalType({
          id: this.draftId.trim() || undefined,
          label,
          groupName: this.draftGroup.trim() || 'Other',
          notes: this.draftNotes.trim(),
        });
      } else {
        await this.store.client.taxonomy.createConnectorType({
          id: this.draftId.trim() || undefined,
          label,
          family: this.draftGroup.trim() || 'Other',
          gender: this.draftGender,
          matesWith: this.draftMates,
          warnMatesWith: this.draftWarnMates,
        });
      }
      this.draftId = '';
      this.draftLabel = '';
      this.draftGroup = '';
      this.draftNotes = '';
      this.draftMates = [];
      this.draftWarnMates = [];
      await this.store.refresh('signalTypes', 'connectorTypes');
      emitToast(this, `Added ${label}`, 'success');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Create failed', 'error');
    }
  }

  private async handleDelete(id: string): Promise<void> {
    try {
      if (this.mode === 'signal_types') await this.store.client.taxonomy.deleteSignalType(id);
      else await this.store.client.taxonomy.deleteConnectorType(id);
      await this.store.refresh('signalTypes', 'connectorTypes');
      emitToast(this, `Deleted ${id}`, 'info');
    } catch (err) {
      emitToast(this, err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const isSig = this.mode === 'signal_types';
    const q = this.searchQuery.trim().toLowerCase();

    const groups = isSig
      ? [...new Set(s.signalTypes.map((x) => x.groupName))].sort()
      : [...new Set(s.connectorTypes.map((x) => x.family))].sort();

    const filteredSignals = s.signalTypes.filter((st) => {
      if (this.groupFilter && st.groupName !== this.groupFilter) return false;
      if (
        q &&
        !st.id.toLowerCase().includes(q) &&
        !st.label.toLowerCase().includes(q) &&
        !st.groupName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const filteredConnectors = s.connectorTypes.filter((ct) => {
      if (this.groupFilter && ct.family !== this.groupFilter) return false;
      if (
        q &&
        !ct.id.toLowerCase().includes(q) &&
        !ct.label.toLowerCase().includes(q) &&
        !ct.family.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return html`
      ${
        this.isAdmin
          ? html`
              <form class="card inline-form" @submit=${this.handleCreate}>
                <div class="field" style="flex:1 1 160px">
                  <label for="ic-label">${isSig ? 'Signal Label' : 'Connector Label'}</label>
                  <input
                    id="ic-label"
                    class="input"
                    required
                    placeholder=${isSig ? 'e.g. MADI (Optical)' : 'e.g. LEMO 3-pin Male'}
                    .value=${this.draftLabel}
                    @input=${(e: Event) => (this.draftLabel = (e.target as HTMLInputElement).value)}
                  />
                </div>
                <div class="field" style="flex:0 1 150px">
                  <label for="ic-id">ID (optional)</label>
                  <input
                    id="ic-id"
                    class="input mono"
                    placeholder=${isSig ? 'audio-digital-...' : 'lemo-3m'}
                    .value=${this.draftId}
                    @input=${(e: Event) => (this.draftId = (e.target as HTMLInputElement).value)}
                  />
                </div>
                <div class="field" style="flex:0 1 140px">
                  <label for="ic-grp">${isSig ? 'Group' : 'Family'}</label>
                  <input
                    id="ic-grp"
                    class="input"
                    placeholder=${isSig ? 'Audio (Digital)' : 'XLR, Phone…'}
                    .value=${this.draftGroup}
                    @input=${(e: Event) => (this.draftGroup = (e.target as HTMLInputElement).value)}
                  />
                </div>
                ${
                  isSig
                    ? html`
                        <div class="field" style="flex:1 1 180px">
                          <label for="ic-notes">Notes</label>
                          <input
                            id="ic-notes"
                            class="input"
                            .value=${this.draftNotes}
                            @input=${(e: Event) =>
                              (this.draftNotes = (e.target as HTMLInputElement).value)}
                          />
                        </div>
                      `
                    : html`
                        <div class="field">
                          <label for="ic-gender">Gender</label>
                          <select
                            id="ic-gender"
                            class="select"
                            .value=${this.draftGender}
                            @change=${(e: Event) =>
                              (this.draftGender = (e.target as HTMLSelectElement)
                                .value as ConnectorGender)}
                          >
                            <option value="male" ?selected=${this.draftGender === 'male'}>
                              Male (-m)
                            </option>
                            <option value="female" ?selected=${this.draftGender === 'female'}>
                              Female (-f)
                            </option>
                          </select>
                        </div>
                        <div style="flex:1 1 260px">
                          <sm-connector-multi-picker
                            label="Mates With"
                            .connectorTypes=${s.connectorTypes}
                            .value=${this.draftMates}
                            @sm-change=${(e: CustomEvent<{ value: readonly string[] }>) => {
                              this.draftMates = e.detail.value;
                            }}
                          ></sm-connector-multi-picker>
                        </div>
                      `
                }
                <button type="submit" class="btn btn-primary">+ Add</button>
              </form>
            `
          : ''
      }

      <div class="filter-bar">
        <input
          class="input"
          type="search"
          style="width:280px;max-width:100%"
          aria-label="Filter ${isSig ? 'signal types' : 'connector types'}"
          placeholder=${isSig ? 'Search signals…' : 'Search connectors or families…'}
          .value=${this.searchQuery}
          @input=${(e: Event) => (this.searchQuery = (e.target as HTMLInputElement).value)}
        />
        <select
          class="select"
          style="width:auto"
          aria-label="Filter by ${isSig ? 'group' : 'family'}"
          .value=${this.groupFilter}
          @change=${(e: Event) => (this.groupFilter = (e.target as HTMLSelectElement).value)}
        >
          <option value="">All ${isSig ? 'groups' : 'families'}</option>
          ${groups.map((g) => html`<option value=${g}>${g}</option>`)}
        </select>
        ${
          !isSig
            ? html`<span style="font-size:0.8rem;color:var(--sm-text-muted)">
                <span class="badge badge-warning">warn</span> = mechanically fits, but check signal
                compatibility (e.g. TS ↔ TRS).
              </span>`
            : ''
        }
      </div>

      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">Label</th>
              <th scope="col">${isSig ? 'Group' : 'Family / Gender'}</th>
              <th scope="col">${isSig ? 'Notes' : 'Mates With'}</th>
              ${this.isAdmin ? html`<th scope="col">Actions</th>` : ''}
            </tr>
          </thead>
          <tbody>
            ${
              isSig
                ? filteredSignals.map(
                    (st) => html`
                      <tr>
                        <td class="mono">${st.id}</td>
                        <td>
                          <a
                            class="entity-link-subtle"
                            href="/catalog?signal=${encodeURIComponent(st.id)}"
                            title="View models using ${st.label}"
                            @click=${(e: MouseEvent) =>
                              handleSpaLinkClick(e, `/catalog?signal=${encodeURIComponent(st.id)}`)}
                          >
                            <strong>${st.label}</strong>
                          </a>
                        </td>
                        <td><span class="badge">${st.groupName}</span></td>
                        <td style="color:var(--sm-text-muted);font-size:0.84rem">
                          ${st.notes || '—'}
                        </td>
                        ${
                          this.isAdmin
                            ? html`<td>
                                <div style="display:flex;gap:0.35rem">
                                  <button
                                    type="button"
                                    class="btn btn-sm"
                                    @click=${() => (this.editSignal = { ...st })}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    class="btn btn-danger btn-sm"
                                    @click=${() => (this.confirmDeleteId = st.id)}
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>`
                            : ''
                        }
                      </tr>
                    `,
                  )
                : filteredConnectors.map(
                    (ct) => html`
                      <tr>
                        <td class="mono">${ct.id}</td>
                        <td>
                          <a
                            class="entity-link-subtle"
                            href="/catalog?connector=${encodeURIComponent(ct.id)}"
                            title="View models with ${ct.label} connectors"
                            @click=${(e: MouseEvent) =>
                              handleSpaLinkClick(
                                e,
                                `/catalog?connector=${encodeURIComponent(ct.id)}`,
                              )}
                          >
                            <strong>${ct.label}</strong>
                          </a>
                        </td>
                        <td>
                          <span class="badge">${ct.family}</span>
                          <span class="badge">${formatConnectorGender(ct.gender)}</span>
                        </td>
                        <td class="mono" style="font-size:0.8rem">
                          ${ct.matesWith.join(', ') || '—'}
                          ${
                            ct.warnMatesWith.length > 0
                              ? html` <span
                                  class="badge badge-warning"
                                  title="Mechanically fits, but carries a compatibility warning (e.g. unbalanced TS ↔ balanced TRS)"
                                >
                                  warn: ${ct.warnMatesWith.join(', ')}
                                </span>`
                              : ''
                          }
                        </td>
                        ${
                          this.isAdmin
                            ? html`<td>
                                <div style="display:flex;gap:0.35rem">
                                  <button
                                    type="button"
                                    class="btn btn-sm"
                                    @click=${() => (this.editConnector = { ...ct })}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    class="btn btn-danger btn-sm"
                                    @click=${() => (this.confirmDeleteId = ct.id)}
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>`
                            : ''
                        }
                      </tr>
                    `,
                  )
            }
          </tbody>
        </table>
      </div>

      <sm-taxonomy-interconnect-modals
        .store=${this.store}
        .state=${s}
        .signal=${this.editSignal}
        .connector=${this.editConnector}
        @sm-close-modals=${() => {
          this.editSignal = null;
          this.editConnector = null;
        }}
      ></sm-taxonomy-interconnect-modals>

      <sm-confirm-dialog
        heading="Delete Entry?"
        message=${
          this.confirmDeleteId
            ? `Permanently delete "${this.confirmDeleteId}" from the registry?`
            : ''
        }
        confirm-label="Delete"
        danger
        ?open=${this.confirmDeleteId !== null}
        @sm-cancel=${() => (this.confirmDeleteId = null)}
        @sm-confirm=${() => {
          const id = this.confirmDeleteId;
          this.confirmDeleteId = null;
          if (id) void this.handleDelete(id);
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-taxonomy-interconnect')) {
  customElements.define('sm-taxonomy-interconnect', SmTaxonomyInterconnect);
}
