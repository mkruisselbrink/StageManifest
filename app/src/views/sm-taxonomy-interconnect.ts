// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Signal Types & Connector Types management panel (`<sm-taxonomy-interconnect>`)
 * embedded inside `/taxonomy`.
 */

import type { ConnectorGender } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';

const icCss = css`
  .inline-form {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: end;
    margin-bottom: 1rem;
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
    draftId: { state: true },
    draftLabel: { state: true },
    draftGroup: { state: true },
    draftNotes: { state: true },
    draftGender: { state: true },
    draftMates: { state: true },
    draftWarnMates: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public mode: 'signal_types' | 'connector_types' = 'signal_types';
  public isAdmin = false;

  private draftId = '';
  private draftLabel = '';
  private draftGroup = '';
  private draftNotes = '';
  private draftGender: ConnectorGender = 'male';
  private draftMates = '';
  private draftWarnMates = '';

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async handleCreate(e: Event): Promise<void> {
    e.preventDefault();
    const label = this.draftLabel.trim();
    if (!label) return;
    try {
      if (this.mode === 'signal_types') {
        await this.store.client.createSignalType({
          id: this.draftId.trim() || undefined,
          label,
          groupName: this.draftGroup.trim() || 'Other',
          notes: this.draftNotes.trim(),
        });
      } else {
        const splitCsv = (s: string) =>
          s
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
        await this.store.client.createConnectorType({
          id: this.draftId.trim() || undefined,
          label,
          family: this.draftGroup.trim() || 'Other',
          gender: this.draftGender,
          matesWith: splitCsv(this.draftMates),
          warnMatesWith: splitCsv(this.draftWarnMates),
        });
      }
      this.draftId = '';
      this.draftLabel = '';
      this.draftGroup = '';
      this.draftNotes = '';
      this.draftMates = '';
      this.draftWarnMates = '';
      await this.store.refreshAll();
      this.emitToast(`Added ${label}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Create failed', 'error');
    }
  }

  private async handleDelete(id: string): Promise<void> {
    try {
      if (this.mode === 'signal_types') await this.store.client.deleteSignalType(id);
      else await this.store.client.deleteConnectorType(id);
      await this.store.refreshAll();
      this.emitToast(`Deleted ${id}`, 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const isSig = this.mode === 'signal_types';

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
                <div class="field" style="flex:0 1 160px">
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
                    placeholder=${isSig ? 'Audio (Digital)' : 'XLR / Phone / Optical'}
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
                        <div class="field" style="flex:1 1 160px">
                          <label for="ic-mates">Mates With (IDs, comma-sep)</label>
                          <input
                            id="ic-mates"
                            class="input mono"
                            placeholder="xlr-3f, xlr-combo-f"
                            .value=${this.draftMates}
                            @input=${(e: Event) =>
                              (this.draftMates = (e.target as HTMLInputElement).value)}
                          />
                        </div>
                      `
                }
                <button type="submit" class="btn btn-primary">+ Add</button>
              </form>
            `
          : ''
      }

      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">Label</th>
              <th scope="col">${isSig ? 'Group' : 'Family / Gender'}</th>
              <th scope="col">${isSig ? 'Notes' : 'Mates With'}</th>
              ${this.isAdmin ? html`<th scope="col">Action</th>` : ''}
            </tr>
          </thead>
          <tbody>
            ${
              isSig
                ? s.signalTypes.map(
                    (st) => html`
                      <tr>
                        <td class="mono">${st.id}</td>
                        <td><strong>${st.label}</strong></td>
                        <td><span class="badge">${st.groupName}</span></td>
                        <td style="color:var(--sm-text-muted);font-size:0.84rem">
                          ${st.notes || '—'}
                        </td>
                        ${
                          this.isAdmin
                            ? html`<td>
                                <button
                                  type="button"
                                  class="btn btn-danger btn-sm"
                                  @click=${() => void this.handleDelete(st.id)}
                                >
                                  Delete
                                </button>
                              </td>`
                            : ''
                        }
                      </tr>
                    `,
                  )
                : s.connectorTypes.map(
                    (ct) => html`
                      <tr>
                        <td class="mono">${ct.id}</td>
                        <td><strong>${ct.label}</strong></td>
                        <td>
                          <span class="badge">${ct.family}</span>
                          <span class="badge">${ct.gender}</span>
                        </td>
                        <td class="mono" style="font-size:0.8rem">
                          ${ct.matesWith.join(', ') || '—'}
                          ${
                            ct.warnMatesWith.length > 0
                              ? html` <span class="badge badge-warning"
                                  >warn: ${ct.warnMatesWith.join(', ')}</span
                                >`
                              : ''
                          }
                        </td>
                        ${
                          this.isAdmin
                            ? html`<td>
                                <button
                                  type="button"
                                  class="btn btn-danger btn-sm"
                                  @click=${() => void this.handleDelete(ct.id)}
                                >
                                  Delete
                                </button>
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
    `;
  }
}

if (!customElements.get('sm-taxonomy-interconnect')) {
  customElements.define('sm-taxonomy-interconnect', SmTaxonomyInterconnect);
}
