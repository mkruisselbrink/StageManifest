// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Canonical requirement-kind vocabulary registry, dynamic wireless channel key
 * builders, and write validators shared across core, importer, UI, and MCP.
 */

import {
  resolveWirelessFamilyGroupKey,
  type WirelessCompatibilityMap,
} from '../rf/wireless-families.js';
import { normalizeBand } from '../specs/schema-registry.js';

/** Metadata for a registered static requirement kind. */
export interface RequirementKindDefinition {
  readonly kind: string;
  readonly label: string;
  readonly group: 'audio' | 'power' | 'network' | 'stands' | 'consumables' | 'wireless';
}

/** Static canonical requirement kinds recognized across StageManifest. */
export const REQUIREMENT_VOCABULARY: readonly RequirementKindDefinition[] = [
  { kind: 'xlr-cable', label: 'XLR Cable', group: 'audio' },
  { kind: 'trs-cable', label: 'TRS Cable', group: 'audio' },
  { kind: 'nl4-speaker-cable', label: 'NL4 SpeakON Cable', group: 'audio' },
  { kind: 'adat-toslink', label: 'ADAT Optical Cable', group: 'audio' },
  { kind: 'cat-box-send', label: 'CAT Box (Send End)', group: 'audio' },
  { kind: 'cat-box-return', label: 'CAT Box (Return End)', group: 'audio' },
  { kind: 'shielded-cat6', label: 'Shielded CAT6 / EtherCON', group: 'network' },
  { kind: 'iec-c13-power', label: 'IEC C13 Power Cord', group: 'power' },
  { kind: 'powercon-power', label: 'powerCON Power Cable', group: 'power' },
  { kind: 'power-outlet', label: 'AC Power Outlet', group: 'power' },
  { kind: 'mic-stand', label: 'Mic Stand', group: 'stands' },
  { kind: 'speaker-stand', label: 'Speaker Stand', group: 'stands' },
  { kind: 'aa-battery', label: 'AA Battery', group: 'consumables' },
  { kind: '9v-battery', label: '9V Battery', group: 'consumables' },
];

const STATIC_KIND_MAP = new Map<string, RequirementKindDefinition>(
  REQUIREMENT_VOCABULARY.map((def) => [def.kind, def]),
);

const DYNAMIC_WIRELESS_REGEX = /^wireless-(mic-rx|iem-tx):([a-z0-9+-]+):([A-Z0-9-]+)$/;

/** Builds the canonical dynamic wireless mic-receiver channel kind for `(systemFamily, band)`. */
export function wirelessMicRxKind(
  systemFamily: string | null | undefined,
  band: string | null | undefined,
  compatMap?: WirelessCompatibilityMap,
): string | null {
  const normBand = normalizeBand(band);
  if (!normBand) return null;
  const family = resolveWirelessFamilyGroupKey(systemFamily, compatMap);
  return `wireless-mic-rx:${family}:${normBand}`;
}

/** Builds the canonical dynamic wireless IEM-transmitter channel kind for `(systemFamily, band)`. */
export function wirelessIemTxKind(
  systemFamily: string | null | undefined,
  band: string | null | undefined,
  compatMap?: WirelessCompatibilityMap,
): string | null {
  const normBand = normalizeBand(band);
  if (!normBand) return null;
  const family = resolveWirelessFamilyGroupKey(systemFamily, compatMap);
  return `wireless-iem-tx:${family}:${normBand}`;
}

/** Returns a human-readable label for a static or dynamic requirement kind. */
export function getRequirementLabel(kind: string, fallbackLabel?: string): string {
  if (fallbackLabel && fallbackLabel.trim().length > 0) {
    return fallbackLabel.trim();
  }
  const staticDef = STATIC_KIND_MAP.get(kind);
  if (staticDef) return staticDef.label;

  const dyn = DYNAMIC_WIRELESS_REGEX.exec(kind);
  if (dyn) {
    const roleLabel = dyn[1] === 'mic-rx' ? 'Wireless Mic Receiver' : 'Wireless IEM Transmitter';
    const familyPart = dyn[2] === 'any' ? '' : ` (${dyn[2]})`;
    return `${roleLabel}${familyPart} — Band ${dyn[3]}`;
  }
  return kind;
}

/** Machine-readable item schema descriptor exposed via `get_catalog_taxonomy` for automated enrichment. */
export interface ReadinessItemSchemaDoc {
  readonly wrapper: '{ schemaVersion: 1, items: [...] }';
  readonly description: string;
  readonly fields: Readonly<Record<string, string>>;
  readonly example: Readonly<Record<string, unknown>>;
}

/** Documented item schemas for `requirements`, `provides`, and `providesInternally`. */
export const READINESS_LIST_SCHEMAS: Readonly<{
  requirements: ReadinessItemSchemaDoc;
  provides: ReadinessItemSchemaDoc;
  providesInternally: ReadinessItemSchemaDoc;
}> = {
  requirements: {
    wrapper: '{ schemaVersion: 1, items: [...] }',
    description:
      'External cables, accessories, power outlets, or wireless receiver/transmitter channels required per unit of this model on an event.',
    fields: {
      kind: 'Canonical requirement kind from requirementVocabulary (e.g. "xlr-cable", "iec-c13-power", "power-outlet") or dynamic wireless token "wireless-mic-rx:<family>:<BAND>" / "wireless-iem-tx:<family>:<BAND>".',
      qtyPerUnit: 'Positive integer quantity required per unit (default 1).',
      optional: 'Optional boolean; true for nice-to-have accessories.',
      label: 'Optional human-readable override label.',
      notes: 'Optional free-text notes.',
    },
    example: { kind: 'iec-c13-power', qtyPerUnit: 1, optional: false, label: 'AC Power Cord' },
  },
  provides: {
    wrapper: '{ schemaVersion: 1, items: [...] }',
    description:
      'External capabilities supplied to other gear on an event (cable models auto-derive these from specs.interconnect).',
    fields: {
      kind: 'Canonical requirement kind supplied (e.g. "power-outlet", "xlr-cable", "wireless-mic-rx:sennheiser-ew-d:Q1-6").',
      qtyPerUnit: 'Positive integer capacity provided per unit.',
      label: 'Optional human-readable override label.',
    },
    example: { kind: 'power-outlet', qtyPerUnit: 6, label: '6× NEMA 5-15R Outlets' },
  },
  providesInternally: {
    wrapper: '{ schemaVersion: 1, items: [...] }',
    description:
      'Capabilities supplied only to child units mounted inside this container/rack (e.g. an internal rack PDU or RF distro).',
    fields: {
      kind: 'Canonical requirement kind supplied to mounted child units.',
      qtyPerUnit: 'Positive integer capacity provided internally per container unit.',
      label: 'Optional human-readable override label.',
    },
    example: { kind: 'power-outlet', qtyPerUnit: 8, label: 'Internal Rack PDU Outlets' },
  },
};
