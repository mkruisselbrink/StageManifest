// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unified Cable / Snake / Adapter / CAT-Box interconnect editor and read-only
 * visualizer (`<sm-interconnect-editor>`) with a compact two-step Signal Category
 * -> Signal Type selector.
 */

import {
  DEFAULT_CONNECTOR_TYPES,
  DEFAULT_SIGNAL_TYPES,
  deriveInterconnectKindLabel,
  formatInterconnectSummary,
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
    activeSignalGroup: { state: true },
  };

  public value: InterconnectSpec | undefined = undefined;
  public signalTypes: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES;
  public connectorTypes: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES;
  public unitSystem: UnitSystem = 'imperial';
  public readonly = false;

  private activeSignalGroup = '';
  private wasReadonly = true;

  private get current(): InterconnectSpec {
    return this.value ?? emptyInterconnect();
  }

  private groupSignals(): Map<string, SignalTypeRecord[]> {
    const grouped = new Map<string, SignalTypeRecord[]>();
    for (const st of this.signalTypes) {
      const list = grouped.get(st.groupName) ?? [];
      list.push(st);
      grouped.set(st.groupName, list);
    }
    return grouped;
  }

  private resolveDefaultGroup(grouped: ReadonlyMap<string, SignalTypeRecord[]>): string {
    const firstSelected = this.current.signalTypes[0];
    if (firstSelected) {
      const match = this.signalTypes.find((s) => s.id === firstSelected);
      if (match && grouped.has(match.groupName)) return match.groupName;
    }
    return grouped.keys().next().value ?? '';
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    const enteringEdit = this.wasReadonly && !this.readonly;
    this.wasReadonly = this.readonly;
    const grouped = this.groupSignals();
    if (
      enteringEdit ||
      !this.activeSignalGroup ||
      !grouped.has(this.activeSignalGroup) ||
      (changed.has('signalTypes') && !grouped.has(this.activeSignalGroup))
    ) {
      this.activeSignalGroup = this.resolveDefaultGroup(grouped);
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

  private toggleSignal(id: string): void {
    const cur = this.current;
    const has = cur.signalTypes.includes(id);
    const signalTypes = has ? cur.signalTypes.filter((s) => s !== id) : [...cur.signalTypes, id];
    this.emitChange({ ...cur, signalTypes });
  }

  private updateEnd(which: 'endA' | 'endB', nextEnd: CableEnd): void {
    this.emitChange({ ...this.current, [which]: nextEnd });
  }

  private renderEndEditor(which: 'endA' | 'endB', title: string) {
    const end = this.current[which];
    const defaultConn = this.connectorTypes[0]?.id ?? 'xlr-3f';
    return html`
      <div class="end-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
          <strong style="font-size:0.88rem">${title}</strong>
          <select
            class="select"
            aria-label="${title} termination form"
            style="width:auto;padding:0.2rem 0.45rem;font-size:0.8rem"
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
        ${end.connectors.map(
          (c, idx) => html`
            <div class="conn-row">
              <sm-connector-picker
                accessible-label="${title} connector ${idx + 1}"
                .allowEmpty=${false}
                .connectorTypes=${this.connectorTypes}
                .value=${c.connectorType}
                @sm-change=${(e: CustomEvent<{ value: string | null }>) => {
                  const chosen = e.detail.value ?? c.connectorType;
                  const next = end.connectors.map((item, i) =>
                    i === idx ? { ...item, connectorType: chosen } : item,
                  );
                  this.updateEnd(which, { ...end, connectors: next });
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
          `,
        )}

        <button
          type="button"
          class="btn btn-sm"
          style="margin-top:0.45rem"
          @click=${() =>
            this.updateEnd(which, {
              ...end,
              connectors: [...end.connectors, { connectorType: defaultConn, count: 1 }],
            })}
        >
          + Add Connector
        </button>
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

    const groupedSignals = this.groupSignals();
    const groupEntries = [...groupedSignals.entries()];
    const activeGroup = groupedSignals.has(this.activeSignalGroup)
      ? this.activeSignalGroup
      : this.resolveDefaultGroup(groupedSignals);
    const activeItems = groupedSignals.get(activeGroup) ?? [];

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
          <div class="sig-header">
            <span id="sig-types-lbl" class="field-label">Signal Types</span>
            ${
              cur.signalTypes.length > 0
                ? html`
                    <div class="selected-pills" aria-label="Selected signal types">
                      ${cur.signalTypes.map((id) => {
                        const label = sigById.get(id) ?? id;
                        return html`
                          <span class="selected-pill">
                            <span>${label}</span>
                            <button
                              type="button"
                              class="pill-remove"
                              aria-label="Remove ${label}"
                              @click=${() => this.toggleSignal(id)}
                            >
                              ×
                            </button>
                          </span>
                        `;
                      })}
                    </div>
                  `
                : html`<span class="field-hint">
                    Pick a category, then choose one or more signals.
                  </span>`
            }
          </div>
          <div class="sig-picker" aria-labelledby="sig-types-lbl">
            <div class="sig-cats" role="group" aria-label="Signal type category">
              ${groupEntries.map(([grp, items]) => {
                const isActive = grp === activeGroup;
                const selectedInGroup = items.filter((st) =>
                  cur.signalTypes.includes(st.id),
                ).length;
                return html`
                  <button
                    type="button"
                    class="sig-cat-btn ${isActive ? 'active' : ''}"
                    aria-pressed=${String(isActive)}
                    @click=${() => {
                      this.activeSignalGroup = grp;
                    }}
                  >
                    <span>${grp}</span>
                    ${
                      selectedInGroup > 0
                        ? html`<span class="cat-count tabular">${selectedInGroup}</span>`
                        : ''
                    }
                  </button>
                `;
              })}
            </div>
            <div class="sig-subtypes" role="group" aria-label="${activeGroup} signal types">
              ${activeItems.map((st) => {
                const active = cur.signalTypes.includes(st.id);
                return html`
                  <button
                    type="button"
                    class="sig-chip ${active ? 'active' : ''}"
                    aria-pressed=${String(active)}
                    @click=${() => this.toggleSignal(st.id)}
                  >
                    ${st.label}
                  </button>
                `;
              })}
            </div>
          </div>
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
