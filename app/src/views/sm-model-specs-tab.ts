// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Structured AV Specs, Interconnect, Physical Ports & Cable/RF Readiness tab
 * (`<sm-model-specs-tab>`) supporting read-only display by default and edit mode.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  getRequirementLabel,
  JSON_SCHEMA_VERSION,
  REQUIREMENT_VOCABULARY,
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
    newReqKind: { state: true },
    newReqQty: { state: true },
    newProvKind: { state: true },
    newProvCap: { state: true },
    saving: { state: true },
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
  private newReqKind = REQUIREMENT_VOCABULARY[0]?.kind ?? 'xlr-cable';
  private newReqQty = 1;
  private newProvKind = REQUIREMENT_VOCABULARY[0]?.kind ?? 'xlr-cable';
  private newProvCap = 1;
  private saving = false;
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
      this.emitToast('Saved AV specs, ports & readiness rules', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to save specs', 'error');
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    const schemaKey = this.category?.specSchemaKey ?? null;
    const schema = schemaKey ? CATEGORY_SPEC_SCHEMAS[schemaKey] : null;
    const isEditing = this.editing && this.canEdit;
    const s = this.state;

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
                    Editing AV Specs, Ports &amp; Readiness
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
            : ''
        }
        ${
          schemaKey === 'cable' || this.draftInterconnect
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
                    @sm-change=${(e: CustomEvent<{ interconnect: InterconnectSpec }>) => {
                      this.draftInterconnect = e.detail.interconnect;
                      this.markDirty();
                    }}
                  ></sm-interconnect-editor>
                </section>
              `
            : ''
        }
        ${
          schemaKey !== 'cable'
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

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:1rem">
          <section class="card">
            <h3 style="margin:0 0 0.65rem;font-size:1rem">Requirements (Needs)</h3>
            <div class="stack">
              ${this.draftReqs.map(
                (r, idx) => html`
                  <div class="rule-row">
                    <span>
                      <strong>${getRequirementLabel(r.kind)}</strong>
                      <span class="tabular">×${r.quantity}</span>
                    </span>
                    ${
                      isEditing
                        ? html`<button
                            type="button"
                            class="btn btn-sm"
                            aria-label="Remove requirement ${getRequirementLabel(r.kind)}"
                            @click=${() => {
                              this.draftReqs = this.draftReqs.filter((_, i) => i !== idx);
                              this.markDirty();
                            }}
                          >
                            ✕
                          </button>`
                        : ''
                    }
                  </div>
                `,
              )}
              ${
                isEditing
                  ? html`
                      <div
                        style="display:grid;grid-template-columns:1fr 68px auto;gap:0.4rem;margin-top:0.35rem"
                      >
                        <select
                          class="select"
                          aria-label="Requirement kind"
                          .value=${this.newReqKind}
                          @change=${(e: Event) => {
                            this.newReqKind = (e.target as HTMLSelectElement).value;
                          }}
                        >
                          ${REQUIREMENT_VOCABULARY.map(
                            (v) =>
                              html`<option value=${v.kind} ?selected=${v.kind === this.newReqKind}>
                                ${v.label}
                              </option>`,
                          )}
                        </select>
                        <input
                          class="input tabular"
                          type="number"
                          min="1"
                          aria-label="Requirement quantity"
                          .value=${String(this.newReqQty)}
                          @input=${(e: Event) => {
                            this.newReqQty = Math.max(
                              1,
                              Number((e.target as HTMLInputElement).value) || 1,
                            );
                          }}
                        />
                        <button
                          type="button"
                          class="btn btn-sm"
                          @click=${() => {
                            this.draftReqs = [
                              ...this.draftReqs,
                              { kind: this.newReqKind, quantity: this.newReqQty },
                            ];
                            this.markDirty();
                          }}
                        >
                          + Add
                        </button>
                      </div>
                    `
                  : ''
              }
            </div>
          </section>

          <section class="card">
            <h3 style="margin:0 0 0.65rem;font-size:1rem">Provides (Supplies)</h3>
            <div class="stack">
              ${this.draftProvides.map(
                (p, idx) => html`
                  <div class="rule-row">
                    <span>
                      <strong>${getRequirementLabel(p.kind)}</strong>
                      <span class="tabular">(cap ${p.capacity})</span>
                    </span>
                    ${
                      isEditing
                        ? html`<button
                            type="button"
                            class="btn btn-sm"
                            aria-label="Remove provided supply ${getRequirementLabel(p.kind)}"
                            @click=${() => {
                              this.draftProvides = this.draftProvides.filter((_, i) => i !== idx);
                              this.markDirty();
                            }}
                          >
                            ✕
                          </button>`
                        : ''
                    }
                  </div>
                `,
              )}
              ${
                isEditing
                  ? html`
                      <div
                        style="display:grid;grid-template-columns:1fr 68px auto;gap:0.4rem;margin-top:0.35rem"
                      >
                        <select
                          class="select"
                          aria-label="Provided supply kind"
                          .value=${this.newProvKind}
                          @change=${(e: Event) => {
                            this.newProvKind = (e.target as HTMLSelectElement).value;
                          }}
                        >
                          ${REQUIREMENT_VOCABULARY.map(
                            (v) =>
                              html`<option value=${v.kind} ?selected=${v.kind === this.newProvKind}>
                                ${v.label}
                              </option>`,
                          )}
                        </select>
                        <input
                          class="input tabular"
                          type="number"
                          min="1"
                          aria-label="Provided supply capacity"
                          .value=${String(this.newProvCap)}
                          @input=${(e: Event) => {
                            this.newProvCap = Math.max(
                              1,
                              Number((e.target as HTMLInputElement).value) || 1,
                            );
                          }}
                        />
                        <button
                          type="button"
                          class="btn btn-sm"
                          @click=${() => {
                            this.draftProvides = [
                              ...this.draftProvides,
                              { kind: this.newProvKind, capacity: this.newProvCap },
                            ];
                            this.markDirty();
                          }}
                        >
                          + Add
                        </button>
                      </div>
                    `
                  : ''
              }
            </div>
          </section>
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-model-specs-tab')) {
  customElements.define('sm-model-specs-tab', SmModelSpecsTab);
}
