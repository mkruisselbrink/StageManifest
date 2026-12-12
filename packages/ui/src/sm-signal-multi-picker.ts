// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable compact single-row multi-select Signal Type token combobox
 * (`<sm-signal-multi-picker>`) using a top-layer `popover="manual"` grouped
 * listbox with inline removable tokens and keyboard navigation. Shared across
 * cable interconnect editing and hardware Physical I/O Port configuration.
 */

import { DEFAULT_SIGNAL_TYPES, type SignalTypeRecord } from '@stagemanifest/core';
import { html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';
import { comboboxStyles } from './sm-combobox.css.js';
import { signalMultiPickerCss } from './sm-signal-multi-picker.css.js';

/** Multi-select searchable Signal Type token combobox emitting `sm-change` with `{ value }`. */
export class SmSignalMultiPicker extends LitElement {
  public static override styles = [baseControlStyles, comboboxStyles, signalMultiPickerCss];

  public static override properties = {
    label: { type: String },
    accessibleLabel: { type: String, attribute: 'accessible-label' },
    placeholder: { type: String },
    addPlaceholder: { type: String, attribute: 'add-placeholder' },
    signalTypes: { attribute: false },
    allSignalTypes: { attribute: false },
    value: { attribute: false },
    disabled: { type: Boolean },
    searchQuery: { state: true },
    open: { state: true },
    activeIndex: { state: true },
  };

  public label = 'Signal Types';
  public accessibleLabel = '';
  public placeholder = 'Select signal type…';
  public addPlaceholder = 'Add…';
  public signalTypes: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES;
  public allSignalTypes?: readonly SignalTypeRecord[];
  public value: readonly string[] = [];
  public disabled = false;

  private searchQuery = '';
  private open = false;
  private activeIndex = 0;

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

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('disabled') && this.disabled && this.open) {
      this.closeDropdown();
    }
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

  private getCandidates(): readonly SignalTypeRecord[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.signalTypes.filter((st) => {
      if (this.value.includes(st.id)) return false;
      if (!q) return true;
      return (
        st.label.toLowerCase().includes(q) ||
        st.groupName.toLowerCase().includes(q) ||
        st.id.toLowerCase().includes(q) ||
        st.notes.toLowerCase().includes(q)
      );
    });
  }

  private getGroupedCandidates(): {
    readonly flat: readonly SignalTypeRecord[];
    readonly groups: readonly {
      readonly groupName: string;
      readonly entries: readonly { readonly rec: SignalTypeRecord; readonly flatIdx: number }[];
    }[];
  } {
    const candidates = this.getCandidates();
    const byGroup = new Map<string, SignalTypeRecord[]>();
    for (const rec of candidates) {
      const list = byGroup.get(rec.groupName) ?? [];
      list.push(rec);
      byGroup.set(rec.groupName, list);
    }
    const flat: SignalTypeRecord[] = [];
    const groups: Array<{
      readonly groupName: string;
      readonly entries: Array<{ readonly rec: SignalTypeRecord; readonly flatIdx: number }>;
    }> = [];
    for (const [groupName, recs] of byGroup.entries()) {
      const entries = recs.map((rec) => {
        const flatIdx = flat.length;
        flat.push(rec);
        return { rec, flatIdx };
      });
      groups.push({ groupName, entries });
    }
    return { flat, groups };
  }

  private openDropdown(): void {
    if (this.disabled) return;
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
    if (!this.open && !this.searchQuery) return;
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
    const anchor = this.renderRoot.querySelector<HTMLElement>('.token-box');
    const box = this.renderRoot.querySelector<HTMLElement>('.combo-listbox');
    if (!anchor || !box) return;
    const rect = anchor.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const width = Math.max(rect.width, 240);
    box.style.width = `${width}px`;
    box.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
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

  private scheduleReposition(): void {
    void this.updateComplete.then(() => {
      if (this.open) {
        requestAnimationFrame(() => {
          if (this.open) this.positionListbox();
        });
      }
    });
  }

  private addId(id: string): void {
    if (!id || this.value.includes(id)) return;
    const next = [...this.value, id];
    this.value = next;
    this.searchQuery = '';
    this.activeIndex = 0;
    this.emit(next);
    const remaining = this.signalTypes.filter((st) => !next.includes(st.id));
    if (remaining.length === 0) {
      this.closeDropdown();
    } else {
      this.scheduleReposition();
    }
  }

  private removeId(id: string): void {
    const next = this.value.filter((x) => x !== id);
    this.value = next;
    this.activeIndex = 0;
    this.emit(next);
    this.scheduleReposition();
  }

  private scrollActiveIntoView(): void {
    void this.updateComplete.then(() => {
      const opt = this.renderRoot.querySelector<HTMLElement>(`#sig-opt-${this.activeIndex}`);
      opt?.scrollIntoView({ block: 'nearest' });
    });
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.disabled) return;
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
    } else if (e.key === 'Backspace' && this.searchQuery === '' && this.value.length > 0) {
      e.preventDefault();
      this.removeId(this.value[this.value.length - 1]);
    } else if (e.key === 'Escape' && this.open) {
      e.preventDefault();
      e.stopPropagation();
      this.closeDropdown();
    } else if (e.key === 'Tab') {
      this.closeDropdown();
    }
  }

  protected override render() {
    const lookupSource = this.allSignalTypes ?? this.signalTypes;
    const labelById = new Map<string, string>();
    for (const st of lookupSource) labelById.set(st.id, st.label);
    for (const st of this.signalTypes) labelById.set(st.id, st.label);

    const { flat: candidates, groups } = this.getGroupedCandidates();
    const unselectedTotal = this.signalTypes.filter((st) => !this.value.includes(st.id)).length;
    const inputPlaceholder =
      this.value.length === 0
        ? this.placeholder
        : !this.disabled && unselectedTotal > 0
          ? this.addPlaceholder
          : '';
    const isMinimalInput =
      this.value.length > 0 && unselectedTotal === 0 && this.searchQuery.length === 0;
    const controlLabel = this.label || this.accessibleLabel || 'Signal Types';
    const activeDescendant =
      this.open &&
      candidates.length > 0 &&
      this.activeIndex >= 0 &&
      this.activeIndex < candidates.length
        ? `sig-opt-${this.activeIndex}`
        : '';

    return html`
      <div class="field">
        ${this.label ? html`<label for="sig-token-input">${this.label}</label>` : ''}
        <div
          class="token-box ${this.disabled ? 'disabled' : ''}"
          @click=${() => {
            if (this.disabled) return;
            this.renderRoot.querySelector<HTMLInputElement>('#sig-token-input')?.focus();
            if (!this.open) this.openDropdown();
          }}
        >
          ${this.value.map((id) => {
            const text = labelById.get(id) ?? id;
            return html`
              <span class="token">
                <span class="token-label" title=${text}>${text}</span>
                ${
                  !this.disabled
                    ? html`
                        <button
                          type="button"
                          class="token-remove"
                          aria-label="Remove ${text}"
                          @mousedown=${(e: Event) => e.preventDefault()}
                          @click=${(e: Event) => {
                            e.stopPropagation();
                            this.removeId(id);
                          }}
                        >
                          ×
                        </button>
                      `
                    : ''
                }
              </span>
            `;
          })}
          <input
            id="sig-token-input"
            class="token-input ${isMinimalInput ? 'minimal' : ''}"
            type="text"
            role="combobox"
            autocomplete="off"
            aria-label=${controlLabel}
            aria-autocomplete="list"
            aria-expanded=${this.open ? 'true' : 'false'}
            aria-controls="sig-token-listbox"
            aria-activedescendant=${activeDescendant}
            placeholder=${inputPlaceholder}
            ?disabled=${this.disabled}
            .value=${this.searchQuery}
            @focus=${() => {
              if (!this.disabled && !this.open) this.openDropdown();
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
              aria-label="Toggle ${controlLabel}"
              ?disabled=${this.disabled}
              @mousedown=${(e: Event) => e.preventDefault()}
              @click=${(e: Event) => {
                e.stopPropagation();
                if (this.disabled) return;
                if (this.open) this.closeDropdown();
                else {
                  this.renderRoot.querySelector<HTMLInputElement>('#sig-token-input')?.focus();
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
          id="sig-token-listbox"
          popover="manual"
          role="listbox"
          aria-multiselectable="true"
          class="combo-listbox ${this.open ? 'open' : ''}"
          aria-label=${controlLabel}
        >
          ${
            this.open
              ? html`
                  ${groups.map(({ groupName, entries }, grpIdx) => {
                    const renderOption = ({
                      rec,
                      flatIdx,
                    }: {
                      readonly rec: SignalTypeRecord;
                      readonly flatIdx: number;
                    }) => html`
                      <div
                        id="sig-opt-${flatIdx}"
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
                      </div>
                    `;
                    if (groups.length <= 1) return entries.map(renderOption);
                    return html`
                      <div role="group" aria-labelledby="sig-grp-${grpIdx}">
                        <div id="sig-grp-${grpIdx}" class="group-header" role="presentation">
                          ${groupName}
                        </div>
                        ${entries.map(renderOption)}
                      </div>
                    `;
                  })}
                  ${
                    candidates.length === 0
                      ? html`<div class="combo-empty" role="option" aria-disabled="true">
                          ${
                            this.searchQuery.trim()
                              ? 'No matching signal types'
                              : 'All compatible signal types selected'
                          }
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

if (!customElements.get('sm-signal-multi-picker')) {
  customElements.define('sm-signal-multi-picker', SmSignalMultiPicker);
}
