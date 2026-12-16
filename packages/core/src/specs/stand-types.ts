// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Canonical stand & mount type taxonomy vocabulary and built-in starter records
 * shared between `Stands` catalog models, Event Patch Lists, and Stage Plots.
 */

import type { StandType } from '../types/specs.js';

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
