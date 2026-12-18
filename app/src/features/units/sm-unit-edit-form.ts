// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Editable Asset Unit metadata & spec-overrides form (`<sm-unit-edit-form>`)
 * toggled from `/u/:tag` when the admin clicks "Edit Unit".
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  JSON_SCHEMA_VERSION,
  validateParentAssignment,
  type AssetUnit,
  type ItemModel,
  type ModelSpecs,
  type MountKind,
  type UnitStatus,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';
import { formatSpecValue } from '../../lib/formatters.js';
import { rememberLastLocationId, resolveInheritedLocationId } from '../../lib/location-helpers.js';

const formCss = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.8rem;
  }
  .hint {
    font-size: 0.76rem;
    color: var(--sm-text-muted);
    margin-top: 0.2rem;
  }
`;

/** Editable unit form including per-unit AV spec overrides (`<sm-unit-edit-form>`). */
export class SmUnitEditForm extends LitElement {
  public static override styles = [baseControlStyles, formCss];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    unit: { attribute: false },
    model: { attribute: false },
    saving: { state: true },
    draftTag: { state: true },
    draftName: { state: true },
    draftSerial: { state: true },
    draftOrderNumber: { state: true },
    draftStatus: { state: true },
    draftLocationId: { state: true },
    draftParentUnitId: { state: true },
    draftMountKind: { state: true },
    draftSupplierId: { state: true },
    draftPurchaseDate: { state: true },
    draftPurchaseCostCents: { state: true },
    draftWarrantyMonths: { state: true },
    draftWeightOverride: { state: true },
    draftSpecOverrides: { state: true },
    draftNotes: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public unit!: AssetUnit;
  public model: ItemModel | null = null;

  private saving = false;
  private loadedUnitId = '';
  private draftTag = '';
  private draftName = '';
  private draftSerial = '';
  private draftOrderNumber = '';
  private draftStatus: UnitStatus = 'available';
  private draftLocationId = '';
  private draftParentUnitId = '';
  private draftMountKind: MountKind = 'stored';
  private draftSupplierId = '';
  private draftPurchaseDate = '';
  private draftPurchaseCostCents: number | null = null;
  private draftWarrantyMonths = '';
  private draftWeightOverride: number | null = null;
  private draftSpecOverrides: Record<string, unknown> = {};
  private draftNotes = '';

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('unit') && this.unit && this.unit.id !== this.loadedUnitId) {
      this.loadedUnitId = this.unit.id;
      const u = this.unit;
      this.draftTag = u.assetTag;
      this.draftName = u.name ?? '';
      this.draftSerial = u.serial ?? '';
      this.draftOrderNumber = u.orderNumber ?? '';
      this.draftStatus = u.status;
      this.draftLocationId = u.homeLocationId ?? '';
      this.draftParentUnitId = u.parentUnitId ?? '';
      this.draftMountKind = u.mountKind ?? 'stored';
      this.draftSupplierId = u.supplierId ?? '';
      this.draftPurchaseDate = u.purchaseDate ?? '';
      this.draftPurchaseCostCents = u.purchaseCostCents;
      this.draftWarrantyMonths = u.warrantyMonths !== null ? String(u.warrantyMonths) : '';
      this.draftWeightOverride = u.weightGramsOverride;
      this.draftSpecOverrides = { ...u.specOverrides };
      this.draftNotes = u.notes;
    }
  }

  private async handleSave(e: Event): Promise<void> {
    e.preventDefault();
    this.saving = true;
    try {
      const res = await this.store.client.updateUnit(this.unit.id, {
        assetTag: this.draftTag.trim(),
        name: this.draftName.trim() || null,
        serial: this.draftSerial.trim() || null,
        orderNumber: this.draftOrderNumber.trim() || null,
        status: this.draftStatus,
        homeLocationId: this.draftParentUnitId ? null : this.draftLocationId || null,
        parentUnitId: this.draftParentUnitId || null,
        mountKind: this.draftParentUnitId ? this.draftMountKind : null,
        supplierId: this.draftSupplierId || null,
        purchaseDate: this.draftPurchaseDate.trim() || null,
        purchaseCostCents: this.draftPurchaseCostCents,
        warrantyMonths: this.draftWarrantyMonths ? Number(this.draftWarrantyMonths) : null,
        weightGramsOverride: this.draftWeightOverride,
        specOverrides: {
          ...(this.draftSpecOverrides as unknown as ModelSpecs),
          schemaVersion: JSON_SCHEMA_VERSION,
          custom: this.unit.specOverrides.custom ?? {},
        },
        notes: this.draftNotes,
      });
      if (!this.draftParentUnitId && this.draftLocationId) {
        rememberLastLocationId(this.draftLocationId);
      }
      this.dispatchEvent(
        new CustomEvent('sm-unit-saved', {
          detail: { unit: res.unit },
          bubbles: true,
          composed: true,
        }),
      );
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: { message: 'Unit updated', variant: 'success' },
          bubbles: true,
          composed: true,
        }),
      );
    } catch (err) {
      this.dispatchEvent(
        new CustomEvent('sm-toast', {
          detail: {
            message: err instanceof Error ? err.message : 'Failed to update unit',
            variant: 'error',
          },
          bubbles: true,
          composed: true,
        }),
      );
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    const s = this.state;
    const cat = this.model ? s.categories.find((c) => c.id === this.model!.categoryId) : null;
    const schema = cat?.specSchemaKey ? CATEGORY_SPEC_SCHEMAS[cat.specSchemaKey] : null;
    const isNested = Boolean(this.draftParentUnitId);
    const unitsById = new Map(s.units.map((x) => [x.id, x]));
    const parentCandidates = s.units.filter(
      (x) =>
        (x.status !== 'retired' || x.id === this.draftParentUnitId) &&
        validateParentAssignment(this.unit.id, x.id, unitsById).ok,
    );
    const modelSpecsRecord = (this.model?.specs ?? {}) as unknown as Record<string, unknown>;

    return html`
      <form
        class="card"
        @input=${() =>
          this.dispatchEvent(new CustomEvent('sm-dirty', { bubbles: true, composed: true }))}
        @change=${() =>
          this.dispatchEvent(new CustomEvent('sm-dirty', { bubbles: true, composed: true }))}
        @sm-change=${() =>
          this.dispatchEvent(new CustomEvent('sm-dirty', { bubbles: true, composed: true }))}
        @submit=${this.handleSave}
      >
        <div
          style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.8rem;padding-bottom:0.6rem;border-bottom:1px solid var(--sm-border)"
        >
          <h2 style="margin:0;font-size:1.05rem">Edit Unit Details</h2>
          <div style="display:flex;gap:0.45rem">
            <button
              type="button"
              class="btn btn-sm"
              @click=${() =>
                this.dispatchEvent(
                  new CustomEvent('sm-cancel-edit', { bubbles: true, composed: true }),
                )}
            >
              Cancel
            </button>
            <button type="submit" class="btn btn-primary btn-sm" ?disabled=${this.saving}>
              ${this.saving ? 'Saving…' : 'Save Unit'}
            </button>
          </div>
        </div>
        <div class="form-grid">
          <div class="field">
            <label for="u-tag">Asset Tag</label>
            <input
              id="u-tag"
              class="input mono"
              required
              .value=${this.draftTag}
              @input=${(e: Event) => (this.draftTag = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="field">
            <label for="u-name">Custom Name / Label</label>
            <input
              id="u-name"
              class="input"
              .value=${this.draftName}
              @input=${(e: Event) => (this.draftName = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="field">
            <label for="u-serial">Serial Number</label>
            <input
              id="u-serial"
              class="input mono"
              .value=${this.draftSerial}
              @input=${(e: Event) => (this.draftSerial = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="field">
            <label for="u-status">Status</label>
            <select
              id="u-status"
              class="select"
              .value=${this.draftStatus}
              @change=${(e: Event) =>
                (this.draftStatus = (e.target as HTMLSelectElement).value as UnitStatus)}
            >
              <option value="available" ?selected=${this.draftStatus === 'available'}>
                Available
              </option>
              <option value="needs_repair" ?selected=${this.draftStatus === 'needs_repair'}>
                Needs repair
              </option>
              <option value="missing" ?selected=${this.draftStatus === 'missing'}>Missing</option>
              <option value="retired" ?selected=${this.draftStatus === 'retired'}>Retired</option>
            </select>
          </div>
          <div>
            <sm-location-picker
              label="Home Location"
              .locations=${s.locations}
              .value=${isNested ? resolveInheritedLocationId(this.draftParentUnitId, unitsById) : this.draftLocationId}
              ?disabled=${isNested}
              placeholder=${isNested ? 'Inherited from parent container' : 'Search or select…'}
              empty-label=${isNested ? 'Inherited from parent container' : '— Unassigned —'}
              @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                this.draftLocationId = e.detail.value ?? '';
              }}
            ></sm-location-picker>
            ${
              isNested
                ? html`<div class="hint">
                    Home location is inherited from the parent container.
                  </div>`
                : ''
            }
          </div>
          <sm-unit-picker
            label="Parent Container"
            .units=${parentCandidates}
            .models=${s.allModels}
            containers-first
            .value=${this.draftParentUnitId}
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              this.draftParentUnitId = e.detail.value ?? '';
            }}
          ></sm-unit-picker>
          ${
            this.draftParentUnitId
              ? html`
                  <div class="field">
                    <label for="u-mount">Mount Kind</label>
                    <select
                      id="u-mount"
                      class="select"
                      .value=${this.draftMountKind}
                      @change=${(e: Event) =>
                        (this.draftMountKind = (e.target as HTMLSelectElement).value as MountKind)}
                    >
                      <option value="mounted" ?selected=${this.draftMountKind === 'mounted'}>
                        Mounted (racked)
                      </option>
                      <option value="stored" ?selected=${this.draftMountKind === 'stored'}>
                        Stored (in case/bag)
                      </option>
                      <option value="attached" ?selected=${this.draftMountKind === 'attached'}>
                        Attached (accessory/bag)
                      </option>
                    </select>
                  </div>
                `
              : ''
          }
          <sm-supplier-picker
            label="Supplier"
            .suppliers=${s.suppliers}
            .value=${this.draftSupplierId}
            placeholder="Search supplier…"
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              this.draftSupplierId = e.detail.value ?? '';
            }}
          ></sm-supplier-picker>
          <div class="field">
            <label for="u-order">Order Number</label>
            <input
              id="u-order"
              class="input"
              .value=${this.draftOrderNumber}
              @input=${(e: Event) => (this.draftOrderNumber = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="field">
            <label for="u-pdate">Purchase Date</label>
            <input
              id="u-pdate"
              class="input"
              type="date"
              .value=${this.draftPurchaseDate}
              @input=${(e: Event) =>
                (this.draftPurchaseDate = (e.target as HTMLInputElement).value)}
            />
          </div>
          <sm-money-input
            label="Purchase Cost"
            currency=${s.instanceCurrency}
            .valueCents=${this.draftPurchaseCostCents}
            @sm-change=${(e: CustomEvent<{ valueCents: number | null }>) => {
              this.draftPurchaseCostCents = e.detail.valueCents;
            }}
          ></sm-money-input>
          <sm-weight-input
            label="Weight Override"
            unit-system=${s.unitSystem}
            placeholder="Inherit from model"
            .weightGrams=${this.draftWeightOverride}
            @sm-change=${(e: CustomEvent<{ weightGrams: number | null }>) => {
              this.draftWeightOverride = e.detail.weightGrams;
            }}
          ></sm-weight-input>
        </div>

        ${
          schema && schema.fields.length > 0
            ? html`
                <div
                  style="margin-top:0.9rem;padding-top:0.8rem;border-top:1px solid var(--sm-border)"
                >
                  <div style="font-size:0.86rem;font-weight:700;margin-bottom:0.55rem">
                    Unit Spec Overrides (${schema.label})
                  </div>
                  <div class="form-grid">
                    ${schema.fields.map((f) => {
                      const val = this.draftSpecOverrides[f.key];
                      const modelRaw = modelSpecsRecord[f.key];
                      const hasModelDefault =
                        modelRaw !== undefined && modelRaw !== null && modelRaw !== '';
                      const inheritLabel = hasModelDefault
                        ? `Model: ${formatSpecValue(f.key, modelRaw)}`
                        : 'Inherit from model';
                      const opts =
                        f.key === 'standType'
                          ? this.state.standTypes.map((st) => ({ value: st.id, label: st.label }))
                          : f.allowedValues?.map((ev) => ({
                              value: ev,
                              label: formatSpecValue(f.key, ev),
                            }));
                      if (opts && opts.length > 0) {
                        return html`
                          <div class="field">
                            <label for="ov-${f.key}">${f.label}</label>
                            <select
                              id="ov-${f.key}"
                              class="select"
                              .value=${val == null ? '' : String(val)}
                              @change=${(e: Event) => {
                                const v = (e.target as HTMLSelectElement).value;
                                this.draftSpecOverrides = {
                                  ...this.draftSpecOverrides,
                                  [f.key]: v || undefined,
                                };
                              }}
                            >
                              <option value="" ?selected=${val == null || val === ''}>
                                ${inheritLabel}
                              </option>
                              ${opts.map(
                                (opt) =>
                                  html`<option
                                    value=${opt.value}
                                    ?selected=${String(val) === opt.value}
                                  >
                                    ${opt.label}
                                  </option>`,
                              )}
                            </select>
                          </div>
                        `;
                      }
                      if (f.valueType === 'boolean') {
                        const strVal = val === true ? 'true' : val === false ? 'false' : '';
                        return html`
                          <div class="field">
                            <label for="ov-${f.key}">${f.label}</label>
                            <select
                              id="ov-${f.key}"
                              class="select"
                              .value=${strVal}
                              @change=${(e: Event) => {
                                const v = (e.target as HTMLSelectElement).value;
                                this.draftSpecOverrides = {
                                  ...this.draftSpecOverrides,
                                  [f.key]: v === '' ? undefined : v === 'true',
                                };
                              }}
                            >
                              <option value="" ?selected=${strVal === ''}>${inheritLabel}</option>
                              <option value="true" ?selected=${strVal === 'true'}>Yes</option>
                              <option value="false" ?selected=${strVal === 'false'}>No</option>
                            </select>
                          </div>
                        `;
                      }
                      return html`
                        <div class="field">
                          <label for="ov-${f.key}">${f.label}</label>
                          <input
                            id="ov-${f.key}"
                            class="input ${f.valueType === 'number' ? 'tabular' : ''}"
                            type=${f.valueType === 'number' ? 'number' : 'text'}
                            step="any"
                            placeholder=${inheritLabel}
                            .value=${
                              val === undefined || val === null
                                ? ''
                                : Array.isArray(val)
                                  ? val.join(', ')
                                  : String(val)
                            }
                            @input=${(e: Event) => {
                              const raw = (e.target as HTMLInputElement).value;
                              this.draftSpecOverrides = {
                                ...this.draftSpecOverrides,
                                [f.key]:
                                  raw === ''
                                    ? undefined
                                    : f.valueType === 'number'
                                      ? Number(raw)
                                      : f.valueType === 'string[]'
                                        ? raw
                                            .split(',')
                                            .map((x) => x.trim())
                                            .filter(Boolean)
                                        : raw,
                              };
                            }}
                          />
                        </div>
                      `;
                    })}
                  </div>
                </div>
              `
            : ''
        }

        <div class="field" style="margin-top:0.8rem">
          <label for="u-notes">Notes</label>
          <textarea
            id="u-notes"
            class="textarea"
            rows="3"
            .value=${this.draftNotes}
            @input=${(e: Event) => (this.draftNotes = (e.target as HTMLTextAreaElement).value)}
          ></textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:0.85rem">
          <button
            type="button"
            class="btn"
            @click=${() =>
              this.dispatchEvent(
                new CustomEvent('sm-cancel-edit', { bubbles: true, composed: true }),
              )}
          >
            Cancel
          </button>
          <button type="submit" class="btn btn-primary" ?disabled=${this.saving}>
            ${this.saving ? 'Saving…' : 'Save Unit'}
          </button>
        </div>
      </form>
    `;
  }
}

if (!customElements.get('sm-unit-edit-form')) {
  customElements.define('sm-unit-edit-form', SmUnitEditForm);
}
