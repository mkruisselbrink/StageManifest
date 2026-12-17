// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Controlled vocabularies and normalizers for AV specification schemas
 * (speaker roles, wireless types, microphone/headphone/camera enums, bit depths, batteries).
 */

import type { SpeakerRole, WirelessType } from '../types/specs.js';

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

/** Allowed values for `ModelSpecs.maxVideoResolution` on Camera models. */
export const VIDEO_RESOLUTIONS: readonly string[] = ['None', '1080p', '4K', '6K', '8K'];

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
