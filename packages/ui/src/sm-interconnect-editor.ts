// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unified Cable / Snake / Adapter / CAT-Box interconnect editor and read-only
 * visualizer (`<sm-interconnect-editor>`).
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
import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';
import './sm-pickers.js';

const interconnectCss = css`
  :host {
    display: block;
  }
  .diagram {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    padding: 0.7rem 0.9rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
  }
  .ends-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 0.85rem;
    margin-top: 0.75rem;
  }
  .end-card {
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    padding: 0.7rem;
    background: var(--sm-surface);
  }
  .conn-head {
    display: grid;
    grid-template-columns: 1fr 64px 32px;
    gap: 0.4rem;
    margin-top: 0.5rem;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .conn-row {
    display: grid;
    grid-template-columns: 1fr 64px auto;
    gap: 0.4rem;
    margin-top: 0.35rem;
    align-items: center;
  }
  .sig-groups {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin-top: 0.35rem;
  }
  .sig-group-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
  }
  .sig-group-label {
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--sm-text-muted);
    min-width: 118px;
  }
  .sig-chip {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.5rem;
    border-radius: 999px;
    border: 1px solid var(--sm-control-border);
    font-size: 0.76rem;
    cursor: pointer;
    background: var(--sm-surface);
    color: inherit;
    font-family: inherit;
  }
  .sig-chip.active {
    background: var(--sm-accent-fill);
    color: var(--sm-accent-text);
    border-color: var(--sm-accent-fill);
  }
  .sig-chip:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }
  @media (max-width: 720px) {
    .sig-chip {
      min-height: 44px;
      min-width: 44px;
      justify-content: center;
      padding: 0.4rem 0.75rem;
    }
  }
  .field-hint {
    font-size: 0.75rem;
    color: var(--sm-text-muted);
  }
  .field-label {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
`;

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

  private get current(): InterconnectSpec {
    return this.value ?? emptyInterconnect();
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

    const groupedSignals = new Map<string, SignalTypeRecord[]>();
    for (const st of this.signalTypes) {
      const list = groupedSignals.get(st.groupName) ?? [];
      list.push(st);
      groupedSignals.set(st.groupName, list);
    }

    return html`
      <div>
        <div class="diagram">
          <span class="badge badge-accent">${kindLabel}</span>
          <span style="font-size:0.86rem;font-weight:600">${summary}</span>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:1rem;align-items:end;margin-top:0.75rem">
          <div class="field" style="flex:0 1 240px">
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
            <input
              id="ic-len"
              class="input tabular"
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
            <span class="field-hint">Use 0 for adapters or stage boxes without a cable lead.</span>
          </div>
          <label
            style="display:flex;align-items:center;gap:0.5rem;padding-bottom:0.45rem;font-weight:500"
          >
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

        <div class="field" style="margin-top:0.75rem">
          <span id="sig-types-lbl" class="field-label">Signal Types</span>
          <div class="sig-groups" role="group" aria-labelledby="sig-types-lbl">
            ${[...groupedSignals.entries()].map(
              ([grp, items]) => html`
                <div class="sig-group-row">
                  <span class="sig-group-label">${grp}</span>
                  ${items.map((st) => {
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
              `,
            )}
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
