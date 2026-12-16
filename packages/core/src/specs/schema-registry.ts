// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Registry of all 13 AV category specification schemas, universal electrical/rack
 * traits, controlled vocabularies, RF band normalization, and uniform
 * `{ schemaVersion: 1, ... }` JSON payload validators.
 */

import type { ModelPort } from '../types/requirements.js';
import {
  JSON_SCHEMA_VERSION,
  type ModelSpecs,
  type SpecCustomValue,
  type SpecSchemaKey,
  type SpeakerRole,
  type VersionedList,
  type WirelessType,
} from '../types/specs.js';

export {
  DEFAULT_STAND_TYPES,
  formatStandTypeLabel,
  MIC_STAND_TYPES,
  STAND_TYPE_LABELS,
  STAND_TYPES,
  type StandTypeRecord,
} from './stand-types.js';

/** UI / filter / validation metadata for a single structured spec field. */
export interface SpecFieldDefinition {
  readonly key: keyof Omit<ModelSpecs, 'schemaVersion' | 'custom'>;
  readonly label: string;
  readonly valueType: 'string' | 'number' | 'boolean' | 'string[]';
  readonly facetable: boolean;
  /** Strict closed string enum values enforced on write. */
  readonly allowedValues?: readonly string[];
  /** Strict closed numeric enum values enforced on write (e.g. bit depths). */
  readonly allowedNumbers?: readonly number[];
  /** Canonical suggested values (open vocabulary, e.g. batteryType). */
  readonly suggestedValues?: readonly string[];
  /** Dynamic taxonomy registry key whose IDs constrain this field (e.g. `'stand_types'`). */
  readonly registryBinding?: 'stand_types';
}

/** Schema definition for one AV category. */
export interface CategorySpecSchema {
  readonly key: SpecSchemaKey;
  readonly label: string;
  readonly fields: readonly SpecFieldDefinition[];
  /** Built-in starter Physical I/O Ports suggested for categories bound to this schema. */
  readonly defaultPorts?: readonly ModelPort[];
}

/** Allowed values for `ModelSpecs.role` (Speaker models). */
export const SPEAKER_ROLES: readonly SpeakerRole[] = ['main', 'sub', 'monitor', 'fill'];

/** Allowed values for `ModelSpecs.wirelessType`. */
export const WIRELESS_TYPES: readonly WirelessType[] = [
  'mic-tx',
  'mic-rx',
  'iem-tx',
  'iem-rx',
  'antenna',
  'distro',
  'capsule',
  'other',
];

/** Allowed values for `ModelSpecs.micType` (Microphones and Wireless handhelds). */
export const MIC_TYPES: readonly string[] = ['Dynamic', 'SDC', 'LDC', 'Electret', 'Ribbon', 'MEMS'];

/** Allowed values for `ModelSpecs.pickupPatterns` (Microphones and Wireless handhelds). */
export const PICKUP_PATTERNS: readonly string[] = [
  'Cardioid',
  'Supercardioid',
  'Hypercardioid',
  'Omni',
  'Figure-8',
  'Lobar',
];

/** Allowed values for `ModelSpecs.formFactor` on Microphone models. */
export const MIC_FORM_FACTORS: readonly string[] = [
  'Handheld',
  'Pencil',
  'Side Address',
  'Boundary',
  'Lavalier',
  'Headworn',
  'Miniature',
  'Shotgun',
];

/** Allowed values for `ModelSpecs.formFactor` on Headphone models. */
export const HEADPHONE_FORM_FACTORS: readonly string[] = ['over-ear', 'on-ear', 'in-ear'];

/** Allowed values for `ModelSpecs.backType` on Headphone models. */
export const HEADPHONE_BACK_TYPES: readonly string[] = ['closed', 'open', 'semi-open'];

/** Allowed numeric bit depths for `usbBitDepth` and `recordBitDepth`. */
export const AUDIO_BIT_DEPTHS: readonly number[] = [16, 24, 32];

