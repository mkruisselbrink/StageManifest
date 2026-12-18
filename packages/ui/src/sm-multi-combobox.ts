// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared abstract base class (`SmMultiComboboxBase`) for searchable multi-select
 * grouped popover comboboxes (`<sm-connector-multi-picker>`, `<sm-signal-multi-picker>`),
 * extending `stagebus/ui/combobox`'s `SbusMultiComboboxBase` with StageManifest's
 * `sm-change` event and indexed group formatting.
 */

import { SbusMultiComboboxBase } from 'stagebus/ui/combobox';

/** Grouped candidate entry pairing a record with its flattened keyboard-navigation index. */
export interface MultiComboboxGroup<T> {
  readonly groupName: string;
  readonly entries: readonly { readonly rec: T; readonly flatIdx: number }[];
}

/**
 * Abstract base class for multi-select searchable popover comboboxes.
 *
 * @fires sm-change - Dispatched when selected IDs change (`{ value: readonly string[] }`).
 */
export abstract class SmMultiComboboxBase<
  TRec extends { readonly id: string },
> extends SbusMultiComboboxBase<TRec> {
  public static override properties = {
    value: { attribute: false },
    disabled: { type: Boolean },
  };

  protected override listboxSelector = '.combo-listbox';

  protected override willUpdate(changed: Map<string, unknown>): void {
    super.willUpdate(changed);
    if (changed.has('disabled') && this.disabled && this.open) {
      this.closeDropdown();
    }
  }

  /** Emits a composed, bubbling `sm-change` event with `{ value: next }`. */
  protected override emitValue(next: readonly string[]): void {
    super.emitValue(next, 'sm-change');
  }

  /** Clusters candidate items by `getGroupName()` preserving first-seen group order. */
  protected clusterByGroup(items: readonly TRec[]): readonly TRec[] {
    const byGroup = new Map<string, TRec[]>();
    for (const item of items) {
      const group = this.getGroupName(item);
      let bucket = byGroup.get(group);
      if (!bucket) {
        bucket = [];
        byGroup.set(group, bucket);
      }
      bucket.push(item);
    }
    const clustered: TRec[] = [];
    for (const bucket of byGroup.values()) {
      clustered.push(...bucket);
    }
    return clustered;
  }

  /** Groups filtered candidates by `getGroupName()` with flat keyboard indices. */
  protected getIndexedGroups(): {
    readonly flat: readonly TRec[];
    readonly groups: readonly MultiComboboxGroup<TRec>[];
  } {
    const grouped = super.getGroupedCandidates();
    const flat: TRec[] = [];
    const groups: MultiComboboxGroup<TRec>[] = [];
    for (const { group, items } of grouped) {
      const entries = items.map((rec) => {
        const flatIdx = flat.length;
        flat.push(rec);
        return { rec, flatIdx };
      });
      groups.push({ groupName: group, entries });
    }
    return { flat, groups };
  }

  /** Guards keyboard navigation when disabled before delegating to `SbusMultiComboboxBase`. */
  protected override handleComboboxKeyDown(
    e: KeyboardEvent,
    handlers: Parameters<SbusMultiComboboxBase<TRec>['handleComboboxKeyDown']>[1],
  ): void {
    if (this.disabled) return;
    super.handleComboboxKeyDown(e, handlers);
  }
}
