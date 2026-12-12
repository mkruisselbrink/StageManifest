// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Edit and Location Merge-Delete modals (`<sm-taxonomy-modals>`) used by
 * `<sm-taxonomy-view>`.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  getDefaultPortsForSchema,
  JSON_SCHEMA_VERSION,
  type Category,
  type Location,
  type Manufacturer,
  type ModelPort,
  type SpecSchemaKey,
  type Supplier,
  type TrackingMode,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';

const modalExtraCss = css`
  .cat-ports-box {
    border-top: 1px solid var(--sm-border);
    padding-top: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .cat-ports-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .cat-ports-head strong {
    font-size: 0.9rem;
  }
  .cat-ports-hint {
    margin: 0;
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }
`;

/** Union describing an entity open for editing in `<sm-taxonomy-modals>`. */
export type TaxonomyEditTarget =
  | { readonly kind: 'category'; readonly item: Category }
  | { readonly kind: 'manufacturer'; readonly item: Manufacturer }
  | { readonly kind: 'supplier'; readonly item: Supplier }
  | { readonly kind: 'location'; readonly item: Location };

/** Modals for editing taxonomy items and deleting/merging locations (`<sm-taxonomy-modals>`). */
export class SmTaxonomyModals extends LitElement {
  public static override styles = [baseControlStyles, modalExtraCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    editTarget: { attribute: false },
    mergeDeleteLocation: { attribute: false },
    draftName: { state: true },
    draftUrl: { state: true },
    draftContact: { state: true },
    draftNotes: { state: true },
    draftParentLocationId: { state: true },
    draftSchemaKey: { state: true },
    draftTracking: { state: true },
    draftDefaultPorts: { state: true },
    mergeTargetId: { state: true },
    saving: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public editTarget: TaxonomyEditTarget | null = null;
  public mergeDeleteLocation: Location | null = null;

  private draftName = '';
  private draftUrl = '';
  private draftContact = '';
  private draftNotes = '';
  private draftParentLocationId = '';
  private draftSchemaKey: SpecSchemaKey | '' = '';
  private draftTracking: TrackingMode = 'serialized';
  private draftDefaultPorts: ModelPort[] = [];
  private mergeTargetId = '';
  private saving = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('editTarget') && this.editTarget) {
      const t = this.editTarget;
      this.draftName = t.item.name;
      if (t.kind === 'category') {
        this.draftSchemaKey = t.item.specSchemaKey ?? '';
        this.draftTracking = t.item.defaultTrackingMode;
        this.draftDefaultPorts = [...(t.item.defaultPorts?.items ?? [])];
      } else if (t.kind === 'manufacturer') {
        this.draftUrl = t.item.url ?? '';
        this.draftNotes = t.item.notes;
      } else if (t.kind === 'supplier') {
        this.draftUrl = t.item.url ?? '';
        this.draftContact = t.item.contactInfo;
        this.draftNotes = t.item.notes;
      } else {
        this.draftNotes = t.item.notes;
        this.draftParentLocationId = t.item.parentLocationId ?? '';
      }
    }
    if (changed.has('mergeDeleteLocation') && this.mergeDeleteLocation) {
      const firstOther = this.state.locations.find((l) => l.id !== this.mergeDeleteLocation!.id);
      this.mergeTargetId = firstOther?.id ?? '';
    }
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private async handleSaveEdit(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.editTarget || !this.draftName.trim()) return;
    this.saving = true;
    try {
      const t = this.editTarget;
      if (t.kind === 'category') {
        await this.store.client.updateCategory(t.item.id, {
          name: this.draftName.trim(),
          specSchemaKey: this.draftSchemaKey || null,
          defaultTrackingMode: this.draftTracking,
          defaultPorts: {
            schemaVersion: JSON_SCHEMA_VERSION,
            items: this.draftSchemaKey === 'cable' ? [] : this.draftDefaultPorts,
          },
        });
      } else if (t.kind === 'manufacturer') {
        await this.store.client.updateManufacturer(t.item.id, {
          name: this.draftName.trim(),
          url: this.draftUrl.trim() || null,
          notes: this.draftNotes.trim(),
        });
      } else if (t.kind === 'supplier') {
        await this.store.client.updateSupplier(t.item.id, {
          name: this.draftName.trim(),
          url: this.draftUrl.trim() || null,
          contactInfo: this.draftContact.trim(),
          notes: this.draftNotes.trim(),
        });
      } else {
        await this.store.client.updateLocation(t.item.id, {
          name: this.draftName.trim(),
          parentLocationId: this.draftParentLocationId || null,
          notes: this.draftNotes.trim(),
        });
      }
      await this.store.refreshAll();
      this.emit('sm-toast', { message: `Updated ${this.draftName.trim()}`, variant: 'success' });
      this.emit('sm-close-modals');
    } catch (err) {
      this.emit('sm-toast', {
        message: err instanceof Error ? err.message : 'Update failed',
        variant: 'error',
      });
    } finally {
      this.saving = false;
    }
  }

  private async handleMergeDelete(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.mergeDeleteLocation || !this.mergeTargetId) return;
    this.saving = true;
    try {
      await this.store.client.deleteLocation(this.mergeDeleteLocation.id, this.mergeTargetId);
      await this.store.refreshAll();
      this.emit('sm-toast', {
        message: `Merged & deleted location "${this.mergeDeleteLocation.name}"`,
        variant: 'info',
      });
      this.emit('sm-close-modals');
    } catch (err) {
      this.emit('sm-toast', {
        message: err instanceof Error ? err.message : 'Merge & delete failed',
        variant: 'error',
      });
    } finally {
      this.saving = false;
    }
  }

  private getDescendantLocationIds(rootId: string): Set<string> {
    const blocked = new Set<string>([rootId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const l of this.state.locations) {
        if (l.parentLocationId && blocked.has(l.parentLocationId) && !blocked.has(l.id)) {
          blocked.add(l.id);
          grew = true;
        }
      }
    }
    return blocked;
  }

  protected override render() {
    const schemaKeys = Object.keys(CATEGORY_SPEC_SCHEMAS) as SpecSchemaKey[];
    const t = this.editTarget;
    const validParentLocs =
      t?.kind === 'location'
        ? (() => {
            const blocked = this.getDescendantLocationIds(t.item.id);
            return this.state.locations.filter((l) => !blocked.has(l.id));
          })()
        : [];
    const otherLocs = this.mergeDeleteLocation
      ? this.state.locations.filter((l) => l.id !== this.mergeDeleteLocation!.id)
      : [];
    const mergeImpact = this.mergeDeleteLocation
      ? {
          units: this.state.units.filter((u) => u.homeLocationId === this.mergeDeleteLocation!.id)
            .length,
          bulk: this.state.bulkStock.filter((b) => b.locationId === this.mergeDeleteLocation!.id)
            .length,
          children: this.state.locations.filter(
            (l) => l.parentLocationId === this.mergeDeleteLocation!.id,
          ).length,
        }
      : { units: 0, bulk: 0, children: 0 };
    const impactParts = [
      mergeImpact.units > 0
        ? `${mergeImpact.units} ${mergeImpact.units === 1 ? 'unit' : 'units'}`
        : '',
      mergeImpact.bulk > 0
        ? `${mergeImpact.bulk} bulk ${mergeImpact.bulk === 1 ? 'pool' : 'pools'}`
        : '',
      mergeImpact.children > 0
        ? `${mergeImpact.children} ${mergeImpact.children === 1 ? 'sub-location' : 'sub-locations'}`
        : '',
    ].filter(Boolean);

    const showCatPorts = t?.kind === 'category' && this.draftSchemaKey !== 'cable';
    const schemaStarterPorts =
      t?.kind === 'category' && this.draftSchemaKey
        ? getDefaultPortsForSchema(this.draftSchemaKey).items
        : [];

    return html`
      <sm-modal
        heading=${t ? `Edit ${t.kind.charAt(0).toUpperCase() + t.kind.slice(1)}` : 'Edit'}
        style=${showCatPorts ? '--sm-modal-max-width:760px' : ''}
        ?open=${t !== null}
        @sm-close=${() => this.emit('sm-close-modals')}
      >
        <form
          id="tax-edit-form"
          style="display:flex;flex-direction:column;gap:0.75rem"
          @submit=${this.handleSaveEdit}
        >
          <div class="field">
            <label for="te-name">Name</label>
            <input
              id="te-name"
              class="input"
              required
              .value=${this.draftName}
              @input=${(e: Event) => (this.draftName = (e.target as HTMLInputElement).value)}
            />
          </div>
          ${
            t?.kind === 'category'
              ? html`
                  <div class="field">
                    <label for="te-schema">Spec Schema</label>
                    <select
                      id="te-schema"
                      class="select"
                      .value=${this.draftSchemaKey}
                      @change=${(e: Event) => {
                        const nextKey = (e.target as HTMLSelectElement).value as SpecSchemaKey | '';
                        this.draftSchemaKey = nextKey;
                        if (nextKey === 'cable') {
                          this.draftDefaultPorts = [];
                        } else if (this.draftDefaultPorts.length === 0) {
                          this.draftDefaultPorts = [
                            ...getDefaultPortsForSchema(nextKey || null).items,
                          ];
                        }
                      }}
                    >
                      <option value="">None</option>
                      ${schemaKeys.map(
                        (k) => html`
                          <option value=${k} ?selected=${this.draftSchemaKey === k}>
                            ${CATEGORY_SPEC_SCHEMAS[k].label}
                          </option>
                        `,
                      )}
                    </select>
                  </div>
                  <div class="field">
                    <label for="te-track">Default Tracking Mode</label>
                    <select
                      id="te-track"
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
                  ${
                    showCatPorts
                      ? html`
                          <div class="cat-ports-box">
                            <div class="cat-ports-head">
                              <strong>Default Physical I/O Ports</strong>
                              ${
                                schemaStarterPorts.length > 0
                                  ? html`<button
                                      type="button"
                                      class="btn btn-sm"
                                      @click=${() => {
                                        this.draftDefaultPorts = [...schemaStarterPorts];
                                      }}
                                    >
                                      Load schema defaults
                                    </button>`
                                  : ''
                              }
                            </div>
                            <p class="cat-ports-hint">
                              Pre-populated onto newly created models in this category (editable per
                              model; existing models are unaffected).
                            </p>
                            <sm-port-list-editor
                              editing
                              empty-text="No default ports configured for this category."
                              .ports=${this.draftDefaultPorts}
                              .signalTypes=${this.state.signalTypes}
                              .connectorTypes=${this.state.connectorTypes}
                              @sm-ports-change=${(
                                e: CustomEvent<{ ports: readonly ModelPort[] }>,
                              ) => {
                                e.stopPropagation();
                                this.draftDefaultPorts = [...e.detail.ports];
                              }}
                            ></sm-port-list-editor>
                          </div>
                        `
                      : ''
                  }
                `
              : ''
          }
          ${
            t?.kind === 'manufacturer' || t?.kind === 'supplier'
              ? html`
                  <div class="field">
                    <label for="te-url">Website URL</label>
                    <input
                      id="te-url"
                      class="input"
                      placeholder="https://..."
                      .value=${this.draftUrl}
                      @input=${(e: Event) => (this.draftUrl = (e.target as HTMLInputElement).value)}
                    />
                  </div>
                `
              : ''
          }
          ${
            t?.kind === 'supplier'
              ? html`
                  <div class="field">
                    <label for="te-contact">Contact Info</label>
                    <input
                      id="te-contact"
                      class="input"
                      .value=${this.draftContact}
                      @input=${(e: Event) =>
                        (this.draftContact = (e.target as HTMLInputElement).value)}
                    />
                  </div>
                `
              : ''
          }
          ${
            t?.kind === 'location'
              ? html`
                  <sm-location-picker
                    label="Parent Location (optional)"
                    .locations=${validParentLocs}
                    .value=${this.draftParentLocationId}
                    empty-label="— Top-level location —"
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      this.draftParentLocationId = e.detail.value ?? '';
                    }}
                  ></sm-location-picker>
                `
              : ''
          }
          ${
            t && t.kind !== 'category'
              ? html`
                  <div class="field">
                    <label for="te-notes">Notes</label>
                    <textarea
                      id="te-notes"
                      class="textarea"
                      rows="3"
                      .value=${this.draftNotes}
                      @input=${(e: Event) =>
                        (this.draftNotes = (e.target as HTMLTextAreaElement).value)}
                    ></textarea>
                  </div>
                `
              : ''
          }
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${() => this.emit('sm-close-modals')}>
            Cancel
          </button>
          <button
            type="submit"
            form="tax-edit-form"
            class="btn btn-primary"
            ?disabled=${this.saving}
          >
            ${this.saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </sm-modal>

      <sm-modal
        heading=${
          this.mergeDeleteLocation
            ? `Merge & Delete "${this.mergeDeleteLocation.name}"`
            : 'Merge & Delete Location'
        }
        ?open=${this.mergeDeleteLocation !== null}
        @sm-close=${() => this.emit('sm-close-modals')}
      >
        <form
          id="loc-merge-form"
          style="display:flex;flex-direction:column;gap:0.75rem"
          @submit=${this.handleMergeDelete}
        >
          <p style="margin:0;font-size:0.88rem">
            ${
              impactParts.length > 0
                ? html`Deleting <strong>${this.mergeDeleteLocation?.name}</strong> will move
                    <strong>${impactParts.join(', ')}</strong> into the selected destination
                    location.`
                : 'Select a destination location to receive reassigned items before deleting.'
            }
          </p>
          <sm-location-picker
            label="Merge into Location"
            .locations=${otherLocs}
            .value=${this.mergeTargetId}
            .allowEmpty=${false}
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              this.mergeTargetId = e.detail.value ?? '';
            }}
          ></sm-location-picker>
        </form>
        <div slot="footer">
          <button type="button" class="btn" @click=${() => this.emit('sm-close-modals')}>
            Cancel
          </button>
          <button
            type="submit"
            form="loc-merge-form"
            class="btn btn-danger"
            ?disabled=${this.saving || !this.mergeTargetId}
          >
            ${this.saving ? 'Merging…' : 'Merge & Delete'}
          </button>
        </div>
      </sm-modal>
    `;
  }
}

if (!customElements.get('sm-taxonomy-modals')) {
  customElements.define('sm-taxonomy-modals', SmTaxonomyModals);
}
