// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared abstract base class (`SmMultiComboboxBase`) for searchable multi-select
 * grouped popover comboboxes (`<sm-connector-multi-picker>`, `<sm-signal-multi-picker>`).
 * Owns top-layer `popover="manual"` lifecycle, viewport positioning, outside-click
 * dismissal, grouped candidate indexing, and keyboard navigation.
 */

import { LitElement } from 'lit';

/** Grouped candidate entry pairing a record with its flattened keyboard-navigation index. */
export interface MultiComboboxGroup<T> {
  readonly groupName: string;
  readonly entries: readonly { readonly rec: T; readonly flatIdx: number }[];
}

/** Abstract base class for multi-select searchable popover comboboxes. */
export abstract class SmMultiComboboxBase<TRec extends { readonly id: string }> extends LitElement {
  public static override properties = {
    value: { attribute: false },
    disabled: { type: Boolean },
    searchQuery: { state: true },
    open: { state: true },
    activeIndex: { state: true },
  };

  public value: readonly string[] = [];
  public disabled = false;

  protected searchQuery = '';
  protected open = false;
  protected activeIndex = 0;

  /** CSS selector of the element used to anchor the popover listbox. */
  protected abstract get anchorSelector(): string;

  /** Option DOM ID prefix used by `scrollActiveIntoView()` (e.g. `'conn-opt-'`). */
  protected abstract get optionIdPrefix(): string;

  /** Returns filtered candidate records not already present in `this.value`. */
  protected abstract getCandidates(): readonly TRec[];

  /** Returns the group header label for `rec`. */
  protected abstract getGroupName(rec: TRec): string;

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

  /** Emits a composed, bubbling `sm-change` event with `{ value: next }`. */
  protected emitValue(next: readonly string[]): void {
    this.dispatchEvent(
      new CustomEvent('sm-change', {
        detail: { value: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

  /** Groups filtered candidates by `getGroupName()` with flat keyboard indices. */
  protected getGroupedCandidates(): {
    readonly flat: readonly TRec[];
    readonly groups: readonly MultiComboboxGroup<TRec>[];
  } {
    const candidates = this.getCandidates();
    const byGroup = new Map<string, TRec[]>();
    for (const rec of candidates) {
      const groupName = this.getGroupName(rec);
      const list = byGroup.get(groupName) ?? [];
      list.push(rec);
      byGroup.set(groupName, list);
    }
    const flat: TRec[] = [];
    const groups: MultiComboboxGroup<TRec>[] = [];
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

  /** Opens the top-layer popover listbox and positions it relative to `anchorSelector`. */
  protected openDropdown(): void {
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
          // fallback for environments without Popover API
        }
      }
    });
  }

  /** Closes the popover listbox and resets the search query. */
  protected closeDropdown(): void {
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

  /** Positions the fixed popover listbox above or below the anchor depending on viewport space. */
  protected positionListbox(): void {
    const anchor = this.renderRoot.querySelector<HTMLElement>(this.anchorSelector);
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

  /** Repositions the open popover on the next animation frame after chip wrap changes. */
  protected scheduleReposition(): void {
    void this.updateComplete.then(() => {
      if (this.open) {
        requestAnimationFrame(() => {
          if (this.open) this.positionListbox();
        });
      }
    });
  }

  /** Scrolls the currently active option into view inside the listbox. */
  protected scrollActiveIntoView(): void {
    void this.updateComplete.then(() => {
      const opt = this.renderRoot.querySelector<HTMLElement>(
        `#${this.optionIdPrefix}${this.activeIndex}`,
      );
      opt?.scrollIntoView({ block: 'nearest' });
    });
  }

  /** Shared keyboard handler for ArrowDown/ArrowUp/Enter/Escape/Tab (and optional Backspace). */
  protected handleComboboxKeyDown(
    e: KeyboardEvent,
    options: {
      readonly onAdd: (id: string) => void;
      readonly onBackspaceRemove?: (id: string) => void;
    },
  ): void {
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
      if (target) options.onAdd(target.id);
    } else if (
      options.onBackspaceRemove &&
      e.key === 'Backspace' &&
      this.searchQuery === '' &&
      this.value.length > 0
    ) {
      e.preventDefault();
      options.onBackspaceRemove(this.value[this.value.length - 1]);
    } else if (e.key === 'Escape' && this.open) {
      e.preventDefault();
      e.stopPropagation();
      this.closeDropdown();
    } else if (e.key === 'Tab') {
      this.closeDropdown();
    }
  }
}
