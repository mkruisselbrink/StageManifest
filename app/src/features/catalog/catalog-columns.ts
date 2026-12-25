// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Category-aware table column definitions and facet matching helpers for `/catalog`.
 */

import {
  deriveInterconnectKindLabel,
  formatInterconnectSummary,
  formatRfRangeMhz,
  matchesModelSpecFacets,
  type Category,
  type ConnectorTypeRecord,
  type ItemModel,
  type SignalTypeRecord,
  type SpecSchemaKey,
} from '@stagemanifest/core';
import type { TemplateResult } from 'lit';
import { renderInterconnectDiagram } from 'stagebus/audio-ui/connector-icons';
import { formatSpecValue } from '../../lib/format/status.js';

/** Dynamic spec column descriptor rendered in the Catalog table when filtered to a category. */
export interface CatalogSpecColumn {
  readonly header: string;
  readonly tabular?: boolean;
  readonly renderValue: (
    model: ItemModel,
    signalTypes: readonly SignalTypeRecord[],
    connectorTypes: readonly ConnectorTypeRecord[],
  ) => string;
  readonly renderCell?: (
    model: ItemModel,
    signalTypes: readonly SignalTypeRecord[],
    connectorTypes: readonly ConnectorTypeRecord[],
    unitSystem?: 'imperial' | 'metric',
  ) => TemplateResult | string;
}

function formatFocalRange(min?: number, max?: number): string | null {
  if (min != null && max != null) return min === max ? `${min} mm` : `${min}–${max} mm`;
  if (min != null) return `${min} mm`;
  if (max != null) return `${max} mm`;
  return null;
}

function formatApertureRange(wide?: number, tele?: number): string | null {
  if (wide != null && tele != null) return wide === tele ? `f/${wide}` : `f/${wide}–${tele}`;
  if (wide != null) return `f/${wide}`;
  if (tele != null) return `f/${tele}`;
  return null;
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
          renderValue: (m) => formatRfRangeMhz(m.specs.rfMinMhz, m.specs.rfMaxMhz) ?? '—',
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
          renderCell: (m, _sigs, conns, unitSystem) => {
            if (!m.specs.interconnect) return '—';
            const diagram = renderInterconnectDiagram(m.specs.interconnect, conns, {
              size: 20,
              unitSystem,
            });
            return typeof diagram === 'symbol' ? '—' : diagram;
          },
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
        {
          header: 'Coverage',
          tabular: true,
          renderValue: (m) =>
            m.specs.coverageHorizontalDeg != null && m.specs.coverageVerticalDeg != null
              ? `${m.specs.coverageHorizontalDeg}° × ${m.specs.coverageVerticalDeg}°`
              : '—',
        },
        {
          header: 'Max SPL',
          tabular: true,
          renderValue: (m) => (m.specs.maxSplDb != null ? `${m.specs.maxSplDb} dB` : '—'),
        },
      ];
    case 'camera':
      return [
        { header: 'Mount', renderValue: (m) => m.specs.lensMount ?? '—' },
        {
          header: 'Sensor',
          tabular: true,
          renderValue: (m) => {
            const parts: string[] = [];
            if (m.specs.frameSize) parts.push(m.specs.frameSize);
            if (m.specs.megapixels != null) parts.push(`${m.specs.megapixels} MP`);
            return parts.join(' · ') || '—';
          },
        },
        {
          header: 'Video',
          tabular: true,
          renderValue: (m) => {
            const res = m.specs.maxVideoResolution;
            const fps = m.specs.maxVideoFps;
            if (!res) return fps != null ? `${fps} fps` : '—';
            if (res === 'None') return 'None';
            return fps != null ? `${res} · ${fps} fps` : res;
          },
        },
        { header: 'Media', renderValue: (m) => m.specs.mediaTypes?.join(', ') || '—' },
      ];
    case 'lens':
      return [
        { header: 'Mount', renderValue: (m) => m.specs.lensMount ?? '—' },
        {
          header: 'Focal Length',
          tabular: true,
          renderValue: (m) =>
            formatFocalRange(m.specs.focalLengthMinMm, m.specs.focalLengthMaxMm) ?? '—',
        },
        {
          header: 'Aperture',
          tabular: true,
          renderValue: (m) =>
            formatApertureRange(m.specs.maxApertureWide, m.specs.maxApertureTele) ?? '—',
        },
        {
          header: 'Filter / IS',
          tabular: true,
          renderValue: (m) => {
            const parts: string[] = [];
            if (m.specs.filterThreadMm != null) parts.push(`${m.specs.filterThreadMm} mm`);
            if (m.specs.imageStabilized) parts.push('IS');
            return parts.join(' · ') || '—';
          },
        },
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
        {
          header: 'Stand Type',
          renderValue: (m) =>
            m.specs.standType ? formatSpecValue('standType', m.specs.standType) : '—',
        },
        {
          header: 'Height',
          tabular: true,
          renderValue: (m) => {
            const min = m.specs.minHeightCm;
            const max = m.specs.maxHeightCm;
            if (min != null && max != null) return min === max ? `${min} cm` : `${min}–${max} cm`;
            if (max != null) return `up to ${max} cm`;
            if (min != null) return `${min} cm+`;
            return '—';
          },
        },
      ];
    case 'di_signal_processor':
      return [
        {
          header: 'Channels',
          tabular: true,
          renderValue: (m) => (m.specs.channels != null ? String(m.specs.channels) : '—'),
        },
        {
          header: 'Active',
          renderValue: (m) =>
            m.specs.active == null ? '—' : m.specs.active ? 'Active' : 'Passive',
        },
        {
          header: 'Ground Lift',
          renderValue: (m) =>
            m.specs.groundLift == null ? '—' : m.specs.groundLift ? 'Yes' : 'No',
        },
      ];
    case 'headphone':
      return [
        { header: 'Form Factor', renderValue: (m) => m.specs.formFactor ?? '—' },
        { header: 'Back Type', renderValue: (m) => m.specs.backType ?? '—' },
        {
          header: 'Impedance',
          tabular: true,
          renderValue: (m) => (m.specs.impedanceOhms != null ? `${m.specs.impedanceOhms} Ω` : '—'),
        },
      ];
    case 'case_rack':
      return [
        {
          header: 'Rack Units',
          tabular: true,
          renderValue: (m) => (m.specs.rackUnits != null ? `${m.specs.rackUnits}U` : '—'),
        },
        {
          header: 'Depth',
          tabular: true,
          renderValue: (m) =>
            m.specs.internalDepthCm != null ? `${m.specs.internalDepthCm} cm` : '—',
        },
      ];
    case 'power_battery':
      return [
        {
          header: 'Capacity',
          tabular: true,
          renderValue: (m) => (m.specs.capacityWh != null ? `${m.specs.capacityWh} Wh` : '—'),
        },
        {
          header: 'Max Output',
          tabular: true,
          renderValue: (m) =>
            m.specs.maxOutputWatts != null ? `${m.specs.maxOutputWatts} W` : '—',
        },
        { header: 'Chemistry', renderValue: (m) => m.specs.batteryChemistry ?? '—' },
      ];
  }
}

