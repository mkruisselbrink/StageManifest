// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure human-readable formatting helpers for the AI Enrichment Review Queue
 * (`<sm-enrichment-view>`): spec field labels, port diff lines, values, and file sizes.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  formatCents,
  formatInterconnectSummary,
  formatPortLabel,
  formatWeight,
  getPortSignals,
  UNIVERSAL_SPEC_FIELDS,
  type AssetUnit,
  type ConnectorTypeRecord,
  type InterconnectSpec,
  type ItemModel,
  type ModelPort,
  type UnitSystem,
} from '@stagemanifest/core';
import type { AppStateSnapshot } from '@stagemanifest/state';
import { formatSpecValue } from '../../lib/format/status.js';
import { formatMountKind } from '../../lib/format/location.js';

const SCHEMA_FIELD_LABELS: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const field of UNIVERSAL_SPEC_FIELDS) {
    map.set(`specs.${field.key}`, field.label);
    map.set(`specOverrides.${field.key}`, field.label);
  }
  for (const schema of Object.values(CATEGORY_SPEC_SCHEMAS)) {
    for (const field of schema.fields) {
      if (!map.has(`specs.${field.key}`)) map.set(`specs.${field.key}`, field.label);
      if (!map.has(`specOverrides.${field.key}`)) {
        map.set(`specOverrides.${field.key}`, field.label);
      }
    }
  }
  return map;
})();

/** Resolves a human-friendly label for an enrichment diff `fieldPath`. */
export function humanFieldPath(path: string): string {
  const schemaLabel = SCHEMA_FIELD_LABELS.get(path);
  if (schemaLabel) return schemaLabel;
  const known: Record<string, string> = {
    name: 'Model Name',
    modelNumber: 'Model / Part Number',
    manufacturerId: 'Manufacturer',
    categoryId: 'Category',
    weightGrams: 'Weight',
    weightGramsOverride: 'Weight Override',
    assetTag: 'Asset Tag',
    serial: 'Serial Number',
    notes: 'Notes',
    purchaseDate: 'Purchase Date',
    purchaseCostCents: 'Purchase Cost',
    supplierId: 'Supplier',
    orderNumber: 'Order #',
    warrantyMonths: 'Warranty',
    parentUnitId: 'Parent Container',
    mountKind: 'Mount Kind',
    defaultReplacementCostCents: 'Default Replacement Cost',
    ports: 'Physical I/O Ports',
    'specs.rfBand': 'RF Band',
    'specOverrides.rfBand': 'RF Band',
    'specs.rfRangeMhz': 'RF Range (MHz)',
    'specOverrides.rfRangeMhz': 'RF Range (MHz)',
    'specs.coverageH': 'Horizontal Coverage (°)',
    'specs.coverageV': 'Vertical Coverage (°)',
    'specs.interconnect': 'Interconnect Spec',
  };
  if (known[path]) return known[path];
  return path
    .replace(/^(specs|specOverrides)\.(custom\.)?/, '')
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_.-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\b(Rf|Spl|Dmx|Ip|Poe|Ac|Aes)\b/g, (m) => (m === 'Poe' ? 'PoE' : m.toUpperCase()));
}

/** Formats a versioned list (or array) of `ModelPort` items into one readable line per port bank. */
export function formatPortListLines(
  val: unknown,
  connectorLabels: ReadonlyMap<string, string>,
  signalLabels: ReadonlyMap<string, string>,
): readonly string[] | null {
  const items = Array.isArray(val)
    ? (val as readonly ModelPort[])
    : val && typeof val === 'object' && Array.isArray((val as { items?: unknown }).items)
      ? ((val as { items: readonly ModelPort[] }).items ?? [])
      : null;
  if (!items) return null;
  return items.map((p) => {
    const dir = p.direction === 'in' ? 'Input' : p.direction === 'out' ? 'Output' : 'Bidirectional';
    const connName = connectorLabels.get(p.connector);
    const conn = connName ?? p.connector;
    const sigs = getPortSignals(p)
      .map((id) => signalLabels.get(id) ?? id)
      .join(', ');
    const formattedLabel = formatPortLabel(p);
    const labelPart = formattedLabel ? `${formattedLabel} · ` : '';
    return `${p.count}× ${dir} · ${labelPart}${conn}${sigs ? ` · ${sigs}` : ''}`;
  });
}

/** Structured human-readable breakdown of an `InterconnectSpec`. */
export interface FormattedInterconnect {
  readonly summary: string;
  readonly signals: readonly string[];
  readonly midTapLines: readonly string[];
}

/** Formats an `InterconnectSpec` into a human-readable summary, signal labels, and mid-tap lines. */
export function formatInterconnectDetails(
  val: unknown,
  connectorLabels: ReadonlyMap<string, string>,
  signalLabels: ReadonlyMap<string, string>,
): FormattedInterconnect | null {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return null;
  const raw = val as Partial<InterconnectSpec>;
  if (!raw.endA || !raw.endB) return null;
  const spec = raw as InterconnectSpec;
  const registry = [...connectorLabels.entries()].map(
    ([id, label]) => ({ id, label }) as ConnectorTypeRecord,
  );
  const summary = formatInterconnectSummary(spec, registry);
  const signals = (spec.signalTypes ?? []).map((id) => signalLabels.get(id) ?? id);
  const midTapLines = (spec.midTaps ?? []).map((tap) => {
    const conns = (tap.connectors ?? [])
      .map((c) => {
        const label = connectorLabels.get(c.connectorType) ?? c.connectorType;
        return c.count > 1 ? `${c.count}× ${label}` : label;
      })
      .join(' + ');
    return `@ ${tap.offsetFt} ft: ${conns}`;
  });
  return { summary, signals, midTapLines };
}

