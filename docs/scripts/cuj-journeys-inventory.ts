// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & screenshot steps for CUJ-1 through CUJ-7
 * (First-run, Login, Dashboard, Catalog facets/grid/free-text search, redesigned
 * Add Model & Add Unit onboarding, Model Edit/Units/Files & Acoustics,
 * Interconnect save, Bulk modals, Barcode jump, Assets batch bar, Unit Detail /
 * Report Issue / Needs Repair / Edit, Containers Move & Labels defaults, Kits
 * create/edit pin preservation/confirmed delete).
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
  const nav = () => page.getByLabel('Primary navigation');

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

  // CUJ-2: Catalog category drill-down (Mixers), Cables, applied facet, Grid view & free-text search
  await page.getByText('Mixers & Interfaces').first().click();
  await page.getByRole('heading', { name: 'Equipment Catalog' }).waitFor();
  await snap('cuj02-catalog-mixers');

  await page.getByLabel('Filter by category').selectOption('cat-cab');
  await snap('cuj02-catalog-cables');

  await page.getByLabel('Length', { exact: true }).selectOption('30');
  await expect(page.locator('table').getByText('Little Bro 6x2 30ft Snake')).toBeVisible();
  await expect(page.locator('table').getByText('XLR Cable 25 ft')).toHaveCount(0);
  await snap('cuj02-catalog-facet-applied');

  await page.getByRole('button', { name: 'Reset filters' }).click();
  await page.getByRole('button', { name: 'Grid', exact: true }).click();
  await snap('cuj02-catalog-grid');
  await page.getByRole('button', { name: 'Table', exact: true }).click();

  // Top-bar free-text catalog search
  const topSearch = page.locator('header.topbar').getByRole('searchbox');
  await topSearch.fill('Everse');
  await topSearch.press('Enter');
  await expect(page.locator('table').getByText('EV Everse 8 Powered Speaker')).toBeVisible();
  await expect(page.locator('table').getByText('Allen & Heath SQ-5 Console')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset filters' }).click();

  // CUJ-3a: Redesigned Add Model (combobox manufacturer + Save & Configure ->) & Add Unit
  await page.getByRole('button', { name: '+ Add Model' }).click();
  await page.getByRole('heading', { name: 'Add Equipment Model' }).waitFor();
  await page.getByLabel('Model Name').fill('Shure Beta 52A Kick Mic');
  await page.getByLabel('Model / Part Number').fill('BETA52A');
  await page.getByRole('combobox', { name: 'Manufacturer', exact: true }).click();
  await page
    .getByRole('listbox', { name: 'Manufacturer' })
    .getByRole('option', { name: 'Shure', exact: true })
    .click();
  await page.getByLabel('Category', { exact: true }).selectOption('cat-mic');
  await snap('cuj03-add-model-modal');
  await page.getByRole('button', { name: 'Save & Configure →' }).click();
  await page.getByRole('heading', { name: 'Shure Beta 52A Kick Mic' }).waitFor();
  await expect(page.getByRole('button', { name: 'Save Specs & Rules' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Cancel Editing' }).click();

  // Onboard first serialized unit via Add Unit modal (verifying live next-tag hint & custom name)
  await page.getByRole('button', { name: '+ Add Unit' }).first().click();
  await page.getByRole('heading', { name: 'Add Serialized Unit' }).waitFor();
  await expect(page.getByLabel('Asset Tag (blank for auto)')).toHaveAttribute(
    'placeholder',
    /00031/,
  );
  await page.getByLabel('Custom Name / Label').fill('Beta 52A #1');
  await page.getByLabel('Serial Number').fill('B52-9001');
  await snap('cuj03-add-unit-modal');
  await page.getByRole('button', { name: 'Save Unit' }).click();
  await page.getByRole('heading', { name: 'Add Serialized Unit' }).waitFor({ state: 'hidden' });
  await expect(page.getByRole('button', { name: 'Units (1)' })).toBeVisible();

  // Verify destructive Archive / Delete Model confirmation dialog
  await page.getByRole('button', { name: 'Archive / Delete' }).click();
  await page.getByRole('heading', { name: /Archive or Delete Model/i }).waitFor();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  // CUJ-3b & CUJ-4a: Cable Model Read-Only -> Interconnect Editor -> Post-Save Overview
  await nav()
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

  // CUJ-3c: Model Edit Overview (locked tracking mode + single Cancel), Units Tab, Files & Acoustics
  await nav()
    .getByRole('button', { name: /Catalog \(Models\)/ })
    .click();
  await page.getByText('EV Everse 8 Powered Speaker', { exact: true }).click();
  await page.getByRole('heading', { name: 'EV Everse 8 Powered Speaker' }).waitFor();
  await page.getByRole('button', { name: 'Edit Model' }).click();
  await expect(page.locator('#md-track')).toBeDisabled();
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

  // CUJ-4b: Bulk & Consumables + Segmented Add/Transfer modals
  await nav()
    .getByRole('button', { name: /Bulk & Consumables/ })
    .click();
  await page.getByRole('heading', { name: /Bulk/ }).waitFor();
  await expect(page.getByText('Black Gaffer Tape 2"')).toBeVisible();
  await snap('cuj04-bulk-stock');

  await page.getByRole('button', { name: '+ Add / Set Stock Pool' }).click();
  await page.getByRole('heading', { name: 'Add / Set Bulk Stock Pool' }).waitFor();
  await snap('cuj04-bulk-add-modal');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.getByRole('button', { name: 'Transfer' }).first().click();
  await page.getByRole('heading', { name: 'Transfer Bulk Stock' }).waitFor();
  await snap('cuj04-bulk-transfer-modal');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  // CUJ-5: Barcode Jump -> Assets -> Unit Report Blocking Issue -> Post-Submit Needs Repair -> 00011
  await topSearch.fill('00001');
  await topSearch.press('Enter');
  await page.getByRole('heading', { name: '00001' }).waitFor();
  expect(new URL(page.url()).pathname).toBe('/u/00001');
  await snap('cuj05-barcode-jump');

  await nav()
    .getByRole('button', { name: /Assets \(Units\)/ })
    .click();
  await page.getByRole('heading', { name: /All Assets/ }).waitFor();
  await page.getByLabel('Select 00001').check();
  await page.getByLabel('Select 00002').check();
  await page.getByRole('button', { name: 'Print Labels' }).waitFor();
  await snap('cuj05-assets');

  await page.getByText('00002', { exact: true }).click();
  await page.getByRole('heading', { name: '00002' }).waitFor();
  await page.getByRole('button', { name: '+ Report Issue' }).click();
  await page.getByLabel('Issue Title').fill('Crackling HF compression driver');
  await page.getByLabel('Severity').selectOption('blocking');
  await page.getByLabel('Details').fill('Distorts above -6 dB during soundcheck');
  await snap('cuj05-unit-report-issue');
  await page.getByRole('button', { name: 'Submit Issue' }).click();
  await expect(page.getByText('Status: Needs Repair')).toBeVisible();
  await snap('cuj05-unit-needs-repair');

  await nav()
    .getByRole('button', { name: /Assets \(Units\)/ })
    .click();
  await page.getByText('00011', { exact: true }).click();
  await page.getByRole('heading', { name: '00011' }).waitFor();
  await expect(page.getByText('Current Placement (Derived)')).toBeVisible();
  await snap('cuj05-unit-readonly');

  await page.getByRole('button', { name: 'Edit Unit' }).click();
  await snap('cuj05-unit-edit');
  await page.getByRole('button', { name: 'Cancel Editing' }).click();

  // CUJ-6: Containers (expand nested bulk + Move modal) & Code128 Labels (default none selected)
  await nav()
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
  await expect(page.getByRole('button', { name: 'Print 0 Labels' })).toBeDisabled();
  await page.getByLabel('Include label for 00001').check();
  await page.getByLabel('Include label for 00005').check();
  await page.getByLabel('Include label for 00010').check();
  await expect(page.getByRole('button', { name: 'Print 3 Labels' })).toBeEnabled();
  await snap('cuj06-labels');

  // CUJ-7: Kits (Pin preservation on edit N1, Create New Kit, Confirmed Delete)
  await nav().getByRole('button', { name: /^Kits/ }).click();
  await page.getByRole('heading', { name: /Kits/ }).waitFor();
  await expect(page.getByText('Pin: 00005', { exact: true })).toBeVisible();
  await snap('cuj07-kits');

  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await page.getByRole('heading', { name: 'Edit Gear Kit' }).waitFor();
  await snap('cuj07-kit-edit-modal');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await page.getByRole('heading', { name: 'Edit Gear Kit' }).waitFor({ state: 'hidden' });
  await expect(page.getByText('Pin: 00005', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: '+ New Kit' }).click();
  await page.getByRole('heading', { name: 'Create Gear Kit' }).waitFor();
  await page.getByLabel('Kit Name').fill('Vocal Duo Mic Pack');
  await page.getByRole('combobox', { name: 'Add Model', exact: true }).click();
  await page
    .getByRole('listbox', { name: 'Add Model' })
    .getByRole('option', { name: /Shure SM58 Vocal Mic/ })
    .click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Create Kit' }).click();
  await expect(page.getByText('Vocal Duo Mic Pack', { exact: true })).toBeVisible();

  // Delete the newly created temporary kit via confirmed dialog
  const duoCard = page.locator('.card', { hasText: 'Vocal Duo Mic Pack' });
  await duoCard.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('heading', { name: /Delete Gear Kit/i }).waitFor();
  await page.getByRole('button', { name: 'Delete Kit' }).click();
  await expect(page.getByText('Vocal Duo Mic Pack', { exact: true })).toHaveCount(0);
}
