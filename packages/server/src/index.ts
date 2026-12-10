// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Public entrypoint for `@stagemanifest/server`. */

export {
  assertSupportedNodeVersion,
  openDatabase,
  type DatabaseAdapter,
  type SqlParam,
} from './db/adapter.js';
export { runMigrations, SCHEMA_MIGRATIONS, type SchemaMigration } from './db/migrate.js';
export { applySnipeItImportPlan, type ApplySnipeItImportResult } from './db/import-snipeit.js';
export { createBackup, type BackupResult } from './db/backup.js';