/** Canonical suggested battery types (open vocabulary — proprietary packs also permitted). */
export const SUGGESTED_BATTERY_TYPES: readonly string[] = [
  'AA',
  'AAA',
  '9V',
  'BA 70',
  'SB900',
  'Internal Li-Ion',
  'None',
];

/** Normalizes common battery type casing/spacing variants to canonical tokens while preserving custom packs. */
export function normalizeBatteryType(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase().replace(/\s+/g, ' ');
  for (const canonical of SUGGESTED_BATTERY_TYPES) {
    if (canonical.toLowerCase() === lower) return canonical;
  }
  if (lower === 'ba70' || lower === 'ba-70') return 'BA 70';
  if (lower === 'sb-900' || lower === 'sb 900' || lower === 'sb900a' || lower === 'sb900b') {
    return trimmed.toUpperCase().replace(/\s+/g, '');
  }
  if (lower === 'li-ion' || lower === 'lithium-ion' || lower === 'internal lithium-ion') {
    return 'Internal Li-Ion';
  }
  return trimmed;
}

/** Universal electrical and physical traits applicable to any equipment model. */
export const UNIVERSAL_SPEC_FIELDS: readonly SpecFieldDefinition[] = [
  { key: 'powerDrawWatts', label: 'Power Draw (W)', valueType: 'number', facetable: false },
  { key: 'acPowerAmps', label: 'AC Current Draw (A)', valueType: 'number', facetable: false },
  {
    key: 'acMaxAmps',
    label: 'Max Pass-Through / Strip (A)',
    valueType: 'number',
    facetable: false,
  },
  { key: 'rackUnits', label: 'Rack Units (U)', valueType: 'number', facetable: true },
];

