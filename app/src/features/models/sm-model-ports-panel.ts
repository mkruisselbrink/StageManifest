// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Physical I/O Ports (`ports_json`) and Custom Spec key-value panel
 * (`<sm-model-ports-panel>`) used inside `<sm-model-specs-tab>`.
 * Delegates hardware jack editing to the shared `<sm-port-list-editor>` primitive.
 */

import type {
  ConnectorTypeRecord,
  ModelPort,
  SignalTypeRecord,
  SpecCustomValue,
} from '@stagemanifest/core';
import { baseControlStyles } from '@stagemanifest/ui/styles';
import { css, html, LitElement } from 'lit';
import '@stagemanifest/ui/define/sm-port-list-editor';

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
    newCustomKey: { state: true },
    newCustomVal: { state: true },
  };

  public ports: readonly ModelPort[] = [];
  public customSpecs: Readonly<Record<string, SpecCustomValue>> = {};
  public signalTypes: readonly SignalTypeRecord[] = [];
  public connectorTypes: readonly ConnectorTypeRecord[] = [];
  public hidePorts = false;
  public editing = false;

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
                  <sm-port-list-editor
                    .ports=${this.ports}
                    .signalTypes=${this.signalTypes}
                    .connectorTypes=${this.connectorTypes}
                    ?editing=${this.editing}
                    @sm-ports-change=${(e: CustomEvent<{ ports: readonly ModelPort[] }>) => {
                      e.stopPropagation();
                      this.emitPorts(e.detail.ports);
                    }}
                  ></sm-port-list-editor>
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
