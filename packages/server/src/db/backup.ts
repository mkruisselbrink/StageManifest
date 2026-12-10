// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Hot SQLite backup (via `node:sqlite` `backup()`), `uploads/` copy/manifest,
 * and `--verify` restore check (`PRAGMA integrity_check` + row counts).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type DatabaseAdapter } from './adapter.js';

/** Result summary returned by `createBackup`. */
export interface BackupResult {
  readonly backupDir: string;
  readonly dbBackupPath: string;
  readonly uploadsCopiedFiles: number;
  readonly verified: boolean;
  readonly integrityCheck: string | null;
  readonly rowCounts: Readonly<Record<string, number>> | null;
}

function copyDirRecursive(src: string, dest: string): number {
  if (!fs.existsSync(src)) return 0;
  fs.mkdirSync(dest, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      count += copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      count++;
    }
  }
  return count;
}

/**
 * Performs a hot online SQLite backup + `uploads/` snapshot into a timestamped
 * directory under `outDir`. When `verify` is true, opens the backed-up DB in a
 * temporary copy and asserts `PRAGMA integrity_check = 'ok'` plus key row counts.
 */
export async function createBackup(
  db: DatabaseAdapter,
  uploadsDir: string,
  outDir: string,
  options: { readonly verify?: boolean; readonly now?: Date } = {},
): Promise<BackupResult> {
  const stamp = (options.now ?? new Date()).toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(outDir, `stagemanifest-backup-${stamp}`);
  fs.mkdirSync(backupDir, { recursive: true });

  const dbBackupPath = path.join(backupDir, 'stagemanifest.db');
  await db.backupTo(dbBackupPath);

  const uploadsDest = path.join(backupDir, 'uploads');
  const uploadsCopiedFiles = copyDirRecursive(uploadsDir, uploadsDest);

  let verified = false;
  let integrityCheck: string | null = null;
  let rowCounts: Record<string, number> | null = null;

  if (options.verify) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-backup-verify-'));
    try {
      const tmpDbPath = path.join(tmpDir, 'verify.db');
      fs.copyFileSync(dbBackupPath, tmpDbPath);
      const probe = openDatabase(tmpDbPath);
      try {
        const res = probe.get<{ integrity_check: string }>('PRAGMA integrity_check;');
        integrityCheck = res?.integrity_check ?? 'failed';
        if (integrityCheck !== 'ok') {
          throw new Error(`Backup SQLite integrity_check failed: ${integrityCheck}`);
        }
        rowCounts = {};
        for (const tbl of ['item_models', 'asset_units', 'bulk_stock', 'events', 'attachments']) {
          const r = probe.get<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM ${tbl}`);
          rowCounts[tbl] = r?.cnt ?? 0;
        }
        verified = true;
      } finally {
        probe.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  return {
    backupDir,
    dbBackupPath,
    uploadsCopiedFiles,
    verified,
    integrityCheck,
    rowCounts,
  };
}