/** Returns `true` if `model.specs` satisfies every selected facet in `facets`. */
export function matchesSpecFacets(
  model: ItemModel,
  facets: Readonly<Record<string, string>>,
): boolean {
  return matchesModelSpecFacets(model, facets);
}

/** Sort keys supported by the Equipment Catalog table. */
export type CatalogSortKey = 'name' | 'category' | 'stock' | 'weight' | 'cost';

/** Extracts up to 3 compact spec chips for a catalog model row/card. */
export function formatModelSpecChips(m: ItemModel): string[] {
  const chips: string[] = [];
  const s = m.specs;
  if (s.role) chips.push(formatSpecValue('role', s.role));
  if (s.standType) chips.push(formatSpecValue('standType', s.standType));
  if (s.band) chips.push(`Band ${s.band}`);
  if (s.wirelessType) chips.push(formatSpecValue('wirelessType', s.wirelessType));
  if (s.maxSplDb) chips.push(`${s.maxSplDb} dB`);
  if (s.interconnect) {
    const ft = s.interconnect.lengthFt;
    if (ft === 0) chips.push(deriveInterconnectKindLabel(s.interconnect));
    else if (ft != null) chips.push(s.interconnect.coiled ? `${ft} ft coiled` : `${ft} ft`);
  }
  const focal = formatFocalRange(s.focalLengthMinMm, s.focalLengthMaxMm);
  const aperture = formatApertureRange(s.maxApertureWide, s.maxApertureTele);
  if (s.lensMount) chips.push(s.lensMount);
  if (focal || aperture) {
    chips.push([focal, aperture].filter(Boolean).join(' '));
  } else if (s.frameSize) {
    chips.push(s.frameSize);
  }
  if (s.filterThreadMm != null) {
    chips.push(`Ø${s.filterThreadMm} mm`);
  } else if (s.maxVideoResolution && s.maxVideoResolution !== 'None') {
    chips.push(
      s.maxVideoFps != null ? `${s.maxVideoResolution} ${s.maxVideoFps}fps` : s.maxVideoResolution,
    );
  }
  return chips.slice(0, 3);
}

/** Returns true when `m` matches active stand-type, signal-type, and connector-type URL filters. */
export function matchesTaxonomyFilters(
  m: ItemModel,
  standType: string,
  signalType: string,
  connectorType: string,
): boolean {
  if (standType && m.specs.standType !== standType) return false;
  if (signalType) {
    const ic = m.specs.interconnect;
    const hitIc = Boolean(ic?.signalTypes.includes(signalType));
    const hitPort = m.ports.items.some(
      (p) => p.signal === signalType || Boolean(p.signals?.includes(signalType)),
    );
    if (!hitIc && !hitPort) return false;
  }
  if (connectorType) {
    const ic = m.specs.interconnect;
    const icConns = ic
      ? [
          ...ic.endA.connectors,
          ...ic.endB.connectors,
          ...(ic.midTaps?.flatMap((t) => t.connectors) ?? []),
        ]
      : [];
    const hitIc = icConns.some((c) => c.connectorType === connectorType);
    const hitPort = m.ports.items.some((p) => p.connector === connectorType);
    if (!hitIc && !hitPort) return false;
  }
  return true;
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
