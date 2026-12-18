// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Stand & Mount Types management panel (`<sm-taxonomy-stands>`) embedded inside
 * `/taxonomy`, providing admin CRUD over the `stand_types` registry used across
 * Stands catalog models, Event Patch Lists, and Stage Plot auto-elevations.
 */

import type { Location, StandTypeRecord } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement, type TemplateResult } from 'lit';
import { sortLocationsHierarchically } from '../../lib/location-helpers.js';
import { handleSpaLinkClick } from '../../routing/router.js';

const standCss = css`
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
  .tabular {
    font-variant-numeric: tabular-nums;
  }
  .edit-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 0.75rem;
  }
`;

/** CRUD UI for user-editable Stand & Mount Types (`<sm-taxonomy-stands>`). */
export class SmTaxonomyStands extends LitElement {
  public static override styles = [baseControlStyles, standCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    isAdmin: { type: Boolean },
    searchQuery: { state: true },
    draftLabel: { state: true },
    draftId: { state: true },
    draftElevFt: { state: true },
    draftShowInMic: { state: true },
    draftNotes: { state: true },
    editing: { state: true },
    editLabel: { state: true },
    editElevFt: { state: true },
    editShowInMic: { state: true },
    editSortOrder: { state: true },
    editNotes: { state: true },
    confirmDelete: { state: true },
    busy: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public isAdmin = false;

  private searchQuery = '';
  private draftLabel = '';
  private draftId = '';
  private draftElevFt = '5';
  private draftShowInMic = true;
  private draftNotes = '';
  private editing: StandTypeRecord | null = null;
  private editLabel = '';
  private editElevFt = '0';
  private editShowInMic = true;
  private editSortOrder = '100';
  private editNotes = '';
  private confirmDelete: StandTypeRecord | null = null;
  private busy = false;

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async handleCreate(e: Event): Promise<void> {
    e.preventDefault();
    const label = this.draftLabel.trim();
    if (!label) return;
    this.busy = true;
    try {
      await this.store.client.createStandType({
        ...(this.draftId.trim() ? { id: this.draftId.trim() } : {}),
        label,
        defaultElevationFt: Math.max(0, Number(this.draftElevFt) || 0),
        showInMicPatch: this.draftShowInMic,
        notes: this.draftNotes.trim(),
      });
      this.draftLabel = '';
      this.draftId = '';
      this.draftElevFt = '5';
      this.draftShowInMic = true;
      this.draftNotes = '';
      await this.store.refreshAll();
      this.emitToast(`Added stand type "${label}"`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to create stand type', 'error');
    } finally {
      this.busy = false;
    }
  }

  private openEdit(st: StandTypeRecord): void {
    this.editing = st;
    this.editLabel = st.label;
    this.editElevFt = String(st.defaultElevationFt);
    this.editShowInMic = st.showInMicPatch;
    this.editSortOrder = String(st.sortOrder);
    this.editNotes = st.notes;
  }

  private async handleSaveEdit(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.editing || !this.editLabel.trim()) return;
    this.busy = true;
    try {
      await this.store.client.updateStandType(this.editing.id, {
        label: this.editLabel.trim(),
        defaultElevationFt: Math.max(0, Number(this.editElevFt) || 0),
        showInMicPatch: this.editShowInMic,
        sortOrder: Math.round(Number(this.editSortOrder) || 0),
        notes: this.editNotes.trim(),
      });
      this.editing = null;
      await this.store.refreshAll();
      this.emitToast('Stand type updated', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to update stand type', 'error');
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
      await this.store.client.deleteStandType(target.id);
      await this.store.refreshAll();
      this.emitToast(`Deleted stand type "${target.label}"`, 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Cannot delete stand type', 'error');
    } finally {
      this.busy = false;
    }
  }

  protected override render() {
    const q = this.searchQuery.trim().toLowerCase();
    const rows = this.state.standTypes.filter(
      (st) =>
        !q ||
        st.label.toLowerCase().includes(q) ||
        st.id.toLowerCase().includes(q) ||
        st.notes.toLowerCase().includes(q),
    );

    return html`
      ${
        this.isAdmin
          ? html`
              <form class="card inline-form" @submit=${this.handleCreate}>
                <div class="field" style="flex:1 1 200px">
                  <label for="st-label">New Stand / Mount Type</label>
                  <input
                    id="st-label"
                    class="input"
                    required
                    placeholder="e.g. Overhead Choir Boom"
                    .value=${this.draftLabel}
                    @input=${(e: Event) => (this.draftLabel = (e.target as HTMLInputElement).value)}
                  />
                </div>
                <div class="field" style="flex:0 1 170px">
                  <label for="st-id">ID (optional)</label>
                  <input
                    id="st-id"
                    class="input"
                    placeholder="e.g. choir_boom"
                    .value=${this.draftId}
                    @input=${(e: Event) => (this.draftId = (e.target as HTMLInputElement).value)}
                  />
                </div>
                <div class="field" style="flex:0 1 130px">
                  <label for="st-elev">Default Elev (ft)</label>
                  <input
                    id="st-elev"
                    class="input tabular"
                    type="number"
                    required
                    min="0"
                    max="50"
                    step="0.5"
                    .value=${this.draftElevFt}
                    @input=${(e: Event) =>
                      (this.draftElevFt = (e.target as HTMLInputElement).value)}
                  />
                </div>
                <div class="field" style="flex:1 1 180px">
                  <label for="st-notes">Notes</label>
                  <input
                    id="st-notes"
                    class="input"
                    placeholder="Optional rigging note"
                    .value=${this.draftNotes}
                    @input=${(e: Event) => (this.draftNotes = (e.target as HTMLInputElement).value)}
                  />
                </div>
                <label
                  style="display:inline-flex;align-items:center;gap:0.35rem;font-size:0.84rem;padding-bottom:0.45rem;cursor:pointer"
                >
                  <input
                    type="checkbox"
                    .checked=${this.draftShowInMic}
                    @change=${(e: Event) =>
                      (this.draftShowInMic = (e.target as HTMLInputElement).checked)}
                  />
                  Show in Patch List
                </label>
                <button type="submit" class="btn btn-primary" ?disabled=${this.busy}>+ Add</button>
              </form>
            `
          : ''
      }

      <div class="filter-bar">
        <input
          class="input"
          type="search"
          aria-label="Filter stand types"
          placeholder="Search stand types…"
          style="max-width:280px"
          .value=${this.searchQuery}
          @input=${(e: Event) => (this.searchQuery = (e.target as HTMLInputElement).value)}
        />
        <span style="font-size:0.82rem;color:var(--sm-text-muted)">
          Showing ${rows.length} of ${this.state.standTypes.length} stand types · Built-in
          <strong>None / Handheld</strong> and <strong>Custom (free-text)</strong> options are
          always available in Patch Lists.
        </span>
      </div>

      <div class="card" style="padding:0;overflow:hidden;margin-bottom:3.5rem">
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Label</th>
                <th>ID</th>
                <th>Default Elev</th>
                <th>Usage</th>
                <th>Notes</th>
                ${this.isAdmin ? html`<th style="width:140px">Actions</th>` : ''}
              </tr>
            </thead>
            <tbody>
              ${
                rows.length === 0
                  ? html`<tr>
                      <td
                        colspan=${this.isAdmin ? 6 : 5}
                        style="text-align:center;color:var(--sm-text-muted);padding:1.25rem"
                      >
                        No stand types match "${this.searchQuery.trim()}".
                      </td>
                    </tr>`
                  : rows.map(
                      (st) => html`
                        <tr>
                          <td>
                            <a
                              class="entity-link-subtle"
                              href="/catalog?standType=${encodeURIComponent(st.id)}"
                              title="View models with stand type ${st.label}"
                              @click=${(e: MouseEvent) =>
                                handleSpaLinkClick(
                                  e,
                                  `/catalog?standType=${encodeURIComponent(st.id)}`,
                                )}
                            >
                              <strong>${st.label}</strong>
                            </a>
                            ${
                              !st.isBuiltin
                                ? html`<span
                                    class="badge"
                                    style="margin-left:0.4rem;border:1px solid var(--sm-border);font-size:0.7rem"
                                    >Custom</span
                                  >`
                                : ''
                            }
                          </td>
                          <td><code>${st.id}</code></td>
                          <td class="tabular">${st.defaultElevationFt} ft</td>
                          <td>
                            <span
                              class="badge ${st.showInMicPatch ? 'badge-info' : ''}"
                              style=${st.showInMicPatch ? '' : 'border:1px solid var(--sm-border)'}
                            >
                              ${st.showInMicPatch ? 'Patch List & Catalog' : 'Catalog Only'}
                            </span>
                          </td>
                          <td style="color:var(--sm-text-muted)">${st.notes || '—'}</td>
                          ${
                            this.isAdmin
                              ? html`
                                  <td>
                                    <div style="display:flex;gap:0.35rem">
                                      <button
                                        type="button"
                                        class="btn btn-sm"
                                        @click=${() => this.openEdit(st)}
                                      >
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        class="btn btn-sm btn-danger"
                                        @click=${() => (this.confirmDelete = st)}
                                      >
                                        Delete
                                      </button>
                                    </div>
                                  </td>
                                `
                              : ''
                          }
                        </tr>
                      `,
                    )
              }
            </tbody>
          </table>
        </div>
      </div>

      <sm-modal
        ?open=${this.editing !== null}
        heading="Edit Stand Type"
        @sm-close=${() => (this.editing = null)}
      >
        <form id="st-edit-form" @submit=${this.handleSaveEdit} style="display:grid;gap:0.75rem">
          ${
            this.editing
              ? html`<div style="font-size:0.8rem;color:var(--sm-text-muted)">
                  ID: <code>${this.editing.id}</code> (immutable)
                </div>`
              : ''
          }
          <div class="edit-grid">
            <div class="field">
              <label for="st-e-label">Label</label>
              <input
                id="st-e-label"
                class="input"
                required
                .value=${this.editLabel}
                @input=${(e: Event) => (this.editLabel = (e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="st-e-elev">Default Stage Plot Elevation (ft)</label>
              <input
                id="st-e-elev"
                class="input tabular"
                type="number"
                required
                min="0"
                max="50"
                step="0.5"
                .value=${this.editElevFt}
                @input=${(e: Event) => (this.editElevFt = (e.target as HTMLInputElement).value)}
              />
              <small style="color:var(--sm-text-muted)"
                >Applied to newly placed Stage Plot nodes.</small
              >
            </div>
            <div class="field">
              <label for="st-e-sort">Sort Order</label>
              <input
                id="st-e-sort"
                class="input tabular"
                type="number"
                .value=${this.editSortOrder}
                @input=${(e: Event) => (this.editSortOrder = (e.target as HTMLInputElement).value)}
              />
              <small style="color:var(--sm-text-muted)"
                >Built-ins use 10–100; custom defaults to 200.</small
              >
            </div>
          </div>
          <div class="field">
            <label for="st-e-notes">Notes</label>
            <input
              id="st-e-notes"
              class="input"
              .value=${this.editNotes}
              @input=${(e: Event) => (this.editNotes = (e.target as HTMLInputElement).value)}
            />
          </div>
          <label style="display:inline-flex;align-items:center;gap:0.4rem;font-size:0.86rem">
            <input
              type="checkbox"
              .checked=${this.editShowInMic}
              @change=${(e: Event) => (this.editShowInMic = (e.target as HTMLInputElement).checked)}
            />
            Show in Event Patch List stand dropdowns
          </label>
        </form>
        <div slot="footer" style="display:flex;justify-content:flex-end;gap:0.5rem">
          <button type="button" class="btn" @click=${() => (this.editing = null)}>Cancel</button>
          <button type="submit" form="st-edit-form" class="btn btn-primary" ?disabled=${this.busy}>
            Save Changes
          </button>
        </div>
      </sm-modal>

      <sm-confirm-dialog
        ?open=${this.confirmDelete !== null}
        heading="Delete Stand Type?"
        message=${
          this.confirmDelete
            ? `Delete "${this.confirmDelete.label}" (${this.confirmDelete.id})? Deletion is blocked if any catalog model or Event Patch row currently uses this stand type.`
            : ''
        }
        confirm-label="Delete"
        danger
        @sm-cancel=${() => (this.confirmDelete = null)}
        @sm-confirm=${() => void this.executeDelete()}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-taxonomy-stands')) {
  customElements.define('sm-taxonomy-stands', SmTaxonomyStands);
}

/** Renders hierarchical Location rows for `<sm-taxonomy-view>`. */
export function renderTaxonomyLocationRows(p: {
  readonly state: AppStateSnapshot;
  readonly searchQuery: string;
  readonly isAdmin: boolean;
  readonly onEdit: (loc: Location) => void;
  readonly onMergeDelete: (loc: Location) => void;
  readonly onDelete: (loc: Location) => void;
  readonly renderActions: (
    isAdmin: boolean,
    onEdit: () => void,
    onDelete: () => void,
    disabled: boolean,
    label?: string,
  ) => TemplateResult | string;
}) {
  const s = p.state;
  const q = p.searchQuery.trim().toLowerCase();
  return sortLocationsHierarchically(s.locations)
    .filter(({ location: loc }) => loc.name.toLowerCase().includes(q))
    .map(({ location: loc, depth }) => {
      const uC = s.units.filter((u) => u.homeLocationId === loc.id).length;
      const bC = s.bulkStock.filter((b) => b.locationId === loc.id).length;
      const cC = s.locations.filter((c) => c.parentLocationId === loc.id).length;
      const inUse = uC > 0 || bC > 0 || cC > 0;
      const locAssetsHref = `/assets?location=${encodeURIComponent(loc.id)}`;
      const locBulkHref = `/bulk?location=${encodeURIComponent(loc.id)}`;
      return html`
        <tr>
          <td style=${depth > 0 ? `padding-left:${0.75 + depth * 1.1}rem` : ''}>
            ${depth > 0 ? html`<span style="color:var(--sm-text-muted)">↳ </span>` : ''}
            <a
              class="entity-link-subtle"
              href=${locAssetsHref}
              title="View serialized units in ${loc.name}"
              @click=${(e: MouseEvent) => handleSpaLinkClick(e, locAssetsHref)}
            >
              <strong>${loc.name}</strong>
            </a>
          </td>
          <td>${loc.notes || '—'}</td>
          <td class="tabular">
            ${uC} ${uC === 1 ? 'unit' : 'units'} ·
            ${
              bC > 0
                ? html`<a
                    class="entity-link-subtle"
                    href=${locBulkHref}
                    title="View bulk stock pools in ${loc.name}"
                    @click=${(e: MouseEvent) => handleSpaLinkClick(e, locBulkHref)}
                    >${bC} bulk ${bC === 1 ? 'pool' : 'pools'}</a
                  >`
                : html`${bC} bulk pools`
            }${cC > 0 ? ` · ${cC} ${cC === 1 ? 'sub-location' : 'sub-locations'}` : ''}
          </td>
          ${p.renderActions(
            p.isAdmin,
            () => p.onEdit(loc),
            () => (inUse ? p.onMergeDelete(loc) : p.onDelete(loc)),
            inUse && s.locations.length < 2,
            inUse ? 'Merge & Delete' : 'Delete',
          )}
        </tr>
      `;
    });
}
