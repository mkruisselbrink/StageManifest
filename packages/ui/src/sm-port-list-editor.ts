// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable Physical I/O Port list & signal-first editor (`<sm-port-list-editor>`).
 * Shared across Equipment Model AV Specs and Taxonomy Category Default Ports.
 */

import {
  DEFAULT_CONNECTOR_TYPES,
  DEFAULT_SIGNAL_TYPES,
  getCompatibleConnectorTypes,
  getDefaultPortConnector,
  getPortSignals,
  type ConnectorTypeRecord,
  type ModelPort,
  type SignalTypeRecord,
} from '@stagemanifest/core';
import { html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';
import './sm-pickers.js';
import { portListEditorCss } from './sm-port-list-editor.css.js';
import './sm-signal-multi-picker.js';

/** Displays and edits a list of `ModelPort` hardware jacks (`<sm-port-list-editor>`). */
export class SmPortListEditor extends LitElement {
  public static override styles = [baseControlStyles, portListEditorCss];

  public static override properties = {
    ports: { attribute: false },
    signalTypes: { attribute: false },
    connectorTypes: { attribute: false },
    editing: { type: Boolean },
    emptyText: { type: String, attribute: 'empty-text' },
    newDir: { state: true },
    newSignals: { state: true },
    newConn: { state: true },
    newCount: { state: true },
    newLabel: { state: true },
  };

  public ports: readonly ModelPort[] = [];
  public signalTypes: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES;
  public connectorTypes: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES;
  public editing = false;
  public emptyText = 'No physical ports declared yet.';

  private newDir: 'in' | 'out' | 'bidirectional' = 'in';
  private newSignals: readonly string[] = ['audio-analog-mic-line'];
  private newConn = 'xlr-3f';
  private connOverridden = false;
  private newCount = 1;
  private newLabel = '';

  private emitPorts(ports: readonly ModelPort[]): void {
    this.dispatchEvent(
      new CustomEvent('sm-ports-change', {
        detail: { ports },
        bubbles: true,
        composed: true,
      }),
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
    const compatibleConnectors = getCompatibleConnectorTypes(this.newSignals, this.connectorTypes, {
      mode: 'intersection',
    });

    return html`
      <div class="stack">
        ${this.ports.map((p, idx) => {
          const sigLabels = getPortSignals(p)
            .map((id) => sigById.get(id) ?? id)
            .join(', ');
          const connLabel = connById.get(p.connector) ?? p.connector;
          return html`
            <div class="row">
              <span class="row-main">
                <span class="badge">
                  ${p.direction === 'in' ? 'Input' : p.direction === 'out' ? 'Output' : 'Bidirectional'}
                </span>
                <strong class="tabular">×${p.count}</strong>
                ${p.label ? html`<strong>${p.label}</strong><span>·</span>` : ''}
                <span>${connLabel}</span>
                <span style="color:var(--sm-text-muted)">· ${sigLabels}</span>
              </span>
              ${
                this.editing
                  ? html`<button
                      type="button"
                      class="btn btn-sm"
                      aria-label="Remove ${p.label ?? connLabel} port"
                      @click=${() => this.emitPorts(this.ports.filter((_, i) => i !== idx))}
                    >
                      ✕
                    </button>`
                  : ''
              }
            </div>
          `;
        })}
        ${this.ports.length === 0 ? html`<div class="empty">${this.emptyText}</div>` : ''}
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
                        name="portDirection"
                        class="select"
                        .value=${this.newDir}
                        @change=${(e: Event) =>
                          this.handleDirChange(
                            (e.target as HTMLSelectElement).value as 'in' | 'out' | 'bidirectional',
                          )}
                      >
                        <option value="in" ?selected=${this.newDir === 'in'}>Input</option>
                        <option value="out" ?selected=${this.newDir === 'out'}>Output</option>
                        <option value="bidirectional" ?selected=${this.newDir === 'bidirectional'}>
                          Bidirectional
                        </option>
                      </select>
                    </div>
                    <sm-connector-picker
                      label="Connector"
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
                        name="portQty"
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
                        name="portLabel"
                        class="input"
                        placeholder="e.g. Mic Out, Main L/R"
                        .value=${this.newLabel}
                        @input=${(e: Event) =>
                          (this.newLabel = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                    <button
                      type="button"
                      class="btn btn-sm add-btn"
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
    `;
  }
}

if (!customElements.get('sm-port-list-editor')) {
  customElements.define('sm-port-list-editor', SmPortListEditor);
}
