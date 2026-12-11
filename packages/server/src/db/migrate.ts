// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Forward-only SQLite migration runner and `0001_initial` DDL schema matching
 * every domain invariant in `docs/design/implementation-plan.md`.
 */

import { DEFAULT_CONNECTOR_TYPES, normalizeInstant } from '@stagemanifest/core';
import type { DatabaseAdapter } from './adapter.js';
import { MIGRATION_0002_SQL, runMigration0002Data } from './migration-0002.js';
import { runMigration0004Data } from './migration-0004.js';

function runMigration0003Data(db: DatabaseAdapter): void {
  // Remove invalid ethercon-m <-> rj45-f warn mate; add TA3, TA4, and locking 3.5 mm TRS
  db.run(
    `UPDATE connector_types SET warn_mates_with_json = '[]' WHERE id IN ('ethercon-m', 'rj45-f')`,
  );
  db.run(
    `UPDATE connector_types SET warn_mates_with_json = '["trs-3.5-lock-f"]' WHERE id = 'trs-3.5-m'`,
  );
  db.run(
    `UPDATE connector_types SET warn_mates_with_json = '["trs-3.5-lock-m"]' WHERE id = 'trs-3.5-f'`,
  );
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
}

/** Single versioned SQL migration entry. */
export interface SchemaMigration {
  readonly version: number;
  readonly name: string;
  readonly sql: string;
  readonly run?: (db: DatabaseAdapter) => void;
}

const INITIAL_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'crew' CHECK (role IN ('admin', 'crew')),
  disabled_at TEXT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS api_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_prefix TEXT NOT NULL,
  token_hash TEXT UNIQUE NOT NULL,
  scopes_json TEXT NOT NULL,
  last_used_at TEXT NULL,
  expires_at TEXT NULL,
  revoked_at TEXT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_api_tokens_user ON api_tokens(user_id);

CREATE TABLE IF NOT EXISTS manufacturers (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  url TEXT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NULL,
  contact_info TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  parent_location_id TEXT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  spec_schema_key TEXT NULL,
  default_tracking_mode TEXT NOT NULL DEFAULT 'serialized' CHECK (default_tracking_mode IN ('serialized', 'bulk', 'consumable')),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('model', 'unit', 'event', 'import')),
  entity_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('photo', 'manual_pdf', 'datasheet_pdf', 'wss_speaker', 'wss_project', 'receipt', 'import_dump', 'other')),
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
  sha256 TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  source_url TEXT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attachments_entity ON attachments(entity_type, entity_id, kind);
CREATE INDEX IF NOT EXISTS idx_attachments_sha256 ON attachments(sha256);

CREATE TABLE IF NOT EXISTS item_models (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  model_number TEXT NULL,
  manufacturer_id TEXT NULL REFERENCES manufacturers(id) ON DELETE RESTRICT,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  tracking_mode TEXT NOT NULL CHECK (tracking_mode IN ('serialized', 'bulk', 'consumable')),
  is_container INTEGER NOT NULL DEFAULT 0 CHECK (is_container IN (0, 1)),
  is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1)),
  default_replacement_cost_cents INTEGER NULL CHECK (default_replacement_cost_cents >= 0),
  weight_grams INTEGER NULL CHECK (weight_grams >= 0),
  image_attachment_id TEXT NULL REFERENCES attachments(id) ON DELETE SET NULL,
  wss_builtin_speaker_id TEXT NULL,
  specs_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"custom":{}}',
  ports_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"items":[]}',
  requirements_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"items":[]}',
  provides_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"items":[]}',
  provides_internally_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"items":[]}',
  enrichment_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (enrichment_status IN ('unreviewed', 'verified')),
  archived_at TEXT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_models_category ON item_models(category_id);
CREATE INDEX IF NOT EXISTS idx_models_manufacturer ON item_models(manufacturer_id);
CREATE INDEX IF NOT EXISTS idx_models_tracking ON item_models(tracking_mode);
CREATE INDEX IF NOT EXISTS idx_models_enrichment ON item_models(enrichment_status);
CREATE INDEX IF NOT EXISTS idx_models_archived ON item_models(archived_at);

