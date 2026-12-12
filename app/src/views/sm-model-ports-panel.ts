// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Physical I/O Ports (`ports_json`) and Custom Spec key-value panel
 * (`<sm-model-ports-panel>`) used inside `<sm-model-specs-tab>`.
 * Uses signal-first multi-signal selection with compatible connector filtering
 * and optional human port names/labels.
 */

import {
  getCompatibleConnectorTypes,
  getDefaultPortConnector,
  getPortSignals,
  type ConnectorTypeRecord,
  type ModelPort,
  type SignalTypeRecord,
  type SpecCustomValue,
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
  .add-port-box {
    margin-top: 0.5rem;
    padding: 0.7rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .port-controls {
    display: grid;
    grid-template-columns: 120px minmax(170px, 1fr) 68px minmax(150px, 1fr) auto;
    gap: 0.45rem;
    align-items: end;
  }
  @media (max-width: 900px) {
    .port-controls {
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
    newSignals: { state: true },
    newConn: { state: true },
    newCount: { state: true },
    newLabel: { state: true },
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
  private newSignals: readonly string[] = ['audio-analog-mic-line'];
  private newConn = 'xlr-3f';
  private connOverridden = false;
  private newCount = 1;
  private newLabel = '';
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

  private handleSignalsChange(nextSignals: readonly string[]): void {
    this.newSignals = nextSignals;
    this.connOverridden = false;
    if (nextSignals.length > 0) {
      this.newConn = getDefaultPortConnector(nextSignals, this.newDir, this.connectorTypes);
    }
  }

  private handleDirChange(nextDir: 'in' | 'out' | 'bidirectional'): void {
    this.newDir = nextDir;
    if (!this.connOverridden && this.newSignals.length > 0) {
      this.newConn = getDefaultPortConnector(this.newSignals, nextDir, this.connectorTypes);
    }
  }

  private handleAddPort(): void {
    if (this.newSignals.length === 0 || !this.newConn) return;
    const trimmedLabel = this.newLabel.trim();
    const port: ModelPort = {
      direction: this.newDir,
      connector: this.newConn,
      signal: this.newSignals[0],
      ...(this.newSignals.length > 1 ? { signals: [...this.newSignals] } : {}),
      count: this.newCount,
      ...(trimmedLabel ? { label: trimmedLabel } : {}),
    };
    this.emitPorts([...this.ports, port]);
    this.newLabel = '';
  }

  protected override render() {
    const connById = new Map(this.connectorTypes.map((c) => [c.id, c.label]));
    const sigById = new Map(this.signalTypes.map((s) => [s.id, s.label]));
    const customEntries = Object.entries(this.customSpecs);
    const compatibleConnectors = getCompatibleConnectorTypes(this.newSignals, this.connectorTypes, {
      mode: 'intersection',
    });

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
                    ${this.ports.map((p, idx) => {
                      const sigLabels = getPortSignals(p)
                        .map((id) => sigById.get(id) ?? id)
                        .join(', ');
                      const connLabel = connById.get(p.connector) ?? p.connector;
                      return html`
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
                            ${p.label ? html`<strong>${p.label}</strong> · ` : ''} ${connLabel}
                            <span style="color:var(--sm-text-muted)"> · ${sigLabels} </span>
                          </span>
                          ${
                            this.editing
                              ? html`<button
                                  type="button"
                                  class="btn btn-sm"
                                  aria-label="Remove ${p.label ?? connLabel} port"
                                  @click=${() =>
                                    this.emitPorts(this.ports.filter((_, i) => i !== idx))}
                                >
                                  ✕
                                </button>`
                              : ''
                          }
                        </div>
                      `;
                    })}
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
                            <div class="add-port-box">
                              <sm-signal-multi-picker
                                label="Port Signal Type(s)"
                                hint="Pick one or more signals this jack carries (e.g. Mic/Line + AES3 or Analog + Optical)."
                                .signalTypes=${this.signalTypes}
                                .value=${this.newSignals}
                                @sm-change=${(e: CustomEvent<{ value: readonly string[] }>) => {
                                  e.stopPropagation();
                                  this.handleSignalsChange(e.detail.value);
                                }}
                              ></sm-signal-multi-picker>

                              <div class="port-controls">
                                <div class="field">
                                  <label for="port-dir">Direction</label>
                                  <select
                                    id="port-dir"
                                    class="select"
                                    .value=${this.newDir}
                                    @change=${(e: Event) =>
                                      this.handleDirChange(
                                        (e.target as HTMLSelectElement).value as
                                          'in' | 'out' | 'bidirectional',
                                      )}
                                  >
                                    <option value="in" ?selected=${this.newDir === 'in'}>
                                      Input
                                    </option>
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
                                </div>
                                <sm-connector-picker
                                  label="Connector"
                                  accessible-label="Port connector type"
                                  placeholder="Compatible connector…"
                                  .allowEmpty=${false}
                                  .connectorTypes=${compatibleConnectors}
                                  .value=${this.newConn}
                                  @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                                    e.stopPropagation();
                                    if (e.detail.value) {
                                      this.newConn = e.detail.value;
                                      this.connOverridden = true;
                                    }
                                  }}
                                ></sm-connector-picker>
                                <div class="field">
                                  <label for="port-qty">Qty</label>
                                  <input
                                    id="port-qty"
                                    class="input tabular"
                                    type="number"
                                    min="1"
                                    .value=${String(this.newCount)}
                                    @input=${(e: Event) =>
                                      (this.newCount = Math.max(
                                        1,
                                        Number((e.target as HTMLInputElement).value) || 1,
                                      ))}
                                  />
                                </div>
                                <div class="field">
                                  <label for="port-label">Port Name (optional)</label>
                                  <input
                                    id="port-label"
                                    class="input"
                                    placeholder="e.g. Mic In 1–8, Main L/R"
                                    .value=${this.newLabel}
                                    @input=${(e: Event) =>
                                      (this.newLabel = (e.target as HTMLInputElement).value)}
                                  />
                                </div>
                                <button
                                  type="button"
                                  class="btn btn-sm"
                                  ?disabled=${this.newSignals.length === 0 || !this.newConn}
                                  @click=${() => this.handleAddPort()}
                                >
                                  + Add Port
                                </button>
                              </div>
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
