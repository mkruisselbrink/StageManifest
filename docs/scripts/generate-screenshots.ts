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
import { syncPwaManifestScreenshots, type ManifestScreenshotGroup } from 'stagebus/doc-tools';
import { buildSampleMultiBoxGllBuffer } from './cuj-embedded-speakersim.js';
import { resolveDocsWebSpeakerSim } from './webspeakersim-helper.js';
import { resolveDocsWebStagePlot } from './webstageplot-helper.js';

const rootDir = path.resolve(import.meta.dirname, '../..');
const outDir = path.join(rootDir, 'docs/images');
const staticDir = path.join(rootDir, 'app/dist');
fs.mkdirSync(outDir, { recursive: true });

const SM_MANIFEST_GROUPS: readonly ManifestScreenshotGroup[] = [
  {
    outRelDir: 'app/public/screenshots',
    entries: [
      {
        sourceRelPath: 'docs/images/dashboard.png',
        destFileName: '01-inventory-dashboard.png',
        width: 1280,
        height: 800,
      },
      {
        sourceRelPath: 'docs/images/catalog.png',
        destFileName: '02-equipment-catalog.png',
        width: 1280,
        height: 800,
      },
      {
        sourceRelPath: 'docs/images/event-pack.png',
        destFileName: '03-event-pack-mode.png',
        width: 1280,
        height: 800,
      },
      {
        sourceRelPath: 'docs/images/event-stage-plot.png',
        destFileName: '04-event-stage-plot.png',
        width: 1280,
        height: 800,
      },
    ],
  },
];

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-docs-shots-'));
const [webStagePlot, webSpeakerSim] = await Promise.all([
  resolveDocsWebStagePlot(),
  resolveDocsWebSpeakerSim(),
]);
const config = loadServerConfig({
  HOST: '127.0.0.1',
  PORT: '0',
  DATA_DIR: dataDir,
  STATIC_DIR: staticDir,
  PUBLIC_ORIGIN: 'http://127.0.0.1',
  INSTANCE_TIMEZONE: 'America/Los_Angeles',
  SCRYPT_COST_N: '16384',
  STAGEPLOT_APP_URL: webStagePlot?.origin ?? '',
  SPEAKERSIM_APP_URL: webSpeakerSim?.origin ?? '',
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
   ('m-xlr25', 'xlr-25ft', 'XLR Cable 25 ft', 'XLR-25', NULL, 'cat-cbl', 'bulk', 0, 2800, 380, '{"schemaVersion":1,"custom":{},"interconnect":{"signalTypes":["audio-analog-mic-line"],"lengthFt":25,"lengthM":7.62,"endA":{"form":"flying","connectors":[{"connectorType":"xlr-3f","count":1}]},"endB":{"form":"flying","connectors":[{"connectorType":"xlr-3m","count":1}]}}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?)`,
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
  await page.locator('sm-modal[open] input[placeholder*="TMP-0001"]').waitFor();
  await page.screenshot({ path: path.join(outDir, 'add-unit-modal.png') });
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.getByRole('tab', { name: /Files & Acoustics/ }).click();
  await page.getByLabel('Attachment kind').selectOption('gll_data');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'ev-everse-8.gll',
    mimeType: 'application/octet-stream',
    buffer: buildSampleMultiBoxGllBuffer('EV Everse 8 Powered Speaker', 'Electro-Voice'),
  });
  await page.getByText('ev-everse-8.gll', { exact: true }).waitFor();
  const clearToasts = async () => {
    const closeBtn = page.getByRole('button', { name: 'Close notification' });
    while ((await closeBtn.count()) > 0 && (await closeBtn.first().isVisible())) {
      await closeBtn.first().click();
    }
    await page.mouse.move(0, 0);
  };
  if (webSpeakerSim) {
    const cardFrame = page.frameLocator('sm-model-acoustics-card iframe');
    await cardFrame.locator('[data-testid="speaker-card-view"]').waitFor({ timeout: 15_000 });
    await cardFrame.locator('[data-testid="speaker-card-boxtype-select"]').selectOption('1');
    await cardFrame.locator('[data-testid="btn-apply-model-specs"]').click();
    await cardFrame.locator('[data-testid="speaker-card-apply-status"]').waitFor();
    await clearToasts();
    await page.locator('sm-model-acoustics-card').scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(outDir, 'model-speaker-card.png') });
  } else {
    handle.db.run(
      `UPDATE attachments SET metadata_json = ? WHERE entity_id = 'm-ev8' AND kind = 'gll_data'`,
      JSON.stringify({
        acousticSummary: {
          summaryVersion: 1,
          speakerId: 'ev-everse-8',
          name: 'EV Everse 8 Powered Speaker',
          manufacturer: 'Electro-Voice',
          category: 'point-source',
          symmetry: 'quadrant',
          dimensionsMeters: { width: 0.28, height: 0.4, depth: 0.27 },
          nominalDispersionDeg: { horizontal: 110, vertical: 20 },
          passbandHz: { low3dB: 50, high3dB: 16000 },
          sensitivity1W1mDbSpl: 100,
          maxContinuousSpl1mDb: 136,
          onAxis: {
            frequenciesHz: [50, 100, 250, 1000, 4000, 16000],
            magDb: [-3, 0, 0, 0, 0, -2.5],
          },
          horizontalPolar: [
            {
              frequencyHz: 2000,
              anglesDeg: [-180, -90, -45, 0, 45, 90, 180],
              attenuationDb: [-24, -14, -5, 0, -5, -14, -24],
            },
          ],
          verticalPolar: [
            {
              frequencyHz: 2000,
              anglesDeg: [-180, -90, -45, 0, 45, 90, 180],
              attenuationDb: [-24, -21, -11, 0, -11, -21, -24],
            },
          ],
        },
      }),
    );
    await page.goto(`${info.url}/models/m-ev8?tab=files`);
    await page.locator('sm-model-acoustics-card sbus-speaker-acoustics-card').waitFor();
    await clearToasts();
    await page.locator('sm-model-acoustics-card').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(outDir, 'model-speaker-card.png') });
  }
  await page.route('**/api/models/m-ev8', async (route) => {
    const resp = await route.fetch();
    const body = (await resp.json()) as Record<string, unknown>;
    await route.fulfill({ response: resp, json: { ...body, speakersimAppUrl: '' } });
  });
  await page.goto(`${info.url}/models/m-ev8?tab=files`);
  await page.locator('sm-model-acoustics-card sbus-speaker-acoustics-card').waitFor();
  await clearToasts();
  await page.locator('sm-model-acoustics-card').scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(outDir, 'model-acoustics-fallback.png') });
  await page.unroute('**/api/models/m-ev8');

  await page.getByRole('button', { name: /Assets \(Units\)/ }).click();
  await page.getByRole('heading', { name: 'All Assets (Serialized Units)' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'assets.png') });

  await page.getByText('00001', { exact: true }).click();
  await page.getByText('Current Location', { exact: true }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'unit-detail.png') });

  await page.getByRole('button', { name: /^Containers/ }).click();
  await page.getByRole('heading', { name: 'Containers & Racks' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'containers.png') });

  await page.getByRole('button', { name: /Events/ }).click();
  await page.getByRole('heading', { name: 'Events & Pack Lists' }).waitFor();
  await page.screenshot({ path: path.join(outDir, 'events.png') });

  await page.getByText('Civic Center Summer Gala', { exact: true }).click();
  await page.getByRole('heading', { name: 'Event & Stage Plot Readiness' }).waitFor();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(outDir, 'event-detail.png') });

  if (!webStagePlot) {
    const fallbackSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#f8fafc"/><rect x="40" y="30" width="560" height="260" rx="8" fill="#ffffff" stroke="#0f172a" stroke-width="2"/><text x="320" y="56" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#0f172a">Main Stage (32 ft x 20 ft)</text><circle cx="140" cy="140" r="16" fill="#0284c7"/><text x="140" y="176" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">Main L (Everse 8)</text><circle cx="500" cy="140" r="16" fill="#0284c7"/><text x="500" y="176" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">Main R (Everse 8)</text><rect x="275" y="215" width="90" height="40" rx="6" fill="#0f766e"/><text x="320" y="240" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#ffffff">FOH SQ-5</text></svg>';
    handle.db.run(
      `INSERT INTO event_embedded_documents
       (id, event_id, app_kind, label, sort_order, revision, document_json, document_sha256, summary_json, summary_sha256, derived_exports_json, updated_by_user_id, updated_at)
       VALUES (?, 'ev-gala', 'stageplot', 'Main Stage', 0, 1, '{"schemaVersion":1}', 'sha-doc-gala', ?, 'sha-sum-gala', ?, 'u-admin', ?)`,
      'doc-gala-main',
      JSON.stringify({
        schemaVersion: 1,
        appKind: 'stageplot',
        generatorVersion: 1,
        title: 'Main Stage',
        linkedModelDemands: [
          { modelId: 'm-ev8', modelName: 'EV Everse 8 Powered Speaker', quantity: 2 },
          { modelId: 'm-sq5', modelName: 'Allen & Heath SQ-5 Console', quantity: 1 },
        ],
        cableRunDemands: [],
        capabilityDemands: [],
        preflight: { errorCount: 0, warningCount: 0, highlights: [] },
        unlinkedAdvisories: [],
      }),
      JSON.stringify({
        schemaVersion: 1,
        plotSvgs: [
          { actId: 'act-main', actName: 'Main Stage', colorMode: 'print_color', svg: fallbackSvg },
        ],
        patchSheet: {
          acts: [
            {
              actId: 'act-main',
              actName: 'Main Stage',
              actKind: 'act',
              inputs: [
                {
                  ch: 1,
                  source: 'Lead Vocal',
                  micType: 'Shure SM58',
                  phantom48v: false,
                  stand: 'Tall Boom',
                  nodeHop: 'FOH SQ-5 Ch 1',
                  owner: 'ours',
                },
              ],
              outputs: [
                {
                  out: 'Out 1-2',
                  busName: 'Main PA L/R',
                  format: 'Stereo',
                  destination: 'EV Everse 8 Mains',
                  nodeHop: 'SQ-5 LR',
                  owner: 'ours',
                },
              ],
              nodes: [{ id: 'n-sq5', label: 'FOH SQ-5 Console', kind: 'mixer', owner: 'ours' }],
              powerCircuits: [],
            },
          ],
        },
      }),
      now,
    );
  }

  await page.getByRole('tab', { name: 'Stage Plot & Patch' }).click();
  if (webStagePlot) {
    const createBtn = page.getByRole('button', { name: '+ Create Main Stage Plot' });
    await createBtn.waitFor({ state: 'visible', timeout: 10_000 });
    await createBtn.click();
    const frame = page.frameLocator(
      'sm-event-embedded-doc-host[data-app-kind="stageplot"] sm-embed-app-frame iframe',
    );
    await frame.locator('[data-testid="wsp-save-btn"]').waitFor({ timeout: 15_000 });
    const ensureEventGearOpen = async () => {
      const eventGearTab = frame.locator('[data-testid="wsp-lib-tab-event-gear"]');
      await eventGearTab.waitFor({ state: 'attached', timeout: 15_000 });
      const libCollapsed =
        (await frame.locator('#wsp-lib-tabpanel').getAttribute('data-collapsed')) === 'true';
      if (libCollapsed || !(await eventGearTab.isVisible())) {
        const backdrop = frame.locator('.wsp-tablet-backdrop');
        if (await backdrop.isVisible()) await backdrop.click();
        await frame.locator('[data-testid="wsp-toggle-library"]').click();
        await eventGearTab.waitFor({ state: 'visible' });
      }
      await eventGearTab.click();
    };
    await ensureEventGearOpen();
    await frame.locator('[data-packed-model-id="m-ev8"]').waitFor({ state: 'visible' });
    await frame.locator('[data-packed-model-id="m-ev8"]').click();
    await ensureEventGearOpen();
    await frame.locator('[data-packed-model-id="m-ev8"]').click();
    await ensureEventGearOpen();
    await frame.locator('[data-packed-model-id="m-sq5"]').click();
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/events/ev-gala/documents/') && res.request().method() === 'PUT',
      ),
      frame.locator('[data-testid="wsp-save-btn"]').click(),
    ]);
    await frame
      .getByText('Saved to StageManifest')
      .waitFor({ state: 'hidden', timeout: 5000 })
      .catch(() => {});
  } else {
    await page
      .locator(
        'sm-event-embedded-doc-host[data-app-kind="stageplot"] sm-embed-app-frame img.embedded-svg-img',
      )
      .first()
      .waitFor();
  }
  await page.mouse.move(0, 0);
  const toastClose = page.getByRole('button', { name: 'Close notification' });
  while ((await toastClose.count()) > 0 && (await toastClose.first().isVisible())) {
    await toastClose.first().click();
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(outDir, 'event-stage-plot.png') });

  if (!webSpeakerSim) {
    const simFallbackSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#0f172a"/><rect x="40" y="30" width="560" height="280" rx="8" fill="#1e293b" stroke="#334155"/><ellipse cx="320" cy="210" rx="200" ry="74" fill="#0284c7" fill-opacity="0.28" stroke="#38bdf8" stroke-width="2"/><text x="320" y="64" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#f8fafc">Civic Center Ballroom — Acoustic Sim</text><circle cx="150" cy="120" r="10" fill="#38bdf8"/><circle cx="490" cy="120" r="10" fill="#38bdf8"/></svg>';
    handle.db.run(
      `INSERT INTO event_embedded_documents
       (id, event_id, app_kind, label, sort_order, revision, document_json, document_sha256, summary_json, summary_sha256, derived_exports_json, updated_by_user_id, updated_at)
       VALUES (?, 'ev-gala', 'speakersim', 'PA Acoustic Sim', 0, 1, '{"schemaVersion":1}', 'sha-doc-sim', ?, 'sha-sum-sim', ?, 'u-admin', ?)`,
      'doc-gala-sim',
      JSON.stringify({
        schemaVersion: 1,
        appKind: 'speakersim',
        generatorVersion: 1,
        title: 'PA Acoustic Sim',
        linkedModelDemands: [
          {
            modelId: 'm-ev8',
            modelName: 'EV Everse 8 Powered Speaker',
            quantity: 2,
            domainGroup: 'pa_speakers',
          },
        ],
        cableRunDemands: [],
        capabilityDemands: [],
        preflight: { errorCount: 0, warningCount: 0, highlights: [] },
        unlinkedAdvisories: [],
      }),
      JSON.stringify({
        schemaVersion: 1,
        plotSvgs: [
          {
            actId: 'sim-main',
            actName: 'PA Acoustic Sim',
            colorMode: 'print_color',
            svg: simFallbackSvg,
          },
        ],
      }),
      now,
    );
  }

  await page.getByRole('tab', { name: 'Acoustic Sim' }).click();
  if (webSpeakerSim) {
    const createSimBtn = page.getByRole('button', { name: '+ Create Acoustic Sim' });
    await createSimBtn.waitFor({ state: 'visible', timeout: 10_000 });
    await createSimBtn.click();
    const simFrame = page.frameLocator(
      'sm-event-embedded-doc-host[data-app-kind="speakersim"] sm-embed-app-frame iframe',
    );
    await simFrame.locator('[data-testid="wss-embed-save-btn"]').waitFor({ timeout: 15_000 });
    await simFrame.locator('[data-testid="tab-event-speakers"]').click();
    for (let i = 0; i < 2; i++) {
      await simFrame.locator('[data-testid="btn-place-catalog-speaker-m-ev8"]').click();
      await simFrame.locator('[data-testid="wss-gll-boxtype-modal"]').waitFor();
      await simFrame.locator('[data-testid="gll-boxtype-option-1"]').click();
      await simFrame.locator('[data-testid="btn-confirm-gll-boxtype"]').click();
    }
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/events/ev-gala/documents/') && res.request().method() === 'PUT',
      ),
      simFrame.locator('[data-testid="wss-embed-save-btn"]').click(),
    ]);
  } else {
    await page
      .locator(
        'sm-event-embedded-doc-host[data-app-kind="speakersim"] sm-embed-app-frame img.embedded-svg-img',
      )
      .first()
      .waitFor();
  }
  await clearToasts();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(outDir, 'event-acoustic-sim.png') });

  await page.getByRole('tab', { name: 'Pack & Return' }).click();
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

  await syncPwaManifestScreenshots(browser, rootDir, SM_MANIFEST_GROUPS);
  process.stdout.write(`Generated 16 Retina screenshots in ${outDir} + PWA manifest screenshots\n`);
} finally {
  await browser.close();
  await handle.close();
  await webStagePlot?.close();
  await webSpeakerSim?.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
