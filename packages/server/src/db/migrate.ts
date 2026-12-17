// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Forward-only Drizzle SQLite migration runner backed by checked-in SQL migrations
 * in `packages/server/drizzle/`, plus idempotent built-in taxonomy seeding and a
 * seamless legacy `schema_migrations` bridge for pre-Drizzle local databases.
 */

import path from 'node:path';
import { migrateLegacyModelSpecs } from '@stagemanifest/core';
import { eq } from 'drizzle-orm';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { DatabaseAdapter } from './adapter.js';
import { migrateNodeSqlite } from './node-sqlite-driver.js';
import { assetUnits, itemModels } from './schema.js';
import { seedBuiltins } from './seed.js';

/** Absolute path to the checked-in Drizzle SQL migrations directory. */
export const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../drizzle');

function bridgeLegacyMigrationsIfNeeded(db: DatabaseAdapter): boolean {
  const hasDrizzleTable = db.get<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'",
  );
  if (hasDrizzleTable) {
    const count =
      db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM "__drizzle_migrations"')?.cnt ?? 0;
    if (count > 0) return false;
  }

  const hasLegacyTable = db.get<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'",
  );
  if (!hasLegacyTable) return false;

  const maxVersion =
    db.get<{ maxV: number | null }>('SELECT MAX(version) AS maxV FROM schema_migrations')?.maxV ??
    0;
  if (maxVersion < 4) {
    throw new Error(
      `Unsupported legacy schema_migrations version ${maxVersion}; expected >= 4 before Drizzle migration bridge.`,
    );
  }

  const migrations = readMigrationFiles({ migrationsFolder: MIGRATIONS_DIR });
  const baseline = migrations[0];
  if (!baseline) return false;

  db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS "__drizzle_migrations" (
        id SERIAL PRIMARY KEY,
        hash text NOT NULL,
        created_at numeric
      )
    `);
    db.run(
      'INSERT INTO "__drizzle_migrations" ("hash", "created_at") VALUES (?, ?)',
      baseline.hash,
      baseline.folderMillis,
    );
  });
  return true;
}

/**
 * Idempotently upgrades legacy free-text spec strings and `acPowerWatts` on existing
 * `item_models.specs_json` and `asset_units.spec_overrides_json` rows without losing data.
 */
export function backfillTypedSpecs(db: DatabaseAdapter): {
  modelsUpdated: number;
  unitsUpdated: number;
} {
  let modelsUpdated = 0;
  let unitsUpdated = 0;
  db.orm.transaction((tx) => {
    const models = tx.select({ id: itemModels.id, specs: itemModels.specs }).from(itemModels).all();
    for (const row of models) {
      const res = migrateLegacyModelSpecs(row.specs);
      if (res.changed) {
        tx.update(itemModels).set({ specs: res.specs }).where(eq(itemModels.id, row.id)).run();
        modelsUpdated++;
      }
    }
    const units = tx
      .select({ id: assetUnits.id, specOverrides: assetUnits.specOverrides })
      .from(assetUnits)
      .all();
    for (const row of units) {
      const res = migrateLegacyModelSpecs(row.specOverrides);
      if (res.changed) {
        tx.update(assetUnits)
          .set({ specOverrides: res.specs })
          .where(eq(assetUnits.id, row.id))
          .run();
        unitsUpdated++;
      }
    }
  });
  return { modelsUpdated, unitsUpdated };
}

/**
 * Applies all pending Drizzle SQL migrations, idempotently seeds built-in
 * taxonomy records, and backfills legacy spec strings into typed numeric fields.
 */
export function runMigrations(db: DatabaseAdapter): string[] {
  bridgeLegacyMigrationsIfNeeded(db);
  // SQLite requires foreign_keys = OFF outside any transaction for 12-step table rebuild migrations.
  db.exec('PRAGMA foreign_keys = OFF;');
  let applied: string[];
  try {
    applied = migrateNodeSqlite(db.orm, { migrationsFolder: MIGRATIONS_DIR });
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
  seedBuiltins(db.orm);
  backfillTypedSpecs(db);
  return applied;
}