/** Formats an enrichment diff cell value cleanly according to field path and user unit preferences. */
export function formatDiffValue(
  fieldPath: string,
  val: unknown,
  connectorLabels: ReadonlyMap<string, string>,
  signalLabels: ReadonlyMap<string, string>,
  unitSystem: UnitSystem,
  currency: string,
  supplierLabels?: ReadonlyMap<string, string>,
  unitLabels?: ReadonlyMap<string, string>,
): string {
  if (val === null || val === undefined) return '—';
  if (
    fieldPath === 'supplierId' &&
    typeof val === 'object' &&
    val !== null &&
    'newSupplierName' in val &&
    typeof (val as { newSupplierName: unknown }).newSupplierName === 'string'
  ) {
    return `${(val as { newSupplierName: string }).newSupplierName} (new supplier)`;
  }
  if (fieldPath === 'ports') {
    const lines = formatPortListLines(val, connectorLabels, signalLabels);
    if (lines !== null) return lines.length === 0 ? '—' : lines.join('; ');
  }
  if (fieldPath === 'specs.interconnect' || fieldPath === 'specOverrides.interconnect') {
    const ic = formatInterconnectDetails(val, connectorLabels, signalLabels);
    if (ic) {
      const parts = [ic.summary];
      if (ic.signals.length > 0) parts.push(`Signals: ${ic.signals.join(', ')}`);
      if (ic.midTapLines.length > 0) parts.push(`Mid-taps: ${ic.midTapLines.join(', ')}`);
      return parts.join(' · ');
    }
  }
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') {
    if (fieldPath === 'weightGrams' || fieldPath === 'weightGramsOverride') {
      return `${formatWeight(val, unitSystem)} (${val} g)`;
    }
    if (fieldPath === 'defaultReplacementCostCents' || fieldPath === 'purchaseCostCents') {
      return formatCents(val, currency);
    }
    if (fieldPath === 'warrantyMonths') {
      return `${val} ${val === 1 ? 'month' : 'months'}`;
    }
    return val.toLocaleString('en-US');
  }
  if (typeof val === 'string') {
    if (!val.trim()) return '—';
    if (fieldPath === 'supplierId') return supplierLabels?.get(val) ?? val;
    if (fieldPath === 'parentUnitId') return unitLabels?.get(val) ?? val;
    if (fieldPath === 'mountKind') return formatMountKind(val as 'mounted' | 'stored' | 'attached');
    if (fieldPath === 'specs.role' || fieldPath === 'specs.wirelessType') {
      return formatSpecValue(fieldPath.slice('specs.'.length), val);
    }
    return connectorLabels.get(val) ?? val;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return '—';
    if (val.every((item) => item === null || typeof item !== 'object')) {
      return val
        .map((item) =>
          formatDiffValue(fieldPath, item, connectorLabels, signalLabels, unitSystem, currency),
        )
        .join(', ');
    }
    return JSON.stringify(val);
  }
  return JSON.stringify(val);
}

/** Formats a byte count into a compact human-readable file size (`420 B`, `344 KB`, `9.2 MB`). */
export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Builds a `unitId -> "Model · Name (Tag)"` lookup map for rendering `parentUnitId` diffs. */
export function buildEnrichmentUnitLabels(
  units: readonly AssetUnit[],
  models: readonly ItemModel[],
): Map<string, string> {
  const modelNameById = new Map(models.map((m) => [m.id, m.name]));
  return new Map(
    units.map((u) => {
      const m = modelNameById.get(u.modelId);
      const namePart = u.name ? (m ? `${m} · ${u.name}` : u.name) : (m ?? '');
      return [u.id, namePart ? `${namePart} (${u.assetTag})` : u.assetTag] as const;
    }),
  );
}

/** Minimal store snapshot shape required to build enrichment label lookup maps. */
export interface EnrichmentLabelSource {
  readonly connectorTypes: readonly { readonly id: string; readonly label: string }[];
  readonly signalTypes: readonly { readonly id: string; readonly label: string }[];
  readonly suppliers: readonly { readonly id: string; readonly name: string }[];
  readonly manufacturers: readonly { readonly id: string; readonly name: string }[];
  readonly categories: readonly { readonly id: string; readonly name: string }[];
  readonly units: readonly AssetUnit[];
  readonly allModels: readonly ItemModel[];
}

/** Builds all entity ID -> human label maps needed by the enrichment review queue. */
export function buildEnrichmentLabelMaps(snap: EnrichmentLabelSource) {
  return {
    connectorLabels: new Map(snap.connectorTypes.map((c) => [c.id, c.label])),
    signalLabels: new Map(snap.signalTypes.map((s) => [s.id, s.label])),
    supplierLabels: new Map(snap.suppliers.map((sup) => [sup.id, sup.name])),
    manufacturerLabels: new Map(snap.manufacturers.map((m) => [m.id, m.name])),
    categoryLabels: new Map(snap.categories.map((c) => [c.id, c.name])),
    unitLabels: buildEnrichmentUnitLabels(snap.units, snap.allModels),
  };
}

/** Extracts a concise display hostname from a remote attachment `sourceUrl`. */
export function formatSourceHost(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** Projects only the catalog/taxonomy/unit fields used by enrichment review components. */
export function selectEnrichmentStoreSlice(s: AppStateSnapshot) {
  return {
    offlineMode: s.offlineMode,
    categories: s.categories,
    manufacturers: s.manufacturers,
    suppliers: s.suppliers,
    locations: s.locations,
    connectorTypes: s.connectorTypes,
    signalTypes: s.signalTypes,
    standTypes: s.standTypes,
    wirelessFamilies: s.wirelessFamilies,
    allModels: s.allModels,
    units: s.units,
    unitSystem: s.unitSystem,
    instanceCurrency: s.instanceCurrency,
  };
}