/** Canonical registry of all 13 AV category schemas and their filterable facets. */
export const CATEGORY_SPEC_SCHEMAS: Readonly<Record<SpecSchemaKey, CategorySpecSchema>> = {
  microphone: {
    key: 'microphone',
    label: 'Microphone',
    fields: [
      {
        key: 'micType',
        label: 'Mic Type',
        valueType: 'string',
        facetable: true,
        allowedValues: MIC_TYPES,
      },
      {
        key: 'pickupPatterns',
        label: 'Pickup Pattern',
        valueType: 'string[]',
        facetable: true,
        allowedValues: PICKUP_PATTERNS,
      },
      { key: 'freqMinHz', label: 'Freq Min (Hz)', valueType: 'number', facetable: false },
      { key: 'freqMaxHz', label: 'Freq Max (Hz)', valueType: 'number', facetable: false },
      {
        key: 'formFactor',
        label: 'Form Factor',
        valueType: 'string',
        facetable: true,
        allowedValues: MIC_FORM_FACTORS,
      },
      { key: 'useCases', label: 'Use Cases', valueType: 'string[]', facetable: true },
      {
        key: 'phantomPowerRequired',
        label: 'Phantom Power (48V)',
        valueType: 'boolean',
        facetable: true,
      },
    ],
    defaultPorts: [
      {
        direction: 'out',
        connector: 'xlr-3m',
        signal: 'audio-analog-mic-line',
        count: 1,
        label: 'Mic Out',
      },
    ],
  },
  speaker: {
    key: 'speaker',
    label: 'Speaker',
    fields: [
      {
        key: 'role',
        label: 'Acoustic Role',
        valueType: 'string',
        facetable: true,
        allowedValues: SPEAKER_ROLES,
      },
      { key: 'powered', label: 'Active / Powered', valueType: 'boolean', facetable: true },
      { key: 'drivers', label: 'Drivers', valueType: 'string', facetable: false },
      {
        key: 'coverageHorizontalDeg',
        label: 'Coverage H (°)',
        valueType: 'number',
        facetable: false,
      },
      {
        key: 'coverageVerticalDeg',
        label: 'Coverage V (°)',
        valueType: 'number',
        facetable: false,
      },
      {
        key: 'ampPowerWattsRms',
        label: 'Amp Power RMS (W)',
        valueType: 'number',
        facetable: false,
      },
      {
        key: 'ampPowerWattsPeak',
        label: 'Amp Power Peak (W)',
        valueType: 'number',
        facetable: false,
      },
      { key: 'maxSplDb', label: 'Max SPL (dB)', valueType: 'number', facetable: false },
      { key: 'freqMinHz', label: 'Freq Min (Hz)', valueType: 'number', facetable: false },
      { key: 'freqMaxHz', label: 'Freq Max (Hz)', valueType: 'number', facetable: false },
    ],
  },
  wireless: {
    key: 'wireless',
    label: 'Wireless System',
    fields: [
      {
        key: 'wirelessType',
        label: 'Wireless Role',
        valueType: 'string',
        facetable: true,
        allowedValues: WIRELESS_TYPES,
      },
      { key: 'systemFamily', label: 'System Family', valueType: 'string', facetable: true },
      { key: 'band', label: 'RF Band', valueType: 'string', facetable: true },
      { key: 'rfMinMhz', label: 'RF Min (MHz)', valueType: 'number', facetable: false },
      { key: 'rfMaxMhz', label: 'RF Max (MHz)', valueType: 'number', facetable: false },
      { key: 'rfChannelCount', label: 'RF Channels', valueType: 'number', facetable: true },
      { key: 'formFactor', label: 'Form Factor', valueType: 'string', facetable: true },
      {
        key: 'batteryType',
        label: 'Battery Type',
        valueType: 'string',
        facetable: true,
        suggestedValues: SUGGESTED_BATTERY_TYPES,
      },
      { key: 'batteryCount', label: 'Battery Count', valueType: 'number', facetable: false },
      { key: 'capsuleMount', label: 'Capsule Mount', valueType: 'string', facetable: true },
      { key: 'capsuleModel', label: 'Fitted Capsule', valueType: 'string', facetable: true },
      {
        key: 'micType',
        label: 'Capsule Mic Type',
        valueType: 'string',
        facetable: true,
        allowedValues: MIC_TYPES,
      },
      {
        key: 'pickupPatterns',
        label: 'Capsule Pickup Pattern',
        valueType: 'string[]',
        facetable: true,
        allowedValues: PICKUP_PATTERNS,
      },
    ],
  },
  mixer_interface: {
    key: 'mixer_interface',
    label: 'Audio Mixer / Interface',
    fields: [
      { key: 'preampCount', label: 'Preamps', valueType: 'number', facetable: true },
      { key: 'monoInputs', label: 'Mono Inputs', valueType: 'number', facetable: false },
      { key: 'stereoInputs', label: 'Stereo Inputs', valueType: 'number', facetable: false },
      { key: 'outputCount', label: 'Outputs', valueType: 'number', facetable: true },
      { key: 'usbCaptures', label: 'USB Captures', valueType: 'number', facetable: false },
      { key: 'usbPlaybacks', label: 'USB Playbacks', valueType: 'number', facetable: false },
      {
        key: 'maxUsbSampleRateKhz',
        label: 'Max USB Sample Rate (kHz)',
        valueType: 'number',
        facetable: false,
      },
      {
        key: 'usbBitDepth',
        label: 'USB Bit Depth',
        valueType: 'number',
        facetable: false,
        allowedNumbers: AUDIO_BIT_DEPTHS,
      },
      { key: 'recorderTracks', label: 'Recorder Tracks', valueType: 'number', facetable: false },
      {
        key: 'maxRecordSampleRateKhz',
        label: 'Max Record Sample Rate (kHz)',
        valueType: 'number',
        facetable: false,
      },
      {
        key: 'recordBitDepth',
        label: 'Record Bit Depth',
        valueType: 'number',
        facetable: false,
        allowedNumbers: AUDIO_BIT_DEPTHS,
      },
      { key: 'tags', label: 'Tags', valueType: 'string[]', facetable: true },
    ],
  },
  camera: {
    key: 'camera',
    label: 'Camera',
    fields: [
      { key: 'lensMount', label: 'Lens Mount', valueType: 'string', facetable: true },
      { key: 'frameSize', label: 'Frame Size', valueType: 'string', facetable: true },
      { key: 'tags', label: 'Tags', valueType: 'string[]', facetable: true },
    ],
  },
  lens: {
    key: 'lens',
    label: 'Lens',
    fields: [
      { key: 'lensMount', label: 'Lens Mount', valueType: 'string', facetable: true },
      { key: 'frameSize', label: 'Frame Size', valueType: 'string', facetable: true },
      { key: 'tags', label: 'Tags', valueType: 'string[]', facetable: true },
    ],
  },
  headphone_amp: {
    key: 'headphone_amp',
    label: 'Headphone Amp',
    fields: [
      { key: 'outputCount', label: 'Outputs', valueType: 'number', facetable: true },
      { key: 'formFactor', label: 'Form Factor', valueType: 'string', facetable: true },
    ],
  },
  cable: {
    key: 'cable',
    label: 'Cables',
    fields: [],
  },
  stand: {
    key: 'stand',
    label: 'Stands',
    fields: [
      {
        key: 'standType',
        label: 'Stand Type',
        valueType: 'string',
        facetable: true,
        registryBinding: 'stand_types',
      },
      { key: 'minHeightCm', label: 'Min Height (cm)', valueType: 'number', facetable: false },
      { key: 'maxHeightCm', label: 'Max Height (cm)', valueType: 'number', facetable: false },
    ],
  },
  di_signal_processor: {
    key: 'di_signal_processor',
    label: 'DI / Signal Processor',
    fields: [
      { key: 'channels', label: 'Channels', valueType: 'number', facetable: true },
      { key: 'active', label: 'Active', valueType: 'boolean', facetable: true },
      {
        key: 'phantomPowerRequired',
        label: 'Phantom Power (48V)',
        valueType: 'boolean',
        facetable: true,
      },
      { key: 'padDb', label: 'Pad (dB)', valueType: 'number', facetable: false },
      { key: 'groundLift', label: 'Ground Lift', valueType: 'boolean', facetable: true },
      {
        key: 'transformerIsolated',
        label: 'Transformer Isolated',
        valueType: 'boolean',
        facetable: true,
      },
    ],
  },
  headphone: {
    key: 'headphone',
    label: 'Headphone',
    fields: [
      {
        key: 'formFactor',
        label: 'Form Factor',
        valueType: 'string',
        facetable: true,
        allowedValues: HEADPHONE_FORM_FACTORS,
      },
      {
        key: 'backType',
        label: 'Back Type',
        valueType: 'string',
        facetable: true,
        allowedValues: HEADPHONE_BACK_TYPES,
      },
      { key: 'impedanceOhms', label: 'Impedance (Ω)', valueType: 'number', facetable: false },
      { key: 'cableDetachable', label: 'Detachable Cable', valueType: 'boolean', facetable: true },
    ],
  },
  case_rack: {
    key: 'case_rack',
    label: 'Case / Rack',
    fields: [
      { key: 'rackUnits', label: 'Rack Units (U)', valueType: 'number', facetable: true },
      {
        key: 'internalDepthCm',
        label: 'Internal Depth (cm)',
        valueType: 'number',
        facetable: false,
      },
    ],
  },
  power_battery: {
    key: 'power_battery',
    label: 'Power / Battery',
    fields: [
      { key: 'capacityWh', label: 'Capacity (Wh)', valueType: 'number', facetable: false },
      { key: 'maxOutputWatts', label: 'Max Output (W)', valueType: 'number', facetable: false },
      { key: 'batteryChemistry', label: 'Battery Chemistry', valueType: 'string', facetable: true },
      { key: 'bayCount', label: 'Charger Bays', valueType: 'number', facetable: false },
      {
        key: 'compatibleBatteryTypes',
        label: 'Compatible Batteries',
        valueType: 'string[]',
        facetable: true,
      },
    ],
  },
};

