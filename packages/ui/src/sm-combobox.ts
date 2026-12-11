// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-control ARIA 1.2 searchable combobox base class (`SmComboboxBase`)
 * using a top-layer `popover="manual"` listbox positioned relative to the input
 * (never clipped by modal `overflow-y: auto`) and first-class domain siblings
 * (`<sm-model-picker>`, `<sm-unit-picker>`, `<sm-location-picker>`,
 * `<sm-manufacturer-picker>`, `<sm-supplier-picker>`).
 */

import type {
  AssetUnit,
  ItemModel,
  Kit,
  Location,
  Manufacturer,
  Supplier,
} from '@stagemanifest/core';
import { html, LitElement } from 'lit';
import { baseControlStyles } from './base-styles.css.js';
import { comboboxStyles } from './sm-combobox.css.js';

/** Option item displayed by `SmComboboxBase` subclasses. */
export interface ComboboxOption {
  readonly id: string;
  readonly label: string;
  readonly sublabel?: string;
}

/** Reusable single-control searchable selector base class extended by domain pickers. */
export abstract class SmComboboxBase extends LitElement {
  public static override styles = [baseControlStyles, comboboxStyles];

  public static override properties = {
    label: { type: String },
    value: { type: String },
    placeholder: { type: String },
    allowEmpty: { type: Boolean, attribute: 'allow-empty' },
    emptyLabel: { type: String, attribute: 'empty-label' },
    disabled: { type: Boolean },
    open: { state: true },
    query: { state: true },
    activeIndex: { state: true },
    editingText: { state: true },
  };

  public label = '';
  public value = '';
  public placeholder = 'Search or select…';
  public allowEmpty = true;
  public emptyLabel = '— None —';
  public disabled = false;

