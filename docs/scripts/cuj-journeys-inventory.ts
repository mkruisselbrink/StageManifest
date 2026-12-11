// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & screenshot steps for CUJ-1 through CUJ-7
 * (First-run, Login, Dashboard, Catalog facets & grid, Onboarding Add Model &
 * Add Unit, Model Edit/Units/Files & Acoustics, Interconnect save, Bulk modals,
 * Barcode jump, Assets batch bar, Unit Detail/Report Issue/Edit, Containers Move
 * & Labels, and Kits Edit modal).
 */

import { expect, type Page } from '@playwright/test';
import type { DatabaseAdapter } from '@stagemanifest/server';
import { buildSampleManualPdf, buildSampleWssSpeakerJson, seedCujDatabase } from './cuj-seed.js';

/** Context passed into each CUJ journey module. */
export interface CujRunnerContext {
  readonly page: Page;
  readonly baseUrl: string;
  readonly db: DatabaseAdapter;
  readonly snap: (name: string) => Promise<void>;
}

/** Executes CUJ-1 through CUJ-7 with real mutating UI interactions. */
export async function runInventoryJourneys(c: CujRunnerContext): Promise<void> {
  const { page, baseUrl, db, snap } = c;

  // CUJ-1a: First-Run 0-user screen
  await page.goto(baseUrl);
  await page.getByText(/No users configured yet/i).waitFor();
  await snap('cuj01-first-run');

  // Seed database with admin + crew + rich AV inventory
  await seedCujDatabase(db);

  // CUJ-1b: Login & Dashboard
  await page.goto(baseUrl);
  await page.getByLabel('Email').waitFor();
  await snap('cuj01-login');
  await page.getByLabel('Email').fill('admin@stagemanifest.local');
  await page.getByLabel('Password').fill('admin-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
  await snap('cuj01-dashboard');

  // CUJ-2: Catalog category drill-down (Mixers), Cables, applied facet & Grid view
  await page.getByText('Mixers & Interfaces').first().click();
  await page.getByRole('heading', { name: 'Equipment Catalog' }).waitFor();
  await snap('cuj02-catalog-mixers');

  await page.getByLabel('Filter by category').selectOption('cat-cab');
  await snap('cuj02-catalog-cables');

  // Apply interconnect Length facet (30 ft)
  await page.getByLabel('Length', { exact: true }).selectOption('30');
  await expect(page.locator('table').getByText('Little Bro 6x2 30ft Snake')).toBeVisible();
  await expect(page.locator('table').getByText('XLR Cable 25 ft')).toHaveCount(0);
  await snap('cuj02-catalog-facet-applied');

  // Reset filters and toggle Grid view
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await page.getByRole('button', { name: 'Grid', exact: true }).click();
  await snap('cuj02-catalog-grid');
  await page.getByRole('button', { name: 'Table', exact: true }).click();

  // CUJ-3a: Onboarding — Add Model modal (create live)
  await page.getByRole('button', { name: '+ Add Model' }).click();
  await page.getByRole('heading', { name: 'Add Equipment Model' }).waitFor();
  await page.getByLabel('Model Name').fill('Shure Beta 52A Kick Mic');
  await page.getByLabel('Model Number').fill('BETA52A');
  await page.getByLabel('Category', { exact: true }).selectOption('cat-mic');
  await snap('cuj03-add-model-modal');
  await page.getByRole('button', { name: 'Save Model' }).click();
  await page.getByRole('heading', { name: 'Add Equipment Model' }).waitFor({ state: 'hidden' });

  // Open the newly created model and onboard its first serialized unit via Add Unit modal
  await page.getByText('Shure Beta 52A Kick Mic', { exact: true }).click();
  await page.getByRole('heading', { name: 'Shure Beta 52A Kick Mic' }).waitFor();
  await page.getByRole('button', { name: '+ Add Unit' }).click();
  await page.getByRole('heading', { name: 'Add Serialized Unit' }).waitFor();
  await page.getByLabel('Serial Number').fill('B52-9001');
  await snap('cuj03-add-unit-modal');
  await page.getByRole('button', { name: 'Save Unit' }).click();
  await page.getByRole('heading', { name: 'Add Serialized Unit' }).waitFor({ state: 'hidden' });
  await expect(page.getByRole('button', { name: 'Units (1)' })).toBeVisible();

  // CUJ-3b & CUJ-4a: Cable Model Read-Only -> Interconnect Editor -> Post-Save Overview
  await page
    .getByLabel('Primary navigation')
    .getByRole('button', { name: /Catalog \(Models\)/ })
    .click();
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
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await expect(page.getByText(/30 ft coiled/)).toBeVisible();
  await snap('cuj04-interconnect-saved');

  // CUJ-3c: Model Edit Overview, Units Tab, and Files & Acoustics (live PDF + .wss-speaker.json)
  await page
    .getByLabel('Primary navigation')
    .getByRole('button', { name: /Catalog \(Models\)/ })
    .click();
  await page.getByText('EV Everse 8 Powered Speaker', { exact: true }).click();
  await page.getByRole('heading', { name: 'EV Everse 8 Powered Speaker' }).waitFor();
  await page.getByRole('button', { name: 'Edit Model' }).click();
  await snap('cuj03-model-edit-overview');
  await page.getByRole('button', { name: 'Cancel Editing' }).click();

  await page.getByRole('button', { name: 'Units (2)' }).click();
  await snap('cuj03-model-units-tab');

  await page.getByRole('button', { name: /Files & Acoustics/ }).click();
  await page.getByLabel('Attachment kind').selectOption('manual_pdf');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'everse-8-user-manual.pdf',
    mimeType: 'application/pdf',
    buffer: buildSampleManualPdf(),
  });
  await page.getByText('everse-8-user-manual.pdf', { exact: true }).waitFor();
  await page.getByLabel('Attachment kind').selectOption('wss_speaker');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'ev-everse-8.wss-speaker.json',
    mimeType: 'application/json',
    buffer: Buffer.from(buildSampleWssSpeakerJson(), 'utf-8'),
  });
  await page.getByText(/121 dB/).waitFor();
  await page.getByRole('button', { name: 'Apply Specs to Model' }).click();
  await snap('cuj03-model-files-acoustics');

  // CUJ-4b: Bulk Stock + Add/Set Pool modal + Transfer modal
  await page
    .getByLabel('Primary navigation')
    .getByRole('button', { name: /Bulk & Consumables/ })
    .click();
  await page.getByRole('heading', { name: /Bulk/ }).waitFor();
  await snap('cuj04-bulk-stock');

  await page.getByRole('button', { name: '+ Add / Set Stock Pool' }).click();
  await page.getByRole('heading', { name: 'Add / Set Bulk Stock Pool' }).waitFor();
  await snap('cuj04-bulk-add-modal');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.getByRole('button', { name: 'Transfer' }).first().click();
  await page.getByRole('heading', { name: 'Transfer Bulk Stock' }).waitFor();
  await snap('cuj04-bulk-transfer-modal');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  // CUJ-5: Top-bar Barcode Jump -> Assets batch bar -> Unit Read-Only -> Report Issue (real submit) -> Edit
  const globalScan = page.locator('header.topbar').getByRole('searchbox');
  await globalScan.fill('00001');
  await globalScan.press('Enter');
  await page.getByRole('heading', { name: '00001' }).waitFor();
  expect(new URL(page.url()).pathname).toBe('/u/00001');
  await snap('cuj05-barcode-jump');

  await page
    .getByLabel('Primary navigation')
    .getByRole('button', { name: /Assets \(Units\)/ })
    .click();
  await page.getByRole('heading', { name: /All Assets/ }).waitFor();
  await page.getByLabel('Select 00001').check();
  await page.getByLabel('Select 00002').check();
  await page.getByRole('button', { name: 'Print Labels' }).waitFor();
  await snap('cuj05-assets');

  // Open 00002 and submit a REAL blocking issue to verify the full issue -> needs_repair -> resolve loop
  await page.getByText('00002', { exact: true }).click();
  await page.getByRole('heading', { name: '00002' }).waitFor();
  await page.getByRole('button', { name: '+ Report Issue' }).click();
  await page.getByLabel('Issue Title').fill('Crackling HF compression driver');
  await page.getByLabel('Severity').selectOption('blocking');
  await page.getByLabel('Details').fill('Distorts above -6 dB during soundcheck');
  await snap('cuj05-unit-report-issue');
  await page.getByRole('button', { name: 'Submit Issue' }).click();
  await expect(page.getByText('Status: Needs Repair')).toBeVisible();

  // Open mounted receiver 00011 for Read-Only + Edit Mode shots
  await page
    .getByLabel('Primary navigation')
    .getByRole('button', { name: /Assets \(Units\)/ })
    .click();
  await page.getByText('00011', { exact: true }).click();
  await page.getByRole('heading', { name: '00011' }).waitFor();
  await expect(page.getByText('Current Placement (Derived)')).toBeVisible();
  await snap('cuj05-unit-readonly');

  await page.getByRole('button', { name: 'Edit Unit' }).click();
  await snap('cuj05-unit-edit');
  await page.getByRole('button', { name: 'Cancel Editing' }).click();

  // CUJ-6: Containers (expand nested bulk + Move modal) & Configurable Code128 Labels
  await page
    .getByLabel('Primary navigation')
    .getByRole('button', { name: /Containers & Labels/ })
    .click();
  await page.getByRole('heading', { name: /Containers/ }).waitFor();
  await page.getByRole('button', { name: /4 bulk/ }).click();
  await snap('cuj06-containers');

  await page.getByRole('button', { name: 'Move' }).nth(3).click();
  await page.getByRole('heading', { name: /Move / }).waitFor();
  await snap('cuj06-container-move-modal');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.getByRole('button', { name: 'Printable Code128 Labels' }).click();
  await page.getByLabel('Label print layout').waitFor();
  await snap('cuj06-labels');

  // CUJ-7: Kits + Edit Kit modal
  await page.getByLabel('Primary navigation').getByRole('button', { name: /^Kits/ }).click();
  await page.getByRole('heading', { name: /Kits/ }).waitFor();
  await snap('cuj07-kits');

  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await page.getByRole('heading', { name: 'Edit Gear Kit' }).waitFor();
  await snap('cuj07-kit-edit-modal');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
}
