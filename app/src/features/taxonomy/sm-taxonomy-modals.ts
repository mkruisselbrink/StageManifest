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
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { renderLocationMergeModal } from './taxonomy-merge-modal.js';
import { taxonomyModalsCss } from './sm-taxonomy-modals.css.js';
import '@stagemanifest/ui/define/sm-location-picker';
import '@stagemanifest/ui/define/sm-port-list-editor';
import '@stagemanifest/ui/define/sm-modal';

/** Union describing an entity open for editing in `<sm-taxonomy-modals>`. */
export type TaxonomyEditTarget =
  | { readonly kind: 'category'; readonly item: Category }
  | { readonly kind: 'manufacturer'; readonly item: Manufacturer }
  | { readonly kind: 'supplier'; readonly item: Supplier }
  | { readonly kind: 'location'; readonly item: Location };

/** Modals for editing taxonomy items and deleting/merging locations (`<sm-taxonomy-modals>`). */
export class SmTaxonomyModals extends LitElement {
  public static override styles = [baseControlStyles, taxonomyModalsCss];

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
        await this.store.client.taxonomy.updateCategory(t.item.id, {
          name: this.draftName.trim(),
          specSchemaKey: this.draftSchemaKey || null,
          defaultTrackingMode: this.draftTracking,
          defaultPorts: {
            schemaVersion: JSON_SCHEMA_VERSION,
            items: this.draftSchemaKey === 'cable' ? [] : this.draftDefaultPorts,
          },
        });
      } else if (t.kind === 'manufacturer') {
        await this.store.client.taxonomy.updateManufacturer(t.item.id, {
          name: this.draftName.trim(),
          url: this.draftUrl.trim() || null,
          notes: this.draftNotes.trim(),
        });
      } else if (t.kind === 'supplier') {
        await this.store.client.taxonomy.updateSupplier(t.item.id, {
          name: this.draftName.trim(),
          url: this.draftUrl.trim() || null,
          contactInfo: this.draftContact.trim(),
          notes: this.draftNotes.trim(),
        });
      } else {
        await this.store.client.taxonomy.updateLocation(t.item.id, {
          name: this.draftName.trim(),
          parentLocationId: this.draftParentLocationId || null,
          notes: this.draftNotes.trim(),
        });
      }
      await this.store.refresh(
        'categories',
        'manufacturers',
        'suppliers',
        'locations',
        'models',
        'units',
        'bulkStock',
      );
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

  private async handleApplyDefaultPorts(): Promise<void> {
    if (!this.editTarget || this.editTarget.kind !== 'category') return;
    if (this.draftSchemaKey === 'cable' || this.draftDefaultPorts.length === 0 || this.saving) {
      return;
    }
    this.saving = true;
    try {
      const catId = this.editTarget.item.id;
      await this.store.client.taxonomy.updateCategory(catId, {
        name: this.draftName.trim() || this.editTarget.item.name,
        specSchemaKey: this.draftSchemaKey || null,
        defaultTrackingMode: this.draftTracking,
        defaultPorts: {
          schemaVersion: JSON_SCHEMA_VERSION,
          items: this.draftDefaultPorts,
        },
      });
      const { updatedCount } = await this.store.client.taxonomy.applyCategoryDefaultPorts(catId);
      await this.store.refresh(
        'categories',
        'manufacturers',
        'suppliers',
        'locations',
        'models',
        'units',
        'bulkStock',
      );
      this.emit('sm-toast', {
        message:
          updatedCount > 0
            ? `Applied default ports to ${updatedCount} ${updatedCount === 1 ? 'model' : 'models'}`
            : 'All models in this category already have ports configured',
        variant: updatedCount > 0 ? 'success' : 'info',
      });
    } catch (err) {
      this.emit('sm-toast', {
        message: err instanceof Error ? err.message : 'Failed to apply default ports',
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
      await this.store.client.taxonomy.deleteLocation(
        this.mergeDeleteLocation.id,
        this.mergeTargetId,
      );
      await this.store.refresh(
        'categories',
        'manufacturers',
        'suppliers',
        'locations',
        'models',
        'units',
        'bulkStock',
      );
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
    const showCatPorts = t?.kind === 'category' && this.draftSchemaKey !== 'cable';
    const schemaStarterPorts =
      t?.kind === 'category' && this.draftSchemaKey
        ? getDefaultPortsForSchema(this.draftSchemaKey).items
        : [];
    const modelsWithoutPortsCount =
      t?.kind === 'category'
        ? this.state.allModels.filter(
            (m) => m.categoryId === t.item.id && (m.ports?.items?.length ?? 0) === 0,
          ).length
        : 0;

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
                            ${
                              this.draftDefaultPorts.length > 0 && modelsWithoutPortsCount > 0
                                ? html`
                                    <div class="cat-ports-apply">
                                      <span>
                                        ${modelsWithoutPortsCount} existing
                                        ${modelsWithoutPortsCount === 1 ? 'model has' : 'models have'}
                                        no physical ports yet.
                                      </span>
                                      <button
                                        type="button"
                                        class="btn btn-sm"
                                        ?disabled=${this.saving}
                                        @click=${() => void this.handleApplyDefaultPorts()}
                                      >
                                        Apply to ${modelsWithoutPortsCount}
                                        ${modelsWithoutPortsCount === 1 ? 'model' : 'models'} with
                                        no ports
                                      </button>
                                    </div>
                                  `
                                : ''
                            }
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

      ${renderLocationMergeModal({
        state: this.state,
        location: this.mergeDeleteLocation,
        mergeTargetId: this.mergeTargetId,
        saving: this.saving,
        onTargetChange: (nextId) => {
          this.mergeTargetId = nextId;
        },
        onSubmit: (e) => void this.handleMergeDelete(e),
        onClose: () => this.emit('sm-close-modals'),
      })}
    `;
  }
}

if (!customElements.get('sm-taxonomy-modals')) {
  customElements.define('sm-taxonomy-modals', SmTaxonomyModals);
}