/** Returns a fresh `VersionedList<ModelPort>` populated with schema-level starter ports, if any. */
export function getDefaultPortsForSchema(
  schemaKey: SpecSchemaKey | null | undefined,
): VersionedList<ModelPort> {
  if (!schemaKey) return { schemaVersion: JSON_SCHEMA_VERSION, items: [] };
  const ports = CATEGORY_SPEC_SCHEMAS[schemaKey]?.defaultPorts ?? [];
  return {
    schemaVersion: JSON_SCHEMA_VERSION,
    items: ports.map((p) => ({ ...p, ...(p.signals ? { signals: [...p.signals] } : {}) })),
  };
}

/**
 * Normalizes a free-text RF band string (e.g. `"Q1-6 (470–526 MHz)"`, `" q1-6 "`, `"Band R1-6"`)
 * into a canonical uppercase token (`"Q1-6"`, `"R1-6"`) suitable for readiness & RF grouping keys.
 */
export function normalizeBand(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const stripped = raw
    .trim()
    .replace(/^band\s+/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();
  if (!stripped) return null;
  return stripped.toUpperCase().replace(/\s+/g, '-');
}

/**
 * Normalizes a wireless system family string into a lowercase slug token (`"sennheiser-ew-d"`).
 */
export function normalizeSystemFamily(raw: string | null | undefined): string {
  if (!raw) return 'any';
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'any';
}

function isCustomValue(val: unknown): val is SpecCustomValue {
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return true;
  }
  return Array.isArray(val) && val.every((v) => typeof v === 'string');
}

