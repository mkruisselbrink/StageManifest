// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable Physical I/O Port list & compact inline editor (`<sm-port-list-editor>`).
 * Shared across Equipment Model AV Specs and Taxonomy Category Default Ports.
 * Stays collapsed until `+ Add Port` or `Edit` is clicked, restricts multi-signal
 * jacks strictly to physically compatible signals sharing a connector, and supports
 * numbered channel banks (`Qty > 1` with optional `Start #`).
 */

import {
  DEFAULT_CONNECTOR_TYPES,
  DEFAULT_SIGNAL_TYPES,
  expandPortNames,
  filterCompatibleSecondarySignals,
  formatPortLabel,
  getCompatibleAdditionalSignals,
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

type EditorMode =
  | { readonly kind: 'closed' }
  | { readonly kind: 'add' }
  | { readonly kind: 'edit'; readonly index: number };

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
    draftPrimarySignal: { state: true },
    draftExtraSignals: { state: true },
    draftConn: { state: true },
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
  private draftPrimarySignal = '';
  private draftExtraSignals: readonly string[] = [];
  private draftConn = '';
  private connOverridden = false;
  private draftCount = 1;
  private draftLabel = '';
  private draftStartNumber = 1;

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('editing') && !this.editing && this.editorMode.kind !== 'closed') {
      this.editorMode = { kind: 'closed' };
    }
  }

  private get allDraftSignals(): readonly string[] {
    return this.draftPrimarySignal ? [this.draftPrimarySignal, ...this.draftExtraSignals] : [];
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
    this.draftPrimarySignal = '';
    this.draftExtraSignals = [];
    this.draftConn = '';
    this.connOverridden = false;
    this.draftCount = 1;
    this.draftLabel = '';
    this.draftStartNumber = 1;
  }

  private openEdit(index: number): void {
    const p = this.ports[index];
    if (!p) return;
    const sigs = getPortSignals(p);
    this.editorMode = { kind: 'edit', index };
    this.draftDir = p.direction;
    this.draftPrimarySignal = sigs[0] ?? '';
    this.draftExtraSignals = sigs.slice(1);
    this.draftConn = p.connector;
    this.connOverridden =
      sigs.length === 0 ||
      p.connector !== getDefaultPortConnector(sigs, p.direction, this.connectorTypes);
    this.draftCount = Math.max(1, Math.trunc(p.count));
    this.draftLabel = p.label ?? '';
    this.draftStartNumber = Math.max(1, Math.trunc(p.startNumber ?? 1));
  }

  private closeEditor(): void {
    this.editorMode = { kind: 'closed' };
  }

  private handlePrimarySignalChange(nextPrimary: string): void {
    if (!nextPrimary) {
      this.draftPrimarySignal = '';
      this.draftExtraSignals = [];
      this.draftConn = '';
      this.connOverridden = false;
      return;
    }
    this.draftPrimarySignal = nextPrimary;
    this.draftExtraSignals = filterCompatibleSecondarySignals(
      nextPrimary,
      this.draftExtraSignals,
      this.connectorTypes,
    );
    const allSigs = [nextPrimary, ...this.draftExtraSignals];
    const compat = getCompatibleConnectorTypes(allSigs, this.connectorTypes, {
      mode: 'intersection',
    });
    if (!this.connOverridden || !compat.some((c) => c.id === this.draftConn)) {
      this.connOverridden = false;
      this.draftConn = getDefaultPortConnector(allSigs, this.draftDir, this.connectorTypes);
    }
  }

  private handleToggleExtraSignal(sigId: string): void {
    if (!this.draftPrimarySignal) return;
    const has = this.draftExtraSignals.includes(sigId);
    const nextExtra = has
      ? this.draftExtraSignals.filter((id) => id !== sigId)
      : [...this.draftExtraSignals, sigId];
    this.draftExtraSignals = filterCompatibleSecondarySignals(
      this.draftPrimarySignal,
      nextExtra,
      this.connectorTypes,
    );
    const allSigs = [this.draftPrimarySignal, ...this.draftExtraSignals];
    const compat = getCompatibleConnectorTypes(allSigs, this.connectorTypes, {
      mode: 'intersection',
    });
    if (!this.connOverridden || !compat.some((c) => c.id === this.draftConn)) {
      this.connOverridden = false;
      this.draftConn = getDefaultPortConnector(allSigs, this.draftDir, this.connectorTypes);
    }
  }

  private handleDirChange(nextDir: 'in' | 'out' | 'bidirectional'): void {
    this.draftDir = nextDir;
    const allSigs = this.allDraftSignals;
    if (!this.connOverridden && allSigs.length > 0) {
      this.draftConn = getDefaultPortConnector(allSigs, nextDir, this.connectorTypes);
    }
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

  private handleCommitPort(): void {
    const allSigs = this.allDraftSignals;
    if (allSigs.length === 0 || !this.draftConn) return;
    const trimmedLabel = this.draftLabel.trim();
    const count = Math.max(1, Math.trunc(this.draftCount));
    const startNumber = Math.max(1, Math.trunc(this.draftStartNumber));
    const port: ModelPort = {
      direction: this.draftDir,
      connector: this.draftConn,
      signal: allSigs[0],
      ...(allSigs.length > 1 ? { signals: [...allSigs] } : {}),
      count,
      ...(trimmedLabel ? { label: trimmedLabel } : {}),
      ...(count > 1 && trimmedLabel && startNumber > 1 ? { startNumber } : {}),
    };
    if (this.editorMode.kind === 'edit') {
      const idx = this.editorMode.index;
      this.emitPorts(this.ports.map((item, i) => (i === idx ? port : item)));
    } else {
      this.emitPorts([...this.ports, port]);
    }
    this.editorMode = { kind: 'closed' };
  }

  private renderInlineEditor() {
    const isEdit = this.editorMode.kind === 'edit';
    const allSigs = this.allDraftSignals;
    const compatibleConnectors =
      allSigs.length > 0
        ? getCompatibleConnectorTypes(allSigs, this.connectorTypes, {
            mode: 'intersection',
            alwaysIncludeIds: this.draftConn ? [this.draftConn] : [],
          })
        : [];
    const compatibleExtra = this.draftPrimarySignal
      ? getCompatibleAdditionalSignals(allSigs, this.signalTypes, this.connectorTypes)
      : [];
    const sigById = new Map(this.signalTypes.map((s) => [s.id, s]));
    const selectedExtraRecords = this.draftExtraSignals.map(
      (id) =>
        sigById.get(id) ?? {
          id,
          label: id,
          groupName: '',
          notes: '',
          sortOrder: 0,
          isBuiltin: false,
        },
    );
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
              @change=${(e: Event) =>
                this.handleDirChange(
                  (e.target as HTMLSelectElement).value as 'in' | 'out' | 'bidirectional',
                )}
            >
              <option value="in" ?selected=${this.draftDir === 'in'}>Input</option>
              <option value="out" ?selected=${this.draftDir === 'out'}>Output</option>
              <option value="bidirectional" ?selected=${this.draftDir === 'bidirectional'}>
                Bidirectional
              </option>
            </select>
          </div>
          <sm-signal-picker
            label="Signal Type"
            placeholder="Select signal type…"
            .allowEmpty=${false}
            .signalTypes=${this.signalTypes}
            .value=${this.draftPrimarySignal}
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              e.stopPropagation();
              this.handlePrimarySignalChange(e.detail.value ?? '');
            }}
          ></sm-signal-picker>
          <sm-connector-picker
            label="Connector"
            placeholder=${this.draftPrimarySignal ? 'Select connector…' : 'Pick signal first…'}
            ?disabled=${!this.draftPrimarySignal}
            .allowEmpty=${false}
            .connectorTypes=${compatibleConnectors}
            .value=${this.draftConn}
            @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
              e.stopPropagation();
              if (e.detail.value) {
                this.draftConn = e.detail.value;
                this.connOverridden = true;
              }
            }}
          ></sm-connector-picker>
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
        ${
          selectedExtraRecords.length > 0
            ? html`
                <div class="extra-selected" role="group" aria-label="Additional signals">
                  <span class="extra-label">Also carries:</span>
                  ${selectedExtraRecords.map(
                    (st) => html`
                      <button
                        type="button"
                        class="extra-pill"
                        aria-label="Remove ${st.label}"
                        @click=${() => this.handleToggleExtraSignal(st.id)}
                      >
                        <span>${st.label}</span>
                        <span aria-hidden="true">×</span>
                      </button>
                    `,
                  )}
                </div>
              `
            : ''
        }

        <div class="editor-footer">
          ${
            compatibleExtra.length > 0
              ? html`
                  <select
                    class="select extra-select"
                    aria-label="Also carries compatible signal"
                    @change=${(e: Event) => {
                      const sel = e.target as HTMLSelectElement;
                      const picked = sel.value;
                      sel.value = '';
                      if (picked) this.handleToggleExtraSignal(picked);
                    }}
                  >
                    <option value="">+ Also carries…</option>
                    ${compatibleExtra.map(
                      (st) => html`<option value=${st.id}>${st.label}</option>`,
                    )}
                  </select>
                `
              : html`<span class="editor-caption">${isEdit ? 'Edit Port' : 'New Port'}</span>`
          }
          <div class="editor-actions">
            <button type="button" class="btn btn-sm" @click=${() => this.closeEditor()}>
              Cancel
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              ?disabled=${!this.draftPrimarySignal || !this.draftConn}
              @click=${() => this.handleCommitPort()}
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
