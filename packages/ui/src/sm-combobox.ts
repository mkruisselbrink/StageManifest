// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-control ARIA 1.2 searchable combobox base class (`SmComboboxBase`)
 * using a top-layer `popover="manual"` listbox positioned relative to the input
 * (never clipped by modal `overflow-y: auto`). Concrete domain siblings live in
 * `sm-pickers.ts`.
 */

import { html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';
import { comboboxStyles } from './sm-combobox.css.js';

/** Option item displayed by `SmComboboxBase` subclasses. */
export interface ComboboxOption {
  readonly id: string;
  readonly label: string;
  readonly sublabel?: string;
  readonly group?: string;
  readonly searchText?: string;
}

/** Reusable single-control searchable selector base class extended by domain pickers. */
export abstract class SmComboboxBase extends LitElement {
  public static override styles = [baseControlStyles, comboboxStyles];

  public static override properties = {
    label: { type: String },
    accessibleLabel: { type: String, attribute: 'accessible-label' },
    value: { type: String },
    placeholder: { type: String },
    allowEmpty: { type: Boolean, attribute: 'allow-empty' },
    emptyLabel: { type: String, attribute: 'empty-label' },
    disabled: { type: Boolean },
    compact: { type: Boolean, reflect: true },
    creatable: { type: Boolean },
    createPrefix: { type: String, attribute: 'create-prefix' },
    open: { state: true },
    query: { state: true },
    activeIndex: { state: true },
    editingText: { state: true },
  };

  public label = '';
  public accessibleLabel = '';
  public value = '';
  public placeholder = 'Search or select…';
  public allowEmpty = true;
  public emptyLabel = '— None —';
  public disabled = false;
  public compact = false;
  public creatable = false;
  public createPrefix = 'Create';

  protected open = false;
  protected query = '';
  protected activeIndex = 0;
  protected editingText = false;
  private suppressFocusOpen = false;

  private readonly handleDocPointerDown = (e: PointerEvent) => {
    if (!this.open) return;
    const path = e.composedPath();
    if (!path.includes(this)) {
      this.closeDropdown();
    }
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

  protected abstract getOptions(): readonly ComboboxOption[];

  private formatOption(o: ComboboxOption): string {
    return o.sublabel ? `${o.label} (${o.sublabel})` : o.label;
  }

  private getFilteredOptions(): readonly ComboboxOption[] {
    const all = this.getOptions();
    const q = this.editingText ? this.query.trim().toLowerCase() : '';
    if (!q) return all;
    return all.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel?.toLowerCase().includes(q) ?? false) ||
        (o.searchText?.toLowerCase().includes(q) ?? false) ||
        o.id.toLowerCase().includes(q),
    );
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
          // Fallback to class-based visibility if popover API throws
        }
      }
    });
  }

  private closeDropdown(): void {
    if (!this.open && !this.editingText) return;
    this.open = false;
    this.editingText = false;
    this.query = '';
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
    const maxHeight = Math.min(240, Math.max(120, spaceBelow));
    const minW = this.compact ? 270 : 200;
    const boxW = Math.min(window.innerWidth - 16, Math.max(rect.width, minW));
    box.style.width = `${boxW}px`;
    box.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - boxW - 8))}px`;
    if (spaceBelow < 160 && rect.top > spaceBelow) {
      const flipHeight = Math.min(240, rect.top - 12);
      box.style.maxHeight = `${flipHeight}px`;
      box.style.top = 'auto';
      box.style.bottom = `${window.innerHeight - rect.top + 4}px`;
    } else {
      box.style.maxHeight = `${maxHeight}px`;
      box.style.bottom = 'auto';
      box.style.top = `${rect.bottom + 4}px`;
    }
  }

  private selectValue(next: string): void {
    this.value = next;
    this.closeDropdown();
    this.dispatchEvent(
      new CustomEvent('sm-change', {
        detail: { value: next || null },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private scrollActiveIntoView(): void {
    void this.updateComplete.then(() => {
      const opt = this.renderRoot.querySelector<HTMLElement>(`#combo-opt-${this.activeIndex}`);
      opt?.scrollIntoView({ block: 'nearest' });
    });
  }

  private shouldShowEmptyOption(): boolean {
    return this.allowEmpty && !(this.editingText && this.query.trim().length > 0);
  }

  private shouldShowCreateOption(all: readonly ComboboxOption[]): string | null {
    if (!this.creatable || !this.editingText) return null;
    const trimmed = this.query.trim();
    if (!trimmed) return null;
    const lower = trimmed.toLowerCase();
    const exactMatch = all.some((o) => o.label.toLowerCase() === lower);
    return exactMatch ? null : trimmed;
  }

  private emitCreate(name: string): void {
    this.closeDropdown();
    this.dispatchEvent(
      new CustomEvent('sm-create', {
        detail: { name },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const all = this.getOptions();
    const filtered = this.getFilteredOptions();
    const showEmpty = this.shouldShowEmptyOption();
    const createQuery = this.shouldShowCreateOption(all);
    const total = filtered.length + (showEmpty ? 1 : 0) + (createQuery ? 1 : 0);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!this.open) this.openDropdown();
      else if (total > 0) {
        this.activeIndex = (this.activeIndex + 1) % total;
        this.scrollActiveIntoView();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.open) this.openDropdown();
      else if (total > 0) {
        this.activeIndex = (this.activeIndex - 1 + total) % total;
        this.scrollActiveIntoView();
      }
    } else if (e.key === 'Enter' && this.open) {
      e.preventDefault();
      const createIdx = filtered.length + (showEmpty ? 1 : 0);
      if (showEmpty && this.activeIndex === 0) {
        this.selectValue('');
      } else if (createQuery && this.activeIndex === createIdx) {
        this.emitCreate(createQuery);
      } else {
        const opt = filtered[showEmpty ? this.activeIndex - 1 : this.activeIndex];
        if (opt) this.selectValue(opt.id);
      }
    } else if (e.key === 'Escape' && this.open) {
      e.preventDefault();
      e.stopPropagation();
      this.closeDropdown();
    } else if (e.key === 'Tab') {
      this.closeDropdown();
    }
  }

  protected override render() {
    const all = this.getOptions();
    const selected = all.find((o) => o.id === this.value);
    const displayValue = this.editingText ? this.query : selected ? selected.label : '';
    const fullTitle = selected ? this.formatOption(selected) : '';
    const filtered = this.getFilteredOptions();
    const listId = 'combo-listbox';
    const hasClear = Boolean(this.allowEmpty && this.value && !this.disabled);
    const showEmpty = this.shouldShowEmptyOption();
    const createQuery = this.shouldShowCreateOption(all);
    const createIdx = filtered.length + (showEmpty ? 1 : 0);
    const totalOpts = createIdx + (createQuery ? 1 : 0);
    const activeDescendant =
      this.open && totalOpts > 0 && this.activeIndex >= 0 && this.activeIndex < totalOpts
        ? `combo-opt-${this.activeIndex}`
        : '';

    return html`
      <div class="field">
        ${this.label ? html`<label for="combo-input">${this.label}</label>` : ''}
        <div class="combo-control">
          <input
            id="combo-input"
            class="input combo-input ${hasClear ? 'has-clear' : ''}"
            type="text"
            role="combobox"
            autocomplete="off"
            aria-label=${this.label || this.accessibleLabel || this.placeholder}
            aria-autocomplete="list"
            aria-expanded=${this.open ? 'true' : 'false'}
            aria-controls=${listId}
            aria-activedescendant=${activeDescendant}
            title=${fullTitle}
            placeholder=${this.placeholder}
            ?disabled=${this.disabled}
            .value=${displayValue}
            @focus=${(e: FocusEvent) => {
              this.editingText = false;
              this.query = '';
              if (this.suppressFocusOpen) {
                this.suppressFocusOpen = false;
                return;
              }
              this.openDropdown();
              const inp = e.target as HTMLInputElement;
              requestAnimationFrame(() => {
                if (document.activeElement === this || this.shadowRoot?.activeElement === inp) {
                  inp.select();
                }
              });
            }}
            @click=${() => {
              if (!this.open && !this.disabled) this.openDropdown();
            }}
            @input=${(e: Event) => {
              this.editingText = true;
              this.query = (e.target as HTMLInputElement).value;
              this.activeIndex = 0;
              if (!this.open) this.openDropdown();
              else this.positionListbox();
            }}
            @keydown=${this.handleKeyDown}
          />
          <div class="combo-actions">
            ${
              hasClear
                ? html`<button
                    type="button"
                    class="combo-icon-btn combo-clear-btn"
                    aria-label="Clear selection"
                    @mousedown=${(e: Event) => e.preventDefault()}
                    @click=${() => {
                      this.selectValue('');
                      const inp = this.renderRoot.querySelector<HTMLInputElement>('#combo-input');
                      if (inp && this.shadowRoot?.activeElement !== inp) {
                        this.suppressFocusOpen = true;
                        inp.focus();
                      }
                    }}
                  >
                    ✕
                  </button>`
                : ''
            }
            <button
              type="button"
              class="combo-icon-btn"
              tabindex="-1"
              aria-label="Toggle options"
              ?disabled=${this.disabled}
              @mousedown=${(e: Event) => e.preventDefault()}
              @click=${() => {
                if (this.open) this.closeDropdown();
                else {
                  this.renderRoot.querySelector<HTMLInputElement>('#combo-input')?.focus();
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
          id=${listId}
          popover="manual"
          role="listbox"
          class="combo-listbox ${this.open ? 'open' : ''}"
          aria-label=${this.label || this.accessibleLabel || 'Options'}
        >
          ${
            this.open
              ? html`
                  ${
                    showEmpty
                      ? html`<div
                          id="combo-opt-0"
                          role="option"
                          class="combo-option ${this.activeIndex === 0 ? 'active' : ''}"
                          aria-selected=${!this.value ? 'true' : 'false'}
                          @mousedown=${(e: MouseEvent) => {
                            if (e.button !== 0) return;
                            e.preventDefault();
                            this.selectValue('');
                          }}
                        >
                          <span>${this.emptyLabel}</span>
                        </div>`
                      : ''
                  }
                  ${filtered.map((o, idx) => {
                    const optionIdx = showEmpty ? idx + 1 : idx;
                    const prevGroup = idx > 0 ? filtered[idx - 1]?.group : undefined;
                    const showGroup = Boolean(o.group && o.group !== prevGroup);
                    return html`
                      ${showGroup ? html`<div class="combo-group" role="presentation">${o.group}</div>` : ''}
                      <div
                        id="combo-opt-${optionIdx}"
                        role="option"
                        class="combo-option ${this.activeIndex === optionIdx ? 'active' : ''}"
                        aria-selected=${o.id === this.value ? 'true' : 'false'}
                        @mousedown=${(e: MouseEvent) => {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          this.selectValue(o.id);
                        }}
                      >
                        <span>${o.label}</span>
                        ${o.sublabel ? html`<span class="combo-sub">${o.sublabel}</span>` : ''}
                      </div>
                    `;
                  })}
                  ${
                    createQuery
                      ? html`<div
                          id="combo-opt-${createIdx}"
                          role="option"
                          class="combo-option ${this.activeIndex === createIdx ? 'active' : ''}"
                          aria-selected="false"
                          style="color:var(--sm-accent);font-weight:600;border-top:1px solid var(--sm-border)"
                          @mousedown=${(e: MouseEvent) => {
                            if (e.button !== 0) return;
                            e.preventDefault();
                            this.emitCreate(createQuery);
                          }}
                        >
                          <span>+ ${this.createPrefix} "${createQuery}"</span>
                        </div>`
                      : ''
                  }
                  ${
                    filtered.length === 0 && !createQuery
                      ? html`<div class="combo-empty" role="option" aria-disabled="true">
                          No matching options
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
