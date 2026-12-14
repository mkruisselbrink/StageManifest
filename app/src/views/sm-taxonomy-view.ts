// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * 6-tab Taxonomy Manager (`/taxonomy`, `<sm-taxonomy-view>`) for admin CRUD on
 * Categories, Manufacturers, Suppliers, Locations (including location merge-delete),
 * Signal Types, and Connector Types, with confirmed deletes and friendly schema labels.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  type Location,
  type SpecSchemaKey,
  type TrackingMode,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { formatTrackingMode } from '../formatters.js';
import { sortLocationsHierarchically } from '../location-helpers.js';
import { renderTaxonomyFilterBar } from './sm-inventory-helpers.js';
import './sm-taxonomy-interconnect.js';
import './sm-taxonomy-modals.js';
import type { TaxonomyEditTarget } from './sm-taxonomy-modals.js';

type TaxTab =
  'categories' | 'manufacturers' | 'suppliers' | 'locations' | 'signal_types' | 'connector_types';

const taxCss = css`
  .tabs {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0.55rem;
    margin-bottom: 1rem;
  }
  .inline-form {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: end;
    margin-bottom: 1rem;
  }
`;

const TAX_TABS = new Set<TaxTab>([
  'categories',
  'manufacturers',
  'suppliers',
  'locations',
  'signal_types',
  'connector_types',
]);