/**
 * Validates and normalizes a `ModelSpecs` payload, enforcing `{ schemaVersion: 1, custom: {} }`.
 */
export function validateModelSpecs(input: unknown): ModelSpecs {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('ModelSpecs must be a JSON object.');
  }
  const obj = input as Record<string, unknown>;
  if (obj.schemaVersion !== undefined && obj.schemaVersion !== JSON_SCHEMA_VERSION) {
    throw new Error(`Unsupported ModelSpecs schemaVersion: ${String(obj.schemaVersion)}`);
  }

  const rawCustom = obj.custom;
  const custom: Record<string, SpecCustomValue> = {};
  if (rawCustom !== undefined) {
    if (!rawCustom || typeof rawCustom !== 'object' || Array.isArray(rawCustom)) {
      throw new Error('ModelSpecs.custom must be a plain object.');
    }
    for (const [k, v] of Object.entries(rawCustom as Record<string, unknown>)) {
      if (!isCustomValue(v)) {
        throw new Error(`Invalid custom spec value for key "${k}".`);
      }
      custom[k] = v;
    }
  }

  if (obj.role !== undefined && !SPEAKER_ROLES.includes(obj.role as SpeakerRole)) {
    throw new Error(`Invalid speaker role: "${String(obj.role)}"`);
  }
  if (
    obj.wirelessType !== undefined &&
    !WIRELESS_TYPES.includes(obj.wirelessType as WirelessType)
  ) {
    throw new Error(`Invalid wirelessType: "${String(obj.wirelessType)}"`);
  }

  return {
    ...(obj as Omit<ModelSpecs, 'schemaVersion' | 'custom'>),
    schemaVersion: JSON_SCHEMA_VERSION,
    custom,
  };
}

/**
 * Validates a uniform `{ schemaVersion: 1, items: [...] }` wrapper.
 */
export function validateVersionedList<T>(
  input: unknown,
  validateItem: (item: unknown, index: number) => T,
): VersionedList<T> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('VersionedList must be a JSON object with { schemaVersion: 1, items: [] }.');
  }
  const obj = input as Record<string, unknown>;
  if (obj.schemaVersion !== JSON_SCHEMA_VERSION) {
    throw new Error(`Unsupported VersionedList schemaVersion: ${String(obj.schemaVersion)}`);
  }
  if (!Array.isArray(obj.items)) {
    throw new Error('VersionedList.items must be an array.');
  }
  return {
    schemaVersion: JSON_SCHEMA_VERSION,
    items: obj.items.map((item, idx) => validateItem(item, idx)),
  };
}
