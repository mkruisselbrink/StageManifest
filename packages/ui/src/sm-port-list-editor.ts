// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable Physical I/O Port list & compact inline editor (`<sm-port-list-editor>`).
 * Shared across Equipment Model AV Specs and Taxonomy Category Default Ports.
 * Stays collapsed until `+ Add Port` or `Edit` is clicked, uses a connector-first
 * flow (picking a Connector auto-populates sensible Signal Types editable in a
 * compact token combobox), and supports numbered channel banks (`Qty > 1` + `Start #`).
 */

import {
  DEFAULT_CONNECTOR_TYPES,
  DEFAULT_SIGNAL_TYPES,
  expandPortNames,
  formatPortLabel,
  getCompatibleSignalTypesForConnector,
  getDefaultSignalsForPortConnector,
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

type EditorMode =
  | { readonly kind: 'closed' }
  | { readonly kind: 'add' }
  | { readonly kind: 'edit'; readonly index: number };

function sameStringList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((item) => setB.has(item));
}

/** Displays and edits a list of `ModelPort` hardware jacks (`<sm-port-list-editor>`). */
export class SmPortListEditor extends LitElement {
  public static override styles = [baseControlStyles, portListEditorCss];

  public static override properties = {
    ports: { attribute: false },
    signalTypes: { attribute: false },
    connectorTypes: { attribute: false },
    editing: { type: Boolean },
    emptyText: { type: String, attribute: 'empty-text' },
    editorMode: { state: true },
    draftDir: { state: true },
    draftConn: { state: true },
    draftSignals: { state: true },
    draftCount: { state: true },
    draftLabel: { state: true },
    draftStartNumber: { state: true },
  };

  public ports: readonly ModelPort[] = [];
  public signalTypes: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES;
  public connectorTypes: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES;
  public editing = false;
  public emptyText = 'No physical ports declared yet.';

