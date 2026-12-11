// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Migration `0002_interconnect_registries`: creates user-extensible `signal_types`
 * and `connector_types` tables, seeds built-in defaults, and backfills missing
 * `spec_schema_key`s & unmapped Snipe-IT custom fields on existing databases.
 */

import { DEFAULT_CONNECTOR_TYPES, DEFAULT_SIGNAL_TYPES } from '@stagemanifest/core';
import type { DatabaseAdapter } from './adapter.js';

/** DDL creating the `signal_types` and `connector_types` tables. */
export const MIGRATION_0002_SQL = `
CREATE TABLE IF NOT EXISTS signal_types (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT 'Other',
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_builtin INTEGER NOT NULL DEFAULT 0 CHECK (is_builtin IN (0, 1))
);

CREATE TABLE IF NOT EXISTS connector_types (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  family TEXT NOT NULL DEFAULT 'Other',
  gender TEXT NOT NULL CHECK (gender IN ('male', 'female')),
  mates_with_json TEXT NOT NULL DEFAULT '[]',
  warn_mates_with_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_builtin INTEGER NOT NULL DEFAULT 0 CHECK (is_builtin IN (0, 1))
);
`;

function promoteCustomKeys(specsRaw: string): string | null {
  try {
    const parsed = JSON.parse(specsRaw) as Record<string, unknown>;
    const custom =
      parsed.custom && typeof parsed.custom === 'object' && !Array.isArray(parsed.custom)
        ? { ...(parsed.custom as Record<string, unknown>) }
        : null;
    if (!custom) return null;

    let changed = false;

    if ('Form Factory' in custom) {
      const val = custom['Form Factory'];
      if (typeof val === 'string' && val.trim() && !parsed.formFactor) {
        parsed.formFactor = val.trim();
      }
      delete custom['Form Factory'];
      changed = true;
    }

    for (const tagKey of ['Camera Tags', 'Lens tags'] as const) {
      if (tagKey in custom) {
        const val = custom[tagKey];
        const items = Array.isArray(val)
          ? val.map((v) => String(v).trim()).filter(Boolean)
          : typeof val === 'string'
            ? val
                .split(/[,;]+/)
                .map((s) => s.trim())
                .filter(Boolean)
            : [];
        if (items.length > 0) {
          const existing = Array.isArray(parsed.tags) ? (parsed.tags as unknown[]).map(String) : [];
          parsed.tags = [...new Set([...existing, ...items])];
        }
        delete custom[tagKey];
        changed = true;
      }
    }

    if (!changed) return null;
    parsed.custom = custom;
    return JSON.stringify(parsed);
  } catch {
    return null;
  }
}

/** Seeds built-in signal/connector registries and backfills Snipe-IT category/custom field mappings. */
export function runMigration0002Data(db: DatabaseAdapter): void {
  for (const st of DEFAULT_SIGNAL_TYPES) {
    db.run(
      `INSERT OR IGNORE INTO signal_types (id, label, group_name, notes, sort_order, is_builtin)
       VALUES (?, ?, ?, ?, ?, 1)`,
      st.id,
      st.label,
      st.groupName,
      st.notes,
      st.sortOrder,
    );
  }

  for (const ct of DEFAULT_CONNECTOR_TYPES) {
    db.run(
      `INSERT OR IGNORE INTO connector_types
       (id, label, family, gender, mates_with_json, warn_mates_with_json, sort_order, is_builtin)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      ct.id,
      ct.label,
      ct.family,
      ct.gender,
      JSON.stringify(ct.matesWith),
      JSON.stringify(ct.warnMatesWith),
      ct.sortOrder,
    );
  }

  // Backfill singular Snipe-IT category names that missed spec_schema_key on initial import
  db.run(
    `UPDATE categories SET spec_schema_key = 'mixer_interface'
     WHERE spec_schema_key IS NULL
       AND lower(trim(name)) IN ('audio mixer/interface', 'audio mixers/interfaces', 'mixers', 'audio interfaces')`,
  );
  db.run(
    `UPDATE categories SET spec_schema_key = 'wireless'
     WHERE spec_schema_key IS NULL
       AND lower(trim(name)) IN ('wireless system', 'wireless systems', 'wireless', 'wireless audio')`,
  );

  // Promote 'Form Factory', 'Camera Tags', and 'Lens tags' out of specs.custom into typed fields
  for (const row of db.all<{ id: string; specs_json: string }>(
    'SELECT id, specs_json FROM item_models',
  )) {
    const next = promoteCustomKeys(row.specs_json);
    if (next) {
      db.run('UPDATE item_models SET specs_json = ? WHERE id = ?', next, row.id);
    }
  }
  for (const row of db.all<{ id: string; spec_overrides_json: string }>(
    'SELECT id, spec_overrides_json FROM asset_units',
  )) {
    const next = promoteCustomKeys(row.spec_overrides_json);
    if (next) {
      db.run('UPDATE asset_units SET spec_overrides_json = ? WHERE id = ?', next, row.id);
    }
  }
}
