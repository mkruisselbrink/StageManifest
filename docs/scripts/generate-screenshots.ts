// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated Retina (2x) documentation screenshot generator (`npm run docs:screenshots`).
 * Seeds a realistic AV inventory, starts the real StageManifest server + built PWA,
 * and captures crisp PNGs into `docs/images/`.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createAppServer, hashPassword, loadServerConfig } from '@stagemanifest/server';

const rootDir = path.resolve(import.meta.dirname, '../..');
const outDir = path.join(rootDir, 'docs/images');
const staticDir = path.join(rootDir, 'app/dist');
fs.mkdirSync(outDir, { recursive: true });

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-docs-shots-'));
const config = loadServerConfig({
  HOST: '127.0.0.1',
  PORT: '0',
  DATA_DIR: dataDir,
  STATIC_DIR: staticDir,
  PUBLIC_ORIGIN: 'http://127.0.0.1',
  INSTANCE_TIMEZONE: 'America/Los_Angeles',
  SCRYPT_COST_N: '16384',
});

const handle = createAppServer(config, { quiet: true });
const info = await handle.start();
(handle.config as { publicOrigin: string }).publicOrigin = info.url;

const now = new Date().toISOString();
const adminHash = await hashPassword('docs-pass-123', 16384);

handle.db.run(
  `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at)
   VALUES ('u-admin', 'admin@stagemanifest.dev', 'Alex Rivera', ?, 'admin', ?, ?)`,
  adminHash,
  now,
  now,
);

handle.db.run(
  `INSERT INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, sort_order) VALUES
   ('cat-spk', 'speakers', 'Speakers', 'speaker', 'serialized', 1),
   ('cat-mix', 'mixers', 'Mixers & Consoles', 'mixer_interface', 'serialized', 2),
   ('cat-wl', 'wireless', 'Wireless RF', 'wireless', 'serialized', 3),
   ('cat-rack', 'racks', 'Racks & Cases', NULL, 'serialized', 4),
   ('cat-cbl', 'cables', 'Cables', 'cable', 'bulk', 5)`,
);
handle.db.run(
  `INSERT INTO manufacturers (id, slug, name, created_at, updated_at) VALUES
   ('mfr-ev', 'electro-voice', 'Electro-Voice', ?, ?),
   ('mfr-ah', 'allen-heath', 'Allen & Heath', ?, ?),
   ('mfr-shure', 'shure', 'Shure', ?, ?),
   ('mfr-gator', 'gator', 'Gator Cases', ?, ?)`,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
);
handle.db.run(
  `INSERT INTO locations (id, name, created_at, updated_at) VALUES ('loc-1', 'Main Warehouse', ?, ?)`,
  now,
  now,
);

handle.db.run(
  `INSERT INTO item_models
   (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, default_replacement_cost_cents, weight_grams, specs_json, requirements_json, provides_json, created_at, updated_at)
   VALUES
   ('m-ev8', 'ev-everse-8', 'EV Everse 8 Powered Speaker', 'EVERSE8-US', 'mfr-ev', 'cat-spk', 'serialized', 0, 79900, 7600, '{"schemaVersion":1,"role":"main","maxSplDb":121,"custom":{}}', '{"schemaVersion":1,"items":[{"kind":"xlr-cable","quantity":1},{"kind":"speaker-stand","quantity":1}]}', '{"schemaVersion":1,"items":[]}', ?, ?),
   ('m-evbag', 'ev-everse-8-bag', 'EV Everse 8 Tote Bag', 'EVERSE8-TOTE', 'mfr-ev', 'cat-rack', 'serialized', 0, 8900, 900, '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?),
   ('m-sq5', 'ah-sq5', 'Allen & Heath SQ-5 Console', 'AH-SQ-5', 'mfr-ah', 'cat-mix', 'serialized', 0, 399900, 10500, '{"schemaVersion":1,"preampCount":16,"monoInputs":16,"stereoInputs":3,"outputCount":14,"custom":{}}', '{"schemaVersion":1,"items":[{"kind":"iec-c13-power","quantity":1}]}', '{"schemaVersion":1,"items":[]}', ?, ?),
   ('m-qlxd', 'shure-qlxd4', 'Shure QLXD4 Receiver (G50)', 'QLXD4-G50', 'mfr-shure', 'cat-wl', 'serialized', 0, 104900, 777, '{"schemaVersion":1,"band":"G50","wirelessType":"mic-rx","custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?),
   ('m-rack', 'gator-4u', 'Gator 4U Wireless Rack', 'GR-4S', 'mfr-gator', 'cat-rack', 'serialized', 1, 24900, 5400, '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?),
   ('m-xlr25', 'xlr-25ft', 'XLR Cable 25 ft', 'XLR-25', NULL, 'cat-cbl', 'bulk', 0, 2800, 380, '{"schemaVersion":1,"custom":{},"interconnect":{"signalTypes":["audio-analog-mic-line"],"lengthFt":25,"lengthM":7.62,"endA":{"form":"flying","connectors":[{"connectorType":"xlr-3f","count":1}]},"endB":{"form":"flying","connectors":[{"connectorType":"xlr-3m","count":1}]}}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[{"kind":"xlr-cable","capacity":1}]}', ?, ?)`,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
);