/** Admin CRUD workspace for Categories, Manufacturers, Suppliers, Locations & Interconnects. */
export class SmTaxonomyView extends LitElement {
  public static override styles = [baseControlStyles, taxCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    initialTab: { type: String },
    tab: { state: true },
    searchQuery: { state: true },
    draftName: { state: true },
    draftSchemaKey: { state: true },
    draftTracking: { state: true },
    draftUrl: { state: true },
    draftNotes: { state: true },
    draftParentLocationId: { state: true },
    editTarget: { state: true },
    mergeDeleteLocation: { state: true },
    confirmDeleteEntry: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public initialTab = '';

  private tab: TaxTab = 'categories';
  private searchQuery = '';
  private draftName = '';
  private draftSchemaKey: SpecSchemaKey | '' = '';
  private draftTracking: TrackingMode = 'serialized';
  private draftUrl = '';
  private draftNotes = '';
  private draftParentLocationId = '';
  private editTarget: TaxonomyEditTarget | null = null;
  private mergeDeleteLocation: Location | null = null;
  private confirmDeleteEntry: { readonly id: string; readonly name: string } | null = null;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('initialTab') && TAX_TABS.has(this.initialTab as TaxTab)) {
      this.tab = this.initialTab as TaxTab;
    }
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async handleCreate(e: Event): Promise<void> {
    e.preventDefault();
    const name = this.draftName.trim();
    if (!name) return;
    try {
      if (this.tab === 'categories') {
        await this.store.client.createCategory({
          name,
          specSchemaKey: this.draftSchemaKey || null,
          defaultTrackingMode: this.draftTracking,
        });
      } else if (this.tab === 'manufacturers') {
        await this.store.client.createManufacturer({
          name,
          url: this.draftUrl.trim() || null,
          notes: this.draftNotes.trim(),
        });
      } else if (this.tab === 'suppliers') {
        await this.store.client.createSupplier({
          name,
          url: this.draftUrl.trim() || null,
          notes: this.draftNotes.trim(),
        });
      } else {
        await this.store.client.createLocation({
          name,
          parentLocationId: this.draftParentLocationId || null,
          notes: this.draftNotes.trim(),
        });
      }
      this.draftName = this.draftUrl = this.draftNotes = this.draftParentLocationId = '';
      await this.store.refreshAll();
      this.emitToast(`Added ${name}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Create failed', 'error');
    }
  }

  private async handleDelete(id: string): Promise<void> {
    try {
      const c = this.store.client;
      if (this.tab === 'categories') await c.deleteCategory(id);
      else if (this.tab === 'manufacturers') await c.deleteManufacturer(id);
      else if (this.tab === 'suppliers') await c.deleteSupplier(id);
      else await c.deleteLocation(id);
      await this.store.refreshAll();
      this.emitToast('Deleted entry', 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Delete failed (in use)', 'error');
    }
  }

  private renderRowActions(
    isAdmin: boolean,
    onEdit: () => void,
    onDelete: () => void,
    deleteDisabled: boolean,
    deleteLabel = 'Delete',
  ) {
    if (!isAdmin) return '';
    return html`<td>
      <div style="display:flex;gap:0.35rem">
        <button type="button" class="btn btn-sm" @click=${onEdit}>Edit</button>
        <button
          type="button"
          class="btn btn-danger btn-sm"
          ?disabled=${deleteDisabled}
          title=${deleteDisabled ? 'Cannot delete while referenced by existing models or stock' : deleteLabel}
          @click=${onDelete}
        >
          ${deleteLabel}
        </button>
      </div>
    </td>`;
  }

  protected override render() {
    const s = this.state;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const schemaKeys = Object.keys(CATEGORY_SPEC_SCHEMAS) as SpecSchemaKey[];

    return html`
      <h1 style="margin:0 0 0.85rem;font-size:1.35rem">Taxonomy &amp; Directory</h1>

      <div class="tabs">
        ${(
          [
            ['categories', `Categories (${s.categories.length})`],
            ['manufacturers', `Manufacturers (${s.manufacturers.length})`],
            ['suppliers', `Suppliers (${s.suppliers.length})`],
            ['locations', `Locations (${s.locations.length})`],
            ['signal_types', `Signal Types (${s.signalTypes.length})`],
            ['connector_types', `Connector Types (${s.connectorTypes.length})`],
          ] as const
        ).map(
          ([id, label]) => html`
            <button
              type="button"
              class="btn btn-sm ${this.tab === id ? 'btn-primary' : ''}"
              @click=${() => {
                this.tab = id;
                this.searchQuery = '';
              }}
            >
              ${label}
            </button>
          `,
        )}
      </div>

      ${
        this.tab === 'signal_types' || this.tab === 'connector_types'
          ? html`
              <sm-taxonomy-interconnect
                .store=${this.store}
                .state=${s}
                mode=${this.tab}
                ?isAdmin=${isAdmin}
              ></sm-taxonomy-interconnect>
            `
          : html`
              ${
                isAdmin
                  ? html`
                      <form class="card inline-form" @submit=${this.handleCreate}>
                        <div class="field" style="flex:1 1 200px">
                          <label for="tax-name">
                            New ${this.tab === 'categories' ? 'category' : this.tab.slice(0, -1)}
                            name
                          </label>
                          <input
                            id="tax-name"
                            class="input"
                            required
                            .value=${this.draftName}
                            @input=${(e: Event) =>
                              (this.draftName = (e.target as HTMLInputElement).value)}
                          />
                        </div>
                        ${
                          this.tab === 'categories'
                            ? html`
                                <div class="field">
                                  <label for="tax-schema">Spec Schema</label>
                                  <select
                                    id="tax-schema"
                                    class="select"
                                    .value=${this.draftSchemaKey}
                                    @change=${(e: Event) =>
                                      (this.draftSchemaKey = (e.target as HTMLSelectElement)
                                        .value as SpecSchemaKey | '')}
                                  >
                                    <option value="">None</option>
                                    ${schemaKeys.map(
                                      (k) =>
                                        html`<option value=${k}>
                                          ${CATEGORY_SPEC_SCHEMAS[k].label}
                                        </option>`,
                                    )}
                                  </select>
                                </div>
                                <div class="field">
                                  <label for="tax-track">Default Mode</label>
                                  <select
                                    id="tax-track"
                                    class="select"
                                    .value=${this.draftTracking}
                                    @change=${(e: Event) =>
                                      (this.draftTracking = (e.target as HTMLSelectElement)
                                        .value as TrackingMode)}
                                  >
                                    <option value="serialized">Serialized</option>
                                    <option value="bulk">Bulk</option>
                                    <option value="consumable">Consumable</option>
                                  </select>
                                </div>
                              `
                            : this.tab === 'manufacturers' || this.tab === 'suppliers'
                              ? html`
                                  <div class="field" style="flex:1 1 180px">
                                    <label for="tax-url">Website URL</label>
                                    <input
                                      id="tax-url"
                                      class="input"
                                      placeholder="https://..."
                                      .value=${this.draftUrl}
                                      @input=${(e: Event) =>
                                        (this.draftUrl = (e.target as HTMLInputElement).value)}
                                    />
                                  </div>
                                `
                              : html`
                                  <div style="flex:1 1 200px">
                                    <sm-location-picker
                                      label="Parent Location (optional)"
                                      .locations=${s.locations}
                                      .value=${this.draftParentLocationId}
                                      empty-label="— Top-level —"
                                      @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                                        this.draftParentLocationId = e.detail.value ?? '';
                                      }}
                                    ></sm-location-picker>
                                  </div>
                                  <div class="field" style="flex:1 1 180px">
                                    <label for="tax-notes">Notes</label>
                                    <input
                                      id="tax-notes"
                                      class="input"
                                      placeholder="Optional description…"
                                      .value=${this.draftNotes}
                                      @input=${(e: Event) =>
                                        (this.draftNotes = (e.target as HTMLInputElement).value)}
                                    />
                                  </div>
                                `
                        }
                        <button type="submit" class="btn btn-primary">+ Add</button>
                      </form>
                    `
                  : ''
              }
              ${renderTaxonomyFilterBar({
                isCategories: this.tab === 'categories',
                searchQuery: this.searchQuery,
                onSearch: (v) => (this.searchQuery = v),
              })}

              <div class="table-wrap" tabindex="0">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Details</th>
                      <th scope="col">Usage</th>
                      ${isAdmin ? html`<th scope="col">Actions</th>` : ''}
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      this.tab === 'categories'
                        ? s.categories
                            .filter((c) =>
                              c.name.toLowerCase().includes(this.searchQuery.trim().toLowerCase()),
                            )
                            .map((c) => {
                              const count = s.allModels.filter((m) => m.categoryId === c.id).length;
                              return html`
                                <tr>
                                  <td><strong>${c.name}</strong></td>
                                  <td>
                                    ${
                                      c.specSchemaKey
                                        ? html`<span class="badge">
                                            ${CATEGORY_SPEC_SCHEMAS[c.specSchemaKey].label}
                                          </span> `
                                        : ''
                                    }
                                    <span class="badge">
                                      ${formatTrackingMode(c.defaultTrackingMode)}
                                    </span>
                                    ${
                                      c.defaultPorts.items.length > 0
                                        ? html` <span class="badge">
                                            ${c.defaultPorts.items.length} default
                                            ${c.defaultPorts.items.length === 1 ? 'port' : 'ports'}
                                          </span>`
                                        : ''
                                    }
                                  </td>
                                  <td class="tabular">
                                    ${count} ${count === 1 ? 'model' : 'models'}
                                  </td>
                                  ${this.renderRowActions(
                                    isAdmin,
                                    () => (this.editTarget = { kind: 'category', item: c }),
                                    () => (this.confirmDeleteEntry = { id: c.id, name: c.name }),
                                    count > 0,
                                  )}
                                </tr>
                              `;
                            })
                        : this.tab === 'manufacturers'
                          ? s.manufacturers
                              .filter((m) =>
                                m.name
                                  .toLowerCase()
                                  .includes(this.searchQuery.trim().toLowerCase()),
                              )
                              .map((m) => {
                                const count = s.allModels.filter(
                                  (x) => x.manufacturerId === m.id,
                                ).length;
                                return html`
                                  <tr>
                                    <td><strong>${m.name}</strong></td>
                                    <td>${m.url ?? '—'}</td>
                                    <td class="tabular">
                                      ${count} ${count === 1 ? 'model' : 'models'}
                                    </td>
                                    ${this.renderRowActions(
                                      isAdmin,
                                      () => (this.editTarget = { kind: 'manufacturer', item: m }),
                                      () => (this.confirmDeleteEntry = { id: m.id, name: m.name }),
                                      count > 0,
                                    )}
                                  </tr>
                                `;
                              })
                          : this.tab === 'suppliers'
                            ? s.suppliers
                                .filter((sup) =>
                                  sup.name
                                    .toLowerCase()
                                    .includes(this.searchQuery.trim().toLowerCase()),
                                )
                                .map((sup) => {
                                  const count = s.units.filter(
                                    (u) => u.supplierId === sup.id,
                                  ).length;
                                  return html`
                                    <tr>
                                      <td><strong>${sup.name}</strong></td>
                                      <td>${sup.url ?? (sup.contactInfo || '—')}</td>
                                      <td class="tabular">
                                        ${count} ${count === 1 ? 'unit' : 'units'}
                                      </td>
                                      ${this.renderRowActions(
                                        isAdmin,
                                        () => (this.editTarget = { kind: 'supplier', item: sup }),
                                        () =>
                                          (this.confirmDeleteEntry = {
                                            id: sup.id,
                                            name: sup.name,
                                          }),
                                        count > 0,
                                      )}
                                    </tr>
                                  `;
                                })
                            : sortLocationsHierarchically(s.locations)
                                .filter(({ location: loc }) =>
                                  loc.name
                                    .toLowerCase()
                                    .includes(this.searchQuery.trim().toLowerCase()),
                                )
                                .map(({ location: loc, depth }) => {
                                  const uC = s.units.filter(
                                    (u) => u.homeLocationId === loc.id,
                                  ).length;
                                  const bC = s.bulkStock.filter(
                                    (b) => b.locationId === loc.id,
                                  ).length;
                                  const cC = s.locations.filter(
                                    (c) => c.parentLocationId === loc.id,
                                  ).length;
                                  const inUse = uC > 0 || bC > 0 || cC > 0;
                                  return html`
                                    <tr>
                                      <td
                                        style=${depth > 0 ? `padding-left:${0.75 + depth * 1.1}rem` : ''}
                                      >
                                        ${depth > 0 ? html`<span style="color:var(--sm-text-muted)">↳ </span>` : ''}
                                        <strong>${loc.name}</strong>
                                      </td>
                                      <td>${loc.notes || '—'}</td>
                                      <td class="tabular">
                                        ${uC} ${uC === 1 ? 'unit' : 'units'} · ${bC} bulk
                                        ${bC === 1 ? 'pool' : 'pools'}${cC > 0 ? ` · ${cC} ${cC === 1 ? 'sub-location' : 'sub-locations'}` : ''}
                                      </td>
                                      ${this.renderRowActions(
                                        isAdmin,
                                        () => (this.editTarget = { kind: 'location', item: loc }),
                                        () => {
                                          if (inUse) this.mergeDeleteLocation = loc;
                                          else
                                            this.confirmDeleteEntry = {
                                              id: loc.id,
                                              name: loc.name,
                                            };
                                        },
                                        inUse && s.locations.length < 2,
                                        inUse ? 'Merge & Delete' : 'Delete',
                                      )}
                                    </tr>
                                  `;
                                })
                    }
                  </tbody>
                </table>
              </div>
            `
      }

      <sm-taxonomy-modals
        .store=${this.store}
        .state=${s}
        .editTarget=${this.editTarget}
        .mergeDeleteLocation=${this.mergeDeleteLocation}
        @sm-close-modals=${() => {
          this.editTarget = null;
          this.mergeDeleteLocation = null;
        }}
      ></sm-taxonomy-modals>

      <sm-confirm-dialog
        heading="Delete Taxonomy Entry?"
        message=${
          this.confirmDeleteEntry ? `Permanently delete "${this.confirmDeleteEntry.name}"?` : ''
        }
        confirm-label="Delete"
        danger
        ?open=${this.confirmDeleteEntry !== null}
        @sm-cancel=${() => (this.confirmDeleteEntry = null)}
        @sm-confirm=${() => {
          const id = this.confirmDeleteEntry?.id;
          this.confirmDeleteEntry = null;
          if (id) void this.handleDelete(id);
        }}
      ></sm-confirm-dialog>
    `;
  }
}

if (!customElements.get('sm-taxonomy-view')) {
  customElements.define('sm-taxonomy-view', SmTaxonomyView);
}
