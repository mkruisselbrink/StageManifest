// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unified Cable / Snake / Adapter / CAT-Box interconnect editor and read-only
 * visualizer (`<sm-interconnect-editor>`) with signal-compatible connector
 * filtering and smart opposite-end gender/type defaults.
 */

import {
  DEFAULT_CONNECTOR_TYPES,
  DEFAULT_SIGNAL_TYPES,
  deriveInterconnectKindLabel,
  formatInterconnectSummary,
  getCompatibleConnectorTypes,
  getCounterpartConnector,
  getDefaultCableEndsForSignals,
  type CableEnd,
  type CableEndForm,
  type ConnectorTypeRecord,
  type InterconnectSpec,
  type SignalTypeRecord,
  type UnitSystem,
} from '@stagemanifest/core';
import { html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';
import { interconnectCss } from './sm-interconnect-editor.css.js';
import './sm-pickers.js';
import './sm-signal-multi-picker.js';

function emptyInterconnect(): InterconnectSpec {
  return {
    signalTypes: [],
    lengthFt: null,
    lengthM: null,
    endA: { form: 'flying', connectors: [] },
    endB: { form: 'flying', connectors: [] },
  };
}

/** Displays or edits a unified `InterconnectSpec` (`<sm-interconnect-editor>`). */
export class SmInterconnectEditor extends LitElement {
  public static override styles = [baseControlStyles, interconnectCss];

  public static override properties = {
    value: { attribute: false },
    signalTypes: { attribute: false },
    connectorTypes: { attribute: false },
    unitSystem: { type: String },
    readonly: { type: Boolean },
  };

  public value: InterconnectSpec | undefined = undefined;
  public signalTypes: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES;
  public connectorTypes: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES;
  public unitSystem: UnitSystem = 'imperial';
  public readonly = false;

  /** True once the user manually touches connectors (so signal toggles stop overwriting ends). */
  private endsManuallyEdited = false;
  private initializedEnds = false;

  private get current(): InterconnectSpec {
    return this.value ?? emptyInterconnect();
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (!this.initializedEnds || (changed.has('readonly') && !this.readonly)) {
      const cur = this.current;
      this.endsManuallyEdited = cur.endA.connectors.length > 0 || cur.endB.connectors.length > 0;
      this.initializedEnds = true;
    } else if (changed.has('value') && !this.value) {
      this.endsManuallyEdited = false;
    }
  }

  private emitChange(next: InterconnectSpec): void {
    this.dispatchEvent(
      new CustomEvent('sm-change', {
        detail: { interconnect: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private handleSignalsChange(nextSignals: readonly string[]): void {
    const cur = this.current;
    if (!this.endsManuallyEdited) {
      if (nextSignals.length > 0) {
        const [defaultA, defaultB] = getDefaultCableEndsForSignals(
          nextSignals,
          this.connectorTypes,
        );
        this.emitChange({
          ...cur,
          signalTypes: nextSignals,
          endA: { ...cur.endA, connectors: [{ connectorType: defaultA, count: 1 }] },
          endB: { ...cur.endB, connectors: [{ connectorType: defaultB, count: 1 }] },
        });
        return;
      }
      this.emitChange({
        ...cur,
        signalTypes: nextSignals,
        endA: { ...cur.endA, connectors: [] },
        endB: { ...cur.endB, connectors: [] },
      });
      return;
    }
    this.emitChange({ ...cur, signalTypes: nextSignals });
  }

  private updateEnd(which: 'endA' | 'endB', nextEnd: CableEnd, manual = true): void {
    if (manual) this.endsManuallyEdited = true;
    this.emitChange({ ...this.current, [which]: nextEnd });
  }

  private handleConnectorChange(which: 'endA' | 'endB', idx: number, chosen: string): void {
    const cur = this.current;
    const end = cur[which];
    const prev = end.connectors[idx]?.connectorType;
    const nextConnectors = end.connectors.map((item, i) =>
      i === idx ? { ...item, connectorType: chosen } : item,
    );
    this.endsManuallyEdited = true;

    // Mirror opposite end automatically when changing End A of a standard 1-to-1 matched cable
    if (
      which === 'endA' &&
      end.connectors.length === 1 &&
      cur.endB.connectors.length === 1 &&
      prev &&
      cur.endB.connectors[0].connectorType === getCounterpartConnector(prev, cur.endB.form)
    ) {
      const mirrored = getCounterpartConnector(chosen, cur.endB.form);
      this.emitChange({
        ...cur,
        endA: { ...end, connectors: nextConnectors },
        endB: {
          ...cur.endB,
          connectors: [{ ...cur.endB.connectors[0], connectorType: mirrored }],
        },
      });
      return;
    }

    this.emitChange({ ...cur, [which]: { ...end, connectors: nextConnectors } });
  }

  private addSmartConnector(which: 'endA' | 'endB'): void {
    const cur = this.current;
    const end = cur[which];
    const other = which === 'endA' ? cur.endB : cur.endA;
    const compatible = getCompatibleConnectorTypes(cur.signalTypes, this.connectorTypes, {
      mode: 'union',
    });
    const [defaultA, defaultB] = getDefaultCableEndsForSignals(cur.signalTypes, compatible);

    let connectorType = which === 'endA' ? defaultA : defaultB;
    let count = 1;

    const matchingOther = other.connectors[end.connectors.length];
    if (matchingOther) {
      connectorType = getCounterpartConnector(matchingOther.connectorType, end.form);
      count = matchingOther.count;
    } else if (end.connectors.length === 0 && other.connectors.length > 0) {
      connectorType = getCounterpartConnector(other.connectors[0].connectorType, end.form);
      count = other.connectors[0].count;
    }

    this.updateEnd(which, {
      ...end,
      connectors: [...end.connectors, { connectorType, count }],
    });
  }

  private mirrorEndAIntoEndB(): void {
    const cur = this.current;
    const mirrored = cur.endA.connectors.map((c) => ({
      connectorType: getCounterpartConnector(c.connectorType, cur.endB.form),
      count: c.count,
    }));
    this.updateEnd('endB', { ...cur.endB, connectors: mirrored });
  }

  private renderEndEditor(which: 'endA' | 'endB', title: string) {
    const cur = this.current;
    const end = cur[which];
    const canMirror =
      which === 'endB' && cur.endA.connectors.length > 0 && cur.endB.connectors.length === 0;

    return html`
      <div class="end-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
          <strong style="font-size:0.88rem">${title}</strong>
          <select
            class="select"
            aria-label="${title} termination form"
            style="width:auto;padding:0.2rem 2.1rem 0.2rem 0.5rem;font-size:0.8rem"
            .value=${end.form}
            @change=${(e: Event) =>
              this.updateEnd(which, {
                ...end,
                form: (e.target as HTMLSelectElement).value as CableEndForm,
              })}
          >
            <option value="flying" ?selected=${end.form === 'flying'}>
              Cable / Fanout (flying lead)
            </option>
            <option value="chassis" ?selected=${end.form === 'chassis'}>
              Box / Panel (chassis mount)
            </option>
          </select>
        </div>
        ${
          end.connectors.length > 0
            ? html`<div class="conn-head">
                <span>Connector</span>
                <span>Qty</span>
                <span></span>
              </div>`
            : ''
        }
        ${end.connectors.map((c, idx) => {
          const filteredConnectors = getCompatibleConnectorTypes(
            cur.signalTypes,
            this.connectorTypes,
            { mode: 'union', alwaysIncludeIds: [c.connectorType] },
          );
          return html`
            <div class="conn-row">
              <sm-connector-picker
                accessible-label="${title} connector ${idx + 1}"
                .allowEmpty=${false}
                .connectorTypes=${filteredConnectors}
                .value=${c.connectorType}
                @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                  e.stopPropagation();
                  const chosen = e.detail.value ?? c.connectorType;
                  this.handleConnectorChange(which, idx, chosen);
                }}
              ></sm-connector-picker>
              <input
                class="input tabular"
                type="number"
                min="1"
                aria-label="${title} connector ${idx + 1} count"
                .value=${String(c.count)}
                @input=${(e: Event) => {
                  const cnt = Math.max(1, Number((e.target as HTMLInputElement).value) || 1);
                  const next = end.connectors.map((item, i) =>
                    i === idx ? { ...item, count: cnt } : item,
                  );
                  this.updateEnd(which, { ...end, connectors: next });
                }}
              />
              <button
                type="button"
                class="btn btn-sm"
                aria-label="Remove connector"
                @click=${() =>
                  this.updateEnd(which, {
                    ...end,
                    connectors: end.connectors.filter((_, i) => i !== idx),
                  })}
              >
                ✕
              </button>
            </div>
          `;
        })}

        <div class="end-actions">
          <button type="button" class="btn btn-sm" @click=${() => this.addSmartConnector(which)}>
            + Add Connector
          </button>
          ${
            canMirror
              ? html`<button
                  type="button"
                  class="btn btn-sm"
                  @click=${() => this.mirrorEndAIntoEndB()}
                >
                  Mirror End A
                </button>`
              : ''
          }
        </div>
      </div>
    `;
  }

  protected override render() {
    const cur = this.current;
    const sigById = new Map(this.signalTypes.map((s) => [s.id, s.label]));
    const kindLabel = deriveInterconnectKindLabel(cur);
    const summary = formatInterconnectSummary(cur, this.connectorTypes);

    if (this.readonly) {
      return html`
        <div class="diagram">
          <span class="badge badge-accent">${kindLabel}</span>
          <strong style="font-size:0.9rem">${summary}</strong>
          ${cur.signalTypes.map((id) => html`<span class="badge">${sigById.get(id) ?? id}</span>`)}
        </div>
      `;
    }

    const isMetric = this.unitSystem === 'metric';
    const primaryVal = isMetric ? cur.lengthM : cur.lengthFt;
    const secondaryHint = isMetric
      ? cur.lengthFt != null
        ? `≈ ${cur.lengthFt} ft`
        : ''
      : cur.lengthM != null
        ? `≈ ${cur.lengthM} m`
        : '';

    return html`
      <div>
        <div class="diagram">
          <span class="badge badge-accent">${kindLabel}</span>
          <span style="font-size:0.86rem;font-weight:600">${summary}</span>
        </div>

        <div class="field" style="margin-top:0.75rem">
          <label for="ic-len">
            Length (${isMetric ? 'm' : 'ft'})
            ${
              secondaryHint
                ? html`<span style="font-weight:400;color:var(--sm-text-muted)"
                    >(${secondaryHint})</span
                  >`
                : ''
            }
          </label>
          <div class="len-controls">
            <input
              id="ic-len"
              class="input tabular len-input"
              type="number"
              min="0"
              step="any"
              placeholder=${isMetric ? 'e.g. 7.5' : 'e.g. 25'}
              .value=${primaryVal === null ? '' : String(primaryVal)}
              @input=${(e: Event) => {
                const raw = (e.target as HTMLInputElement).value;
                if (raw === '') {
                  this.emitChange({ ...cur, lengthFt: null, lengthM: null });
                  return;
                }
                const v = Math.max(0, Number(raw));
                if (isMetric) {
                  this.emitChange({
                    ...cur,
                    lengthM: v,
                    lengthFt: Math.round((v / 0.3048) * 100) / 100,
                  });
                } else {
                  this.emitChange({
                    ...cur,
                    lengthFt: v,
                    lengthM: Math.round(v * 0.3048 * 100) / 100,
                  });
                }
              }}
            />
            <label class="coiled-toggle">
              <input
                type="checkbox"
                .checked=${Boolean(cur.coiled)}
                @change=${(e: Event) =>
                  this.emitChange({
                    ...cur,
                    coiled: (e.target as HTMLInputElement).checked || undefined,
                  })}
              />
              Coiled cable
            </label>
          </div>
          <span class="field-hint">Use 0 for adapters or stage boxes without a cable lead.</span>
        </div>

        <div class="field" style="margin-top:0.75rem">
          <sm-signal-multi-picker
            label="Signal Types"
            .signalTypes=${this.signalTypes}
            .value=${cur.signalTypes}
            @sm-change=${(e: CustomEvent<{ value: readonly string[] }>) => {
              e.stopPropagation();
              this.handleSignalsChange(e.detail.value);
            }}
          ></sm-signal-multi-picker>
        </div>

        <div class="ends-grid">
          ${this.renderEndEditor('endA', 'End A')} ${this.renderEndEditor('endB', 'End B')}
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-interconnect-editor')) {
  customElements.define('sm-interconnect-editor', SmInterconnectEditor);
}
