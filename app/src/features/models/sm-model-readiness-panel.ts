// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pack readiness rules panel (`<sm-model-readiness-panel>`) displaying and editing
 * optional per-unit Needs (`requirements_json`) and Supplies (`provides_json`),
 * tucked behind a native `<details>` disclosure on cable models whose standard
 * capabilities are auto-derived from `specs.interconnect`.
 */

import {
  getRequirementLabel,
  REQUIREMENT_VOCABULARY,
  type ModelCapability,
  type ModelRequirement,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { html, LitElement } from 'lit';
import { modelReadinessPanelStyles } from './sm-model-readiness-panel.css.js';

/** Edits and displays optional `ModelRequirement[]` and `ModelCapability[]` rules. */
export class SmModelReadinessPanel extends LitElement {
  public static override styles = [baseControlStyles, modelReadinessPanelStyles];

  public static override properties = {
    requirements: { attribute: false },
    provides: { attribute: false },
    isCable: { type: Boolean },
    editing: { type: Boolean },
    disclosureOpen: { state: true },
    newReqKind: { state: true },
    newReqQty: { state: true },
    newProvKind: { state: true },
    newProvCap: { state: true },
  };

  public requirements: readonly ModelRequirement[] = [];
  public provides: readonly ModelCapability[] = [];
  public isCable = false;
  public editing = false;

  private disclosureOpen = false;
  private initializedDisclosure = false;
  private newReqKind = REQUIREMENT_VOCABULARY[0]?.kind ?? 'xlr-cable';
  private newReqQty = 1;
  private newProvKind = REQUIREMENT_VOCABULARY[0]?.kind ?? 'xlr-cable';
  private newProvCap = 1;

  protected override willUpdate(changed: Map<string, unknown>): void {
    const manualCount = this.requirements.length + this.provides.length;
    if (!this.initializedDisclosure || changed.has('isCable')) {
      this.disclosureOpen = manualCount > 0;
      this.initializedDisclosure = true;
    } else if (manualCount > 0 && (changed.has('requirements') || changed.has('provides'))) {
      this.disclosureOpen = true;
    }
  }

  private emitReqs(requirements: readonly ModelRequirement[]): void {
    this.dispatchEvent(
      new CustomEvent('sm-reqs-change', {
        detail: { requirements },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitProvides(provides: readonly ModelCapability[]): void {
    this.dispatchEvent(
      new CustomEvent('sm-provides-change', {
        detail: { provides },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private renderRuleGrid() {
    return html`
      <div class="rules-grid">
        <div>
          <h3 class="sub-title">
            ${this.isCable ? 'Manual Needs (Requirements)' : 'Needs (Requirements)'}
          </h3>
          <div class="stack">
            ${this.requirements.map(
              (r, idx) => html`
                <div class="rule-row">
                  <span>
                    <strong>${getRequirementLabel(r.kind)}</strong>
                    <span class="tabular">×${r.quantity}</span>
                  </span>
                  ${
                    this.editing
                      ? html`<button
                          type="button"
                          class="btn btn-sm"
                          aria-label="Remove requirement ${getRequirementLabel(r.kind)}"
                          @click=${() => this.emitReqs(this.requirements.filter((_, i) => i !== idx))}
                        >
                          ✕
                        </button>`
                      : ''
                  }
                </div>
              `,
            )}
            ${
              this.requirements.length === 0
                ? html`<div class="sm-muted-sm">None configured.</div>`
                : ''
            }
            ${
              this.editing
                ? html`
                    <div class="add-row">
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
                        @click=${() =>
                          this.emitReqs([
                            ...this.requirements,
                            { kind: this.newReqKind, quantity: this.newReqQty },
                          ])}
                      >
                        + Add
                      </button>
                    </div>
                  `
                : ''
            }
          </div>
        </div>

        <div>
          <h3 class="sub-title">
            ${this.isCable ? 'Manual Supplies (Overrides)' : 'Provides (Supplies)'}
          </h3>
          <div class="stack">
            ${this.provides.map(
              (p, idx) => html`
                <div class="rule-row">
                  <span>
                    <strong>${getRequirementLabel(p.kind)}</strong>
                    <span class="tabular">(cap ${p.capacity})</span>
                  </span>
                  ${
                    this.editing
                      ? html`<button
                          type="button"
                          class="btn btn-sm"
                          aria-label="Remove provided supply ${getRequirementLabel(p.kind)}"
                          @click=${() => this.emitProvides(this.provides.filter((_, i) => i !== idx))}
                        >
                          ✕
                        </button>`
                      : ''
                  }
                </div>
              `,
            )}
            ${
              this.provides.length === 0
                ? html`<div class="sm-muted-sm">
                    ${
                      this.isCable
                        ? 'No manual overrides (using Interconnect auto-derivation).'
                        : 'None configured.'
                    }
                  </div>`
                : ''
            }
            ${
              this.editing
                ? html`
                    <div class="add-row">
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
                        @click=${() =>
                          this.emitProvides([
                            ...this.provides,
                            { kind: this.newProvKind, capacity: this.newProvCap },
                          ])}
                      >
                        + Add
                      </button>
                    </div>
                  `
                : ''
            }
          </div>
        </div>
      </div>
    `;
  }

  protected override render() {
    const manualCount = this.requirements.length + this.provides.length;

    if (this.isCable) {
      return html`
        <details
          class="card"
          ?open=${this.disclosureOpen}
          @toggle=${(e: Event) => {
            this.disclosureOpen = (e.currentTarget as HTMLDetailsElement).open;
          }}
        >
          <summary class="disclosure-summary">
            <span>Advanced: Manual Pack Readiness Overrides</span>
            ${
              manualCount > 0
                ? html`<span class="badge tabular"
                    >${manualCount} ${manualCount === 1 ? 'rule' : 'rules'}</span
                  >`
                : html`<span class="summary-hint">
                    Optional — cable supplies are auto-derived from Interconnect above
                  </span>`
            }
          </summary>
          <div class="disclosure-body">
            <p class="section-hint">
              Add manual rules only for special cases such as CAT-box mate pairing or overriding an
              auto-derived supply capacity. Explicit supply entries take precedence without
              double-counting.
            </p>
            ${this.renderRuleGrid()}
          </div>
        </details>
      `;
    }

    return html`
      <section class="card">
        <h2 class="panel-title">Pack Readiness Rules (Optional)</h2>
        <p class="section-hint">
          Per-unit checklist needs or supplies checked on every event (e.g., batteries, power cords,
          companion gear). Leave blank for venue- or show-dependent accessories.
        </p>
        ${this.renderRuleGrid()}
      </section>
    `;
  }
}

if (!customElements.get('sm-model-readiness-panel')) {
  customElements.define('sm-model-readiness-panel', SmModelReadinessPanel);
}