  private editorMode: EditorMode = { kind: 'closed' };
  private draftDir: 'in' | 'out' | 'bidirectional' = 'in';
  private draftConn = '';
  private draftSignals: readonly string[] = [];
  private signalsManuallyEdited = false;
  private draftCount = 1;
  private draftLabel = '';
  private draftStartNumber = 1;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('editing') && !this.editing && this.editorMode.kind !== 'closed') {
      this.editorMode = { kind: 'closed' };
    }
  }

  private emitPorts(ports: readonly ModelPort[]): void {
    this.dispatchEvent(
      new CustomEvent('sm-ports-change', {
        detail: { ports },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private openAdd(): void {
    this.editorMode = { kind: 'add' };
    this.draftDir = 'in';
    this.draftConn = '';
    this.draftSignals = [];
    this.signalsManuallyEdited = false;
    this.draftCount = 1;
    this.draftLabel = '';
    this.draftStartNumber = 1;
  }

  private openEdit(index: number): void {
    const p = this.ports[index];
    if (!p) return;
    const sigs = getPortSignals(p);
    const defaults = getDefaultSignalsForPortConnector(p.connector, this.signalTypes);
    this.editorMode = { kind: 'edit', index };
    this.draftDir = p.direction;
    this.draftConn = p.connector;
    this.draftSignals = sigs;
    this.signalsManuallyEdited = sigs.length > 0 && !sameStringList(sigs, defaults);
    this.draftCount = Math.max(1, Math.trunc(p.count));
    this.draftLabel = p.label ?? '';
    this.draftStartNumber = Math.max(1, Math.trunc(p.startNumber ?? 1));
  }

  private closeEditor(): void {
    this.editorMode = { kind: 'closed' };
  }

  private handleConnectorChange(nextConn: string): void {
    if (!nextConn) {
      this.draftConn = '';
      this.draftSignals = [];
      this.signalsManuallyEdited = false;
      return;
    }
    this.draftConn = nextConn;
    if (!this.signalsManuallyEdited) {
      this.draftSignals = getDefaultSignalsForPortConnector(nextConn, this.signalTypes);
      return;
    }
    const compatIds = new Set(
      getCompatibleSignalTypesForConnector(nextConn, this.signalTypes).map((s) => s.id),
    );
    const survived = this.draftSignals.filter((id) => compatIds.has(id));
    if (survived.length > 0) {
      this.draftSignals = survived;
    } else {
      this.draftSignals = getDefaultSignalsForPortConnector(nextConn, this.signalTypes);
      this.signalsManuallyEdited = false;
    }
  }

  private handleSignalsChange(nextSignals: readonly string[]): void {
    this.draftSignals = nextSignals;
    this.signalsManuallyEdited = true;
  }

  private handleRemovePort(index: number): void {
    const next = this.ports.filter((_, i) => i !== index);
    if (this.editorMode.kind === 'edit') {
      if (this.editorMode.index === index) {
        this.editorMode = { kind: 'closed' };
      } else if (this.editorMode.index > index) {
        this.editorMode = { kind: 'edit', index: this.editorMode.index - 1 };
      }
    }
    this.emitPorts(next);
  }

  private handleCommitPort(keepAdding = false): void {
    if (!this.draftConn || this.draftSignals.length === 0) return;
    const trimmedLabel = this.draftLabel.trim();
    const count = Math.max(1, Math.trunc(this.draftCount));
    const startNumber = Math.max(1, Math.trunc(this.draftStartNumber));
    const port: ModelPort = {
      direction: this.draftDir,
      connector: this.draftConn,
      signal: this.draftSignals[0],
      ...(this.draftSignals.length > 1 ? { signals: [...this.draftSignals] } : {}),
      count,
      ...(trimmedLabel ? { label: trimmedLabel } : {}),
      ...(count > 1 && trimmedLabel && startNumber > 1 ? { startNumber } : {}),
    };
    if (this.editorMode.kind === 'edit') {
      const idx = this.editorMode.index;
      this.emitPorts(this.ports.map((item, i) => (i === idx ? port : item)));
      this.editorMode = { kind: 'closed' };
    } else {
      this.emitPorts([...this.ports, port]);
      if (keepAdding) {
        this.draftLabel = '';
        this.draftCount = 1;
        this.draftStartNumber = 1;
      } else {
        this.editorMode = { kind: 'closed' };
      }
    }
  }

  private renderInlineEditor() {
    const isEdit = this.editorMode.kind === 'edit';
    const compatibleSignals = this.draftConn
      ? getCompatibleSignalTypesForConnector(this.draftConn, this.signalTypes, {
          alwaysIncludeIds: this.draftSignals,
        })
      : [];
    const showBankStart = this.draftCount > 1;
    const trimmedLabel = this.draftLabel.trim();
    const bankPreview =
      showBankStart && trimmedLabel
        ? (() => {
            const names = expandPortNames({
              count: this.draftCount,
              label: trimmedLabel,
              startNumber: this.draftStartNumber,
            });
            return names.length <= 4
              ? names.join(', ')
              : `${names[0]}, ${names[1]}, …, ${names[names.length - 1]}`;
          })()
        : '';

    return html`
      <div
        class="port-editor"
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            this.closeEditor();
          } else if (
            e.key === 'Enter' &&
            (e.target as HTMLElement | null)?.tagName === 'INPUT' &&
            this.draftConn &&
            this.draftSignals.length > 0
          ) {
            e.preventDefault();
            e.stopPropagation();
            this.handleCommitPort(false);
          }
        }}
      >
        <div class="port-row-primary">
          <div class="field">
            <label for="port-dir">Direction</label>
            <select
              id="port-dir"
              name="portDirection"
              class="select"
              .value=${this.draftDir}
              @change=${(e: Event) => {
                this.draftDir = (e.target as HTMLSelectElement).value as
                  'in' | 'out' | 'bidirectional';
              }}
            >
              <option value="in" ?selected=${this.draftDir === 'in'}>Input</option>
              <option value="out" ?selected=${this.draftDir === 'out'}>Output</option>
              <option value="bidirectional" ?selected=${this.draftDir === 'bidirectional'}>
                Bidirectional
              </option>
            </select>
          </div>
          <sm-connector-picker
            label="Connector"
            placeholder="Select connector…"
            .allowEmpty=${false}
            .connectorTypes=${this.connectorTypes}
            .value=${this.draftConn}
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              e.stopPropagation();
              this.handleConnectorChange(e.detail.value ?? '');
            }}
          ></sm-connector-picker>
          <sm-signal-multi-picker
            label="Signal Types"
            placeholder=${this.draftConn ? 'Select signal type…' : 'Pick connector first…'}
            ?disabled=${!this.draftConn}
            .signalTypes=${compatibleSignals}
            .allSignalTypes=${this.signalTypes}
            .value=${this.draftSignals}
            @sm-change=${(e: CustomEvent<{ value: readonly string[] }>) => {
              e.stopPropagation();
              this.handleSignalsChange(e.detail.value);
            }}
          ></sm-signal-multi-picker>
        </div>

        <div class="port-row-secondary ${showBankStart ? 'has-start' : ''}">
          <div class="field">
            <label for="port-qty">Qty</label>
            <input
              id="port-qty"
              name="portQty"
              class="input tabular"
              type="number"
              min="1"
              .value=${String(this.draftCount)}
              @input=${(e: Event) =>
                (this.draftCount = Math.max(
                  1,
                  Math.trunc(Number((e.target as HTMLInputElement).value)) || 1,
                ))}
            />
          </div>
          ${
            showBankStart
              ? html`
                  <div class="field">
                    <label for="port-start">Start #</label>
                    <input
                      id="port-start"
                      name="portStartNumber"
                      class="input tabular"
                      type="number"
                      min="1"
                      .value=${String(this.draftStartNumber)}
                      @input=${(e: Event) =>
                        (this.draftStartNumber = Math.max(
                          1,
                          Math.trunc(Number((e.target as HTMLInputElement).value)) || 1,
                        ))}
                    />
                  </div>
                `
              : ''
          }
          <div class="field name-field">
            <label for="port-label">
              ${showBankStart ? 'Port Name / Prefix (optional)' : 'Port Name (optional)'}
            </label>
            <input
              id="port-label"
              name="portLabel"
              class="input"
              placeholder=${showBankStart ? 'e.g. Aux, Mic In' : 'e.g. Mic Out, Main L'}
              .value=${this.draftLabel}
              @input=${(e: Event) => (this.draftLabel = (e.target as HTMLInputElement).value)}
            />
          </div>
        </div>

        ${bankPreview ? html`<div class="bank-preview">Channels: ${bankPreview}</div>` : ''}

        <div class="editor-footer">
          <span class="editor-caption">${isEdit ? 'Edit Port' : 'New Port'}</span>
          <div class="editor-actions">
            <button type="button" class="btn btn-sm" @click=${() => this.closeEditor()}>
              Cancel
            </button>
            ${
              !isEdit
                ? html`<button
                    type="button"
                    class="btn btn-sm"
                    ?disabled=${!this.draftConn || this.draftSignals.length === 0}
                    @click=${() => this.handleCommitPort(true)}
                  >
                    Add &amp; Next
                  </button>`
                : ''
            }
            <button
              type="button"
              class="btn btn-primary btn-sm"
              ?disabled=${!this.draftConn || this.draftSignals.length === 0}
              @click=${() => this.handleCommitPort(false)}
            >
              ${isEdit ? 'Save Port' : 'Add Port'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  protected override render() {
    const connById = new Map(this.connectorTypes.map((c) => [c.id, c.label]));
    const sigById = new Map(this.signalTypes.map((s) => [s.id, s.label]));

    return html`
      <div class="stack">
        ${this.ports.map((p, idx) => {
          if (this.editing && this.editorMode.kind === 'edit' && this.editorMode.index === idx) {
            return this.renderInlineEditor();
          }
          const sigLabels = getPortSignals(p)
            .map((id) => sigById.get(id) ?? id)
            .join(', ');
          const connLabel = connById.get(p.connector) ?? p.connector;
          const displayLabel = formatPortLabel(p);
          return html`
            <div class="row">
              <span class="row-main">
                <span class="badge">
                  ${p.direction === 'in' ? 'Input' : p.direction === 'out' ? 'Output' : 'Bidirectional'}
                </span>
                <strong class="tabular">×${p.count}</strong>
                ${displayLabel ? html`<strong>${displayLabel}</strong><span>·</span>` : ''}
                <span>${connLabel}</span>
                <span style="color:var(--sm-text-muted)">· ${sigLabels}</span>
              </span>
              ${
                this.editing
                  ? html`
                      <span class="row-actions">
                        <button
                          type="button"
                          class="btn btn-sm"
                          aria-label="Edit ${displayLabel ?? connLabel} port"
                          @click=${() => this.openEdit(idx)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm"
                          aria-label="Remove ${displayLabel ?? connLabel} port"
                          @click=${() => this.handleRemovePort(idx)}
                        >
                          ✕
                        </button>
                      </span>
                    `
                  : ''
              }
            </div>
          `;
        })}
        ${
          this.ports.length === 0 && this.editorMode.kind !== 'add'
            ? html`<div class="empty">${this.emptyText}</div>`
            : ''
        }
        ${this.editing && this.editorMode.kind === 'add' ? this.renderInlineEditor() : ''}
        ${
          this.editing && this.editorMode.kind !== 'add'
            ? html`
                <div class="add-trigger-row">
                  <button type="button" class="btn btn-sm" @click=${() => this.openAdd()}>
                    + Add Port
                  </button>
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
