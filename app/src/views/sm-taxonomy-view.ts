// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * 4-tab Taxonomy Manager (`/taxonomy`, `<sm-taxonomy-view>`) for admin CRUD on
 * Categories, Manufacturers, Suppliers, and Locations (including P1 location merge).
 */

import { CATEGORY_SPEC_SCHEMAS, type SpecSchemaKey, type TrackingMode } from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import './sm-taxonomy-interconnect.js';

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

/** Admin CRUD workspace for Categories, Manufacturers, Suppliers, and Locations. */
export class SmTaxonomyView extends LitElement {
  public static override styles = [baseControlStyles, taxCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    initialTab: { type: String },
    tab: { state: true },
    draftName: { state: true },
    draftSchemaKey: { state: true },
    draftTracking: { state: true },
    draftUrl: { state: true },
    draftNotes: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public initialTab = '';

  private tab: TaxTab = 'categories';
  private draftName = '';
  private draftSchemaKey: SpecSchemaKey | '' = '';
  private draftTracking: TrackingMode = 'serialized';
  private draftUrl = '';
  private draftNotes = '';

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (
      changed.has('initialTab') &&
      (this.initialTab === 'categories' ||
        this.initialTab === 'manufacturers' ||
        this.initialTab === 'suppliers' ||
        this.initialTab === 'locations' ||
        this.initialTab === 'signal_types' ||
        this.initialTab === 'connector_types')
    ) {
      this.tab = this.initialTab;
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
          notes: this.draftNotes.trim(),
        });
      }
      this.draftName = '';
      this.draftUrl = '';
      this.draftNotes = '';
      await this.store.refreshAll();
      this.emitToast(`Added ${name}`, 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Create failed', 'error');
    }
  }

  private async handleDelete(id: string): Promise<void> {
    try {
      if (this.tab === 'categories') await this.store.client.deleteCategory(id);
      else if (this.tab === 'manufacturers') await this.store.client.deleteManufacturer(id);
      else if (this.tab === 'suppliers') await this.store.client.deleteSupplier(id);
      else await this.store.client.deleteLocation(id);
      await this.store.refreshAll();
      this.emitToast('Deleted entry', 'info');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Delete failed (in use)', 'error');
    }
  }

  protected override render() {
    const s = this.state;
    const isAdmin = s.user?.role === 'admin' && !s.offlineMode;
    const schemaKeys = Object.keys(CATEGORY_SPEC_SCHEMAS) as SpecSchemaKey[];

    return html`
      <h1 style="margin:0 0 0.85rem;font-size:1.35rem">Taxonomy &amp; Directory</h1>

      <div class="tabs">
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'categories' ? 'btn-primary' : ''}"
          @click=${() => (this.tab = 'categories')}
        >
          Categories (${s.categories.length})
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'manufacturers' ? 'btn-primary' : ''}"
          @click=${() => (this.tab = 'manufacturers')}
        >
          Manufacturers (${s.manufacturers.length})
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'suppliers' ? 'btn-primary' : ''}"
          @click=${() => (this.tab = 'suppliers')}
        >
          Suppliers (${s.suppliers.length})
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'locations' ? 'btn-primary' : ''}"
          @click=${() => (this.tab = 'locations')}
        >
          Locations (${s.locations.length})
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'signal_types' ? 'btn-primary' : ''}"
          @click=${() => (this.tab = 'signal_types')}
        >
          Signal Types (${s.signalTypes.length})
        </button>
        <button
          type="button"
          class="btn btn-sm ${this.tab === 'connector_types' ? 'btn-primary' : ''}"
          @click=${() => (this.tab = 'connector_types')}
        >
          Connector Types (${s.connectorTypes.length})
        </button>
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
                          <label for="tax-name">New ${this.tab.slice(0, -1)} name</label>
                          <input
                            id="tax-name"
                            class="input"
                            required
                            .value=${this.draftName}
                            @input=${(e: Event) => (this.draftName = (e.target as HTMLInputElement).value)}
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
                                    ${schemaKeys.map((k) => html`<option value=${k}>${k}</option>`)}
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
                              : ''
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
                      <th scope="col">Name</th>
                      <th scope="col">Details</th>
                      <th scope="col">Usage</th>
                      ${isAdmin ? html`<th scope="col">Action</th>` : ''}
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      this.tab === 'categories'
                        ? s.categories.map((c) => {
                            const count = s.models.filter((m) => m.categoryId === c.id).length;
                            return html`
                              <tr>
                                <td><strong>${c.name}</strong></td>
                                <td>
                                  ${
                                    isAdmin
                                      ? html`<select
                                          class="select"
                                          style="width:auto;padding:0.2rem 0.4rem;font-size:0.8rem"
                                          aria-label="Spec schema for ${c.name}"
                                          .value=${c.specSchemaKey ?? ''}
                                          @change=${async (e: Event) => {
                                            const nextKey =
                                              (e.target as HTMLSelectElement).value || null;
                                            await this.store.client.updateCategory(c.id, {
                                              specSchemaKey: nextKey,
                                            });
                                            await this.store.refreshAll();
                                            this.emitToast(
                                              `Updated schema for ${c.name}`,
                                              'success',
                                            );
                                          }}
                                        >
                                          <option value="" ?selected=${!c.specSchemaKey}>
                                            — None —
                                          </option>
                                          ${schemaKeys.map(
                                            (k) =>
                                              html`<option
                                                value=${k}
                                                ?selected=${c.specSchemaKey === k}
                                              >
                                                ${k}
                                              </option>`,
                                          )}
                                        </select> `
                                      : c.specSchemaKey
                                        ? html`<span class="badge">${c.specSchemaKey}</span> `
                                        : ''
                                  }
                                  <span class="badge">${c.defaultTrackingMode}</span>
                                </td>
                                <td class="tabular">${count} models</td>
                                ${
                                  isAdmin
                                    ? html`<td>
                                        <button
                                          type="button"
                                          class="btn btn-danger btn-sm"
                                          ?disabled=${count > 0}
                                          @click=${() => void this.handleDelete(c.id)}
                                        >
                                          Delete
                                        </button>
                                      </td>`
                                    : ''
                                }
                              </tr>
                            `;
                          })
                        : this.tab === 'manufacturers'
                          ? s.manufacturers.map((m) => {
                              const count = s.models.filter(
                                (x) => x.manufacturerId === m.id,
                              ).length;
                              return html`
                                <tr>
                                  <td><strong>${m.name}</strong></td>
                                  <td>${m.url ?? '—'}</td>
                                  <td class="tabular">${count} models</td>
                                  ${
                                    isAdmin
                                      ? html`<td>
                                          <button
                                            type="button"
                                            class="btn btn-danger btn-sm"
                                            ?disabled=${count > 0}
                                            @click=${() => void this.handleDelete(m.id)}
                                          >
                                            Delete
                                          </button>
                                        </td>`
                                      : ''
                                  }
                                </tr>
                              `;
                            })
                          : this.tab === 'suppliers'
                            ? s.suppliers.map((sup) => {
                                const count = s.units.filter((u) => u.supplierId === sup.id).length;
                                return html`
                                  <tr>
                                    <td><strong>${sup.name}</strong></td>
                                    <td>${sup.url ?? sup.contactInfo ?? '—'}</td>
                                    <td class="tabular">${count} units</td>
                                    ${
                                      isAdmin
                                        ? html`<td>
                                            <button
                                              type="button"
                                              class="btn btn-danger btn-sm"
                                              ?disabled=${count > 0}
                                              @click=${() => void this.handleDelete(sup.id)}
                                            >
                                              Delete
                                            </button>
                                          </td>`
                                        : ''
                                    }
                                  </tr>
                                `;
                              })
                            : s.locations.map((loc) => {
                                const uCount = s.units.filter(
                                  (u) => u.homeLocationId === loc.id,
                                ).length;
                                const bCount = s.bulkStock.filter(
                                  (b) => b.locationId === loc.id,
                                ).length;
                                return html`
                                  <tr>
                                    <td><strong>${loc.name}</strong></td>
                                    <td>${loc.notes || '—'}</td>
                                    <td class="tabular">${uCount} units · ${bCount} bulk pools</td>
                                    ${
                                      isAdmin
                                        ? html`<td>
                                            <button
                                              type="button"
                                              class="btn btn-danger btn-sm"
                                              ?disabled=${uCount > 0 || bCount > 0}
                                              @click=${() => void this.handleDelete(loc.id)}
                                            >
                                              Delete
                                            </button>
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
            `
      }
    `;
  }
}

if (!customElements.get('sm-taxonomy-view')) {
  customElements.define('sm-taxonomy-view', SmTaxonomyView);
}
