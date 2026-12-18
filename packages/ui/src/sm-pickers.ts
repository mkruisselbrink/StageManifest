// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * First-class domain combobox pickers extending `SmComboboxBase`:
 * `<sm-model-picker>`, `<sm-unit-picker>`, `<sm-location-picker>`,
 * `<sm-manufacturer-picker>`, `<sm-supplier-picker>`, `<sm-kit-picker>`,
 * and `<sm-connector-picker>`.
 */

import type {
  AssetUnit,
  Category,
  ConnectorTypeRecord,
  ItemModel,
  Kit,
  Location,
  Manufacturer,
  Supplier,
} from '@stagemanifest/core';
import { SmComboboxBase, type ComboboxOption } from './sm-combobox.js';

/** First-class searchable ItemModel picker (`<sm-model-picker>`), with optional preferred-group partitioning. */
export class SmModelPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    models: { attribute: false },
    preferredIds: { attribute: false },
    preferredLabel: { type: String, attribute: 'preferred-label' },
    otherLabel: { type: String, attribute: 'other-label' },
    categoryNamesById: { attribute: false },
  };
  public models: readonly ItemModel[] = [];
  public preferredIds?: ReadonlySet<string>;
  public preferredLabel = 'Suggested';
  public otherLabel = 'Other Catalog Models';
  public categoryNamesById?: ReadonlyMap<string, string>;

  private toOption(m: ItemModel, group?: string): ComboboxOption {
    const catName = this.categoryNamesById?.get(m.categoryId);
    const sublabel = m.modelNumber || catName || undefined;
    const searchText = [m.modelNumber, catName].filter(Boolean).join(' ') || undefined;
    return { id: m.id, label: m.name, sublabel, group, searchText };
  }

  protected override getOptions(): readonly ComboboxOption[] {
    if (!this.preferredIds || this.preferredIds.size === 0) {
      return this.models.map((m) => this.toOption(m));
    }
    const preferred: ItemModel[] = [];
    const others: ItemModel[] = [];
    for (const m of this.models) {
      if (this.preferredIds.has(m.id)) preferred.push(m);
      else others.push(m);
    }
    const useGroups = preferred.length > 0 && others.length > 0;
    return [
      ...preferred.map((m) => this.toOption(m, useGroups ? this.preferredLabel : undefined)),
      ...others.map((m) => this.toOption(m, useGroups ? this.otherLabel : undefined)),
    ];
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
      const displayTarget = u.name || modelLabel;
      const baseLabel = displayTarget ? `${u.assetTag} — ${displayTarget}` : u.assetTag;
      const subParts = [
        u.name && modelLabel ? modelLabel : '',
        isCont ? 'Container' : '',
        u.status !== 'available' ? u.status.replace(/_/g, ' ') : '',
        u.serial ?? '',
      ].filter(Boolean);
      const searchParts = [m?.modelNumber ?? '', modelLabel].filter(Boolean);
      return {
        id: u.id,
        label: u.status === 'retired' ? `${baseLabel} (Retired)` : baseLabel,
        sublabel: subParts.length > 0 ? subParts.join(' · ') : undefined,
        ...(searchParts.length > 0 ? { searchText: searchParts.join(' ') } : {}),
      };
    });
  }
}

/** First-class searchable Location picker (`<sm-location-picker>`), sorted hierarchically. */
export class SmLocationPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    locations: { attribute: false },
    excludeIds: { attribute: false },
  };
  public locations: readonly Location[] = [];
  public excludeIds: readonly string[] = [];
  protected override getOptions(): readonly ComboboxOption[] {
    const byId = new Map(this.locations.map((l) => [l.id, l]));
    const excluded = new Set(this.excludeIds);
    return this.locations
      .filter((l) => !excluded.has(l.id))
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

/** First-class searchable ConnectorType picker (`<sm-connector-picker>`). */
export class SmConnectorPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    connectorTypes: { attribute: false },
  };
  public connectorTypes: readonly ConnectorTypeRecord[] = [];
  protected override getOptions(): readonly ComboboxOption[] {
    return this.connectorTypes.map((c) => ({
      id: c.id,
      label: c.label,
      sublabel: c.family,
    }));
  }
}

/** First-class searchable Category picker (`<sm-category-picker>`). */
export class SmCategoryPicker extends SmComboboxBase {
  public static override properties = {
    ...SmComboboxBase.properties,
    categories: { attribute: false },
  };
  public categories: readonly Category[] = [];
  protected override getOptions(): readonly ComboboxOption[] {
    return this.categories.map((c) => ({ id: c.id, label: c.name }));
  }
}

if (!customElements.get('sm-category-picker')) {
  customElements.define('sm-category-picker', SmCategoryPicker);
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
if (!customElements.get('sm-kit-picker')) customElements.define('sm-kit-picker', SmKitPicker);
if (!customElements.get('sm-connector-picker')) {
  customElements.define('sm-connector-picker', SmConnectorPicker);
}
