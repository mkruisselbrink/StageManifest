// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Migration `0004_migrate_legacy_cable_specs`: migrates any flat legacy cable
 * fields (`cableType`, `lengthFt`, `lengthM`, `connectors`, `channels`) into
 * `specs.interconnect` and strips those legacy keys from `specs_json` and
 * `spec_overrides_json`.
 */

import type { DatabaseAdapter } from './adapter.js';

const LEGACY_KEYS = ['cableType', 'lengthFt', 'lengthM', 'connectors', 'channels'] as const;

function migrateSpecsJson(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const hasLegacy = LEGACY_KEYS.some((k) => k in parsed);
    if (!hasLegacy) return null;

    if (!parsed.interconnect) {
      const rawFt = typeof parsed.lengthFt === 'number' ? parsed.lengthFt : null;
      const rawM =
        typeof parsed.lengthM === 'number'
          ? parsed.lengthM
          : rawFt !== null
            ? Math.round(rawFt * 0.3048 * 100) / 100
            : null;
      const isXlr =
        typeof parsed.cableType === 'string' && parsed.cableType.toLowerCase().includes('xlr');
      if (rawFt !== null || rawM !== null || isXlr) {
        parsed.interconnect = {
          signalTypes: isXlr ? ['audio-analog-mic-line'] : [],
          lengthFt: rawFt,
          lengthM: rawM,
          endA: {
            form: 'flying',
            connectors: isXlr ? [{ connectorType: 'xlr-3f', count: 1 }] : [],
          },
          endB: {
            form: 'flying',
            connectors: isXlr ? [{ connectorType: 'xlr-3m', count: 1 }] : [],
          },
        };
      }
    }

    for (const k of LEGACY_KEYS) {
      delete parsed[k];
    }
    return JSON.stringify(parsed);
  } catch {
    return null;
  }
}

/** Migrates legacy flat cable spec fields into `specs.interconnect` and removes them. */
export function runMigration0004Data(db: DatabaseAdapter): void {
  for (const row of db.all<{ id: string; specs_json: string }>(
    'SELECT id, specs_json FROM item_models',
  )) {
    const next = migrateSpecsJson(row.specs_json);
    if (next) {
      db.run('UPDATE item_models SET specs_json = ? WHERE id = ?', next, row.id);
    }
  }
  for (const row of db.all<{ id: string; spec_overrides_json: string }>(
    'SELECT id, spec_overrides_json FROM asset_units',
  )) {
    const next = migrateSpecsJson(row.spec_overrides_json);
    if (next) {
      db.run('UPDATE asset_units SET spec_overrides_json = ? WHERE id = ?', next, row.id);
    }
  }
}
