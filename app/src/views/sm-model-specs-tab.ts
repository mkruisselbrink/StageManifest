// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Structured AV Specs & Cable/RF Readiness editor tab (`<sm-model-specs-tab>`)
 * driven by `CATEGORY_SPEC_SCHEMAS` and `REQUIREMENT_VOCABULARY`.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  JSON_SCHEMA_VERSION,
  REQUIREMENT_VOCABULARY,
  type Category,
  type ItemModel,
  type ModelCapability,
  type ModelRequirement,
  type ModelSpecs,
} from '@stagemanifest/core';
import type { AppStateStore } from '@stagemanifest/state';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';

const specsCss = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.75rem;
  }
  .rule-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.65rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
`;

/** Category-aware AV specs and readiness rules editor (`<sm-model-specs-tab>`). */
export class SmModelSpecsTab extends LitElement {
  public static override styles = [baseControlStyles, specsCss];

  public static override properties = {
    store: { attribute: false },
    model: { attribute: false },
    category: { attribute: false },
    canEdit: { type: Boolean },
    draftSpecs: { state: true },
    draftReqs: { state: true },
    draftProvides: { state: true },
    newReqKind: { state: true },
    newReqQty: { state: true },
    newProvKind: { state: true },
    newProvCap: { state: true },
    saving: { state: true },
  };

  public store!: AppStateStore;
  public model!: ItemModel;
  public category: Category | null = null;
  public canEdit = false;

  private draftSpecs: Record<string, unknown> = {};
  private draftReqs: ModelRequirement[] = [];
  private draftProvides: ModelCapability[] = [];
  private newReqKind = REQUIREMENT_VOCABULARY[0]?.kind ?? 'xlr_run';
  private newReqQty = 1;
  private newProvKind = REQUIREMENT_VOCABULARY[0]?.kind ?? 'xlr_run';
  private newProvCap = 1;
  private saving = false;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('model') && this.model) {
      this.draftSpecs = { ...this.model.specs };
      this.draftReqs = [...this.model.requirements.items];
      this.draftProvides = [...this.model.provides.items];
    }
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
        schemaVersion: JSON_SCHEMA_VERSION,
        custom: this.model.specs.custom ?? {},
      };
      await this.store.client.updateModel(this.model.id, {
        specs,
        requirements: { schemaVersion: JSON_SCHEMA_VERSION, items: this.draftReqs },
        provides: { schemaVersion: JSON_SCHEMA_VERSION, items: this.draftProvides },
      });
      this.dispatchEvent(new CustomEvent('sm-model-saved', { bubbles: true, composed: true }));
      this.emitToast('Saved AV specs & readiness rules', 'success');
    } catch (err) {
      this.emitToast(err instanceof Error ? err.message : 'Failed to save specs', 'error');
    } finally {
      this.saving = false;
    }
  }

  protected override render() {
    const schemaKey = this.category?.specSchemaKey ?? null;
    const schema = schemaKey ? CATEGORY_SPEC_SCHEMAS[schemaKey] : null;
    const customEntries = Object.entries(this.model.specs.custom ?? {});

    return html`
      <div style="display:flex;flex-direction:column;gap:1rem">
        <section class="card">
          <div
            style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem"
          >
            <h2 style="margin:0;font-size:1.05rem">
              Structured AV Specs ${schema ? html`<span class="badge">${schema.label}</span>` : ''}
            </h2>
            ${
              this.canEdit
                ? html`<button
                    type="button"
                    class="btn btn-primary btn-sm"
                    ?disabled=${this.saving}
                    @click=${() => void this.handleSave()}
                  >
                    ${this.saving ? 'Saving…' : 'Save Specs & Rules'}
                  </button>`
                : ''
            }
          </div>

          ${
            schema
              ? html`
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
                              ?disabled=${!this.canEdit}
                              .value=${val === undefined || val === null ? '' : String(val)}
                              @change=${(e: Event) => {
                                const next = (e.target as HTMLSelectElement).value;
                                this.draftSpecs = {
                                  ...this.draftSpecs,
                                  [f.key]: next || undefined,
                                };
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
                                    ${ev}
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
                              ?disabled=${!this.canEdit}
                              .checked=${Boolean(val)}
                              @change=${(e: Event) => {
                                this.draftSpecs = {
                                  ...this.draftSpecs,
                                  [f.key]: (e.target as HTMLInputElement).checked,
                                };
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
                            ?disabled=${!this.canEdit}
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
                            }}
                          />
                        </div>
                      `;
                    })}
                  </div>
                `
              : html`<p style="margin:0;color:var(--sm-text-muted);font-size:0.88rem">
                  This category does not have a specialized AV spec schema. Assign a schema key in
                  Taxonomy to enable typed fields.
                </p>`
          }
          ${
            customEntries.length > 0
              ? html`
                  <div style="margin-top:0.85rem">
                    <div
                      style="font-size:0.82rem;font-weight:600;color:var(--sm-text-muted);margin-bottom:0.35rem"
                    >
                      Imported / Custom Specs
                    </div>
                    <div style="display:flex;flex-wrap:wrap;gap:0.4rem">
                      ${customEntries.map(
                        ([k, v]) => html`<span class="badge">${k}: ${String(v)}</span>`,
                      )}
                    </div>
                  </div>
                `
              : ''
          }
        </section>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:1rem">
          <section class="card">
            <h3 style="margin:0 0 0.65rem;font-size:1rem">Requirements (Needs)</h3>
            <div class="stack">
              ${this.draftReqs.map(
                (r, idx) => html`
                  <div class="rule-row">
                    <span>
                      <strong>${r.kind}</strong> <span class="tabular">×${r.quantity}</span>
                    </span>
                    ${
                      this.canEdit
                        ? html`<button
                            type="button"
                            class="btn btn-sm"
                            @click=${() => {
                              this.draftReqs = this.draftReqs.filter((_, i) => i !== idx);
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
                this.canEdit
                  ? html`
                      <div
                        style="display:grid;grid-template-columns:1fr 68px auto;gap:0.4rem;margin-top:0.35rem"
                      >
                        <select
                          class="select"
                          .value=${this.newReqKind}
                          @change=${(e: Event) => {
                            this.newReqKind = (e.target as HTMLSelectElement).value;
                          }}
                        >
                          ${REQUIREMENT_VOCABULARY.map(
                            (v) => html`<option value=${v.kind}>${v.label}</option>`,
                          )}
                        </select>
                        <input
                          class="input tabular"
                          type="number"
                          min="1"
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
                      <strong>${p.kind}</strong> <span class="tabular">(cap ${p.capacity})</span>
                    </span>
                    ${
                      this.canEdit
                        ? html`<button
                            type="button"
                            class="btn btn-sm"
                            @click=${() => {
                              this.draftProvides = this.draftProvides.filter((_, i) => i !== idx);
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
                this.canEdit
                  ? html`
                      <div
                        style="display:grid;grid-template-columns:1fr 68px auto;gap:0.4rem;margin-top:0.35rem"
                      >
                        <select
                          class="select"
                          .value=${this.newProvKind}
                          @change=${(e: Event) => {
                            this.newProvKind = (e.target as HTMLSelectElement).value;
                          }}
                        >
                          ${REQUIREMENT_VOCABULARY.map(
                            (v) => html`<option value=${v.kind}>${v.label}</option>`,
                          )}
                        </select>
                        <input
                          class="input tabular"
                          type="number"
                          min="1"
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
