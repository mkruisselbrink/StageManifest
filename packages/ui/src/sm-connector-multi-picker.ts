// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable single-control searchable multi-select connector picker
 * (`<sm-connector-multi-picker>`) using a top-layer `popover="manual"` listbox
 * grouped by connector family with removable selected chips.
 */

import type { ConnectorTypeRecord } from '@stagemanifest/core';
import { css, html } from 'lit';
import { baseControlStyles } from './base-styles.css.js';
import { comboboxStyles } from './sm-combobox.css.js';
import { SmMultiComboboxBase } from './sm-multi-combobox.js';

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
  @media (max-width: 720px) {
    .chip {
      padding: 0 0.2rem 0 0.6rem;
      min-height: 44px;
    }
    .chip button {
      min-width: 44px;
      min-height: 44px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 1rem;
    }
  }
  .fam-header {
    padding: 0.3rem 0.55rem 0.15rem;
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--sm-text-muted);
  }
`;

/** Multi-select connector picker emitting `sm-change` with `{ value: readonly string[] }`. */
export class SmConnectorMultiPicker extends SmMultiComboboxBase<ConnectorTypeRecord> {
  public static override styles = [baseControlStyles, comboboxStyles, pickerCss];

  public static override properties = {
    ...SmMultiComboboxBase.properties,
    label: { type: String },
    connectorTypes: { attribute: false },
    excludeId: { type: String },
  };

  public label = 'Connectors';
  public connectorTypes: readonly ConnectorTypeRecord[] = [];
  public excludeId = '';

  private suppressFocusOpen = false;

  protected override anchorSelector = '.combo-input';
  protected override optionIdPrefix = 'conn-opt-';

  protected override getGroupName(rec: ConnectorTypeRecord): string {
    return rec.family;
  }

  protected override getCandidates(): readonly ConnectorTypeRecord[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.clusterByGroup(
      this.connectorTypes.filter((c) => {
        if (c.id === this.excludeId || this.value.includes(c.id)) return false;
        if (!q) return true;
        return (
          c.id.toLowerCase().includes(q) ||
          c.label.toLowerCase().includes(q) ||
          c.family.toLowerCase().includes(q)
        );
      }),
    );
  }

  private addId(id: string): void {
    if (!id || this.value.includes(id)) return;
    this.searchQuery = '';
    this.activeIndex = 0;
    this.emitValue([...this.value, id]);
  }

  private removeId(id: string, chipIndex?: number): void {
    const next = this.value.filter((x) => x !== id);
    this.emitValue(next);
    if (chipIndex !== undefined) {
      void this.updateComplete.then(() => {
        const buttons = this.renderRoot.querySelectorAll<HTMLButtonElement>('.chip button');
        if (buttons.length > 0) {
          const targetIdx = Math.min(chipIndex, buttons.length - 1);
          buttons[targetIdx]?.focus();
        } else {
          this.suppressFocusOpen = true;
          this.renderRoot.querySelector<HTMLInputElement>('#conn-combo')?.focus();
        }
      });
    }
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    this.handleComboboxKeyDown(e, {
      onAdd: (activeIndex) => {
        const target = this.getIndexedGroups().flat[activeIndex];
        if (target) this.addId(target.id);
      },
    });
  };

  protected override render() {
    const byId = new Map(this.connectorTypes.map((c) => [c.id, c]));
    const { flat: candidates, groups } = this.getIndexedGroups();

    const activeDescendant =
      this.open &&
      candidates.length > 0 &&
      this.activeIndex >= 0 &&
      this.activeIndex < candidates.length
        ? `conn-opt-${this.activeIndex}`
        : '';

    return html`
      <div class="wrap">
        <label for="conn-combo" style="font-size:0.82rem;font-weight:600">${this.label}</label>
        ${
          this.value.length > 0
            ? html`
                <div class="chips">
                  ${this.value.map((id, chipIdx) => {
                    const rec = byId.get(id);
                    return html`
                      <span class="chip">
                        <span class="mono">${rec ? `${rec.label} (${id})` : id}</span>
                        <button
                          type="button"
                          aria-label="Remove ${id}"
                          @click=${() => this.removeId(id, chipIdx)}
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
        <div class="combo-control">
          <input
            id="conn-combo"
            class="input combo-input"
            type="text"
            role="combobox"
            autocomplete="off"
            aria-autocomplete="list"
            aria-expanded=${this.open ? 'true' : 'false'}
            aria-controls="conn-listbox"
            aria-activedescendant=${activeDescendant}
            aria-label="Add to ${this.label}"
            placeholder="+ Search &amp; add connector…"
            .value=${this.searchQuery}
            @focus=${() => {
              if (this.suppressFocusOpen) {
                this.suppressFocusOpen = false;
                return;
              }
              this.openDropdown();
            }}
            @click=${() => {
              if (!this.open) this.openDropdown();
            }}
            @input=${(e: Event) => {
              this.searchQuery = (e.target as HTMLInputElement).value;
              this.activeIndex = 0;
              if (!this.open) this.openDropdown();
              else this.positionListbox();
            }}
            @keydown=${this.handleKeyDown}
          />
          <div class="combo-actions">
            <button
              type="button"
              class="combo-icon-btn"
              tabindex="-1"
              aria-label="Toggle connectors"
              @mousedown=${(e: Event) => e.preventDefault()}
              @click=${() => {
                if (this.open) this.closeDropdown();
                else {
                  this.renderRoot.querySelector<HTMLInputElement>('#conn-combo')?.focus();
                  this.openDropdown();
                }
              }}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M3 4.5L6 7.5L9 4.5" />
              </svg>
            </button>
          </div>
        </div>
        <div
          id="conn-listbox"
          popover="manual"
          role="listbox"
          class="combo-listbox ${this.open ? 'open' : ''}"
          aria-label="Connector options"
        >
          ${
            this.open
              ? html`
                  ${groups.map(
                    ({ groupName: fam, entries }, famIdx) => html`
                      <div role="group" aria-labelledby="conn-fam-${famIdx}">
                        <div id="conn-fam-${famIdx}" class="fam-header" role="presentation">
                          ${fam}
                        </div>
                        ${entries.map(
                          ({ rec, flatIdx }) => html`
                            <div
                              id="conn-opt-${flatIdx}"
                              role="option"
                              class="combo-option ${this.activeIndex === flatIdx ? 'active' : ''}"
                              aria-selected="false"
                              @mousedown=${(e: MouseEvent) => {
                                if (e.button !== 0) return;
                                e.preventDefault();
                                this.addId(rec.id);
                              }}
                            >
                              <span>${rec.label}</span>
                              <span class="combo-sub mono">${rec.id}</span>
                            </div>
                          `,
                        )}
                      </div>
                    `,
                  )}
                  ${
                    candidates.length === 0
                      ? html`<div class="combo-empty" role="option" aria-disabled="true">
                          No matching connectors
                        </div>`
                      : ''
                  }
                `
              : ''
          }
        </div>
      </div>
    `;
  }
}

if (!customElements.get('sm-connector-multi-picker')) {
  customElements.define('sm-connector-multi-picker', SmConnectorMultiPicker);
}
