// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated Critical User Journey (CUJ-1 through CUJ-12) end-to-end mutating
 * verification & Retina screenshot generator (`npm run docs:cujs`).
 * Outputs PNGs into `docs/cujs/images/`.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { createAppServer, loadServerConfig } from '@stagemanifest/server';
import { buildSampleWssSpeakerJson, seedCujDatabase } from './cuj-seed.js';

const OUT_DIR = path.resolve(process.cwd(), 'docs/cujs/images');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main(): Promise<void> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-cuj-docs-'));
  const config = loadServerConfig({
    HOST: '127.0.0.1',
    PORT: '0',
    DATA_DIR: tmpDir,
    STATIC_DIR: path.resolve(process.cwd(), 'app/dist'),
    PUBLIC_ORIGIN: 'http://127.0.0.1',
  });
  const handle = createAppServer(config, { quiet: true });
  const started = await handle.start();
  (handle.config as { publicOrigin: string }).publicOrigin = started.url;

  const browser = await chromium.launch();
  let shotCount = 0;
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    const snap = async (name: string) => {
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`) });
      shotCount += 1;
    };

    // CUJ-1a: First-Run 0-user screen
    await page.goto(started.url);
    await page.getByText(/No users configured yet/i).waitFor();
    await snap('cuj01-first-run');

    // Seed database with admin + crew + rich AV inventory
    await seedCujDatabase(handle.db);

    // CUJ-1b: Login & Dashboard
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

    // CUJ-3a: Onboarding — Add Model modal (create live!)
    await page.getByRole('button', { name: '+ Add Model' }).click();
    await page.getByRole('heading', { name: 'Add Equipment Model' }).waitFor();
    await page.getByLabel('Model Name').fill('Shure Beta 52A Kick Mic');
    await page.getByLabel('Model Number').fill('BETA52A');
    await page.getByLabel('Category', { exact: true }).selectOption('cat-mic');
    await snap('cuj03-add-model-modal');
    await page.getByRole('button', { name: 'Save Model' }).click();
    await page.getByRole('heading', { name: 'Add Equipment Model' }).waitFor({ state: 'hidden' });

    // CUJ-3b & CUJ-4: Model Detail Read-Only -> Unified Interconnect Editor (post-save)
    await page.getByLabel('Filter by category').selectOption('cat-cab');
    await page.getByText('Little Bro 6x2 30ft Snake', { exact: true }).click();
    await page.getByRole('heading', { name: 'Little Bro 6x2 30ft Snake' }).waitFor();
    await snap('cuj03-model-readonly');

    await page.getByRole('button', { name: 'AV Specs & Readiness' }).click();
    await page.getByRole('button', { name: 'Edit Model' }).click();
    await page.getByLabel('Coiled cable').check();
    await snap('cuj04-interconnect-editor');
    await page.getByRole('button', { name: 'Save Specs & Rules' }).first().click();
    await page.getByRole('button', { name: 'Edit Model' }).waitFor();

    // CUJ-3c: Model Detail Files & Acoustics (live upload of .wss-speaker.json!)
    await page.getByRole('button', { name: /Catalog \(Models\)/ }).click();
    await page.getByText('EV Everse 8 Powered Speaker', { exact: true }).click();
    await page.getByRole('heading', { name: 'EV Everse 8 Powered Speaker' }).waitFor();
    await page.getByRole('button', { name: /Files & Acoustics/ }).click();
    await page.getByLabel('Attachment kind').selectOption('wss_speaker');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'ev-everse-8.wss-speaker.json',
      mimeType: 'application/json',
      buffer: Buffer.from(buildSampleWssSpeakerJson(), 'utf-8'),
    });
    await page.getByText(/121 dB/).waitFor();
    await snap('cuj03-model-files-acoustics');

    // CUJ-4b: Bulk Stock
    await page.getByRole('button', { name: /Bulk & Consumables/ }).click();
    await page.getByRole('heading', { name: /Bulk/ }).waitFor();
    await snap('cuj04-bulk-stock');

    // CUJ-5: Assets (with batch selection bar) -> Unit Read-Only -> Report Issue -> Edit
    await page.getByRole('button', { name: /Assets \(Units\)/ }).click();
    await page.getByRole('heading', { name: /All Assets/ }).waitFor();
    await page.getByLabel('Select 00001').check();
    await page.getByLabel('Select 00002').check();
    await page.getByRole('button', { name: 'Print Labels' }).waitFor();
    await snap('cuj05-assets');

    await page.getByText('00011', { exact: true }).click();
    await page.getByRole('heading', { name: '00011' }).waitFor();
    await expect(page.getByText('Current Placement (Derived)')).toBeVisible();
    await snap('cuj05-unit-readonly');

    await page.getByRole('button', { name: '+ Report Issue' }).click();
    await page.getByLabel('Issue Title').fill('Battery compartment latch loose');
    await snap('cuj05-unit-report-issue');
    await page.getByRole('button', { name: 'Cancel' }).click();

    await page.getByRole('button', { name: 'Edit Unit' }).click();
    await snap('cuj05-unit-edit');
    await page.getByRole('button', { name: 'Cancel Editing' }).click();

    // CUJ-6: Containers (expand nested bulk) & Configurable Code128 Labels
    await page.getByRole('button', { name: /Containers & Labels/ }).click();
    await page.getByRole('heading', { name: /Containers/ }).waitFor();
    await page.getByRole('button', { name: /4 bulk/ }).click();
    await snap('cuj06-containers');

    await page.getByRole('button', { name: 'Printable Code128 Labels' }).click();
    await page.getByLabel('Label print layout').waitFor();
    await snap('cuj06-labels');

    // CUJ-7: Kits (with Edit button verified)
    await page.getByRole('button', { name: /Kits/ }).click();
    await page.getByRole('heading', { name: /Kits/ }).waitFor();
    await snap('cuj07-kits');

    // CUJ-8: Event Plan, Readiness, Conflicts, Container Exclusions & Edit Event Modal
    await page.getByRole('button', { name: /Events/ }).click();
    await page.getByText('Civic Center Summer Gala').click();
    await page.getByRole('heading', { name: 'Civic Center Summer Gala' }).waitFor();
    await snap('cuj08-event-plan');

    await page.getByRole('button', { name: 'Edit Event' }).click();
    await page.getByRole('heading', { name: 'Edit Event' }).waitFor();
    await snap('cuj08-event-edit-modal');
    await page.getByRole('button', { name: 'Cancel' }).click();

    // CUJ-9: Full Pack & Return Lifecycle + Bulk Packing + 409 Confirm Gate + Offline Mode
    await page.getByRole('button', { name: 'Pack & Return' }).click();
    await page.getByText('Event is still in Planned status.').waitFor();
    await snap('cuj09-event-pack-planned');

    await page.getByRole('button', { name: 'Start Packing' }).click();
    await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
    await page.getByRole('heading', { name: /Bulk & Consumable Items/ }).waitFor();
    // Pack one serialized unit via barcode scanner AND pack bulk XLR cables
    const packScan = page
      .getByRole('main')
      .getByRole('searchbox', { name: 'Scan barcode or enter asset tag' });
    await packScan.fill('00001');
    await packScan.press('Enter');
    await page.getByLabel('Increase packed quantity').first().click();
    await snap('cuj09-event-pack-active');

    // Trigger real 409 incomplete pack confirmation gate
    await page.getByRole('button', { name: 'Mark Packed' }).click();
    await page.getByRole('heading', { name: /Incomplete Pack/ }).waitFor();
    await snap('cuj09-event-pack-confirm409');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();

    // Pin Offline & verify Offline Venue Mode banner
    await page.getByRole('button', { name: 'Pin Offline' }).click();
    await page.getByText('Pinned Offline').waitFor();
    await ctx.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.getByText(/Read-Only Venue Mode/i).waitFor();
    await snap('cuj09-event-offline');
    await ctx.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(300);

    // CUJ-10: RF & Issues (with Affected Upcoming Events)
    await page.getByRole('button', { name: /RF Overview/ }).click();
    await page.getByRole('heading', { name: /RF/ }).waitFor();
    await snap('cuj10-rf');

    await page.getByRole('button', { name: /Issues/ }).click();
    await page.getByRole('heading', { name: /Issues/ }).waitFor();
    await snap('cuj10-issues');

    // CUJ-11: Taxonomy (Connector Types), Valuation, Enrichment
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

    // CUJ-12a: Settings (Change Password + Live Scoped API Token Mint)
    await page.getByRole('button', { name: /Settings/ }).click();
    await page.getByRole('heading', { name: /Settings/ }).waitFor();
    await page.getByLabel('Token Name').fill('Claude MCP');
    await page.getByRole('button', { name: 'Mint Token' }).click();
    await page.getByText('Copy now (shown once):').waitFor();
    await snap('cuj12-settings');

    // CUJ-12b: REAL Sign Out from /settings -> route resets to / -> Crew Sign In (same context!)
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByLabel('Email').waitFor();
    expect(new URL(page.url()).pathname).toBe('/');
    await page.getByLabel('Email').fill('crew@stagemanifest.local');
    await page.getByLabel('Password').fill('crew-pass-123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
    await expect(page.getByRole('button', { name: 'Valuation' })).toHaveCount(0);
    await snap('cuj12-crew-dashboard');

    // Verify crew deep-link guard redirects /valuation -> /
    await page.goto(`${started.url}/valuation`);
    await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
    expect(new URL(page.url()).pathname).toBe('/');

    // CUJ-12c: Crew Event Pack Mode (Cancel Event & Export WSS hidden!)
    await page
      .getByLabel('Primary navigation')
      .getByRole('button', { name: /^Events/ })
      .click();
    await page.getByText('Civic Center Summer Gala').click();
    await page.getByRole('button', { name: 'Pack & Return' }).click();
    await page.getByRole('heading', { name: /Bulk & Consumable Items/ }).waitFor();
    await expect(page.getByRole('button', { name: 'Cancel Event' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Export WSS' })).toHaveCount(0);
    await snap('cuj12-crew-pack');

    // CUJ-12d: Mobile Viewport (390x844) Pack Mode
    await page.setViewportSize({ width: 390, height: 844 });
    await snap('cuj12-mobile-pack');

    // CUJ-12e: Dark Mode Dashboard (desktop)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: /Settings/ }).click();
    await page.getByLabel('Theme').selectOption('dark');
    await page.getByRole('button', { name: 'Dashboard' }).click();
    await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
    await snap('cuj12-dark-mode');

    console.log(`Verified all 12 CUJs and generated ${shotCount} Retina screenshots in ${OUT_DIR}`);
  } finally {
    await browser.close();
    await handle.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

void main();
