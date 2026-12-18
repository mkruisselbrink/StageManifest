// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Wireless System Families management panel (`<sm-taxonomy-wireless>`) embedded inside
 * `/taxonomy`, providing admin CRUD over `wireless_families` with automatic
 * bidirectional `compatibleWith` synchronization (e.g. Sennheiser EW-D ↔ EW-DX).
 */

import {
  normalizeSystemFamily,
  type Supplier,
  type WirelessFamilyRecord,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement, type TemplateResult } from 'lit';
import { handleSpaLinkClick } from '../../routing/router.js';
import { renderExternalUrl, renderTaxonomyRowLink } from './taxonomy-links.js';
import { emitToast } from '../../lib/toast.js';
import '@stagemanifest/ui/define/sm-confirm-dialog';
import '@stagemanifest/ui/define/sm-modal';

const wirelessCss = css`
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
  .edit-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 0.75rem;
  }
  .compat-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.35rem;
  }
  .compat-chip {
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 30px;
    padding: 0.2rem 0.55rem;
  }
`;

/** CRUD UI for user-editable Wireless System Families (`<sm-taxonomy-wireless>`). */
export class SmTaxonomyWireless extends LitElement {
  public static override styles = [baseControlStyles, wirelessCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    isAdmin: { type: Boolean },
    searchQuery: { state: true },
    draftLabel: { state: true },
    draftId: { state: true },
    draftNotes: { state: true },
    editing: { state: true },
    editLabel: { state: true },
    editSortOrder: { state: true },
    editNotes: { state: true },
    editCompat: { state: true },
    confirmDelete: { state: true },
    busy: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public isAdmin = false;

  private searchQuery = '';
  private draftLabel = '';
  private draftId = '';
  private draftNotes = '';
  private editing: WirelessFamilyRecord | null = null;
  private editLabel = '';
  private editSortOrder = '200';
  private editNotes = '';
  private editCompat = new Set<string>();
  private confirmDelete: WirelessFamilyRecord | null = null;
  private busy = false;

  private async handleCreate(e: Event): Promise<void> {
    e.preventDefault();
    const label = this.draftLabel.trim();
    if (!label) return;
    this.busy = true;
    try {
      await this.store.client.taxonomy.createWirelessFamily({
        ...(this.draftId.trim() ? { id: this.draftId.trim() } : {}),
        label,
        notes: this.draftNotes.trim(),
      });
      this.draftLabel = '';
      this.draftId = '';
      this.draftNotes = '';
      await this.store.refresh('wirelessFamilies');
      emitToast(this, `Added wireless family "${label}"`, 'success');
    } catch (err) {
      emitToast(
        this,
        err instanceof Error ? err.message : 'Failed to create wireless family',
        'error',
      );
    } finally {
      this.busy = false;
    }
  }

  private openEdit(wf: WirelessFamilyRecord): void {
    this.editing = wf;
    this.editLabel = wf.label;
    this.editSortOrder = String(wf.sortOrder);
    this.editNotes = wf.notes;
    this.editCompat = new Set(wf.compatibleWith);
  }

  private toggleCompat(id: string): void {
    const next = new Set(this.editCompat);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.editCompat = next;
  }

  private async handleSaveEdit(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.editing || !this.editLabel.trim()) return;
    this.busy = true;
    try {
      await this.store.client.taxonomy.updateWirelessFamily(this.editing.id, {
        label: this.editLabel.trim(),
        compatibleWith: [...this.editCompat],
        sortOrder: Math.round(Number(this.editSortOrder) || 0),
        notes: this.editNotes.trim(),
      });
      this.editing = null;
      await this.store.refresh('wirelessFamilies');
      emitToast(this, 'Wireless family updated (reverse compatibility synced)', 'success');
    } catch (err) {
      emitToast(
        this,
        err instanceof Error ? err.message : 'Failed to update wireless family',
        'error',
      );
    } finally {
      this.busy = false;
    }
  }

  private async executeDelete(): Promise<void> {
    if (!this.confirmDelete) return;
    const target = this.confirmDelete;
    this.confirmDelete = null;
    this.busy = true;
    try {
      await this.store.client.taxonomy.deleteWirelessFamily(target.id);
      await this.store.refresh('wirelessFamilies');
      emitToast(this, `Deleted wireless family "${target.label}"`, 'info');
    } catch (err) {
      emitToast(
        this,
        err instanceof Error ? err.message : 'Cannot delete wireless family',
        'error',
      );
    } finally {
      this.busy = false;
    }
  }

