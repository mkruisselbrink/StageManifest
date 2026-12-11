// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Category-aware table column definitions and facet matching helpers for `/catalog`.
 */

import {
  deriveInterconnectKindLabel,
  formatInterconnectSummary,
  type Category,
  type ConnectorTypeRecord,
  type ItemModel,
  type SignalTypeRecord,
  type SpecSchemaKey,
} from '@stagemanifest/core';
import { formatSpecValue } from '../formatters.js';

/** Dynamic spec column descriptor rendered in the Catalog table when filtered to a category. */
export interface CatalogSpecColumn {
  readonly header: string;
  readonly tabular?: boolean;
  readonly renderValue: (
    model: ItemModel,
    signalTypes: readonly SignalTypeRecord[],
    connectorTypes: readonly ConnectorTypeRecord[],
  ) => string;
}

/** Returns category-specific table columns for `schemaKey`, or `null` for generic view. */
export function getCategorySpecColumns(
  schemaKey: SpecSchemaKey | null | undefined,
): readonly CatalogSpecColumn[] | null {
  if (!schemaKey) return null;
  switch (schemaKey) {
    case 'mixer_interface':
      return [
        {
          header: 'Preamps',
          tabular: true,
          renderValue: (m) => (m.specs.preampCount != null ? String(m.specs.preampCount) : '—'),
        },
        {
          header: 'Inputs',
          tabular: true,
          renderValue: (m) => {
            const mono = m.specs.monoInputs;
            const stereo = m.specs.stereoInputs;
            if (mono == null && stereo == null) return '—';
            const parts: string[] = [];
            if (mono != null) parts.push(`${mono} Mono`);
            if (stereo != null) parts.push(`${stereo} Stereo`);
            return parts.join(' / ');
          },
        },
        {
          header: 'Outputs',
          tabular: true,
          renderValue: (m) => (m.specs.outputCount != null ? String(m.specs.outputCount) : '—'),
        },
        {
          header: 'USB / Rec',
          tabular: true,
          renderValue: (m) => {
            const parts: string[] = [];
            if (m.specs.usbCaptures != null) {
              parts.push(`${m.specs.usbCaptures}×${m.specs.usbPlaybacks ?? 0} USB`);
            }
            if (m.specs.recorderTracks != null) parts.push(`${m.specs.recorderTracks}tr rec`);
            return parts.join(' · ') || '—';
          },
        },
      ];
    case 'microphone':
      return [
        { header: 'Type', renderValue: (m) => m.specs.micType ?? '—' },
        { header: 'Pattern', renderValue: (m) => m.specs.pickupPatterns?.join(', ') || '—' },
        { header: 'Form Factor', renderValue: (m) => m.specs.formFactor ?? '—' },
        {
          header: '48V',
          renderValue: (m) =>
            m.specs.phantomPowerRequired == null
              ? '—'
              : m.specs.phantomPowerRequired
                ? 'Yes'
                : 'No',
        },
      ];
    case 'wireless':
      return [
        {
          header: 'Role',
          renderValue: (m) => formatSpecValue('wirelessType', m.specs.wirelessType),
        },
        { header: 'Family', renderValue: (m) => m.specs.systemFamily ?? '—' },
        { header: 'Band', renderValue: (m) => m.specs.band ?? '—' },
        {
          header: 'RF Range',
          tabular: true,
          renderValue: (m) => m.specs.radioFrequencyRange ?? '—',
        },
      ];
    case 'cable':
      return [
        {
          header: 'Signal',
          renderValue: (m, sigs) => {
            if (!m.specs.interconnect?.signalTypes.length) return '—';
            const map = new Map(sigs.map((s) => [s.id, s.label]));
            return m.specs.interconnect.signalTypes.map((id) => map.get(id) ?? id).join(', ');
          },
        },
        {
          header: 'Interconnect',
          renderValue: (m, _sigs, conns) =>
            m.specs.interconnect ? formatInterconnectSummary(m.specs.interconnect, conns) : '—',
        },
      ];
    case 'speaker':
      return [
        { header: 'Role', renderValue: (m) => formatSpecValue('role', m.specs.role) },
        {
          header: 'Powered',
          renderValue: (m) =>
            m.specs.powered == null ? '—' : m.specs.powered ? 'Active' : 'Passive',
        },
        { header: 'Coverage', renderValue: (m) => m.specs.coverage ?? '—' },
        {
          header: 'Max SPL',
          tabular: true,
          renderValue: (m) => (m.specs.maxSplDb != null ? `${m.specs.maxSplDb} dB` : '—'),
        },
      ];
    case 'camera':
    case 'lens':
      return [
        { header: 'Mount', renderValue: (m) => m.specs.lensMount ?? '—' },
        { header: 'Frame', renderValue: (m) => m.specs.frameSize ?? '—' },
        { header: 'Tags', renderValue: (m) => m.specs.tags?.join(', ') || '—' },
      ];
    case 'headphone_amp':
      return [
        {
          header: 'Outputs',
          tabular: true,
          renderValue: (m) => (m.specs.outputCount != null ? String(m.specs.outputCount) : '—'),
        },
        { header: 'Form Factor', renderValue: (m) => m.specs.formFactor ?? '—' },
      ];
    case 'stand':
      return [
        { header: 'Type', renderValue: (m) => m.specs.standType ?? '—' },
        { header: 'Height', renderValue: (m) => m.specs.height ?? '—' },
      ];
  }
}

