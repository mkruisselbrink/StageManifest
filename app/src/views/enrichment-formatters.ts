// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure human-readable formatting helpers for the AI Enrichment Review Queue
 * (`<sm-enrichment-view>`): spec field labels, port diff lines, values, and file sizes.
 */

import {
  CATEGORY_SPEC_SCHEMAS,
  formatCents,
  formatPortLabel,
  formatWeight,
  getPortSignals,
  UNIVERSAL_SPEC_FIELDS,
  type ModelPort,
  type UnitSystem,
} from '@stagemanifest/core';
import { formatSpecValue } from '../formatters.js';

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
    serial: 'Serial Number',
    notes: 'Notes',
    purchaseDate: 'Purchase Date',
    purchaseCostCents: 'Purchase Cost',
    supplierId: 'Supplier',
    orderNumber: 'Order #',
    warrantyMonths: 'Warranty',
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

/** Formats an enrichment diff cell value cleanly according to field path and user unit preferences. */
export function formatDiffValue(
  fieldPath: string,
  val: unknown,
  connectorLabels: ReadonlyMap<string, string>,
  signalLabels: ReadonlyMap<string, string>,
  unitSystem: UnitSystem,
  currency: string,
  supplierLabels?: ReadonlyMap<string, string>,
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

/** Extracts a concise display hostname from a remote attachment `sourceUrl`. */
export function formatSourceHost(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
