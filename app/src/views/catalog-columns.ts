// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Category-aware table column definitions and facet matching helpers for `/catalog`.
 */

import {
  formatInterconnectSummary,
  type ConnectorTypeRecord,
  type ItemModel,
  type SignalTypeRecord,
  type SpecSchemaKey,
} from '@stagemanifest/core';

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
          header: 'Inputs (M/S)',
          tabular: true,
          renderValue: (m) => {
            const mono = m.specs.monoInputs;
            const stereo = m.specs.stereoInputs;
            if (mono == null && stereo == null) return '—';
            return `${mono ?? 0}M / ${stereo ?? 0}S`;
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
            if (m.specs.usbCaptures != null)
              parts.push(`${m.specs.usbCaptures}×${m.specs.usbPlaybacks ?? 0} USB`);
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
        { header: 'Role', renderValue: (m) => m.specs.wirelessType ?? '—' },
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
            if (m.specs.interconnect?.signalTypes.length) {
              const map = new Map(sigs.map((s) => [s.id, s.label]));
              return m.specs.interconnect.signalTypes.map((id) => map.get(id) ?? id).join(', ');
            }
            return m.specs.cableType ?? '—';
          },
        },
        {
          header: 'Interconnect',
          renderValue: (m, _sigs, conns) => {
            if (m.specs.interconnect) {
              return formatInterconnectSummary(m.specs.interconnect, conns);
            }
            return m.specs.connectors?.join(' ↔ ') || '—';
          },
        },
        {
          header: 'Length',
          tabular: true,
          renderValue: (m) => {
            const ft = m.specs.interconnect?.lengthFt ?? m.specs.lengthFt;
            if (ft === 0) return '0 ft (adapter/box)';
            if (ft == null) return '—';
            return m.specs.interconnect?.coiled ? `${ft} ft (coiled)` : `${ft} ft`;
          },
        },
      ];
    case 'speaker':
      return [
        { header: 'Role', renderValue: (m) => m.specs.role ?? '—' },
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
