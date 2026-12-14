// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for optional intermediate cable taps (`midTaps`)
 * on multi-tap stage stringers inside `<sm-interconnect-editor>`.
 */

import type { CableMidTap, ConnectorTypeRecord, UnitSystem } from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';

/** Renders optional mid-cable taps (hidden behind "+ Add Mid-Cable Tap" when empty). */
export function renderMidTapsEditor(props: {
  readonly midTaps: readonly CableMidTap[];
  readonly connectorTypes: readonly ConnectorTypeRecord[];
  readonly unitSystem?: UnitSystem;
  readonly readonly: boolean;
  readonly onChange: (next: readonly CableMidTap[]) => void;
}): TemplateResult | string {
  const { midTaps, connectorTypes, readonly, onChange } = props;
  const isMetric = props.unitSystem === 'metric';
  const unitLabel = isMetric ? 'm' : 'ft';
  const toDisplay = (ft: number) => (isMetric ? Math.round(ft * 0.3048 * 100) / 100 : ft);
  const fromDisplay = (v: number) => (isMetric ? Math.round((v / 0.3048) * 100) / 100 : v);
  const labelById = new Map(connectorTypes.map((c) => [c.id, c.label]));
  const acConnectors = connectorTypes.filter((c) => c.family === 'Power AC');
  const options = acConnectors.length > 0 ? acConnectors : connectorTypes;

  if (readonly) {
    if (midTaps.length === 0) return '';
    return html`
      <div style="margin-top:0.5rem;font-size:0.84rem;color:var(--sm-text-muted)">
        <strong>Mid-cable taps:</strong>
        ${midTaps
          .map((t) => {
            const conns = t.connectors
              .map((c) => `${c.count}× ${labelById.get(c.connectorType) ?? c.connectorType}`)
              .join(' + ');
            return `@ ${toDisplay(t.offsetFt)} ${unitLabel} (${conns})`;
          })
          .join(' · ')}
      </div>
    `;
  }

  return html`
    <div style="margin-top:0.65rem;padding-top:0.55rem;border-top:1px solid var(--sm-border)">
      <div
        style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap"
      >
        <span style="font-size:0.82rem;font-weight:600;color:var(--sm-text-muted)">
          Mid-Cable Taps ${midTaps.length > 0 ? `(${midTaps.length})` : '(multi-tap stringers)'}
        </span>
        <button
          type="button"
          class="btn btn-sm"
          @click=${() => {
            const lastOffset = midTaps.length > 0 ? midTaps[midTaps.length - 1]!.offsetFt : 0;
            onChange([
              ...midTaps,
              {
                offsetFt: lastOffset + 10,
                connectors: [{ connectorType: 'nema-5-15-f', count: 1 }],
              },
            ]);
          }}
        >
          + Add Mid-Cable Tap
        </button>
      </div>
      ${
        midTaps.length > 0
          ? html`
              <div style="display:flex;flex-direction:column;gap:0.4rem;margin-top:0.45rem">
                <div
                  style="display:flex;gap:0.4rem;align-items:center;font-size:0.75rem;font-weight:600;color:var(--sm-text-muted)"
                >
                  <span style="width:72px">Offset (${unitLabel})</span>
                  <span style="width:58px">Qty</span>
                  <span style="flex:1;min-width:170px">Connector</span>
                  <span style="width:28px"></span>
                </div>
                ${midTaps.map((tap, idx) => {
                  const conn = tap.connectors[0] ?? { connectorType: 'nema-5-15-f', count: 1 };
                  return html`
                    <div style="display:flex;gap:0.4rem;align-items:center;flex-wrap:wrap">
                      <input
                        class="input tabular"
                        type="number"
                        min="0.1"
                        step="any"
                        style="width:72px"
                        aria-label="Tap offset in ${isMetric ? 'meters' : 'feet'}"
                        .value=${String(toDisplay(tap.offsetFt))}
                        @input=${(e: Event) => {
                          const raw = Math.max(
                            0.1,
                            Number((e.target as HTMLInputElement).value) || 0.1,
                          );
                          const v = Math.max(0.5, fromDisplay(raw));
                          const next = midTaps.map((t, i) =>
                            i === idx ? { ...t, offsetFt: v } : t,
                          );
                          onChange(next);
                        }}
                      />
                      <input
                        class="input tabular"
                        type="number"
                        min="1"
                        max="16"
                        style="width:58px"
                        aria-label="Outlets at tap"
                        .value=${String(conn.count)}
                        @input=${(e: Event) => {
                          const cnt = Math.max(
                            1,
                            Math.trunc(Number((e.target as HTMLInputElement).value) || 1),
                          );
                          const next = midTaps.map((t, i) =>
                            i === idx
                              ? {
                                  ...t,
                                  connectors: [{ connectorType: conn.connectorType, count: cnt }],
                                }
                              : t,
                          );
                          onChange(next);
                        }}
                      />
                      <select
                        class="select"
                        style="min-width:170px;flex:1"
                        aria-label="Tap connector type"
                        .value=${conn.connectorType}
                        @change=${(e: Event) => {
                          const ct = (e.target as HTMLSelectElement).value;
                          const next = midTaps.map((t, i) =>
                            i === idx
                              ? { ...t, connectors: [{ connectorType: ct, count: conn.count }] }
                              : t,
                          );
                          onChange(next);
                        }}
                      >
                        ${options.map(
                          (c) =>
                            html`<option value=${c.id} ?selected=${c.id === conn.connectorType}>
                              ${c.label}
                            </option>`,
                        )}
                      </select>
                      <button
                        type="button"
                        class="btn btn-sm"
                        aria-label="Remove mid-cable tap"
                        @click=${() => onChange(midTaps.filter((_, i) => i !== idx))}
                      >
                        ✕
                      </button>
                    </div>
                  `;
                })}
              </div>
            `
          : ''
      }
    </div>
  `;
}
