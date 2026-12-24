// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { parseSnipeItBackupZip } from '@stagemanifest/snipeit-import';
import { buildSyntheticSnipeItZip } from '@stagemanifest/snipeit-import/fixtures';
import { openDatabase } from './adapter.js';
import { createBackup } from './backup.js';
import { applySnipeItImportPlan } from './import-snipeit.js';
import { MIGRATIONS_DIR, runMigrations } from './migrate.js';
import {
  assetUnits,
  bulkStock,
  categories,
  connectorTypes,
  eventEmbeddedDocuments,
  itemModels,
  signalTypes,
  standTypes,
  users,
} from './schema.js';
import { seedBuiltins } from './seed.js';

describe('SQLite schema, Drizzle ORM driver, migrations, Snipe-IT persistence & hot backup', () => {
  it('applies Drizzle baseline migration idempotently, seeds builtins, and enforces SQLite CHECK/UNIQUE constraints', () => {
    const db = openDatabase(':memory:');
    try {
      const applied = runMigrations(db);
      expect(applied).toHaveLength(22);
      expect(runMigrations(db)).toEqual([]); // idempotent

      // Retired legacy patch/stage-plot tables are dropped
      const retiredTables = db.all<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('event_acts', 'event_patch_devices', 'event_input_patches', 'event_output_patches', 'event_stage_plots')`,
      );
      expect(retiredTables).toEqual([]);

      // Built-in signal_types, connector_types & stand_types are seeded idempotently
      const sigRows = db.orm.select().from(signalTypes).all();
      const connRows = db.orm.select().from(connectorTypes).all();
      const standRows = db.orm.select().from(standTypes).all();
      expect(sigRows.length).toBeGreaterThanOrEqual(20);
      expect(connRows.length).toBeGreaterThanOrEqual(45);
      expect(standRows.length).toBeGreaterThanOrEqual(10);
      expect(sigRows.every((r) => r.isBuiltin)).toBe(true);
      expect(standRows.every((r) => r.isBuiltin)).toBe(true);

      // Re-running seedBuiltins preserves custom edits and duplicates nothing
      seedBuiltins(db.orm);
      expect(db.orm.select().from(signalTypes).all()).toHaveLength(sigRows.length);

      // Fail-safe default role is 'crew' via typed Drizzle insert + select
      db.orm
        .insert(users)
        .values({
          id: 'u1',
          email: 'a@b.com',
          name: 'Crew',
          passwordHash: 'hash',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        })
        .run();
      const user = db.orm.select().from(users).where(eq(users.id, 'u1')).get();
      expect(user?.role).toBe('crew');

      // Seed category + model with default boolean/JSON columns
      db.orm
        .insert(categories)
        .values({
          id: 'c1',
          slug: 'mics',
          name: 'Mics',
          defaultTrackingMode: 'serialized',
          sortOrder: 1,
        })
        .run();
      db.orm
        .insert(itemModels)
        .values({
          id: 'm1',
          slug: 'sm58',
          name: 'SM58',
          categoryId: 'c1',
          trackingMode: 'serialized',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        })
        .run();
      const model = db.orm.select().from(itemModels).where(eq(itemModels.id, 'm1')).get();
      expect(model?.isContainer).toBe(false);
      expect(model?.specs).toEqual({ schemaVersion: 1, custom: {} });
      expect(model?.ports).toEqual({ schemaVersion: 1, items: [] });

      // mount_kind CHECK: parent_unit_id NULL with mount_kind NOT NULL must fail
      expect(() =>
        db.orm
          .insert(assetUnits)
          .values({
            id: 'a1',
            modelId: 'm1',
            assetTag: '00001',
            parentUnitId: null,
            mountKind: 'mounted',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          })
          .run(),
      ).toThrow();

      // Event window CHECK: load_out_at > start_at must fail
      expect(() =>
        db.run(
          `INSERT INTO events (id, name, start_at, end_at, load_out_at, created_at, updated_at)
           VALUES ('e1', 'Bad', '2026-06-10T10:00:00.000Z', '2026-06-10T18:00:00.000Z', '2026-06-10T12:00:00.000Z', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
        ),
      ).toThrow();

      // Bulk stock partial unique unassigned pool
      db.orm
        .insert(bulkStock)
        .values({
          id: 'b1',
          modelId: 'm1',
          locationId: null,
          containerUnitId: null,
          quantity: 4,
          updatedAt: '2026-01-01T00:00:00.000Z',
        })
        .run();
      expect(() =>
        db.orm
          .insert(bulkStock)
          .values({
            id: 'b2',
            modelId: 'm1',
            locationId: null,
            containerUnitId: null,
            quantity: 2,
            updatedAt: '2026-01-01T00:00:00.000Z',
          })
          .run(),
      ).toThrow();

      // event_embedded_documents enforces app_kind and revision CHECK constraints
      db.run(
        `INSERT INTO events (id, name, start_at, end_at, created_at, updated_at)
         VALUES ('ev-emb', 'Embed Gig', '2026-07-01T10:00:00.000Z', '2026-07-01T18:00:00.000Z', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
      );
      expect(() =>
        db.run(
          `INSERT INTO event_embedded_documents (id, event_id, app_kind, document_json, document_sha256, summary_json, updated_at)
           VALUES ('ed-bad', 'ev-emb', 'invalid_app', '{}', 'abc', '{}', '2026-01-01T00:00:00.000Z')`,
        ),
      ).toThrow();
      db.orm
        .insert(eventEmbeddedDocuments)
        .values({
          id: 'ed-1',
          eventId: 'ev-emb',
          appKind: 'stageplot',
          label: 'Main Stage',
          sortOrder: 0,
          revision: 1,
          documentJson: '{}',
          documentSha256: 'abc',
          summary: {
            schemaVersion: 1,
            appKind: 'stageplot',
            generatorVersion: 1,
            title: 'Main Stage',
            linkedModelDemands: [],
            cableRunDemands: [],
            capabilityDemands: [],
            preflight: { errorCount: 0, warningCount: 0, highlights: [] },
            unlinkedAdvisories: [],
          },
          summarySha256: 'def',
          derivedExports: null,
          updatedAt: '2026-01-01T00:00:00.000Z',
          updatedByUserId: 'u1',
        })
        .run();
      const insertedDoc = db.orm
        .select()
        .from(eventEmbeddedDocuments)
        .where(eq(eventEmbeddedDocuments.id, 'ed-1'))
        .get();
      expect(insertedDoc?.label).toBe('Main Stage');
      expect(insertedDoc?.revision).toBe(1);

      // Nested Drizzle + adapter transactions use SAVEPOINTs and roll back cleanly
      expect(() =>
        db.orm.transaction((tx) => {
          tx.insert(categories)
            .values({
              id: 'c-rollback',
              slug: 'rollback',
              name: 'Rollback',
              defaultTrackingMode: 'serialized',
              sortOrder: 99,
            })
            .run();
          db.transaction(() => {
            throw new Error('force inner rollback');
          });
        }),
      ).toThrow(/force inner rollback/);
      expect(
        db.orm.select().from(categories).where(eq(categories.id, 'c-rollback')).get(),
      ).toBeUndefined();
    } finally {
      db.close();
    }
  });

  it('bridges an existing pre-Drizzle schema_migrations v4 database without data loss', () => {
    const db = openDatabase(':memory:');
    try {
      // Simulate an existing local DB created before Drizzle migration tracking
      const baselineSql = fs.readFileSync(path.join(MIGRATIONS_DIR, '0000_initial.sql'), 'utf8');
      for (const stmt of baselineSql.split('--> statement-breakpoint')) {
        const trimmed = stmt.trim();
        if (trimmed) db.exec(trimmed);
      }
      db.exec(`
        CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
        INSERT INTO schema_migrations VALUES (1, '2026-01-01T00:00:00.000Z');
        INSERT INTO schema_migrations VALUES (4, '2026-01-02T00:00:00.000Z');
      `);
      db.run(
        `INSERT INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, sort_order)
         VALUES ('legacy-cat', 'legacy', 'Legacy Cat', NULL, 'serialized', 1)`,
      );
      db.run(
        `INSERT INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, sort_order)
         VALUES ('legacy-mic', 'legacy-mics', 'Legacy Microphones', 'microphone', 'serialized', 2)`,
      );

      // Insert a pre-0012 style model with polar/FR chart PNGs as photo (with polar hijacking image_attachment_id)
      // and a .gll file as other, then verify migration 0012 backfills them cleanly.
      db.run(
        `INSERT INTO item_models (id, slug, name, category_id, tracking_mode, created_at, updated_at)
         VALUES ('legacy-mic-m1', 'sm58', 'Shure SM58', 'legacy-mic', 'serialized', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
      );
      db.run(
        `INSERT INTO attachments (id, entity_type, entity_id, kind, filename, mime_type, byte_size, sha256, storage_path, created_at)
         VALUES
         ('att-polar', 'model', 'legacy-mic-m1', 'photo', 'sm58-polar-pattern.png', 'image/png', 10, 's1', 'blobs/s1', '2026-01-01T00:00:00.000Z'),
         ('att-fr', 'model', 'legacy-mic-m1', 'photo', 'sm58-frequency-response.png', 'image/png', 10, 's2', 'blobs/s2', '2026-01-01T00:00:01.000Z'),
         ('att-real-photo', 'model', 'legacy-mic-m1', 'photo', 'sm58-product.jpg', 'image/jpeg', 10, 's3', 'blobs/s3', '2026-01-01T00:00:02.000Z'),
         ('att-gll', 'model', 'legacy-mic-m1', 'other', 'speaker.gll', 'application/octet-stream', 10, 's4', 'blobs/s4', '2026-01-01T00:00:03.000Z')`,
      );
      db.run(`UPDATE item_models SET image_attachment_id = 'att-polar' WHERE id = 'legacy-mic-m1'`);

      // Also seed an approved enrichment proposal on legacy-mic-m1 while leaving enrichment_status = 'unreviewed'
      // to verify migration 0013 backfills it to 'verified'.
      db.run(
        `INSERT INTO enrichment_proposals (id, model_id, base_updated_at, source_summary, status, created_at, reviewed_at)
         VALUES ('prop-legacy-approved', 'legacy-mic-m1', '2026-01-01T00:00:00.000Z', 'Batch weight pass', 'approved', '2026-01-01T00:00:00.000Z', '2026-01-01T00:01:00.000Z')`,
      );

      // runMigrations detects schema_migrations v4, stamps __drizzle_migrations baseline,
      // applies subsequent forward migrations (0001..0021), preserves rows, and backfills mic default ports
      expect(runMigrations(db)).toHaveLength(21);
      const backfilledKinds = db.all<{ id: string; kind: string }>(
        `SELECT id, kind FROM attachments WHERE entity_id = 'legacy-mic-m1' ORDER BY id ASC`,
      );
      expect(backfilledKinds).toEqual([
        { id: 'att-fr', kind: 'frequency_response_chart' },
        { id: 'att-gll', kind: 'gll_data' },
        { id: 'att-polar', kind: 'polar_pattern_chart' },
        { id: 'att-real-photo', kind: 'photo' },
      ]);
      const fixedModel = db.get<{ image_attachment_id: string | null; enrichment_status: string }>(
        `SELECT image_attachment_id, enrichment_status FROM item_models WHERE id = 'legacy-mic-m1'`,
      );
      expect(fixedModel?.image_attachment_id).toBe('att-real-photo');
      expect(fixedModel?.enrichment_status).toBe('verified');
      const legacyCat = db.orm
        .select()
        .from(categories)
        .where(eq(categories.id, 'legacy-cat'))
        .get();
      expect(legacyCat?.name).toBe('Legacy Cat');
      expect(legacyCat?.defaultPorts).toEqual({ schemaVersion: 1, items: [] });

      const legacyMic = db.orm
        .select()
        .from(categories)
        .where(eq(categories.id, 'legacy-mic'))
        .get();
      expect(legacyMic?.defaultPorts.items).toEqual([
        {
          direction: 'out',
          connector: 'xlr-3m',
          signal: 'audio-analog-mic-line',
          count: 1,
          label: 'Mic Out',
        },
      ]);

      expect(db.orm.select().from(signalTypes).all().length).toBeGreaterThanOrEqual(20);
      expect(
        db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM "__drizzle_migrations"')?.cnt,
      ).toBe(22);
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
