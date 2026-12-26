// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Full browser end-to-end test driving StageManifest's real Node 26 HTTP server
 * and built Lit PWA (`app/dist/`) across Dashboard, Catalog, Model Detail,
 * Assets, Unit Detail (`/u/:tag`), Bulk, Taxonomy, Events, and Valuation.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  createAppServer,
  hashPassword,
  loadServerConfig,
  type AppServerHandle,
} from '@stagemanifest/server';

let handle: AppServerHandle | null = null;
let dataDir = '';
let baseUrl = '';

test.beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-e2e-'));
  const staticDir = path.resolve(import.meta.dirname, '../../dist');
  const config = loadServerConfig({
    HOST: '127.0.0.1',
    PORT: '0',
    DATA_DIR: dataDir,
    STATIC_DIR: staticDir,
    PUBLIC_ORIGIN: 'http://127.0.0.1',
    SCRYPT_COST_N: '16384',
  });
  handle = createAppServer(config, { quiet: true });
  const info = await handle.start();
  baseUrl = info.url;
  (handle.config as { publicOrigin: string }).publicOrigin = baseUrl;

  const now = new Date().toISOString();
  const adminHash = await hashPassword('admin-pass-123', 16384);
  handle.db.run(
    `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at)
     VALUES ('u-admin', 'admin@example.com', 'Stage Admin', ?, 'admin', ?, ?)`,
    adminHash,
    now,
    now,
  );
  handle.db.run(
    `INSERT INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, sort_order)
     VALUES
     ('cat-spk', 'speakers', 'Speakers', 'speaker', 'serialized', 1),
     ('cat-mix', 'mixers', 'Mixers & Interfaces', 'mixer_interface', 'serialized', 2),
     ('cat-mic', 'microphones', 'Microphones', 'microphone', 'serialized', 3),
     ('cat-cab', 'cables', 'Cables', 'cable', 'bulk', 4)`,
  );
  handle.db.run(
    `INSERT INTO item_models (id, slug, name, category_id, tracking_mode, default_replacement_cost_cents, weight_grams, specs_json, ports_json, requirements_json, provides_json, created_at, updated_at)
     VALUES
     ('m-ev8', 'ev-everse-8', 'EV Everse 8', 'cat-spk', 'serialized', 79900, 7600, '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?),
     ('m-sq5', 'ah-sq5', 'Allen & Heath SQ-5', 'cat-mix', 'serialized', 399900, 10500, '{"schemaVersion":1,"custom":{},"preampCount":16,"outputCount":12}', '{"schemaVersion":1,"items":[{"direction":"in","connector":"xlr-3f","signal":"audio-analog-mic-line","count":16},{"direction":"out","connector":"xlr-3m","signal":"audio-analog-mic-line","count":12}]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?),
     ('m-sm58', 'shure-sm58', 'Shure SM58', 'cat-mic', 'serialized', 9900, 298, '{"schemaVersion":1,"custom":{},"phantomPowerRequired":false}', '{"schemaVersion":1,"items":[{"direction":"out","connector":"xlr-3m","signal":"audio-analog-mic-line","count":1}]}', '{"schemaVersion":1,"items":[{"kind":"xlr-cable","quantity":1}]}', '{"schemaVersion":1,"items":[]}', ?, ?),
     ('m-xlr25', 'xlr-25ft', 'XLR Cable 25 ft', 'cat-cab', 'bulk', 2500, 420, '{"schemaVersion":1,"custom":{},"interconnect":{"signalTypes":["audio-analog-mic-line"],"lengthFt":25,"lengthM":7.62,"endA":{"form":"flying","connectors":[{"connectorType":"xlr-3m","count":1}]},"endB":{"form":"flying","connectors":[{"connectorType":"xlr-3f","count":1}]}}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?)`,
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
     VALUES ('bs-xlr25', 'm-xlr25', NULL, NULL, 6, 'Cable trunk', ?)`,
    now,
  );
  handle.db.run(
    `INSERT INTO asset_units (id, model_id, asset_tag, purchase_cost_cents, status, created_at, updated_at)
     VALUES ('u-ev8-1', 'm-ev8', '00001', 74900, 'available', ?, ?)`,
    now,
    now,
  );
});

test.afterAll(async () => {
  if (handle) await handle.close();
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

test('admin signs in to Dashboard, navigates Catalog, Model Editor, Assets, Unit Detail, Taxonomy, Events, and Valuation', async ({
  page,
}) => {
  await page.goto(baseUrl);
  await expect(page.getByRole('heading', { name: 'StageManifest' })).toBeVisible();

  await page.getByLabel('Email').fill('admin@example.com');
  await page.getByLabel('Password').fill('admin-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();

  // Default landing page is Dashboard with Categories Overview
  await expect(page.getByRole('heading', { name: 'Inventory Dashboard' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Categories Overview' })).toBeVisible();

  // Drill into Catalog via category link, apply search + tracking filters, and verify multi-hop contextual Back
  await page.getByRole('button', { name: 'Speakers' }).click();
  await expect(page.getByRole('heading', { name: 'Equipment Catalog' })).toBeVisible();
  await page.getByLabel('Search models, manufacturers, or tags').fill('Everse');
  await page.getByLabel('Filter by tracking mode').selectOption('serialized');
  await expect(page.getByText('EV Everse 8', { exact: true })).toBeVisible();

  // Open full Model Detail Editor -> switch to Units tab -> open Unit 00001
  await page.getByText('EV Everse 8', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'EV Everse 8' })).toBeVisible();
  await page.getByRole('tab', { name: 'AV Specs & Readiness' }).click();
  await expect(page.getByRole('heading', { name: /Structured AV Specs/ })).toBeVisible();
  await page.getByRole('tab', { name: /Units \(1\)/ }).click();
  await expect(page).toHaveURL(/\/models\/m-ev8\?tab=units/);
  await page.getByText('00001', { exact: true }).click();
  await expect(page.getByText('Current Location')).toBeVisible();

  // Contextual Back from Unit -> returns to Model Detail on the Units tab
  await page.getByRole('button', { name: '← Back to Model' }).click();
  await expect(page).toHaveURL(/\/models\/m-ev8\?tab=units/);
  await expect(page.getByRole('tab', { name: /Units \(1\)/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // Contextual Back from Model -> returns to the exact filtered Catalog view
  await page.getByRole('button', { name: '← Back to Catalog' }).click();
  await expect(page.getByRole('heading', { name: 'Equipment Catalog' })).toBeVisible();
  await expect(page).toHaveURL(/\/catalog\?.*q=Everse/);
  await expect(page).toHaveURL(/tracking=serialized/);
  await expect(page.getByLabel('Search models, manufacturers, or tags')).toHaveValue('Everse');
  await expect(page.getByLabel('Filter by tracking mode')).toHaveValue('serialized');

  // Navigate to Assets table and open Unit Detail (/u/00001)
  await page.getByRole('button', { name: /Assets \(Units\)/ }).click();
  await expect(page.getByRole('heading', { name: 'All Assets (Serialized Units)' })).toBeVisible();
  await page.getByText('00001', { exact: true }).click();
  await expect(page.getByText('Current Location')).toBeVisible();

  // Navigate to Taxonomy and verify directory view
  await page.getByRole('button', { name: 'Taxonomy' }).click();
  await expect(page.getByRole('heading', { name: 'Taxonomy & Directory' })).toBeVisible();

  // Navigate to Events, create an event, and view compact header + overview card + Stage Plot & Patch tab
  await page.getByRole('button', { name: /Events/ }).click();
  await page.getByRole('button', { name: '+ New Event' }).click();
  await page.getByLabel('Event Name').fill('Summer Concert');
  await page.getByLabel('Venue').fill('Civic Park');
  await page.getByRole('button', { name: 'Create Event' }).click();
  await expect(page.getByRole('heading', { name: 'Summer Concert' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Event Overview & Lifecycle' })).toBeVisible();
  await expect(page.locator('sm-event-overview-card')).toContainText('Civic Park');
  await expect(page.getByRole('heading', { name: 'Event & Stage Plot Readiness' })).toBeVisible();

  // Verify compact header popovers (Status lifecycle, Details, Overflow ⋯) & Share button
  await page.getByRole('button', { name: /Event status: Planned/ }).click();
  await expect(page.locator('#ev-status-popover')).toBeVisible();
  await expect(page.locator('#ev-status-popover')).toContainText('Open Pack & Return');
  await page.getByRole('button', { name: 'Details' }).click();
  await expect(page.locator('#ev-details-popover')).toBeVisible();
  await expect(page.locator('#ev-details-popover')).toContainText('Civic Park');
  await expect(page.getByRole('button', { name: 'Share Link' })).toBeVisible();
  await page.getByRole('button', { name: 'More event actions' }).click();
  await expect(page.locator('#ev-more-popover')).toContainText('Edit Event');
  await expect(page.locator('#ev-more-popover')).toContainText('Pin Offline');

  await page.getByRole('tab', { name: 'Stage Plot & Patch' }).click();
  await expect(page.getByRole('button', { name: '+ Create Main Stage Plot' })).toBeVisible();
  await page.getByRole('button', { name: '+ Create Main Stage Plot' }).click();
  await expect(page.locator('[data-testid="embed-unconfigured"]')).toBeVisible();
  // Unconfigured fallback renders slim outer doc bar with Rev N / Rename / Delete inside ⋯
  await expect(page.locator('.ed-doc-bar')).toBeVisible();
  await page.getByRole('button', { name: 'Stage Plot options' }).click();
  await expect(page.locator('#ed-doc-more-popover')).toContainText('Rev 1');
  await expect(page.locator('#ed-doc-more-popover')).toContainText('Rename Stage');
  await expect(page.locator('#ed-doc-more-popover')).toContainText('Delete Stage');

  // Navigate to Valuation and confirm total
  await page.getByRole('button', { name: 'Valuation' }).click();
  await expect(page.getByRole('heading', { name: 'Insurance & Valuation' })).toBeVisible();
  await expect(page.getByText('$749.00').first()).toBeVisible();
});