CREATE TABLE IF NOT EXISTS asset_units (
  id TEXT PRIMARY KEY,
  model_id TEXT NOT NULL REFERENCES item_models(id) ON DELETE RESTRICT,
  asset_tag TEXT UNIQUE NOT NULL,
  name TEXT NULL,
  serial TEXT NULL,
  order_number TEXT NULL,
  parent_unit_id TEXT NULL REFERENCES asset_units(id) ON DELETE RESTRICT,
  mount_kind TEXT NULL CHECK (mount_kind IN ('mounted', 'stored', 'attached')),
  home_location_id TEXT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  purchase_cost_cents INTEGER NULL CHECK (purchase_cost_cents >= 0),
  purchase_date TEXT NULL,
  supplier_id TEXT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  warranty_months INTEGER NULL CHECK (warranty_months >= 0),
  weight_grams_override INTEGER NULL CHECK (weight_grams_override >= 0),
  spec_overrides_json TEXT NOT NULL DEFAULT '{"schemaVersion":1,"custom":{}}',
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'needs_repair', 'missing', 'retired')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((parent_unit_id IS NULL) = (mount_kind IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_units_model ON asset_units(model_id);
CREATE INDEX IF NOT EXISTS idx_units_parent ON asset_units(parent_unit_id);
CREATE INDEX IF NOT EXISTS idx_units_location ON asset_units(home_location_id);
CREATE INDEX IF NOT EXISTS idx_units_status ON asset_units(status);

CREATE TABLE IF NOT EXISTS bulk_stock (
  id TEXT PRIMARY KEY,
  model_id TEXT NOT NULL REFERENCES item_models(id) ON DELETE RESTRICT,
  location_id TEXT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  container_unit_id TEXT NULL REFERENCES asset_units(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity >= 0),
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  CHECK (NOT (location_id IS NOT NULL AND container_unit_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_bulk_model_loc ON bulk_stock(model_id, location_id) WHERE location_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_bulk_model_container ON bulk_stock(model_id, container_unit_id) WHERE container_unit_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_bulk_model_unassigned ON bulk_stock(model_id) WHERE location_id IS NULL AND container_unit_id IS NULL;

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  event_kind TEXT NOT NULL DEFAULT 'gig' CHECK (event_kind IN ('gig', 'loan', 'repair')),
  venue TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  client TEXT NOT NULL DEFAULT '',
  contact_name TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL DEFAULT '',
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  load_out_at TEXT NULL,
  return_at TEXT NULL,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'packing', 'packed', 'on_site', 'returned', 'cancelled')),
  packing_snapshot_at TEXT NULL,
  notes TEXT NOT NULL DEFAULT '',
  crew_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (end_at >= start_at),
  CHECK (load_out_at IS NULL OR load_out_at <= start_at),
  CHECK (return_at IS NULL OR return_at >= end_at)
);
CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);

CREATE TABLE IF NOT EXISTS unit_issues (
  id TEXT PRIMARY KEY,
  unit_id TEXT NOT NULL REFERENCES asset_units(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'blocking')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  reported_event_id TEXT NULL REFERENCES events(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  resolved_at TEXT NULL,
  resolution_notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_issues_unit_status ON unit_issues(unit_id, status);

CREATE TABLE IF NOT EXISTS kits (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kit_items (
  id TEXT PRIMARY KEY,
  kit_id TEXT NOT NULL REFERENCES kits(id) ON DELETE CASCADE,
  model_id TEXT NOT NULL REFERENCES item_models(id) ON DELETE RESTRICT,
  pinned_unit_id TEXT NULL REFERENCES asset_units(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  notes TEXT NOT NULL DEFAULT '',
  CHECK (pinned_unit_id IS NULL OR quantity = 1)
);
CREATE INDEX IF NOT EXISTS idx_kit_items_kit ON kit_items(kit_id);

CREATE TABLE IF NOT EXISTS event_items (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  model_id TEXT NOT NULL REFERENCES item_models(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  packed_quantity INTEGER NOT NULL DEFAULT 0 CHECK (packed_quantity >= 0),
  returned_quantity INTEGER NOT NULL DEFAULT 0 CHECK (returned_quantity >= 0),
  pack_container_unit_id TEXT NULL REFERENCES asset_units(id) ON DELETE SET NULL,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'requirement', 'wss_import', 'kit', 'container_child')),
  parent_event_item_id TEXT NULL REFERENCES event_items(id) ON DELETE CASCADE,
  source_bulk_stock_id TEXT NULL REFERENCES bulk_stock(id) ON DELETE RESTRICT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_event_items_event ON event_items(event_id);

CREATE TABLE IF NOT EXISTS event_unit_assignments (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  event_item_id TEXT NOT NULL REFERENCES event_items(id) ON DELETE CASCADE,
  unit_id TEXT NOT NULL REFERENCES asset_units(id) ON DELETE RESTRICT,
  binding_mode TEXT NOT NULL DEFAULT 'assigned' CHECK (binding_mode IN ('pinned', 'assigned', 'container_child')),
  pack_container_unit_id TEXT NULL REFERENCES asset_units(id) ON DELETE SET NULL,
  override_blocking_issue INTEGER NOT NULL DEFAULT 0 CHECK (override_blocking_issue IN (0, 1)),
  packed_at TEXT NULL,
  returned_at TEXT NULL,
  UNIQUE (event_id, unit_id)
);
CREATE INDEX IF NOT EXISTS idx_eua_unit_event ON event_unit_assignments(unit_id, event_id);

CREATE TABLE IF NOT EXISTS event_container_overrides (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  target_unit_id TEXT NULL REFERENCES asset_units(id) ON DELETE RESTRICT,
  target_bulk_stock_id TEXT NULL REFERENCES bulk_stock(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('exclude', 'swap')),
  replacement_unit_id TEXT NULL REFERENCES asset_units(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  CHECK ((target_unit_id IS NOT NULL) != (target_bulk_stock_id IS NOT NULL)),
  CHECK (action != 'swap' OR (target_unit_id IS NOT NULL AND replacement_unit_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_eco_event_unit ON event_container_overrides(event_id, target_unit_id) WHERE target_unit_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_eco_event_bulk ON event_container_overrides(event_id, target_bulk_stock_id) WHERE target_bulk_stock_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS event_requirement_overrides (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  requirement_kind TEXT NOT NULL,
  waived_quantity INTEGER NOT NULL CHECK (waived_quantity >= 0),
  reason TEXT NOT NULL DEFAULT '',
  UNIQUE (event_id, requirement_kind)
);

CREATE TABLE IF NOT EXISTS enrichment_proposals (
  id TEXT PRIMARY KEY,
  model_id TEXT NOT NULL REFERENCES item_models(id) ON DELETE CASCADE,
  base_updated_at TEXT NOT NULL,
  proposed_specs_json TEXT NULL,
  proposed_ports_json TEXT NULL,
  proposed_requirements_json TEXT NULL,
  proposed_provides_json TEXT NULL,
  proposed_provides_internally_json TEXT NULL,
  proposed_weight_grams INTEGER NULL,
  proposed_notes TEXT NULL,
  source_summary TEXT NOT NULL DEFAULT '',
  created_by_token_id TEXT NULL REFERENCES api_tokens(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'superseded')),
  created_at TEXT NOT NULL,
  reviewed_at TEXT NULL
);
CREATE INDEX IF NOT EXISTS idx_proposals_model_status ON enrichment_proposals(model_id, status);

CREATE TABLE IF NOT EXISTS external_refs (
  source TEXT NOT NULL,
  external_entity TEXT NOT NULL,
  external_id TEXT NOT NULL,
  internal_entity TEXT NOT NULL,
  internal_id TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  PRIMARY KEY (source, external_entity, external_id)
);

CREATE TABLE IF NOT EXISTS import_runs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  filename TEXT NOT NULL,
  summary_json TEXT NOT NULL,
  raw_dump_attachment_id TEXT NULL REFERENCES attachments(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('model', 'unit', 'event', 'kit', 'bulk_stock', 'import')),
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_user_id TEXT NULL REFERENCES users(id) ON DELETE SET NULL,
  actor_token_id TEXT NULL REFERENCES api_tokens(id) ON DELETE SET NULL,
  summary TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  sensitive_details_json TEXT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_entity ON activity_logs(entity_type, entity_id, created_at DESC);
`;

/** Ordered list of forward-only database migrations. */
export const SCHEMA_MIGRATIONS: readonly SchemaMigration[] = [
  { version: 1, name: '0001_initial', sql: INITIAL_SCHEMA_SQL },
  {
    version: 2,
    name: '0002_interconnect_registries',
    sql: MIGRATION_0002_SQL,
    run: runMigration0002Data,
  },
  {
    version: 3,
    name: '0003_connector_updates',
    sql: '',
    run: runMigration0003Data,
  },
  {
    version: 4,
    name: '0004_migrate_legacy_cable_specs',
    sql: '',
    run: runMigration0004Data,
  },
];

/** Runs all pending forward-only migrations inside transactions and returns newly applied versions. */
export function runMigrations(
  db: DatabaseAdapter,
  nowIso: string = new Date().toISOString(),
): number[] {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const existing = new Set<number>(
    db.all<{ version: number }>('SELECT version FROM schema_migrations').map((r) => r.version),
  );
  const applied: number[] = [];
  const stamp = normalizeInstant(nowIso);

  for (const mig of SCHEMA_MIGRATIONS) {
    if (existing.has(mig.version)) continue;
    db.transaction(() => {
      db.exec(mig.sql);
      if (mig.run) mig.run(db);
      db.run(
        'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)',
        mig.version,
        stamp,
      );
    });
    applied.push(mig.version);
  }

  return applied;
}