handle.db.run(
  `INSERT INTO asset_units
   (id, model_id, asset_tag, name, serial, parent_unit_id, mount_kind, home_location_id, purchase_cost_cents, status, created_at, updated_at)
   VALUES
   ('u-ev1', 'm-ev8', '00001', 'Everse 8 #1', 'EV8-24001', NULL, NULL, 'loc-1', 74900, 'available', ?, ?),
   ('u-ev2', 'm-ev8', '00002', 'Everse 8 #2', 'EV8-24002', NULL, NULL, 'loc-1', 74900, 'available', ?, ?),
   ('u-bag1', 'm-evbag', '00003', 'Everse 8 Bag #1', NULL, 'u-ev1', 'attached', NULL, 7900, 'available', ?, ?),
   ('u-rack1', 'm-rack', '00010', 'RF Rack A', 'GR-1001', NULL, NULL, 'loc-1', 22900, 'available', ?, ?),
   ('u-qlx1', 'm-qlxd', '00011', 'QLXD4 Ch 1', 'SH-99101', 'u-rack1', 'mounted', NULL, 99900, 'available', ?, ?),
   ('u-qlx2', 'm-qlxd', '00012', 'QLXD4 Ch 2', 'SH-99102', 'u-rack1', 'mounted', NULL, 99900, 'available', ?, ?),
   ('u-sq5', 'm-sq5', '00020', 'FOH SQ-5', 'SQ5-8821', NULL, NULL, 'loc-1', 379900, 'available', ?, ?)`,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
  now,
);

handle.db.run(
  `INSERT INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, notes, updated_at)
   VALUES ('bs-xlr', 'm-xlr25', 'loc-1', NULL, 16, 'Main cable trunk', ?)`,
  now,
);

handle.db.run(
  `INSERT INTO events
   (id, name, event_kind, venue, client, start_at, end_at, status, created_at, updated_at)
   VALUES
   ('ev-gala', 'Civic Center Summer Gala', 'gig', 'Civic Center Ballroom', 'City Arts Foundation', '2026-07-18T17:00:00.000Z', '2026-07-18T23:00:00.000Z', 'planned', ?, ?),
   ('ev-jazz', 'Courtyard Jazz Quartet', 'gig', 'Botanical Gardens', 'Friends of Jazz', '2026-07-25T16:00:00.000Z', '2026-07-25T21:00:00.000Z', 'planned', ?, ?)`,
  now,
  now,
  now,
  now,
);

handle.db.run(
  `INSERT INTO event_items (id, event_id, model_id, quantity, source, created_at) VALUES
   ('ei-1', 'ev-gala', 'm-ev8', 2, 'manual', ?),
   ('ei-2', 'ev-gala', 'm-sq5', 1, 'manual', ?),
   ('ei-3', 'ev-gala', 'm-xlr25', 4, 'manual', ?)`,
  now,
  now,
  now,
);

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.goto(info.url);

  await page.getByLabel('Email').fill('admin@stagemanifest.dev');
  await page.getByLabel('Password').fill('docs-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'dashboard.png') });

  await page.getByRole('button', { name: /Catalog \(Models\)/ }).click();
  await page.getByRole('heading', { name: 'Equipment Catalog' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'catalog.png') });

  await page.getByRole('button', { name: '+ Add Model' }).click();
  await page.getByRole('heading', { name: 'Add Equipment Model' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'add-model-modal.png') });
  await page.getByRole('button', { name: 'Cancel' }).click();

  await page.getByText('EV Everse 8 Powered Speaker', { exact: true }).click();
  await page.getByRole('heading', { name: 'EV Everse 8 Powered Speaker' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'model-detail.png') });

  await page.getByRole('button', { name: '+ Add Unit' }).first().click();
  await page.getByRole('heading', { name: 'Add Serialized Unit' }).waitFor();
  await page.locator('sm-modal[open] input[placeholder*="00021"]').waitFor();
  await page.locator('sm-modal[open] input[placeholder*="00021"]').waitFor();
  await page.screenshot({ path: path.join(outDir, 'add-unit-modal.png') });
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.getByRole('button', { name: /Assets \(Units\)/ }).click();
  await page.getByRole('heading', { name: 'All Assets (Serialized Units)' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'assets.png') });

  await page.getByText('00001', { exact: true }).click();
  await page.getByText('Current Location', { exact: true }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'unit-detail.png') });

  await page.getByRole('button', { name: 'Containers & Labels' }).click();
  await page.getByRole('heading', { name: 'Containers, Racks & Labels' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'containers.png') });

  await page.getByRole('button', { name: /Events/ }).click();
  await page.getByRole('heading', { name: 'Events & Pack Lists' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'events.png') });

  await page.getByText('Civic Center Summer Gala', { exact: true }).click();
  await page.getByRole('heading', { name: 'Cable & RF Readiness' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'event-detail.png') });

  await page.getByRole('button', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Start Packing' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
  const packScan = page
    .getByRole('main')
    .getByRole('searchbox', { name: 'Scan barcode or enter asset tag' });
  await packScan.fill('00001');
  await packScan.press('Enter');
  await page
    .locator('sm-event-pack-units')
    .locator('.item-row', { hasText: '00001' })
    .first()
    .getByRole('button', { name: '✓ Packed' })
    .waitFor();
  await page.screenshot({ path: path.join(outDir, 'event-pack.png') });

  await page.getByRole('button', { name: 'Valuation' }).click();
  await page.getByRole('heading', { name: 'Insurance & Valuation' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'valuation.png') });

  process.stdout.write(`Generated 12 Retina screenshots in ${outDir}\n`);
} finally {
  await browser.close();
  await handle.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
