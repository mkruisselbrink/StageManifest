// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Structured AV Specs, Interconnect, Physical Ports & Cable/RF Readiness tab
 * (`<sm-model-specs-tab>`) supporting read-only display by default and edit mode.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  deriveInterconnectCapabilities,
  deriveInterconnectKindLabel,
  extractModelPowerProfile,
  getPortSignals,
  getRequirementLabel,
  JSON_SCHEMA_VERSION,
  type Category,
  type InterconnectSpec,
  type ItemModel,
  type ModelCapability,
  type ModelPort,
  type ModelRequirement,
  type ModelSpecs,
  type SpecCustomValue,
} from '@stagemanifest/core';
import type { AppStateSnapshot, AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { html, LitElement } from 'lit';
import { formatSpecValue } from '../formatters.js';
import './sm-model-ports-panel.js';
import './sm-model-readiness-panel.js';
import { modelSpecsStyles } from './sm-model-specs-tab.css.js';

/** Category-aware AV specs, interconnect, ports, and readiness tab (`<sm-model-specs-tab>`). */
export class SmModelSpecsTab extends LitElement {
  public static override styles = [baseControlStyles, modelSpecsStyles];

  public static override properties = {
    store: { attribute: false },
    state: { attribute: false },
    model: { attribute: false },
    category: { attribute: false },
    canEdit: { type: Boolean },
    editing: { type: Boolean },
    draftSpecs: { state: true },
    draftCustom: { state: true },
    draftInterconnect: { state: true },
    draftPorts: { state: true },
    draftReqs: { state: true },
    draftProvides: { state: true },
    saving: { state: true },
    showAcRatings: { state: true },
  };

  public store!: AppStateStore;
  public state!: AppStateSnapshot;
  public model!: ItemModel;
  public category: Category | null = null;
  public canEdit = false;
  public editing = false;

  private draftSpecs: Record<string, unknown> = {};
  private draftCustom: Record<string, SpecCustomValue> = {};
  private draftInterconnect: InterconnectSpec | undefined = undefined;
  private draftPorts: ModelPort[] = [];
  private draftReqs: ModelRequirement[] = [];
  private draftProvides: ModelCapability[] = [];
  private saving = false;
  private showAcRatings = false;
  private loadedModelId = '';
  private wasEditing = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    const enteringEdit = !this.wasEditing && this.editing;
    const exitingEdit = this.wasEditing && !this.editing;
    this.wasEditing = this.editing;
    if (
      this.model &&
      (this.model.id !== this.loadedModelId ||
        enteringEdit ||
        exitingEdit ||
        (!this.editing && changed.has('model')))
    ) {
      this.loadedModelId = this.model.id;
      this.showAcRatings = false;
      this.draftSpecs = { ...this.model.specs };
      this.draftCustom = { ...(this.model.specs.custom ?? {}) };
      this.draftInterconnect = this.model.specs.interconnect;
      this.draftPorts = [...this.model.ports.items];
      this.draftReqs = [...this.model.requirements.items];
      this.draftProvides = [...this.model.provides.items];
    }
  }

  private markDirty(): void {
    this.dispatchEvent(new CustomEvent('sm-dirty', { bubbles: true, composed: true }));
  }

  private emitToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent('sm-toast', { detail: { message, variant }, bubbles: true, composed: true }),
    );
  }

  private async handleSave(): Promise<void> {
    this.saving = true;
    try {
      const specs: ModelSpecs = {
        ...(this.draftSpecs as unknown as ModelSpecs),
        ...(this.draftInterconnect ? { interconnect: this.draftInterconnect } : {}),
        schemaVersion: JSON_SCHEMA_VERSION,
        custom: this.draftCustom,
      };
      await this.store.client.updateModel(this.model.id, {
        specs,
        ports: { schemaVersion: JSON_SCHEMA_VERSION, items: this.draftPorts },
        requirements: { schemaVersion: JSON_SCHEMA_VERSION, items: this.draftReqs },
        provides: { schemaVersion: JSON_SCHEMA_VERSION, items: this.draftProvides },
      });
      this.dispatchEvent(new CustomEvent('sm-model-saved', { bubbles: true, composed: true }));
      const isCable = this.category?.specSchemaKey === 'cable';
      this.emitToast(
        isCable ? 'Saved cable & interconnect settings' : 'Saved AV specs, ports & readiness rules',
        'success',
      );
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to save specs', 'error');
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    const schemaKey = this.category?.specSchemaKey ?? null;
    const isCable = schemaKey === 'cable';
    const schema = schemaKey ? CATEGORY_SPEC_SCHEMAS[schemaKey] : null;
    const isEditing = this.editing && this.canEdit;
    const s = this.state;
    const derivedProvides = deriveInterconnectCapabilities(this.draftInterconnect);
    const interconnectKind = this.draftInterconnect
      ? deriveInterconnectKindLabel(this.draftInterconnect)
      : null;
    const derivedNote =
      derivedProvides.length > 0
        ? ''
        : interconnectKind === 'Snake'
          ? 'Event readiness: Stagebox snakes do not auto-satisfy mic cables (mics still need cables to reach the box).'
          : interconnectKind === 'Adapter'
            ? 'Event readiness: Zero-length adapters do not count as full-length cables.'
            : '';

    return html`
      <div style="display:flex;flex-direction:column;gap:1rem">
        ${
          isEditing
            ? html`
                <div
                  class="card"
                  style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;padding:0.65rem 0.9rem;position:sticky;top:0.5rem;z-index:5;background:var(--sm-surface)"
                >
                  <span style="font-size:0.88rem;font-weight:600">
                    ${isCable ? 'Editing Cable & Interconnect' : 'Editing AV Specs, Ports & Readiness'}
                  </span>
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
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      ?disabled=${this.saving}
                      @click=${() => void this.handleSave()}
                    >
                      ${this.saving ? 'Saving…' : 'Save Specs & Rules'}
                    </button>
                  </div>
                </div>
              `
            : this.canEdit
              ? html`<div style="display:flex;justify-content:flex-end">
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    @click=${() =>
                      this.dispatchEvent(
                        new CustomEvent('sm-start-edit', { bubbles: true, composed: true }),
                      )}
                  >
                    ${isCable ? 'Edit Interconnect' : 'Edit Specs & Ports'}
                  </button>
                </div>`
              : ''
        }
        ${
          isCable || this.draftInterconnect
            ? html`
                <section class="card">
                  <div
                    style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.65rem"
                  >
                    <h2 style="margin:0;font-size:1.05rem">Interconnect (Cable / Snake / Box)</h2>
                  </div>
                  <sm-interconnect-editor
                    ?readonly=${!isEditing}
                    .value=${this.draftInterconnect}
                    .signalTypes=${s.signalTypes}
                    .connectorTypes=${s.connectorTypes}
                    unitSystem=${s.unitSystem}
                    @sm-change=${(e: CustomEvent<{ interconnect?: InterconnectSpec }>) => {
                      if (e.detail?.interconnect) {
                        this.draftInterconnect = e.detail.interconnect;
                        this.markDirty();
                      }
                    }}
                  ></sm-interconnect-editor>
                  ${
                    derivedProvides.length > 0 || derivedNote
                      ? html`
                          <div class="derived-strip">
                            ${
                              derivedProvides.length > 0
                                ? html`
                                    <span>Auto-derived readiness:</span>
                                    ${derivedProvides.map(
                                      (cap) => html`
                                        <span class="badge tabular">
                                          ${getRequirementLabel(cap.kind)} (cap ${cap.capacity})
                                        </span>
                                      `,
                                    )}
                                  `
                                : html`<span>${derivedNote}</span>`
                            }
                          </div>
                        `
                      : ''
                  }
                </section>
              `
            : ''
        }
        ${
          !isCable
            ? html` <section class="card">
                <div
                  style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem"
                >
                  <h2 style="margin:0;font-size:1.05rem">
                    Structured AV Specs
                    ${schema ? html`<span class="badge">${schema.label}</span>` : ''}
                  </h2>
                </div>

                ${
                  !schema
                    ? html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.88rem">
                        This category does not have a specialized AV spec schema. Assign a schema
                        key in Taxonomy to enable typed fields.
                      </p>`
                    : !isEditing
                      ? html`
                          <div class="kv-grid">
                            ${schema.fields.map((f) => {
                              const val = this.draftSpecs[f.key];
                              const formatted = formatSpecValue(f.key, val);
                              return html`
                                <div>
                                  <div class="kv-label">${f.label}</div>
                                  <div style="font-size:0.9rem;font-weight:500">${formatted}</div>
                                </div>
                              `;
                            })}
                          </div>
                        `
                      : html`
                          <div class="form-grid">
                            ${schema.fields.map((f) => {
                              const val = this.draftSpecs[f.key];
                              if (f.allowedValues && f.allowedValues.length > 0) {
                                return html`
                                  <div class="field">
                                    <label for="spec-${f.key}">${f.label}</label>
                                    <select
                                      id="spec-${f.key}"
                                      class="select"
                                      .value=${val === undefined || val === null ? '' : String(val)}
                                      @change=${(e: Event) => {
                                        const next = (e.target as HTMLSelectElement).value;
                                        this.draftSpecs = {
                                          ...this.draftSpecs,
                                          [f.key]: next || undefined,
                                        };
                                        this.markDirty();
                                      }}
                                    >
                                      <option
                                        value=""
                                        ?selected=${val === undefined || val === null || val === ''}
                                      >
                                        — Unset —
                                      </option>
                                      ${f.allowedValues.map(
                                        (ev) =>
                                          html`<option value=${ev} ?selected=${String(val) === ev}>
                                            ${formatSpecValue(f.key, ev)}
                                          </option>`,
                                      )}
                                    </select>
                                  </div>
                                `;
                              }
                              if (f.valueType === 'boolean') {
                                return html`
                                  <label
                                    style="display:flex;align-items:center;gap:0.5rem;padding-top:1.4rem;font-weight:500"
                                  >
                                    <input
                                      type="checkbox"
                                      .checked=${Boolean(val)}
                                      @change=${(e: Event) => {
                                        this.draftSpecs = {
                                          ...this.draftSpecs,
                                          [f.key]: (e.target as HTMLInputElement).checked,
                                        };
                                        this.markDirty();
                                      }}
                                    />
                                    ${f.label}
                                  </label>
                                `;
                              }
                              return html`
                                <div class="field">
                                  <label for="spec-${f.key}">${f.label}</label>
                                  <input
                                    id="spec-${f.key}"
                                    class="input ${f.valueType === 'number' ? 'tabular' : ''}"
                                    type=${f.valueType === 'number' ? 'number' : 'text'}
                                    step="any"
                                    .value=${
                                      val === undefined || val === null
                                        ? ''
                                        : Array.isArray(val)
                                          ? val.join(', ')
                                          : String(val)
                                    }
                                    @input=${(e: Event) => {
                                      const raw = (e.target as HTMLInputElement).value;
                                      this.draftSpecs = {
                                        ...this.draftSpecs,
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
                                      this.markDirty();
                                    }}
                                  />
                                </div>
                              `;
                            })}
                          </div>
                        `
                }
              </section>`
            : ''
        }

        <sm-model-ports-panel
          .ports=${this.draftPorts}
          .customSpecs=${this.draftCustom}
          .signalTypes=${s.signalTypes}
          .connectorTypes=${s.connectorTypes}
          ?hidePorts=${isCable}
          ?editing=${isEditing}
          @sm-ports-change=${(e: CustomEvent<{ ports: ModelPort[] }>) => {
            this.draftPorts = e.detail.ports;
            this.markDirty();
          }}
          @sm-custom-change=${(e: CustomEvent<{ custom: Record<string, SpecCustomValue> }>) => {
            this.draftCustom = e.detail.custom;
            this.markDirty();
          }}
        ></sm-model-ports-panel>

        ${(() => {
          const hasAcPort = this.draftPorts.some((p) => getPortSignals(p).includes('power-ac'));
          const hasAcInterconnect = Boolean(
            this.draftInterconnect?.signalTypes?.includes('power-ac'),
          );
          const hasAcRatings =
            this.draftSpecs.acPowerWatts != null ||
            this.draftSpecs.acPowerAmps != null ||
            this.draftSpecs.acMaxAmps != null;
          if (!hasAcPort && !hasAcInterconnect && !hasAcRatings && !this.showAcRatings) {
            return isEditing
              ? html`<button
                  type="button"
                  class="btn btn-sm"
                  @click=${() => (this.showAcRatings = true)}
                >
                  + Add AC Electrical Ratings
                </button>`
              : '';
          }
          const prof = extractModelPowerProfile({
            ...this.model,
            specs: {
              ...(this.draftSpecs as unknown as ModelSpecs),
              ...(this.draftInterconnect ? { interconnect: this.draftInterconnect } : {}),
              schemaVersion: JSON_SCHEMA_VERSION,
              custom: this.draftCustom,
            },
            ports: { schemaVersion: JSON_SCHEMA_VERSION, items: this.draftPorts },
          });
          const numInput = (
            id: string,
            label: string,
            key: 'acPowerWatts' | 'acPowerAmps' | 'acMaxAmps',
            ph: string,
          ) => html`
            <div class="field">
              <label for=${id}>${label}</label>
              <input
                id=${id}
                class="input tabular"
                type="number"
                min="0"
                step="any"
                placeholder=${ph}
                .value=${this.draftSpecs[key] == null ? '' : String(this.draftSpecs[key])}
                @input=${(e: Event) => {
                  const raw = (e.target as HTMLInputElement).value;
                  this.draftSpecs = {
                    ...this.draftSpecs,
                    [key]: raw === '' ? undefined : Math.max(0, Number(raw)),
                  };
                  this.markDirty();
                }}
              />
            </div>
          `;
          return html`
            <section class="card" style="padding:0.9rem 1rem">
              <div
                style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.5rem"
              >
                <h3 style="margin:0;font-size:0.95rem">AC Electrical Ratings</h3>
                ${
                  prof.outletCount > 0
                    ? html`<span class="badge"
                        >${prof.outletCount} AC ${prof.outletCount === 1 ? 'outlet' : 'outlets'}
                        (from ports/ends)</span
                      >`
                    : ''
                }
              </div>
              ${
                !isEditing
                  ? html`<div style="display:flex;gap:1.25rem;flex-wrap:wrap;font-size:0.88rem">
                      <span
                        ><strong>Draw (W):</strong>
                        <span class="tabular">${this.model.specs.acPowerWatts ?? '—'}</span></span
                      >
                      <span
                        ><strong>Draw (A):</strong>
                        <span class="tabular">${this.model.specs.acPowerAmps ?? '—'}</span></span
                      >
                      <span
                        ><strong>Max Pass-Through (A):</strong>
                        <span class="tabular">${this.model.specs.acMaxAmps ?? '—'}</span></span
                      >
                    </div>`
                  : html`<div
                      class="form-grid"
                      style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:0.75rem"
                    >
                      ${numInput('spec-ac-watts', 'AC Power Draw (W)', 'acPowerWatts', 'e.g. 400')}
                      ${numInput('spec-ac-amps', 'AC Current Draw (A)', 'acPowerAmps', 'e.g. 3.3')}
                      ${numInput('spec-ac-max-amps', 'Max Pass-Through / Strip (A)', 'acMaxAmps', 'e.g. 15 or 20')}
                    </div>`
              }
            </section>
          `;
        })()}

        <sm-model-readiness-panel
          .requirements=${this.draftReqs}
          .provides=${this.draftProvides}
          ?isCable=${isCable}
          ?editing=${isEditing}
          @sm-reqs-change=${(e: CustomEvent<{ requirements: ModelRequirement[] }>) => {
            this.draftReqs = e.detail.requirements;
            this.markDirty();
          }}
          @sm-provides-change=${(e: CustomEvent<{ provides: ModelCapability[] }>) => {
            this.draftProvides = e.detail.provides;
            this.markDirty();
          }}
        ></sm-model-readiness-panel>
      </div>
    `;
  }
}

if (!customElements.get('sm-model-specs-tab')) {
  customElements.define('sm-model-specs-tab', SmModelSpecsTab);
}
