// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Physical I/O Ports (`ports_json`) and Custom Spec key-value panel
 * (`<sm-model-ports-panel>`) used inside `<sm-model-specs-tab>`.
 */

import type {
  ConnectorTypeRecord,
  ModelPort,
  SignalTypeRecord,
  SpecCustomValue,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui';
import { css, html, LitElement } from 'lit';

const panelCss = css`
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.65rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    font-size: 0.86rem;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .add-grid {
    display: grid;
    grid-template-columns: 110px 1fr 1fr 64px auto;
    gap: 0.4rem;
    margin-top: 0.45rem;
  }
  @media (max-width: 820px) {
    .add-grid {
      grid-template-columns: 1fr 1fr;
    }
  }
`;

/** Renders and edits `ModelPort[]` and `specs.custom` entries (`<sm-model-ports-panel>`). */
export class SmModelPortsPanel extends LitElement {
  public static override styles = [baseControlStyles, panelCss];

  public static override properties = {
    ports: { attribute: false },
    customSpecs: { attribute: false },
    signalTypes: { attribute: false },
    connectorTypes: { attribute: false },
    hidePorts: { type: Boolean },
    editing: { type: Boolean },
    newDir: { state: true },
    newConn: { state: true },
    newSig: { state: true },
    newCount: { state: true },
    newCustomKey: { state: true },
    newCustomVal: { state: true },
  };

  public ports: readonly ModelPort[] = [];
  public customSpecs: Readonly<Record<string, SpecCustomValue>> = {};
  public signalTypes: readonly SignalTypeRecord[] = [];
  public connectorTypes: readonly ConnectorTypeRecord[] = [];
  public hidePorts = false;
  public editing = false;

  private newDir: 'in' | 'out' | 'bidirectional' = 'in';
  private newConn = 'xlr-3f';
  private newSig = 'audio-analog-mic-line';
  private newCount = 1;
  private newCustomKey = '';
  private newCustomVal = '';

  private emitPorts(ports: readonly ModelPort[]): void {
    this.dispatchEvent(
      new CustomEvent('sm-ports-change', { detail: { ports }, bubbles: true, composed: true }),
    );
  }

  private emitCustom(custom: Record<string, SpecCustomValue>): void {
    this.dispatchEvent(
      new CustomEvent('sm-custom-change', { detail: { custom }, bubbles: true, composed: true }),
    );
  }

  protected override render() {
    const connById = new Map(this.connectorTypes.map((c) => [c.id, c.label]));
    const sigById = new Map(this.signalTypes.map((s) => [s.id, s.label]));
    const customEntries = Object.entries(this.customSpecs);

    return html`
      <div style="display:flex;flex-direction:column;gap:1rem">
        ${
          this.hidePorts
            ? ''
            : html`
                <section class="card">
                  <h2 style="margin:0 0 0.25rem;font-size:1.05rem">Physical I/O Ports</h2>
                  <p style="margin:0 0 0.65rem;font-size:0.84rem;color:var(--sm-text-muted)">
                    Hardware jacks on this device for patch lists and cable run verification.
                  </p>
                  <div class="stack">
                    ${this.ports.map(
                      (p, idx) => html`
                        <div class="row">
                          <span>
                            <span class="badge">
                              ${
                                p.direction === 'in'
                                  ? 'Input'
                                  : p.direction === 'out'
                                    ? 'Output'
                                    : 'Bidirectional'
                              }
                            </span>
                            <strong class="tabular">×${p.count}</strong>
                            ${connById.get(p.connector) ?? p.connector}
                            <span style="color:var(--sm-text-muted)">
                              · ${sigById.get(p.signal) ?? p.signal}
                            </span>
                          </span>
                          ${
                            this.editing
                              ? html`<button
                                  type="button"
                                  class="btn btn-sm"
                                  aria-label="Remove ${p.direction} ${
                                    connById.get(p.connector) ?? p.connector
                                  } port"
                                  @click=${() =>
                                    this.emitPorts(this.ports.filter((_, i) => i !== idx))}
                                >
                                  ✕
                                </button>`
                              : ''
                          }
                        </div>
                      `,
                    )}
                    ${
                      this.ports.length === 0
                        ? html`<div style="color:var(--sm-text-muted);font-size:0.85rem">
                            No physical ports declared yet.
                          </div>`
                        : ''
                    }
                    ${
                      this.editing
                        ? html`
                            <div class="add-grid">
                              <select
                                class="select"
                                aria-label="Port direction"
                                .value=${this.newDir}
                                @change=${(e: Event) =>
                                  (this.newDir = (e.target as HTMLSelectElement).value as
                                    'in' | 'out' | 'bidirectional')}
                              >
                                <option value="in" ?selected=${this.newDir === 'in'}>Input</option>
                                <option value="out" ?selected=${this.newDir === 'out'}>
                                  Output
                                </option>
                                <option
                                  value="bidirectional"
                                  ?selected=${this.newDir === 'bidirectional'}
                                >
                                  Bidirectional
                                </option>
                              </select>
                              <sm-connector-picker
                                accessible-label="Port connector type"
                                placeholder="Connector type…"
                                .allowEmpty=${false}
                                .connectorTypes=${this.connectorTypes}
                                .value=${this.newConn}
                                @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                                  if (e.detail.value) this.newConn = e.detail.value;
                                }}
                              ></sm-connector-picker>
                              <sm-signal-picker
                                accessible-label="Port signal type"
                                placeholder="Signal type…"
                                .allowEmpty=${false}
                                .signalTypes=${this.signalTypes}
                                .value=${this.newSig}
                                @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                                  if (e.detail.value) this.newSig = e.detail.value;
                                }}
                              ></sm-signal-picker>
                              <input
                                class="input tabular"
                                type="number"
                                min="1"
                                aria-label="Port count"
                                .value=${String(this.newCount)}
                                @input=${(e: Event) =>
                                  (this.newCount = Math.max(
                                    1,
                                    Number((e.target as HTMLInputElement).value) || 1,
                                  ))}
                              />
                              <button
                                type="button"
                                class="btn btn-sm"
                                @click=${() =>
                                  this.emitPorts([
                                    ...this.ports,
                                    {
                                      direction: this.newDir,
                                      connector: this.newConn,
                                      signal: this.newSig,
                                      count: this.newCount,
                                    },
                                  ])}
                              >
                                + Add
                              </button>
                            </div>
                          `
                        : ''
                    }
                  </div>
                </section>
              `
        }

        <section class="card">
          <h2 style="margin:0 0 0.65rem;font-size:1.05rem">Custom Attributes</h2>
          <div class="stack">
            ${customEntries.map(
              ([k, v]) => html`
                <div class="row">
                  <span>
                    <strong>${k}:</strong> ${Array.isArray(v) ? v.join(', ') : String(v)}
                  </span>
                  ${
                    this.editing
                      ? html`<button
                          type="button"
                          class="btn btn-sm"
                          aria-label="Remove custom attribute ${k}"
                          @click=${() => {
                            const next = { ...this.customSpecs };
                            delete next[k];
                            this.emitCustom(next);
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
              customEntries.length === 0
                ? html`<div style="color:var(--sm-text-muted);font-size:0.85rem">
                    No custom attributes.
                  </div>`
                : ''
            }
            ${
              this.editing
                ? html`
                    <div
                      style="display:grid;grid-template-columns:1fr 1fr auto;gap:0.4rem;margin-top:0.4rem"
                    >
                      <input
                        class="input"
                        aria-label="Custom attribute name"
                        placeholder="Attribute name"
                        .value=${this.newCustomKey}
                        @input=${(e: Event) =>
                          (this.newCustomKey = (e.target as HTMLInputElement).value)}
                      />
                      <input
                        class="input"
                        aria-label="Custom attribute value"
                        placeholder="Value"
                        .value=${this.newCustomVal}
                        @input=${(e: Event) =>
                          (this.newCustomVal = (e.target as HTMLInputElement).value)}
                      />
                      <button
                        type="button"
                        class="btn btn-sm"
                        @click=${() => {
                          const key = this.newCustomKey.trim();
                          const val = this.newCustomVal.trim();
                          if (!key || !val) return;
                          this.emitCustom({ ...this.customSpecs, [key]: val });
                          this.newCustomKey = '';
                          this.newCustomVal = '';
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
    `;
  }
}

if (!customElements.get('sm-model-ports-panel')) {
  customElements.define('sm-model-ports-panel', SmModelPortsPanel);
}
