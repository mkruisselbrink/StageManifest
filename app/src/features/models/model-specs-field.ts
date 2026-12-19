// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Typed AV specification form field renderer for `<sm-model-specs-tab>`:
 * multi-select enum chips (`string[]` + `allowedValues`), strict `<select>`
 * enums (including numeric bit depths & live `stand_types`), `<datalist>`
 * canonical suggestions (`batteryType`), booleans, and numeric/text inputs.
 */

import type {
  SpecFieldDefinition,
  StandTypeRecord,
  WirelessFamilyRecord,
} from '@stagemanifest/core';
import { html, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { formatSpecValue } from '../../lib/format/status.js';

/** Renders one typed spec input control inside `<sm-model-specs-tab>`. */
export function renderSpecFieldControl(p: {
  readonly field: SpecFieldDefinition;
  readonly value: unknown;
  readonly standTypes: readonly StandTypeRecord[];
  readonly wirelessFamilies?: readonly WirelessFamilyRecord[];
  readonly onChange: (nextVal: unknown) => void;
}): TemplateResult {
  const { field: f, value: val, onChange } = p;

  if (f.valueType === 'string[]' && f.allowedValues?.length) {
    const selected = new Set(Array.isArray(val) ? (val as string[]) : []);
    return html`
      <fieldset class="field spec-fieldset">
        <legend class="spec-legend">${f.label}</legend>
        <div class="sm-row-sm sm-row-wrap">
          ${f.allowedValues.map((ev) => {
            const on = selected.has(ev);
            return html`
              <label class="badge spec-chip">
                <input
                  type="checkbox"
                  .checked=${on}
                  @change=${() => {
                    const next = new Set(selected);
                    if (on) next.delete(ev);
                    else next.add(ev);
                    onChange(next.size > 0 ? Array.from(next) : undefined);
                  }}
                />
                ${ev}
              </label>
            `;
          })}
        </div>
      </fieldset>
    `;
  }

  const numOpts = f.allowedNumbers?.map((n) => ({ value: String(n), label: `${n}-bit` }));
  const opts =
    f.key === 'standType'
      ? p.standTypes.map((st) => ({ value: st.id, label: st.label }))
      : (numOpts ??
        f.allowedValues?.map((ev) => ({ value: ev, label: formatSpecValue(f.key, ev) })));

  if (opts && opts.length > 0) {
    return html`
      <div class="field">
        <label for="spec-${f.key}">${f.label}</label>
        <select
          id="spec-${f.key}"
          class="select"
          .value=${val === undefined || val === null ? '' : String(val)}
          @change=${(e: Event) => {
            const next = (e.target as HTMLSelectElement).value;
            onChange(!next ? undefined : f.valueType === 'number' ? Number(next) : next);
          }}
        >
          <option value="" ?selected=${val === undefined || val === null || val === ''}>
            — Unset —
          </option>
          ${opts.map(
            (opt) =>
              html`<option value=${opt.value} ?selected=${String(val) === opt.value}>
                ${opt.label}
              </option>`,
          )}
        </select>
      </div>
    `;
  }

  if (f.valueType === 'boolean') {
    return html`
      <label class="spec-bool-check">
        <input
          type="checkbox"
          .checked=${Boolean(val)}
          @change=${(e: Event) => onChange((e.target as HTMLInputElement).checked)}
        />
        ${f.label}
      </label>
    `;
  }

  const suggestedValues =
    f.key === 'systemFamily' && p.wirelessFamilies?.length
      ? p.wirelessFamilies.map((wf) => wf.label)
      : f.suggestedValues;

  return html`
    <div class="field">
      <label for="spec-${f.key}">${f.label}</label>
      <input
        id="spec-${f.key}"
        class="input ${f.valueType === 'number' ? 'tabular' : ''}"
        type=${f.valueType === 'number' ? 'number' : 'text'}
        step="any"
        list=${ifDefined(suggestedValues?.length ? `dl-spec-${f.key}` : undefined)}
        .value=${
          val === undefined || val === null ? '' : Array.isArray(val) ? val.join(', ') : String(val)
        }
        @input=${(e: Event) => {
          const raw = (e.target as HTMLInputElement).value;
          onChange(
            raw === ''
              ? undefined
              : f.valueType === 'number'
                ? Number(raw)
                : f.valueType === 'string[]'
                  ? raw
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean)
                  : raw,
          );
        }}
      />
      ${
        suggestedValues?.length
          ? html`<datalist id="dl-spec-${f.key}">
              ${suggestedValues.map((sv) => html`<option value=${sv}></option>`)}
            </datalist>`
          : ''
      }
    </div>
  `;
}
