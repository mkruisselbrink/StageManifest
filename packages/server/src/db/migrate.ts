// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Forward-only Drizzle SQLite migration runner backed by checked-in SQL migrations
 * in `packages/server/drizzle/`, plus idempotent built-in taxonomy seeding and a
 * seamless legacy `schema_migrations` bridge for pre-Drizzle local databases.
 */

import path from 'node:path';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { DatabaseAdapter } from './adapter.js';
import { migrateNodeSqlite } from './node-sqlite-driver.js';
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
 * Applies all pending Drizzle SQL migrations and idempotently seeds built-in
 * signal and connector types. Returns hashes of newly applied SQL migrations.
 */
export function runMigrations(db: DatabaseAdapter): string[] {
  bridgeLegacyMigrationsIfNeeded(db);
  const applied = migrateNodeSqlite(db.orm, { migrationsFolder: MIGRATIONS_DIR });
  seedBuiltins(db.orm);
  return applied;
}