  protected open = false;
  protected query = '';
  protected activeIndex = 0;
  protected editingText = false;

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
        o.id.toLowerCase().includes(q),
    );
  }

  private openDropdown(): void {
    if (this.disabled) return;
    this.open = true;
    this.activeIndex = 0;
    void this.updateComplete.then(() => {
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
    box.style.width = `${Math.max(rect.width, 200)}px`;
    box.style.left = `${Math.min(rect.left, window.innerWidth - Math.max(rect.width, 200) - 8)}px`;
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

  private handleKeyDown(e: KeyboardEvent): void {
    const filtered = this.getFilteredOptions();
    const total = filtered.length + (this.allowEmpty ? 1 : 0);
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
      if (this.allowEmpty && this.activeIndex === 0) {
        this.selectValue('');
      } else {
        const opt = filtered[this.allowEmpty ? this.activeIndex - 1 : this.activeIndex];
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
    const totalOpts = filtered.length + (this.allowEmpty ? 1 : 0);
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
                    class="combo-icon-btn"
                    aria-label="Clear selection"
                    @mousedown=${(e: Event) => e.preventDefault()}
                    @click=${() => this.selectValue('')}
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
              ▾
            </button>
          </div>
        </div>
        <div
          id=${listId}
          popover="manual"
          role="listbox"
          class="combo-listbox ${this.open ? 'open' : ''}"
          aria-label=${this.label || 'Options'}
        >
          ${
            this.open
              ? html`
                  ${
                    this.allowEmpty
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
                    const optionIdx = this.allowEmpty ? idx + 1 : idx;
                    return html`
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
                    filtered.length === 0
                      ? html`<div class="combo-empty">No matching options</div>`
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

/** First-class searchable ItemModel picker (`<sm-model-picker>`). */
export class SmModelPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    models: { attribute: false },
  };
  public models: readonly ItemModel[] = [];
  protected override getOptions(): readonly ComboboxOption[] {
    return this.models.map((m) => ({
      id: m.id,
      label: m.name,
      sublabel: m.modelNumber ?? undefined,
    }));
  }
}

/** First-class searchable AssetUnit picker (`<sm-unit-picker>`), optionally sorting containers first. */
export class SmUnitPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    units: { attribute: false },
    models: { attribute: false },
    modelNamesById: { attribute: false },
    containersFirst: { type: Boolean, attribute: 'containers-first' },
  };
  public units: readonly AssetUnit[] = [];
  public models: readonly ItemModel[] = [];
  public modelNamesById?: ReadonlyMap<string, string>;
  public containersFirst = false;

  protected override getOptions(): readonly ComboboxOption[] {
    const modelById = new Map(this.models.map((m) => [m.id, m]));
    const ordered = this.containersFirst
      ? [...this.units].sort((a, b) => {
          const aCont = modelById.get(a.modelId)?.isContainer ? 0 : 1;
          const bCont = modelById.get(b.modelId)?.isContainer ? 0 : 1;
          return aCont - bCont || a.assetTag.localeCompare(b.assetTag);
        })
      : this.units;
    return ordered.map((u) => {
      const m = modelById.get(u.modelId);
      const isCont = m?.isContainer ?? false;
      const modelLabel = m?.name ?? this.modelNamesById?.get(u.modelId) ?? '';
      const subParts = [
        isCont ? 'Container' : '',
        u.status !== 'available' ? u.status.replace(/_/g, ' ') : '',
        u.serial ?? '',
      ].filter(Boolean);
      return {
        id: u.id,
        label: u.name ? `${u.assetTag} — ${u.name}` : u.assetTag,
        sublabel: subParts.length > 0 ? subParts.join(' · ') : modelLabel || undefined,
      };
    });
  }
}

/** First-class searchable Location picker (`<sm-location-picker>`), sorted hierarchically. */
export class SmLocationPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    locations: { attribute: false },
  };
  public locations: readonly Location[] = [];
  protected override getOptions(): readonly ComboboxOption[] {
    const byId = new Map(this.locations.map((l) => [l.id, l]));
    return this.locations
      .map((l) => {
        const parts: string[] = [];
        const seen = new Set<string>();
        let cur: Location | undefined = l;
        while (cur && !seen.has(cur.id)) {
          seen.add(cur.id);
          parts.unshift(cur.name);
          cur = cur.parentLocationId ? byId.get(cur.parentLocationId) : undefined;
        }
        return { id: l.id, label: parts.join(' › ') };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }
}

/** First-class searchable Manufacturer picker (`<sm-manufacturer-picker>`). */
export class SmManufacturerPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    manufacturers: { attribute: false },
  };
  public manufacturers: readonly Manufacturer[] = [];
  protected override getOptions(): readonly ComboboxOption[] {
    return this.manufacturers.map((m) => ({ id: m.id, label: m.name }));
  }
}

/** First-class searchable Supplier picker (`<sm-supplier-picker>`). */
export class SmSupplierPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    suppliers: { attribute: false },
  };
  public suppliers: readonly Supplier[] = [];
  protected override getOptions(): readonly ComboboxOption[] {
    return this.suppliers.map((s) => ({ id: s.id, label: s.name }));
  }
}

/** First-class searchable Kit picker (`<sm-kit-picker>`). */
export class SmKitPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    kits: { attribute: false },
  };
  public kits: readonly Kit[] = [];
  protected override getOptions(): readonly ComboboxOption[] {
    return this.kits.map((k) => ({ id: k.id, label: k.name }));
  }
}

if (!customElements.get('sm-model-picker')) customElements.define('sm-model-picker', SmModelPicker);
if (!customElements.get('sm-unit-picker')) customElements.define('sm-unit-picker', SmUnitPicker);
if (!customElements.get('sm-location-picker')) {
  customElements.define('sm-location-picker', SmLocationPicker);
}
if (!customElements.get('sm-manufacturer-picker')) {
  customElements.define('sm-manufacturer-picker', SmManufacturerPicker);
}
if (!customElements.get('sm-supplier-picker')) {
  customElements.define('sm-supplier-picker', SmSupplierPicker);
}
if (!customElements.get('sm-kit-picker')) {
  customElements.define('sm-kit-picker', SmKitPicker);
}
