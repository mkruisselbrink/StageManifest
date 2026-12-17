// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Uniform versioned AV specification schemas for all 13 catalog categories
 * plus universal electrical/rack traits and freeform `custom` attributes.
 */

import type { InterconnectSpec } from '../interconnect/types.js';

/** Schema version for all versioned JSON domain columns. */
export const JSON_SCHEMA_VERSION = 1 as const;

/** Allowed primitive/array value stored inside `specs.custom`. */
export type SpecCustomValue = string | number | boolean | readonly string[];

/** Uniform wrapper for versioned list columns (`ports_json`, `requirements_json`, `provides_json`, `provides_internally_json`). */
export interface VersionedList<T> {
  readonly schemaVersion: 1;
  readonly items: readonly T[];
}

/** Recognized category spec schema keys. */
export type SpecSchemaKey =
  | 'microphone'
  | 'speaker'
  | 'wireless'
  | 'mixer_interface'
  | 'camera'
  | 'lens'
  | 'headphone_amp'
  | 'cable'
  | 'stand'
  | 'di_signal_processor'
  | 'headphone'
  | 'case_rack'
  | 'power_battery';

/** Acoustic role of a loudspeaker model for `WebSpeakerSim` placement & filtering. */
export type SpeakerRole = 'main' | 'sub' | 'monitor' | 'fill';

/**
 * Role-oriented wireless component kind.
 * Distinguishes microphone links (`mic-tx` -> `mic-rx`), reversed IEM links (`iem-tx` -> `iem-rx`),
 * and passive/non-paired accessories (`capsule`, `antenna`, `distro`, `other`).
 */
export type WirelessType =
  'mic-tx' | 'mic-rx' | 'iem-tx' | 'iem-rx' | 'antenna' | 'distro' | 'capsule' | 'other';

/** Canonical stand & mounting hardware categories shared between inventory models and Event Patch Lists. */
export type StandType =
  | 'tall_boom'
  | 'short_boom'
  | 'extra_tall'
  | 'straight'
  | 'low_kick'
  | 'clip_clamp'
  | 'desktop'
  | 'stereo_bar'
  | 'speaker'
  | 'laptop';

/** Structured AV specifications stored in `item_models.specs_json` and `asset_units.spec_overrides_json`. */
export interface ModelSpecs {
  readonly schemaVersion: 1;
  readonly custom: Readonly<Record<string, SpecCustomValue>>;

  // Microphone (also shared with Wireless handhelds for `micType` / `pickupPatterns`)
  readonly micType?: string;
  readonly pickupPatterns?: readonly string[];
  readonly freqMinHz?: number;
  readonly freqMaxHz?: number;
  readonly formFactor?: string;
  readonly useCases?: readonly string[];
  readonly phantomPowerRequired?: boolean;

  // Speaker
  readonly role?: SpeakerRole;
  readonly drivers?: string;
  readonly coverageHorizontalDeg?: number;
  readonly coverageVerticalDeg?: number;
  readonly ampPowerWattsRms?: number;
  readonly ampPowerWattsPeak?: number;
  readonly maxSplDb?: number;
  readonly powered?: boolean;

  // Wireless
  readonly wirelessType?: WirelessType;
  readonly systemFamily?: string;
  readonly band?: string;
  readonly rfMinMhz?: number;
  readonly rfMaxMhz?: number;
  readonly rfChannelCount?: number;
  readonly batteryType?: string;
  readonly batteryCount?: number;
  readonly capsuleMount?: string;
  readonly capsuleModel?: string;

  // Audio Mixer / Interface
  readonly preampCount?: number;
  readonly monoInputs?: number;
  readonly stereoInputs?: number;
  readonly outputCount?: number;
  readonly usbCaptures?: number;
  readonly usbPlaybacks?: number;
  readonly maxUsbSampleRateKhz?: number;
  readonly usbBitDepth?: number;
  readonly recorderTracks?: number;
  readonly maxRecordSampleRateKhz?: number;
  readonly recordBitDepth?: number;
  readonly tags?: readonly string[];

  // Camera / Lens
  readonly lensMount?: string;
  readonly frameSize?: string;
  readonly megapixels?: number;
  readonly maxVideoResolution?: string;
  readonly maxVideoFps?: number;
  readonly dynamicRangeStops?: number;
  readonly ibis?: boolean;
  readonly mediaTypes?: readonly string[];
  readonly focalLengthMinMm?: number;
  readonly focalLengthMaxMm?: number;
  readonly maxApertureWide?: number;
  readonly maxApertureTele?: number;
  readonly imageStabilized?: boolean;
  readonly filterThreadMm?: number;

  // Cables & Interconnects (unified physical model)
  readonly interconnect?: InterconnectSpec;

  // Stands
  readonly standType?: string;
  readonly minHeightCm?: number;
  readonly maxHeightCm?: number;

  // DI / Signal Processor
  readonly channels?: number;
  readonly active?: boolean;
  readonly padDb?: number;
  readonly groundLift?: boolean;
  readonly transformerIsolated?: boolean;

  // Headphone
  readonly backType?: string;
  readonly impedanceOhms?: number;
  readonly cableDetachable?: boolean;

  // Case / Rack
  readonly internalDepthCm?: number;

  // Power / Battery
  readonly capacityWh?: number;
  readonly maxOutputWatts?: number;
  readonly batteryChemistry?: string;
  readonly bayCount?: number;
  readonly compatibleBatteryTypes?: readonly string[];

  // Universal Electrical & Physical Traits (applicable to any category)
  readonly powerDrawWatts?: number;
  readonly acPowerAmps?: number;
  readonly acMaxAmps?: number;
  readonly rackUnits?: number;
}

/** Partial per-unit spec overrides stored in `asset_units.spec_overrides_json`. */
export type UnitSpecOverrides = ModelSpecs;

/** Creates an empty versioned `ModelSpecs` object. */
export function emptyModelSpecs(): ModelSpecs {
  return { schemaVersion: JSON_SCHEMA_VERSION, custom: {} };
}

/** Creates an empty versioned list wrapper. */
export function emptyVersionedList<T>(): VersionedList<T> {
  return { schemaVersion: JSON_SCHEMA_VERSION, items: [] };
}
