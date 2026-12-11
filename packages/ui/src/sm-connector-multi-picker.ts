// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable searchable multi-select connector picker (`<sm-connector-multi-picker>`)
 * grouped by connector family with removable selected chips.
 */

import type { ConnectorTypeRecord } from '@stagemanifest/core';
import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';

const pickerCss = css`
  .wrap {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.16rem 0.5rem;
    border-radius: 999px;
    font-size: 0.78rem;
    border: 1px solid var(--sm-border-strong);
    background: var(--sm-surface-raised);
  }
  .chip button {
    background: none;
    border: none;
    color: inherit;
    cursor: pointer;
    padding: 0;
    font-size: 0.85rem;
    line-height: 1;
  }
  .add-row {
    display: flex;
    gap: 0.35rem;
    align-items: center;
  }
`;

/** Multi-select connector picker emitting `sm-change` with `{ value: readonly string[] }`. */
export class SmConnectorMultiPicker extends LitElement {
  public static override styles = [baseControlStyles, pickerCss];

  public static override properties = {
    label: { type: String },
    connectorTypes: { attribute: false },
    value: { attribute: false },
    excludeId: { type: String },
    searchQuery: { state: true },
  };

  public label = 'Connectors';
  public connectorTypes: readonly ConnectorTypeRecord[] = [];
  public value: readonly string[] = [];
  public excludeId = '';
  private searchQuery = '';

  private emit(next: readonly string[]): void {
    this.dispatchEvent(
      new CustomEvent('sm-change', {
        detail: { value: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private addId(id: string): void {
    if (!id || this.value.includes(id)) return;
    this.emit([...this.value, id]);
  }

  private removeId(id: string): void {
    this.emit(this.value.filter((x) => x !== id));
  }

  protected override render() {
    const byId = new Map(this.connectorTypes.map((c) => [c.id, c]));
    const q = this.searchQuery.trim().toLowerCase();
    const candidates = this.connectorTypes.filter((c) => {
      if (c.id === this.excludeId || this.value.includes(c.id)) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q) ||
        c.family.toLowerCase().includes(q)
      );
    });

    const grouped = new Map<string, ConnectorTypeRecord[]>();
    for (const c of candidates) {
      const list = grouped.get(c.family) ?? [];
      list.push(c);
      grouped.set(c.family, list);
    }

    return html`
      <div class="wrap">
        <label style="font-size:0.82rem;font-weight:600">${this.label}</label>
        ${
          this.value.length > 0
            ? html`
                <div class="chips">
                  ${this.value.map((id) => {
                    const rec = byId.get(id);
                    return html`
                      <span class="chip">
                        <span class="mono">${rec ? `${rec.label} (${id})` : id}</span>
                        <button
                          type="button"
                          aria-label="Remove ${id}"
                          @click=${() => this.removeId(id)}
                        >
                          ×
                        </button>
                      </span>
                    `;
                  })}
                </div>
              `
            : html`<span style="font-size:0.78rem;color:var(--sm-text-muted)">None selected</span>`
        }
        <div class="add-row">
          <input
            class="input"
            type="search"
            style="max-width:160px;padding:0.25rem 0.5rem;font-size:0.82rem"
            aria-label="Filter ${this.label}"
            placeholder="Filter…"
            .value=${this.searchQuery}
            @input=${(e: Event) => (this.searchQuery = (e.target as HTMLInputElement).value)}
          />
          <select
            class="select"
            style="flex:1;padding:0.25rem 0.5rem;font-size:0.82rem"
            aria-label="Add to ${this.label}"
            @change=${(e: Event) => {
              const sel = e.target as HTMLSelectElement;
              if (sel.value) {
                this.addId(sel.value);
                sel.value = '';
              }
            }}
          >
            <option value="">+ Add connector…</option>
            ${[...grouped.entries()].map(
              ([fam, list]) => html`
                <optgroup label=${fam}>
                  ${list.map((c) => html`<option value=${c.id}>${c.label} (${c.id})</option>`)}
                </optgroup>
              `,
            )}
          </select>
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-connector-multi-picker')) {
  customElements.define('sm-connector-multi-picker', SmConnectorMultiPicker);
}
