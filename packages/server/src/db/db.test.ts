// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSyntheticSnipeItZip, parseSnipeItBackupZip } from '@stagemanifest/snipeit-import';
import { openDatabase } from './adapter.js';
import { createBackup } from './backup.js';
import { applySnipeItImportPlan } from './import-snipeit.js';
import { runMigrations } from './migrate.js';

describe('SQLite schema, constraints, Snipe-IT persistence & hot backup', () => {
  it('enforces mount_kind CHECK, bulk_stock XOR/uniques, event windows, and fail-safe crew default', () => {
    const db = openDatabase(':memory:');
    try {
      const applied = runMigrations(db);
      expect(applied).toEqual([1, 2, 3, 4]);
      expect(runMigrations(db)).toEqual([]); // idempotent

      // Migration 2 seeds default signal_types & connector_types
      const sigCount = db.get<{ c: number }>('SELECT COUNT(*) AS c FROM signal_types')?.c ?? 0;
      const connCount = db.get<{ c: number }>('SELECT COUNT(*) AS c FROM connector_types')?.c ?? 0;
      expect(sigCount).toBeGreaterThanOrEqual(20);
      expect(connCount).toBeGreaterThanOrEqual(45);

      // Fail-safe default role is 'crew'
      db.run(
        `INSERT INTO users (id, email, name, password_hash, created_at, updated_at)
         VALUES ('u1', 'a@b.com', 'Crew', 'hash', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
      );
      expect(db.get<{ role: string }>('SELECT role FROM users WHERE id = ?', 'u1')?.role).toBe(
        'crew',
      );

      // Seed category + model
      db.run(
        `INSERT INTO categories (id, slug, name, default_tracking_mode, sort_order)
         VALUES ('c1', 'mics', 'Mics', 'serialized', 1)`,
      );
      db.run(
        `INSERT INTO item_models (id, slug, name, category_id, tracking_mode, created_at, updated_at)
         VALUES ('m1', 'sm58', 'SM58', 'c1', 'serialized', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
      );

      // mount_kind CHECK: parent_unit_id NULL with mount_kind NOT NULL must fail
      expect(() =>
        db.run(
          `INSERT INTO asset_units (id, model_id, asset_tag, parent_unit_id, mount_kind, created_at, updated_at)
           VALUES ('a1', 'm1', '00001', NULL, 'mounted', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
        ),
      ).toThrow();

      // Event window CHECK: load_out_at > start_at must fail
      expect(() =>
        db.run(
          `INSERT INTO events (id, name, start_at, end_at, load_out_at, created_at, updated_at)
           VALUES ('e1', 'Bad', '2026-06-10T10:00:00.000Z', '2026-06-10T18:00:00.000Z', '2026-06-10T12:00:00.000Z', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
        ),
      ).toThrow();

      // Bulk stock partial unique unassigned pool
      db.run(
        `INSERT INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, updated_at)
         VALUES ('b1', 'm1', NULL, NULL, 4, '2026-01-01T00:00:00.000Z')`,
      );
      expect(() =>
        db.run(
          `INSERT INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, updated_at)
           VALUES ('b2', 'm1', NULL, NULL, 2, '2026-01-01T00:00:00.000Z')`,
        ),
      ).toThrow();
    } finally {
      db.close();
    }
  });

  it('persists synthetic Snipe-IT plan idempotently and verifies hot backup', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-server-db-'));
    try {
      const dbPath = path.join(tmpDir, 'sm.db');
      const uploadsDir = path.join(tmpDir, 'uploads');
      const backupOut = path.join(tmpDir, 'backups');

      const db = openDatabase(dbPath);
      try {
        runMigrations(db);
        const plan = await parseSnipeItBackupZip(buildSyntheticSnipeItZip());
        const pass1 = await applySnipeItImportPlan(db, uploadsDir, plan, 'synthetic.zip');
        expect(pass1.insertedExternalRefs).toBeGreaterThan(0);
        expect(pass1.skippedExistingRefs).toBe(0);

        // Second pass skips all existing external_refs with zero duplicates!
        const plan2 = await parseSnipeItBackupZip(buildSyntheticSnipeItZip());
        const pass2 = await applySnipeItImportPlan(db, uploadsDir, plan2, 'synthetic.zip');
        expect(pass2.insertedExternalRefs).toBe(0);
        expect(pass2.skippedExistingRefs).toBe(pass1.insertedExternalRefs);

        const attCountAfterPass2 = db.get<{ c: number }>(
          `SELECT COUNT(*) AS c FROM attachments WHERE entity_type IN ('model', 'unit')`,
        )?.c;
        expect(attCountAfterPass2).toBe(4);

        // Simulate a DB imported prior to manual extraction: deleting manual_pdf and re-running
        // import cleanly backfills it onto the existing model without duplicating other rows.
        db.run(`DELETE FROM attachments WHERE kind = 'manual_pdf'`);
        const plan3 = await parseSnipeItBackupZip(buildSyntheticSnipeItZip());
        await applySnipeItImportPlan(db, uploadsDir, plan3, 'synthetic.zip');
        const attCountAfterBackfill = db.get<{ c: number }>(
          `SELECT COUNT(*) AS c FROM attachments WHERE entity_type IN ('model', 'unit')`,
        )?.c;
        expect(attCountAfterBackfill).toBe(4);

        const backupRes = await createBackup(db, uploadsDir, backupOut, { verify: true });
        expect(backupRes.verified).toBe(true);
        expect(backupRes.integrityCheck).toBe('ok');
        expect(backupRes.rowCounts?.item_models).toBe(6);
        expect(backupRes.rowCounts?.asset_units).toBe(6);
      } finally {
        db.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
