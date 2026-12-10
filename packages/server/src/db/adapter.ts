// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Thin `DatabaseAdapter` wrapper over Node 26 built-in `node:sqlite` (`DatabaseSync`
 * + online `backup()`) with startup Node version check, WAL mode, foreign keys, and transactions.
 */

import { backup, DatabaseSync, type SQLInputValue } from 'node:sqlite';

/** Supported SQLite parameter value type. */
export type SqlParam = SQLInputValue;

/** Minimal synchronous SQLite adapter interface (swappable if driver ever changes, `F4`). */
export interface DatabaseAdapter {
  readonly path: string;
  exec(sql: string): void;
  get<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): T | undefined;
  all<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): T[];
  run(
    sql: string,
    ...params: SqlParam[]
  ): { readonly changes: number; readonly lastInsertRowid: number | bigint };
  transaction<T>(fn: () => T): T;
  backupTo(destPath: string): Promise<void>;
  close(): void;
}

/** Verifies the runtime is Node 26 LTS (matching `package.json` `engines`, `P8`). */
export function assertSupportedNodeVersion(versionStr: string = process.versions.node): void {
  const major = Number.parseInt(versionStr.split('.')[0] ?? '0', 10);
  if (major !== 26) {
    throw new Error(
      `StageManifest server requires Node 26 LTS (>=26.0.0 <27.0.0); detected Node ${versionStr}.`,
    );
  }
}

/**
 * Opens a SQLite database (`:memory:` or file path) with `WAL`, `foreign_keys = ON`,
 * and `busy_timeout = 5000`.
 */
export function openDatabase(dbPath: string): DatabaseAdapter {
  assertSupportedNodeVersion();
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  let txDepth = 0;

  return {
    path: dbPath,
    exec(sql: string): void {
      db.exec(sql);
    },
    get<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): T | undefined {
      return db.prepare(sql).get(...params) as T | undefined;
    },
    all<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): T[] {
      return db.prepare(sql).all(...params) as T[];
    },
    run(sql: string, ...params: SqlParam[]) {
      const res = db.prepare(sql).run(...params);
      return { changes: Number(res.changes), lastInsertRowid: res.lastInsertRowid };
    },
    transaction<T>(fn: () => T): T {
      const isOuter = txDepth === 0;
      const savepoint = `sp_${txDepth}`;
      db.exec(isOuter ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${savepoint}`);
      txDepth++;
      try {
        const result = fn();
        txDepth--;
        db.exec(isOuter ? 'COMMIT' : `RELEASE SAVEPOINT ${savepoint}`);
        return result;
      } catch (err) {
        txDepth--;
        db.exec(isOuter ? 'ROLLBACK' : `ROLLBACK TO SAVEPOINT ${savepoint}`);
        throw err;
      }
    },
    async backupTo(destPath: string): Promise<void> {
      await backup(db, destPath);
    },
    close(): void {
      db.close();
    },
  };
}
