// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable compact two-step Signal Category -> Signal Type multi-selector
 * (`<sm-signal-multi-picker>`) shared across cable interconnect editing and
 * hardware Physical I/O Port configuration.
 */

import { DEFAULT_SIGNAL_TYPES, type SignalTypeRecord } from '@stagemanifest/core';
import { html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';
import { signalMultiPickerCss } from './sm-signal-multi-picker.css.js';

/** Two-step Signal Category -> Signal Type selector emitting `sm-change` with `{ value }`. */
export class SmSignalMultiPicker extends LitElement {
  public static override styles = [baseControlStyles, signalMultiPickerCss];

  public static override properties = {
    label: { type: String },
    hint: { type: String },
    signalTypes: { attribute: false },
    value: { attribute: false },
    activeGroup: { state: true },
  };

  public label = 'Signal Types';
  public hint = 'Pick a category, then choose one or more signals.';
  public signalTypes: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES;
  public value: readonly string[] = [];

  private activeGroup = '';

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
    const firstSelected = this.value[0];
    if (firstSelected) {
      const match = this.signalTypes.find((s) => s.id === firstSelected);
      if (match && grouped.has(match.groupName)) return match.groupName;
    }
    return grouped.keys().next().value ?? '';
  }

  protected override willUpdate(): void {
    const grouped = this.groupSignals();
    if (!this.activeGroup || !grouped.has(this.activeGroup)) {
      this.activeGroup = this.resolveDefaultGroup(grouped);
    }
  }

  private toggleSignal(id: string): void {
    const has = this.value.includes(id);
    const next = has ? this.value.filter((s) => s !== id) : [...this.value, id];
    this.dispatchEvent(
      new CustomEvent('sm-change', {
        detail: { value: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected override render() {
    const sigById = new Map(this.signalTypes.map((s) => [s.id, s.label]));
    const groupedSignals = this.groupSignals();
    const groupEntries = [...groupedSignals.entries()];
    const activeGroup = groupedSignals.has(this.activeGroup)
      ? this.activeGroup
      : this.resolveDefaultGroup(groupedSignals);
    const activeItems = groupedSignals.get(activeGroup) ?? [];

    return html`
      <div>
        <div class="sig-header">
          <span id="sig-types-lbl" class="field-label">${this.label}</span>
          ${
            this.value.length > 0
              ? html`
                  <div class="selected-pills" aria-label="Selected signal types">
                    ${this.value.map((id) => {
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
              : html`<span class="field-hint">${this.hint}</span>`
          }
        </div>
        <div class="sig-picker" aria-labelledby="sig-types-lbl">
          <div class="sig-cats" role="group" aria-label="Signal type category">
            ${groupEntries.map(([grp, items]) => {
              const isActive = grp === activeGroup;
              const selectedInGroup = items.filter((st) => this.value.includes(st.id)).length;
              return html`
                <button
                  type="button"
                  class="sig-cat-btn ${isActive ? 'active' : ''}"
                  aria-pressed=${String(isActive)}
                  @click=${() => {
                    this.activeGroup = grp;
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
              const active = this.value.includes(st.id);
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
    `;
  }
}

if (!customElements.get('sm-signal-multi-picker')) {
  customElements.define('sm-signal-multi-picker', SmSignalMultiPicker);
}
