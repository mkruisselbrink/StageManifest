// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated Critical User Journey (CUJ-1 through CUJ-12) walkthrough & Retina
 * screenshot generator (`npm run docs:cujs`). Outputs PNGs into `docs/cujs/images/`.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createId } from '@stagemanifest/core';
import { createAppServer, hashPassword, loadServerConfig } from '@stagemanifest/server';

const OUT_DIR = path.resolve(process.cwd(), 'docs/cujs/images');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main(): Promise<void> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-cuj-docs-'));
  const config = loadServerConfig({
    HOST: '127.0.0.1',
    PORT: '0',
    DATA_DIR: tmpDir,
    STATIC_DIR: path.resolve(process.cwd(), 'app/dist'),
  });
  const handle = createAppServer(config, { quiet: true });
  const started = await handle.start();
  const now = new Date().toISOString();
  const db = handle.db;

  const adminPass = await hashPassword('admin-pass-123');
  const crewPass = await hashPassword('crew-pass-123');
  db.run(
    `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, 'admin', ?, ?)`,
    createId(),
    'admin@stagemanifest.local',
    'Alex Rivera',
    adminPass,
    now,
    now,
  );
  db.run(
    `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, 'crew', ?, ?)`,
    createId(),
    'crew@stagemanifest.local',
    'Jordan Crew',
    crewPass,
    now,
    now,
  );

  db.run(`INSERT INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, sort_order) VALUES
    ('cat-spk', 'speakers', 'Speakers', 'speaker', 'serialized', 1),
    ('cat-mix', 'mixers', 'Mixers & Interfaces', 'mixer_interface', 'serialized', 2),
    ('cat-mic', 'mics', 'Microphones', 'microphone', 'serialized', 3),
    ('cat-rf', 'wireless', 'Wireless Systems', 'wireless', 'serialized', 4),
    ('cat-cab', 'cables', 'Cables', 'cable', 'bulk', 5),
    ('cat-rack', 'racks', 'Racks & Cases', NULL, 'serialized', 6)`);

  db.run(`INSERT INTO manufacturers (id, slug, name, url, notes, created_at, updated_at) VALUES
    ('mfr-ev', 'ev', 'Electro-Voice', 'https://electrovoice.com', '', '${now}', '${now}'),
    ('mfr-ah', 'ah', 'Allen & Heath', 'https://allen-heath.com', '', '${now}', '${now}'),
    ('mfr-shure', 'shure', 'Shure', 'https://shure.com', '', '${now}', '${now}'),
    ('mfr-senn', 'sennheiser', 'Sennheiser', 'https://sennheiser.com', '', '${now}', '${now}'),
    ('mfr-gator', 'gator', 'Gator Cases', 'https://gatorcases.com', '', '${now}', '${now}')`);

  db.run(`INSERT INTO suppliers (id, name, url, contact_info, notes, created_at, updated_at) VALUES
    ('sup-sw', 'Sweetwater', 'https://sweetwater.com', 'sales@sweetwater.com', '', '${now}', '${now}')`);

  db.run(`INSERT INTO locations (id, name, parent_location_id, notes, created_at, updated_at) VALUES
    ('loc-shop', 'Main Warehouse', NULL, 'Primary gear room', '${now}', '${now}'),
    ('loc-shelf', 'Cable Bin A', 'loc-shop', 'XLR & snakes', '${now}', '${now}')`);

  const spkSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    role: 'main',
    powered: true,
    coverage: '100° × 100°',
    maxSplDb: 121,
  });
  const spkReqs = JSON.stringify({
    schemaVersion: 1,
    items: [
      { kind: 'xlr-cable', quantity: 1 },
      { kind: 'speaker-stand', quantity: 1 },
    ],
  });
  const mixSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    preampCount: 16,
    monoInputs: 16,
    stereoInputs: 3,
    outputCount: 14,
    usbCaptures: 32,
    usbPlaybacks: 32,
    recorderTracks: 16,
  });
  const mixPorts = JSON.stringify({
    schemaVersion: 1,
    items: [
      { direction: 'in', connector: 'xlr-3f', signal: 'audio-analog-mic-line', count: 16 },
      { direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 12 },
      {
        direction: 'bidirectional',
        connector: 'ethercon-f',
        signal: 'audio-digital-slink',
        count: 1,
      },
    ],
  });
  const micSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    micType: 'Dynamic',
    pickupPatterns: ['Cardioid'],
    formFactor: 'Handheld',
    phantomPowerRequired: false,
  });
  const rfSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    wirelessType: 'mic-rx',
    systemFamily: 'Sennheiser EW-D',
    formFactor: 'Half-rack',
  });
  const xlr25Specs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    lengthFt: 25,
    interconnect: {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 25,
      lengthM: 7.62,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
    },
  });
  const snakeSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    lengthFt: 30,
    interconnect: {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 30,
      lengthM: 9.14,
      endA: {
        form: 'chassis',
        connectors: [
          { connectorType: 'xlr-3f', count: 6 },
          { connectorType: 'xlr-3m', count: 2 },
        ],
      },
      endB: {
        form: 'flying',
        connectors: [
          { connectorType: 'xlr-3m', count: 6 },
          { connectorType: 'xlr-3f', count: 2 },
        ],
      },
    },
  });
  const xlrProv = JSON.stringify({ schemaVersion: 1, items: [{ kind: 'xlr-cable', capacity: 1 }] });

  db.run(`INSERT INTO item_models
    (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, default_replacement_cost_cents, weight_grams, specs_json, ports_json, requirements_json, provides_json, created_at, updated_at)
    VALUES
    ('mod-ev8', 'ev-everse-8', 'EV Everse 8 Powered Speaker', 'EVERSE8-US', 'mfr-ev', 'cat-spk', 'serialized', 0, 79900, 7600, '${spkSpecs}', '{"schemaVersion":1,"items":[]}', '${spkReqs}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-ev8-bag', 'ev-everse-8-bag', 'EV Everse 8 Tote Bag', 'EVERSE8-TOTE', 'mfr-ev', 'cat-rack', 'serialized', 0, 8900, 900, '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-sq5', 'ah-sq5', 'Allen & Heath SQ-5 Console', 'AH-SQ-5', 'mfr-ah', 'cat-mix', 'serialized', 0, 399900, 10500, '${mixSpecs}', '${mixPorts}', '{"schemaVersion":1,"items":[{"kind":"iec-c13-power","quantity":1}]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-sm58', 'shure-sm58', 'Shure SM58 Vocal Mic', 'SM58-LC', 'mfr-shure', 'cat-mic', 'serialized', 0, 9900, 298, '${micSpecs}', '{"schemaVersion":1,"items":[{"direction":"out","connector":"xlr-3m","signal":"audio-analog-mic-line","count":1}]}', '{"schemaVersion":1,"items":[{"kind":"xlr-cable","quantity":1},{"kind":"mic-stand","quantity":1}]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-ewd', 'senn-ewd-em', 'Sennheiser EW-D EM Receiver', 'EW-D EM', 'mfr-senn', 'cat-rf', 'serialized', 0, 59900, 1000, '${rfSpecs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-rack', 'gator-4u', 'Gator 4U Wireless Rack', 'GR-4S', 'mfr-gator', 'cat-rack', 'serialized', 1, 24900, 5400, '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-xlr25', 'xlr-25ft', 'XLR Cable 25 ft', 'XLR-25', NULL, 'cat-cab', 'bulk', 0, 2800, 380, '${xlr25Specs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${xlrProv}', '${now}', '${now}'),
    ('mod-snake', 'little-bro-6x2', 'Little Bro 6x2 30ft Snake', 'LB-6X2-30', NULL, 'cat-cab', 'serialized', 0, 18900, 3200, '${snakeSpecs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}')`);

  db.run(`INSERT INTO asset_units
    (id, model_id, asset_tag, name, serial, parent_unit_id, mount_kind, home_location_id, purchase_cost_cents, supplier_id, spec_overrides_json, status, created_at, updated_at)
    VALUES
    ('u-ev1', 'mod-ev8', '00001', 'Everse 8 #1', 'EV8-24001', NULL, NULL, 'loc-shop', 74900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-ev2', 'mod-ev8', '00002', 'Everse 8 #2', 'EV8-24002', NULL, NULL, 'loc-shop', 74900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-bag1', 'mod-ev8-bag', '00003', 'Everse 8 Bag #1', NULL, 'u-ev1', 'attached', 'loc-shop', 7900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-sq5', 'mod-sq5', '00005', 'FOH SQ-5', 'SQ5-8821', NULL, NULL, 'loc-shop', 379900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-rack', 'mod-rack', '00010', 'RF Rack A', 'GR4-101', NULL, NULL, 'loc-shop', 22900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-rf1', 'mod-ewd', '00011', 'EW-D Ch 1', 'EWD-101', 'u-rack', 'mounted', 'loc-shop', 57900, 'sup-sw', '{"schemaVersion":1,"custom":{},"band":"Q1-6","radioFrequencyRange":"470.2–526 MHz"}', 'available', '${now}', '${now}'),
    ('u-rf2', 'mod-ewd', '00012', 'EW-D Ch 2', 'EWD-102', 'u-rack', 'mounted', 'loc-shop', 57900, 'sup-sw', '{"schemaVersion":1,"custom":{},"band":"R1-6","radioFrequencyRange":"520–576 MHz"}', 'needs_repair', '${now}', '${now}'),
    ('u-sm58', 'mod-sm58', '00020', 'SM58 #1', 'SM-001', NULL, NULL, 'loc-shop', 9900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-snake', 'mod-snake', '00030', 'Stage Snake A', 'LB-01', NULL, NULL, 'loc-shelf', 18900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}')`);

  db.run(`INSERT INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, notes, updated_at) VALUES
    ('bs-xlr-shop', 'mod-xlr25', 'loc-shelf', NULL, 12, 'Coiled in bin A', '${now}'),
    ('bs-xlr-rack', 'mod-xlr25', NULL, 'u-rack', 4, 'Spare patch cables in rack drawer', '${now}')`);

  db.run(`INSERT INTO kits (id, slug, name, description, created_at, updated_at) VALUES
    ('kit-acoustic', 'small-acoustic-pa', 'Small Acoustic PA', 'Pair of Everse 8s + SQ-5 + XLRs', '${now}', '${now}')`);
  db.run(`INSERT INTO kit_items (id, kit_id, model_id, pinned_unit_id, quantity, notes) VALUES
    ('ki-1', 'kit-acoustic', 'mod-ev8', NULL, 2, 'Mains'),
    ('ki-2', 'kit-acoustic', 'mod-sq5', 'u-sq5', 1, 'FOH'),
    ('ki-3', 'kit-acoustic', 'mod-xlr25', NULL, 4, 'Main + mic runs')`);

  db.run(`INSERT INTO unit_issues (id, unit_id, title, description, severity, status, created_at) VALUES
    ('iss-1', 'u-rf2', 'Loose BNC antenna jack', 'Intermittent RF drop on Antenna B', 'blocking', 'open', '${now}')`);

  db.run(`INSERT INTO enrichment_proposals
    (id, model_id, base_updated_at, proposed_specs_json, proposed_weight_grams, source_summary, status, created_at)
    VALUES
    ('prop-1', 'mod-sm58', '${now}', '{"schemaVersion":1,"custom":{},"frequencyResponse":"50 Hz – 15 kHz","connector":"xlr-3m"}', 298, 'Shure SM58 official datasheet PDF', 'pending', '${now}')`);

  db.run(`INSERT INTO events (id, name, event_kind, venue, client, start_at, end_at, status, created_at, updated_at) VALUES
    ('evt-gala', 'Civic Center Summer Gala', 'gig', 'Civic Center Ballroom', 'City Arts Foundation', '2026-07-18T17:00:00.000Z', '2026-07-19T05:00:00.000Z', 'planned', '${now}', '${now}'),
    ('evt-jazz', 'Courtyard Jazz Quartet', 'gig', 'Botanical Gardens', 'Friends of Jazz', '2026-07-18T19:00:00.000Z', '2026-07-19T02:00:00.000Z', 'planned', '${now}', '${now}')`);

  db.run(`INSERT INTO event_items (id, event_id, model_id, quantity, source, created_at) VALUES
    ('ei-1', 'evt-gala', 'mod-ev8', 2, 'manual', '${now}'),
    ('ei-2', 'evt-gala', 'mod-sq5', 1, 'manual', '${now}'),
    ('ei-3', 'evt-gala', 'mod-xlr25', 2, 'manual', '${now}'),
    ('ei-4', 'evt-gala', 'mod-rack', 1, 'manual', '${now}'),
    ('ei-5', 'evt-jazz', 'mod-sq5', 1, 'manual', '${now}')`);

  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    const snap = async (name: string) => {
      await page.waitForTimeout(220);
      await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`) });
    };

    // CUJ-1: Login & Dashboard
    await page.goto(started.url);
    await page.getByLabel('Email').waitFor();
    await snap('cuj01-login');
    await page.getByLabel('Email').fill('admin@stagemanifest.local');
    await page.getByLabel('Password').fill('admin-pass-123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
    await snap('cuj01-dashboard');

    // CUJ-2: Catalog Mixers & Cables
    await page.getByText('Mixers & Interfaces').first().click();
    await page.getByRole('heading', { name: 'Equipment Catalog' }).waitFor();
    await snap('cuj02-catalog-mixers');

    await page.getByLabel('Filter by category').selectOption('cat-cab');
    await snap('cuj02-catalog-cables');

    // CUJ-3 & 4: Model Detail Read-Only -> Interconnect Editor -> Bulk Stock
    await page.getByText('Little Bro 6x2 30ft Snake', { exact: true }).click();
    await page.getByRole('heading', { name: 'Little Bro 6x2 30ft Snake' }).waitFor();
    await snap('cuj03-model-readonly');

    await page.getByRole('button', { name: 'AV Specs & Readiness' }).click();
    await page.getByRole('button', { name: 'Edit Specs' }).click();
    await snap('cuj04-interconnect-editor');

    await page.getByRole('button', { name: /Bulk & Consumables/ }).click();
    await page.getByRole('heading', { name: /Bulk/ }).waitFor();
    await snap('cuj04-bulk-stock');

    // CUJ-5: Assets -> Unit Detail Read-Only -> Edit
    await page.getByRole('button', { name: /Assets \(Units\)/ }).click();
    await page.getByRole('heading', { name: /All Assets/ }).waitFor();
    await snap('cuj05-assets');

    await page.getByText('00011', { exact: true }).click();
    await page.getByRole('heading', { name: '00011' }).waitFor();
    await snap('cuj05-unit-readonly');

    await page.getByRole('button', { name: 'Edit Unit' }).click();
    await snap('cuj05-unit-edit');

    // CUJ-6 & 7: Containers & Kits
    await page.getByRole('button', { name: /Containers & Labels/ }).click();
    await page.getByRole('heading', { name: /Containers/ }).waitFor();
    await snap('cuj06-containers');

    await page.getByRole('button', { name: /Kits/ }).click();
    await page.getByRole('heading', { name: /Kits/ }).waitFor();
    await snap('cuj07-kits');

    // CUJ-8 & 9: Events Plan & Pack
    await page.getByRole('button', { name: /Events/ }).click();
    await page.getByRole('heading', { name: /Events/ }).waitFor();
    await page.getByText('Civic Center Summer Gala').click();
    await page.getByRole('heading', { name: 'Civic Center Summer Gala' }).waitFor();
    await snap('cuj08-event-plan');

    await page.getByRole('button', { name: 'Pack & Return' }).click();
    await snap('cuj09-event-pack');

    // CUJ-10: RF & Issues
    await page.getByRole('button', { name: /RF Overview/ }).click();
    await page.getByRole('heading', { name: /RF/ }).waitFor();
    await snap('cuj10-rf');

    await page.getByRole('button', { name: /Issues/ }).click();
    await page.getByRole('heading', { name: /Issues/ }).waitFor();
    await snap('cuj10-issues');

    // CUJ-11: Taxonomy, Valuation, Enrichment
    await page.getByRole('button', { name: /Taxonomy/ }).click();
    await page.getByRole('heading', { name: /Taxonomy/ }).waitFor();
    await page.getByRole('button', { name: /Connector Types/ }).click();
    await snap('cuj11-taxonomy-connectors');

    await page.getByRole('button', { name: /Valuation/ }).click();
    await page.getByRole('heading', { name: /Valuation/ }).waitFor();
    await snap('cuj11-valuation');

    await page.getByRole('button', { name: /Enrichment/ }).click();
    await page.getByRole('heading', { name: /Enrichment/ }).waitFor();
    await snap('cuj11-enrichment');

    // CUJ-12: Settings + Crew Role
    await page.getByRole('button', { name: /Settings/ }).click();
    await page.getByRole('heading', { name: /Settings/ }).waitFor();
    await snap('cuj12-settings');

    // CUJ-12: Crew Role (fresh browser context)
    const crewCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const crewPage = await crewCtx.newPage();
    await crewPage.goto(started.url);
    await crewPage.getByLabel('Email').waitFor();
    await crewPage.getByLabel('Email').fill('crew@stagemanifest.local');
    await crewPage.getByLabel('Password').fill('crew-pass-123');
    await crewPage.getByRole('button', { name: 'Sign in' }).click();
    await crewPage.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
    await crewPage.waitForTimeout(220);
    await crewPage.screenshot({ path: path.join(OUT_DIR, 'cuj12-crew-dashboard.png') });
    await crewCtx.close();

    console.log(`Generated 21 CUJ Retina screenshots in ${OUT_DIR}`);
  } finally {
    await browser.close();
    await handle.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

void main();