  protected override render() {
    const families = this.state.wirelessFamilies;
    const labelById = new Map(families.map((f) => [f.id, f.label]));
    const modelCountByFamily = new Map<string, number>();
    for (const m of this.state.models) {
      const fam = normalizeSystemFamily(m.specs.systemFamily);
      if (fam && fam !== 'any') {
        modelCountByFamily.set(fam, (modelCountByFamily.get(fam) ?? 0) + 1);
      }
    }

    const q = this.searchQuery.trim().toLowerCase();
    const visible = q
      ? families.filter(
          (f) =>
            f.label.toLowerCase().includes(q) ||
            f.id.toLowerCase().includes(q) ||
            f.notes.toLowerCase().includes(q),
        )
      : families;

    return html`
      ${
        this.isAdmin
          ? html`
              <form class="card inline-form" @submit=${this.handleCreate}>
                <div class="field" style="flex:1 1 200px">
                  <label for="wf-label">New wireless family</label>
                  <input
                    id="wf-label"
                    class="input"
                    required
                    placeholder="e.g. Lectrosonics Venue"
                    .value=${this.draftLabel}
                    @input=${(e: Event) => (this.draftLabel = (e.target as HTMLInputElement).value)}
                  />
                </div>
                <div class="field" style="flex:0 1 180px">
                  <label for="wf-id">ID slug (optional)</label>
                  <input
                    id="wf-id"
                    class="input mono"
                    placeholder="auto-from-label"
                    .value=${this.draftId}
                    @input=${(e: Event) => (this.draftId = (e.target as HTMLInputElement).value)}
                  />
                </div>
                <div class="field" style="flex:1 1 200px">
                  <label for="wf-notes">Notes</label>
                  <input
                    id="wf-notes"
                    class="input"
                    placeholder="Optional compatibility notes…"
                    .value=${this.draftNotes}
                    @input=${(e: Event) => (this.draftNotes = (e.target as HTMLInputElement).value)}
                  />
                </div>
                <button type="submit" class="btn btn-primary btn-sm" ?disabled=${this.busy}>
                  + Add
                </button>
              </form>
            `
          : ''
      }

      <div class="filter-bar">
        <input
          type="search"
          class="input"
          style="max-width:280px"
          aria-label="Filter wireless families"
          placeholder="Filter wireless families…"
          .value=${this.searchQuery}
          @input=${(e: Event) => (this.searchQuery = (e.target as HTMLInputElement).value)}
        />
        <span style="font-size:0.82rem;color:var(--sm-text-muted)">
          ${visible.length} of ${families.length} wireless
          families${
            this.isAdmin
              ? html` · Click <strong>Edit</strong> on any family to configure bidirectional
                  compatibility`
              : ''
          }
        </span>
      </div>

      <div class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Family</th>
              <th scope="col">Compatible With</th>
              <th scope="col">Models</th>
              <th scope="col">Notes</th>
              ${this.isAdmin ? html`<th scope="col" style="width:140px">Actions</th>` : ''}
            </tr>
          </thead>
          <tbody>
            ${
              visible.length === 0
                ? html`<tr>
                    <td colspan=${this.isAdmin ? 5 : 4} style="color:var(--sm-text-muted)">
                      No wireless families match your filter.
                    </td>
                  </tr>`
                : visible.map((wf) => {
                    const count = modelCountByFamily.get(wf.id) ?? 0;
                    const catalogHref = `/catalog?q=${encodeURIComponent(wf.label)}`;
                    return html`
                      <tr>
                        <td style="white-space:nowrap">
                          <a
                            href=${catalogHref}
                            class="link-btn"
                            @click=${(e: MouseEvent) => handleSpaLinkClick(e, catalogHref)}
                          >
                            ${wf.label}
                          </a>
                        </td>
                        <td style="white-space:nowrap">
                          ${
                            wf.compatibleWith.length === 0
                              ? html`<span style="color:var(--sm-text-muted)">—</span>`
                              : html`<div style="display:flex;gap:0.3rem;flex-wrap:wrap">
                                  ${wf.compatibleWith.map(
                                    (cid) =>
                                      html`<span class="badge">${labelById.get(cid) ?? cid}</span>`,
                                  )}
                                </div>`
                          }
                        </td>
                        <td class="tabular">${count}</td>
                        <td style="font-size:0.84rem;color:var(--sm-text-muted)">
                          ${wf.notes || '—'}
                        </td>
                        ${
                          this.isAdmin
                            ? html`<td>
                                <div style="display:flex;gap:0.35rem">
                                  <button
                                    type="button"
                                    class="btn btn-sm"
                                    @click=${() => this.openEdit(wf)}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    class="btn btn-danger btn-sm"
                                    ?disabled=${count > 0 || this.busy}
                                    title=${
                                      count > 0
                                        ? 'Cannot delete while referenced by existing models'
                                        : 'Delete wireless family'
                                    }
                                    @click=${() => (this.confirmDelete = wf)}
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>`
                            : ''
                        }
                      </tr>
                    `;
                  })
            }
          </tbody>
        </table>
      </div>

      <sm-modal
        heading=${this.editing ? `Edit Wireless Family · ${this.editing.label}` : ''}
        ?open=${this.editing !== null}
        @sm-close=${() => (this.editing = null)}
      >
        ${
          this.editing
            ? html`
                <form
                  style="display:flex;flex-direction:column;gap:0.85rem"
                  @submit=${this.handleSaveEdit}
                >
                  <div class="edit-grid">
                    <div class="field">
                      <label for="wf-edit-label">Label</label>
                      <input
                        id="wf-edit-label"
                        class="input"
                        required
                        .value=${this.editLabel}
                        @input=${(e: Event) =>
                          (this.editLabel = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                    <div class="field">
                      <label for="wf-edit-sort">Sort Order</label>
                      <input
                        id="wf-edit-sort"
                        class="input tabular"
                        type="number"
                        .value=${this.editSortOrder}
                        @input=${(e: Event) =>
                          (this.editSortOrder = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                  </div>
                  <div class="field">
                    <label for="wf-edit-notes">Notes</label>
                    <input
                      id="wf-edit-notes"
                      class="input"
                      .value=${this.editNotes}
                      @input=${(e: Event) =>
                        (this.editNotes = (e.target as HTMLInputElement).value)}
                    />
                  </div>
                  <fieldset class="field" style="border:none;padding:0;margin:0">
                    <legend
                      style="font-size:0.82rem;font-weight:600;color:var(--sm-text-muted);padding:0"
                    >
                      Compatible Families (bidirectional — updates counterpart automatically)
                    </legend>
                    <div class="compat-grid">
                      ${families
                        .filter((f) => f.id !== this.editing!.id)
                        .map((other) => {
                          const checked = this.editCompat.has(other.id);
                          return html`
                            <label class="badge compat-chip">
                              <input
                                type="checkbox"
                                .checked=${checked}
                                @change=${() => this.toggleCompat(other.id)}
                              />
                              ${other.label}
                            </label>
                          `;
                        })}
                    </div>
                  </fieldset>
                  <div style="display:flex;justify-content:flex-end;gap:0.5rem">
                    <button type="button" class="btn btn-sm" @click=${() => (this.editing = null)}>
                      Cancel
                    </button>
                    <button
                      type="submit"
                      class="btn btn-primary btn-sm"
                      ?disabled=${this.busy || this.state.offlineMode}
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              `
            : ''
        }
      </sm-modal>

      <sm-confirm-dialog
        heading="Delete Wireless Family"
        message=${
          this.confirmDelete
            ? `Delete wireless family "${this.confirmDelete.label}"? Any reverse compatibility links will also be removed.`
            : ''
        }
        confirm-label="Delete"
        danger
        ?open=${this.confirmDelete !== null}
        @sm-cancel=${() => (this.confirmDelete = null)}
        @sm-confirm=${() => void this.executeDelete()}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-taxonomy-wireless')) {
  customElements.define('sm-taxonomy-wireless', SmTaxonomyWireless);
}

/** Pure Lit render helper for Supplier rows in `<sm-taxonomy-view>`. */
export function renderTaxonomySupplierRows(p: {
  readonly state: AppStateSnapshot;
  readonly searchQuery: string;
  readonly isAdmin: boolean;
  readonly onEdit: (sup: Supplier) => void;
  readonly onDelete: (sup: Supplier) => void;
  readonly renderActions: (
    isAdmin: boolean,
    onEdit: () => void,
    onDelete: () => void,
    deleteDisabled: boolean,
  ) => TemplateResult | '';
}): TemplateResult[] {
  const q = p.searchQuery.trim().toLowerCase();
  return p.state.suppliers
    .filter((sup) => sup.name.toLowerCase().includes(q))
    .map((sup) => {
      const count = p.state.units.filter((u) => u.supplierId === sup.id).length;
      return html`
        <tr>
          <td>
            ${renderTaxonomyRowLink(
              `/assets?supplier=${encodeURIComponent(sup.id)}`,
              sup.name,
              `View units from ${sup.name}`,
            )}
          </td>
          <td>${renderExternalUrl(sup.url, sup.url ?? (sup.contactInfo || '—'))}</td>
          <td class="tabular">${count} ${count === 1 ? 'unit' : 'units'}</td>
          ${p.renderActions(
            p.isAdmin,
            () => p.onEdit(sup),
            () => p.onDelete(sup),
            count > 0,
          )}
        </tr>
      `;
    });
}
