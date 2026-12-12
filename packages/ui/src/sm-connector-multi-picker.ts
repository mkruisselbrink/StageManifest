// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable single-control searchable multi-select connector picker
 * (`<sm-connector-multi-picker>`) using a top-layer `popover="manual"` listbox
 * grouped by connector family with removable selected chips.
 */

import type { ConnectorTypeRecord } from '@stagemanifest/core';
import { css, html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';
import { comboboxStyles } from './sm-combobox.css.js';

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
export class SmConnectorMultiPicker extends LitElement {
  public static override styles = [baseControlStyles, comboboxStyles, pickerCss];

  public static override properties = {
    label: { type: String },
    connectorTypes: { attribute: false },
    value: { attribute: false },
    excludeId: { type: String },
    searchQuery: { state: true },
    open: { state: true },
    activeIndex: { state: true },
  };

  public label = 'Connectors';
  public connectorTypes: readonly ConnectorTypeRecord[] = [];
  public value: readonly string[] = [];
  public excludeId = '';

  private searchQuery = '';
  private open = false;
  private activeIndex = 0;
  private suppressFocusOpen = false;

  private readonly handleDocPointerDown = (e: PointerEvent) => {
    if (!this.open) return;
    if (!e.composedPath().includes(this)) this.closeDropdown();
  };

  private readonly handleReposition = () => {
    if (this.open) this.positionListbox();
  };

  public override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('pointerdown', this.handleDocPointerDown);
    window.addEventListener('resize', this.handleReposition);
    window.addEventListener('scroll', this.handleReposition, true);
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('pointerdown', this.handleDocPointerDown);
    window.removeEventListener('resize', this.handleReposition);
    window.removeEventListener('scroll', this.handleReposition, true);
  }

  private emit(next: readonly string[]): void {
    this.dispatchEvent(
      new CustomEvent('sm-change', {
        detail: { value: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private getCandidates(): readonly ConnectorTypeRecord[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.connectorTypes.filter((c) => {
      if (c.id === this.excludeId || this.value.includes(c.id)) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q) ||
        c.family.toLowerCase().includes(q)
      );
    });
  }

  private openDropdown(): void {
    this.open = true;
    this.activeIndex = 0;
    void this.updateComplete.then(() => {
      if (!this.open) return;
      const box = this.renderRoot.querySelector<HTMLElement>('.combo-listbox');
      if (!box) return;
      this.positionListbox();
      if (typeof box.showPopover === 'function') {
        try {
          if (!box.matches(':popover-open')) box.showPopover();
        } catch {
          // fallback
        }
      }
    });
  }

  private closeDropdown(): void {
    if (!this.open) return;
    this.open = false;
    this.searchQuery = '';
    const box = this.renderRoot.querySelector<HTMLElement>('.combo-listbox');
    if (box && typeof box.hidePopover === 'function') {
      try {
        if (box.matches(':popover-open')) box.hidePopover();
      } catch {
        // ignore
      }
    }
  }

  private positionListbox(): void {
    const input = this.renderRoot.querySelector<HTMLElement>('.combo-input');
    const box = this.renderRoot.querySelector<HTMLElement>('.combo-listbox');
    if (!input || !box) return;
    const rect = input.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    box.style.width = `${Math.max(rect.width, 240)}px`;
    box.style.left = `${Math.min(rect.left, window.innerWidth - Math.max(rect.width, 240) - 8)}px`;
    if (spaceBelow < 160 && rect.top > spaceBelow) {
      box.style.maxHeight = `${Math.min(240, rect.top - 12)}px`;
      box.style.top = 'auto';
      box.style.bottom = `${window.innerHeight - rect.top + 4}px`;
    } else {
      box.style.maxHeight = `${Math.min(240, Math.max(120, spaceBelow))}px`;
      box.style.bottom = 'auto';
      box.style.top = `${rect.bottom + 4}px`;
    }
  }

  private addId(id: string): void {
    if (!id || this.value.includes(id)) return;
    this.emit([...this.value, id]);
    this.searchQuery = '';
    this.activeIndex = 0;
  }

  private removeId(id: string, chipIndex?: number): void {
    const next = this.value.filter((x) => x !== id);
    this.value = next;
    this.emit(next);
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

  private scrollActiveIntoView(): void {
    void this.updateComplete.then(() => {
      const opt = this.renderRoot.querySelector<HTMLElement>(`#conn-opt-${this.activeIndex}`);
      opt?.scrollIntoView({ block: 'nearest' });
    });
  }

  private getGroupedCandidates(): {
    readonly flat: readonly ConnectorTypeRecord[];
    readonly groups: readonly {
      readonly family: string;
      readonly entries: readonly { readonly rec: ConnectorTypeRecord; readonly flatIdx: number }[];
    }[];
  } {
    const candidates = this.getCandidates();
    const byFamily = new Map<string, ConnectorTypeRecord[]>();
    for (const rec of candidates) {
      const list = byFamily.get(rec.family) ?? [];
      list.push(rec);
      byFamily.set(rec.family, list);
    }
    const flat: ConnectorTypeRecord[] = [];
    const groups: Array<{
      readonly family: string;
      readonly entries: Array<{ readonly rec: ConnectorTypeRecord; readonly flatIdx: number }>;
    }> = [];
    for (const [family, recs] of byFamily.entries()) {
      const entries = recs.map((rec) => {
        const flatIdx = flat.length;
        flat.push(rec);
        return { rec, flatIdx };
      });
      groups.push({ family, entries });
    }
    return { flat, groups };
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const { flat: list } = this.getGroupedCandidates();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!this.open) this.openDropdown();
      else if (list.length > 0) {
        this.activeIndex = (this.activeIndex + 1) % list.length;
        this.scrollActiveIntoView();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.open) this.openDropdown();
      else if (list.length > 0) {
        this.activeIndex = (this.activeIndex - 1 + list.length) % list.length;
        this.scrollActiveIntoView();
      }
    } else if (e.key === 'Enter' && this.open) {
      e.preventDefault();
      const target = list[this.activeIndex];
      if (target) this.addId(target.id);
    } else if (e.key === 'Escape' && this.open) {
      e.preventDefault();
      e.stopPropagation();
      this.closeDropdown();
    } else if (e.key === 'Tab') {
      this.closeDropdown();
    }
  }

  protected override render() {
    const byId = new Map(this.connectorTypes.map((c) => [c.id, c]));
    const { flat: candidates, groups } = this.getGroupedCandidates();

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
                    ({ family: fam, entries }, famIdx) => html`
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