/** Returns `true` if `model.specs` satisfies every selected facet in `facets`. */
export function matchesSpecFacets(
  model: ItemModel,
  facets: Readonly<Record<string, string>>,
): boolean {
  const entries = Object.entries(facets);
  if (entries.length === 0) return true;
  const specsObj = model.specs as unknown as Record<string, unknown>;
  for (const [key, expected] of entries) {
    if (!expected) continue;
    if (key === 'interconnect.signalType') {
      if (!model.specs.interconnect?.signalTypes.includes(expected)) return false;
      continue;
    }
    if (key === 'interconnect.connector') {
      const ic = model.specs.interconnect;
      if (!ic) return false;
      const allConns = [...ic.endA.connectors, ...ic.endB.connectors].map((c) => c.connectorType);
      if (!allConns.includes(expected)) return false;
      continue;
    }
    if (key === 'interconnect.lengthFt') {
      if (String(model.specs.interconnect?.lengthFt ?? '') !== expected) return false;
      continue;
    }
    const raw = specsObj[key];
    if (raw === undefined || raw === null) return false;
    if (Array.isArray(raw)) {
      if (!raw.map(String).includes(expected)) return false;
    } else if (typeof raw === 'boolean') {
      if (String(raw) !== expected) return false;
    } else if (String(raw) !== expected) {
      return false;
    }
  }
  return true;
}

/** Sort keys supported by the Equipment Catalog table. */
export type CatalogSortKey = 'name' | 'category' | 'stock' | 'weight' | 'cost';

/** Extracts up to 3 compact spec chips for a catalog model row/card. */
export function formatModelSpecChips(m: ItemModel): string[] {
  const chips: string[] = [];
  const s = m.specs;
  if (s.role) chips.push(formatSpecValue('role', s.role));
  if (s.band) chips.push(`Band ${s.band}`);
  if (s.wirelessType) chips.push(formatSpecValue('wirelessType', s.wirelessType));
  if (s.maxSplDb) chips.push(`${s.maxSplDb} dB`);
  if (s.interconnect) {
    const ft = s.interconnect.lengthFt;
    if (ft === 0) chips.push(deriveInterconnectKindLabel(s.interconnect));
    else if (ft != null) chips.push(s.interconnect.coiled ? `${ft} ft coiled` : `${ft} ft`);
  }
  return chips.slice(0, 3);
}

/** Sorts catalog models in-place according to the active sort key and direction. */
export function sortCatalogModels(
  models: ItemModel[],
  sortKey: CatalogSortKey,
  sortDir: 'asc' | 'desc',
  catById: ReadonlyMap<string, Category>,
  stockOf: (m: ItemModel) => number,
): void {
  const mult = sortDir === 'asc' ? 1 : -1;
  models.sort((a, b) => {
    switch (sortKey) {
      case 'name':
        return a.name.localeCompare(b.name) * mult;
      case 'category':
        return (
          (catById.get(a.categoryId)?.name ?? '').localeCompare(
            catById.get(b.categoryId)?.name ?? '',
          ) * mult
        );
      case 'stock':
        return (stockOf(a) - stockOf(b)) * mult;
      case 'weight':
        return ((a.weightGrams ?? -1) - (b.weightGrams ?? -1)) * mult;
      case 'cost':
        return (
          ((a.defaultReplacementCostCents ?? -1) - (b.defaultReplacementCostCents ?? -1)) * mult
        );
    }
  });
}
