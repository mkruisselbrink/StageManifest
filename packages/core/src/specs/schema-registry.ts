// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Registry of the 9 AV category specification schemas, RF band normalization,
 * and uniform `{ schemaVersion: 1, ... }` JSON payload validators.
 */

import type { ModelPort } from '../types/requirements.js';
import {
  JSON_SCHEMA_VERSION,
  type ModelSpecs,
  type SpecCustomValue,
  type SpecSchemaKey,
  type SpeakerRole,
  type StandType,
  type VersionedList,
  type WirelessType,
} from '../types/specs.js';

/** UI / filter metadata for a single structured spec field. */
export interface SpecFieldDefinition {
  readonly key: keyof Omit<ModelSpecs, 'schemaVersion' | 'custom'>;
  readonly label: string;
  readonly valueType: 'string' | 'number' | 'boolean' | 'string[]';
  readonly facetable: boolean;
  readonly allowedValues?: readonly string[];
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

/** Canonical stand & mount vocabulary shared between `Stands` catalog models and Event Patch Lists. */
export const STAND_TYPES: readonly StandType[] = [
  'tall_boom',
  'short_boom',
  'extra_tall',
  'straight',
  'low_kick',
  'clip_clamp',
  'desktop',
  'stereo_bar',
  'speaker',
  'laptop',
];

/** Mic/stage stand subset offered first on Event Patch List input rows. */
export const MIC_STAND_TYPES: readonly StandType[] = [
  'tall_boom',
  'short_boom',
  'extra_tall',
  'straight',
  'low_kick',
  'clip_clamp',
  'desktop',
];

/** Human-readable display labels for `StandType` and patch stand tokens. */
export const STAND_TYPE_LABELS: Readonly<Record<StandType | 'none' | 'custom', string>> = {
  none: 'None / Handheld',
  tall_boom: 'Tall Boom',
  short_boom: 'Short Boom',
  extra_tall: 'Extra-Tall / Light Stand',
  straight: 'Straight / Round-Base',
  low_kick: 'Low / Kick',
  clip_clamp: 'Clip / Rim Clamp',
  desktop: 'Desktop / Table',
  stereo_bar: 'Stereo Bar / Dual Mount',
  speaker: 'Speaker Stand / Pole',
  laptop: 'Laptop / Utility Stand',
  custom: 'Custom',
};

/** User-editable Stand & Mount Type taxonomy record (seeded from `DEFAULT_STAND_TYPES`). */
export interface StandTypeRecord {
  readonly id: string;
  readonly label: string;
  /** Default Stage Plot elevation (in feet) suggested when placing a Patch List input with this stand. */
  readonly defaultElevationFt: number;
  /** Whether this stand type appears in Event Patch List input stand dropdowns. */
  readonly showInMicPatch: boolean;
  readonly isBuiltin: boolean;
  readonly sortOrder: number;
  readonly notes: string;
}

/** Canonical starter Stand & Mount Type records seeded into SQLite `stand_types`. */
export const DEFAULT_STAND_TYPES: readonly StandTypeRecord[] = [
  {
    id: 'tall_boom',
    label: 'Tall Boom',
    defaultElevationFt: 5,
    showInMicPatch: true,
    isBuiltin: true,
    sortOrder: 10,
    notes: '',
  },
  {
    id: 'short_boom',
    label: 'Short Boom',
    defaultElevationFt: 3,
    showInMicPatch: true,
    isBuiltin: true,
    sortOrder: 20,
    notes: '',
  },
  {
    id: 'extra_tall',
    label: 'Extra-Tall / Light Stand',
    defaultElevationFt: 10,
    showInMicPatch: true,
    isBuiltin: true,
    sortOrder: 30,
    notes: '',
  },
  {
    id: 'straight',
    label: 'Straight / Round-Base',
    defaultElevationFt: 5,
    showInMicPatch: true,
    isBuiltin: true,
    sortOrder: 40,
    notes: '',
  },
  {
    id: 'low_kick',
    label: 'Low / Kick',
    defaultElevationFt: 1,
    showInMicPatch: true,
    isBuiltin: true,
    sortOrder: 50,
    notes: '',
  },
  {
    id: 'clip_clamp',
    label: 'Clip / Rim Clamp',
    defaultElevationFt: 2.5,
    showInMicPatch: true,
    isBuiltin: true,
    sortOrder: 60,
    notes: '',
  },
  {
    id: 'desktop',
    label: 'Desktop / Table',
    defaultElevationFt: 3,
    showInMicPatch: true,
    isBuiltin: true,
    sortOrder: 70,
    notes: '',
  },
  {
    id: 'stereo_bar',
    label: 'Stereo Bar / Dual Mount',
    defaultElevationFt: 5,
    showInMicPatch: false,
    isBuiltin: true,
    sortOrder: 80,
    notes: '',
  },
  {
    id: 'speaker',
    label: 'Speaker Stand / Pole',
    defaultElevationFt: 6,
    showInMicPatch: false,
    isBuiltin: true,
    sortOrder: 90,
    notes: '',
  },
  {
    id: 'laptop',
    label: 'Laptop / Utility Stand',
    defaultElevationFt: 3,
    showInMicPatch: false,
    isBuiltin: true,
    sortOrder: 100,
    notes: '',
  },
];

/** Formats a `StandType` (or `'none'`/`'custom'`/user-defined slug) into a friendly label. */
export function formatStandTypeLabel(
  raw: string | null | undefined,
  standTypes?: readonly StandTypeRecord[],
): string {
  if (!raw) return '—';
  const custom = standTypes?.find((s) => s.id === raw);
  if (custom) return custom.label;
  return (STAND_TYPE_LABELS as Record<string, string>)[raw] ?? raw;
}

/** Canonical registry of all 9 AV category schemas and their filterable facets. */
export const CATEGORY_SPEC_SCHEMAS: Readonly<Record<SpecSchemaKey, CategorySpecSchema>> = {
  microphone: {
    key: 'microphone',
    label: 'Microphone',
    fields: [
      { key: 'micType', label: 'Mic Type', valueType: 'string', facetable: true },
      { key: 'pickupPatterns', label: 'Pickup Pattern', valueType: 'string[]', facetable: true },
      {
        key: 'frequencyResponse',
        label: 'Frequency Response',
        valueType: 'string',
        facetable: false,
      },
      { key: 'formFactor', label: 'Form Factor', valueType: 'string', facetable: true },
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
      { key: 'coverage', label: 'Coverage (H×V)', valueType: 'string', facetable: true },
      { key: 'power', label: 'Power Rating', valueType: 'string', facetable: false },
      { key: 'maxSplDb', label: 'Max SPL (dB)', valueType: 'number', facetable: false },
      { key: 'frequencyRange', label: 'Frequency Range', valueType: 'string', facetable: false },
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
      { key: 'radioFrequencyRange', label: 'RF Range', valueType: 'string', facetable: true },
      { key: 'rfChannelCount', label: 'RF Channels', valueType: 'number', facetable: true },
      { key: 'formFactor', label: 'Form Factor', valueType: 'string', facetable: true },
      { key: 'batteryType', label: 'Battery Type', valueType: 'string', facetable: true },
      { key: 'batteryCount', label: 'Battery Count', valueType: 'number', facetable: false },
      { key: 'capsuleMount', label: 'Capsule Mount', valueType: 'string', facetable: true },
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
      { key: 'usbSampleRate', label: 'USB Sample Rate', valueType: 'string', facetable: false },
      { key: 'usbBitDepth', label: 'USB Bit Depth', valueType: 'string', facetable: false },
      { key: 'recorderTracks', label: 'Recorder Tracks', valueType: 'number', facetable: false },
      {
        key: 'recordSampleRate',
        label: 'Record Sample Rate',
        valueType: 'string',
        facetable: false,
      },
      { key: 'recordBitRate', label: 'Record Bit Rate', valueType: 'string', facetable: false },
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
      },
      { key: 'height', label: 'Height', valueType: 'string', facetable: false },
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
