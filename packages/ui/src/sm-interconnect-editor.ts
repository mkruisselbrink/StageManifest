// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unified Cable / Snake / Adapter / CAT-Box interconnect editor and read-only
 * visualizer (`<sm-interconnect-editor>`). Uses a connector-first flow: picking
 * End A mirrors End B automatically and derives sensible default Signal Types,
 * editable in-place via a compact multi-select token combobox alongside Length.
 */

import {
  DEFAULT_CONNECTOR_TYPES,
  DEFAULT_SIGNAL_TYPES,
  deriveInterconnectKindLabel,
  formatInterconnectSummary,
  getCompatibleSignalTypesForCableEnds,
  getCounterpartConnector,
  getDefaultCableEndsForSignals,
  getDefaultSignalsForCableEnds,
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
import { renderMidTapsEditor } from './sm-interconnect-midtaps.js';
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

function sameStringList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((item) => setB.has(item));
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

  /** True once the user manually edits Signal Types so connector tweaks preserve them. */
  private signalsManuallyEdited = false;
  private initializedState = false;

  private get current(): InterconnectSpec {
    return this.value ?? emptyInterconnect();
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (!this.initializedState || (changed.has('readonly') && !this.readonly)) {
      const cur = this.current;
      const derived = getDefaultSignalsForCableEnds(cur.endA, cur.endB, this.signalTypes);
      this.signalsManuallyEdited =
        cur.signalTypes.length > 0 && !sameStringList(cur.signalTypes, derived);
      this.initializedState = true;
    } else if (changed.has('value') && !this.value) {
      this.signalsManuallyEdited = false;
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

  private resolveSignalsForEnds(
    nextEndA: CableEnd,
    nextEndB: CableEnd,
    prevSignals: readonly string[],
  ): readonly string[] {
    const hasAny = nextEndA.connectors.length > 0 || nextEndB.connectors.length > 0;
    if (!hasAny) {
      this.signalsManuallyEdited = false;
      return [];
    }
    if (!this.signalsManuallyEdited) {
      return getDefaultSignalsForCableEnds(nextEndA, nextEndB, this.signalTypes);
    }
    const compatIds = new Set(
      getCompatibleSignalTypesForCableEnds(nextEndA, nextEndB, this.signalTypes).map((s) => s.id),
    );
    const survived = prevSignals.filter((id) => compatIds.has(id));
    if (survived.length > 0) return survived;
    this.signalsManuallyEdited = false;
    return getDefaultSignalsForCableEnds(nextEndA, nextEndB, this.signalTypes);
  }

  private commitEnds(nextEndA: CableEnd, nextEndB: CableEnd): void {
    const cur = this.current;
    const nextSignals = this.resolveSignalsForEnds(nextEndA, nextEndB, cur.signalTypes);
    this.emitChange({
      ...cur,
      signalTypes: nextSignals,
      endA: nextEndA,
      endB: nextEndB,
    });
  }

  private handleSignalsChange(nextSignals: readonly string[]): void {
    const cur = this.current;
    const hasEnds = cur.endA.connectors.length > 0 || cur.endB.connectors.length > 0;
    this.signalsManuallyEdited = nextSignals.length > 0;

    // Convenience fallback: if someone picks a signal before picking connectors, seed smart ends
    if (!hasEnds && nextSignals.length > 0) {
      const [defaultA, defaultB] = getDefaultCableEndsForSignals(nextSignals, this.connectorTypes);
      this.emitChange({
        ...cur,
        signalTypes: nextSignals,
        endA: { ...cur.endA, connectors: [{ connectorType: defaultA, count: 1 }] },
        endB: { ...cur.endB, connectors: [{ connectorType: defaultB, count: 1 }] },
      });
      return;
    }

    this.emitChange({ ...cur, signalTypes: nextSignals });
  }

  private updateEnd(which: 'endA' | 'endB', nextEnd: CableEnd): void {
    const cur = this.current;
    const nextEndA = which === 'endA' ? nextEnd : cur.endA;
    const nextEndB = which === 'endB' ? nextEnd : cur.endB;
    this.commitEnds(nextEndA, nextEndB);
  }

  private handleStarterEndAChange(chosen: string): void {
    if (!chosen) return;
    const cur = this.current;
    const nextEndA: CableEnd = {
      ...cur.endA,
      connectors: [{ connectorType: chosen, count: 1 }],
    };
    const nextEndB: CableEnd =
      cur.endB.connectors.length === 0
        ? {
            ...cur.endB,
            connectors: [
              { connectorType: getCounterpartConnector(chosen, cur.endB.form), count: 1 },
            ],
          }
        : cur.endB;
    this.commitEnds(nextEndA, nextEndB);
  }

  private handleConnectorChange(which: 'endA' | 'endB', idx: number, chosen: string): void {
    const cur = this.current;
    const end = cur[which];
    const prev = end.connectors[idx]?.connectorType;
    const nextConnectors = end.connectors.map((item, i) =>
      i === idx ? { ...item, connectorType: chosen } : item,
    );
    const nextEnd: CableEnd = { ...end, connectors: nextConnectors };

    // Mirror opposite end automatically when changing End A of a standard 1-to-1 matched cable
    if (
      which === 'endA' &&
      end.connectors.length === 1 &&
      cur.endB.connectors.length === 1 &&
      prev &&
      cur.endB.connectors[0].connectorType === getCounterpartConnector(prev, cur.endB.form)
    ) {
      const mirrored = getCounterpartConnector(chosen, cur.endB.form);
      const nextEndB: CableEnd = {
        ...cur.endB,
        connectors: [{ ...cur.endB.connectors[0], connectorType: mirrored }],
      };
      this.commitEnds(nextEnd, nextEndB);
      return;
    }

    this.updateEnd(which, nextEnd);
  }

  private addSmartConnector(which: 'endA' | 'endB'): void {
    const cur = this.current;
    const end = cur[which];
    const other = which === 'endA' ? cur.endB : cur.endA;

    let connectorType = this.connectorTypes[0]?.id ?? 'xlr-3f';
    let count = 1;

    const matchingOther = other.connectors[end.connectors.length];
    if (matchingOther) {
      connectorType = getCounterpartConnector(matchingOther.connectorType, end.form);
      count = matchingOther.count;
    } else if (end.connectors.length === 0 && other.connectors.length > 0) {
      connectorType = getCounterpartConnector(other.connectors[0].connectorType, end.form);
      count = other.connectors[0].count;
    } else if (end.connectors.length > 0) {
      connectorType = end.connectors[end.connectors.length - 1].connectorType;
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
    const isStarterA = which === 'endA' && end.connectors.length === 0;
    const canMirror =
      which === 'endB' && cur.endA.connectors.length > 0 && cur.endB.connectors.length === 0;

    return html`
      <div class="end-card">
        <div class="end-head">
          <strong class="end-title">${title}</strong>
          <select
            class="select end-form-select"
            aria-label="${title} termination form"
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
          isStarterA
            ? html`
                <div class="starter-row">
                  <sm-connector-picker
                    accessible-label="End A connector 1"
                    placeholder="Choose End A connector…"
                    .allowEmpty=${false}
                    .connectorTypes=${this.connectorTypes}
                    .value=${''}
                    @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                      e.stopPropagation();
                      if (e.detail.value) this.handleStarterEndAChange(e.detail.value);
                    }}
                  ></sm-connector-picker>
                </div>
              `
            : end.connectors.length > 0
              ? html`
                  <div class="conn-head">
                    <span>Connector</span>
                    <span>Qty</span>
                    <span></span>
                  </div>
                  ${end.connectors.map(
                    (c, idx) => html`
                      <div class="conn-row">
                        <sm-connector-picker
                          accessible-label="${title} connector ${idx + 1}"
                          .allowEmpty=${false}
                          .connectorTypes=${this.connectorTypes}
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
                            const cnt = Math.max(
                              1,
                              Number((e.target as HTMLInputElement).value) || 1,
                            );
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
                    `,
                  )}
                `
              : html`
                  <div class="end-empty-hint">
                    ${
                      cur.endA.connectors.length === 0
                        ? 'Auto-fills when End A is chosen, or add manually.'
                        : 'No connectors on End B.'
                    }
                  </div>
                `
        }
        ${
          !isStarterA
            ? html`
                <div class="end-actions">
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click=${() => this.addSmartConnector(which)}
                  >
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
              `
            : ''
        }
      </div>
    `;
  }

  protected override render() {
    const cur = this.current;
    const sigById = new Map(this.signalTypes.map((s) => [s.id, s.label]));
    const kindLabel = deriveInterconnectKindLabel(cur);
    const hasAnyConnector = cur.endA.connectors.length > 0 || cur.endB.connectors.length > 0;
    const summary = formatInterconnectSummary(cur, this.connectorTypes);

    if (this.readonly) {
      return html`
        <div class="diagram">
          <span class="badge badge-accent">${kindLabel}</span>
          <strong style="font-size:0.9rem">${summary}</strong>
          ${cur.signalTypes.map((id) => html`<span class="badge">${sigById.get(id) ?? id}</span>`)}
        </div>
        ${renderMidTapsEditor({
          midTaps: cur.midTaps ?? [],
          connectorTypes: this.connectorTypes,
          unitSystem: this.unitSystem,
          readonly: true,
          onChange: () => {},
        })}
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
    const compatibleSignals = getCompatibleSignalTypesForCableEnds(
      cur.endA,
      cur.endB,
      this.signalTypes,
      { alwaysIncludeIds: cur.signalTypes },
    );

    return html`
      <div class="ic-wrap">
        <div class="diagram">
          <span class="badge badge-accent">${kindLabel}</span>
          ${
            hasAnyConnector
              ? html`<span style="font-size:0.86rem;font-weight:600">${summary}</span>`
              : html`<span class="diagram-muted">
                  Choose End A connector below — End B and signal types auto-fill.
                </span>`
          }
        </div>

        <div class="ends-grid">
          ${this.renderEndEditor('endA', 'End A')} ${this.renderEndEditor('endB', 'End B')}
        </div>

        <div class="meta-row">
          <sm-signal-multi-picker
            label="Signal Types"
            placeholder=${hasAnyConnector ? 'Select signal type…' : 'Auto-fills from connectors…'}
            .signalTypes=${compatibleSignals}
            .allSignalTypes=${this.signalTypes}
            .value=${cur.signalTypes}
            @sm-change=${(e: CustomEvent<{ value: readonly string[] }>) => {
              e.stopPropagation();
              this.handleSignalsChange(e.detail.value);
            }}
          ></sm-signal-multi-picker>

          <div class="field">
            <label for="ic-len">
              Length (${isMetric ? 'm' : 'ft'})
              ${secondaryHint ? html`<span class="hint-inline">(${secondaryHint})</span>` : ''}
            </label>
            <div class="len-controls">
              <input
                id="ic-len"
                class="input tabular len-input"
                type="number"
                min="0"
                step="any"
                title="Use 0 for adapters or stage boxes without a cable lead"
                placeholder="0 = adapter"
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
          </div>
        </div>
        ${
          cur.signalTypes.includes('power-ac') || (cur.midTaps?.length ?? 0) > 0
            ? renderMidTapsEditor({
                midTaps: cur.midTaps ?? [],
                connectorTypes: this.connectorTypes,
                unitSystem: this.unitSystem,
                readonly: false,
                onChange: (nextTaps) =>
                  this.emitChange({
                    ...cur,
                    midTaps: nextTaps.length > 0 ? nextTaps : undefined,
                  }),
              })
            : ''
        }
      </div>
    `;
  }
}

if (!customElements.get('sm-interconnect-editor')) {
  customElements.define('sm-interconnect-editor', SmInterconnectEditor);
}
