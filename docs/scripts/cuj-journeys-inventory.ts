// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & screenshot steps for CUJ-1 through CUJ-7
 * (First-run, Login, Dashboard, Catalog facets/grid/free-text search, redesigned
 * Add Model & Add Unit onboarding with default Home Location, Model Edit/Units/
 * Files & Acoustics with canonical spec verification, Interconnect save, real
 * Bulk Add/Inline/Transfer mutations, Barcode jump, Assets batch -> Labels
 * handoff, Unit photo upload / Report Issue / Needs Repair / Edit, real
 * Container Move & Avery 5160 print labels, Kits pin preservation & delete).
 */

import { expect, type Page } from '@playwright/test';
import type { DatabaseAdapter } from '@stagemanifest/server';
import {
  buildSampleManualPdf,
  buildSamplePng,
  buildSampleWssSpeakerJson,
  seedCujDatabase,
} from './cuj-seed.js';

/** Context passed into each CUJ journey module. */
export interface CujRunnerContext {
  readonly page: Page;
  readonly baseUrl: string;
  readonly db: DatabaseAdapter;
  readonly snap: (name: string) => Promise<void>;
  readonly snapFull: (name: string) => Promise<void>;
}

/** Executes CUJ-1 through CUJ-7 with real mutating UI interactions. */
export async function runInventoryJourneys(c: CujRunnerContext): Promise<void> {
  const { page, baseUrl, db, snap, snapFull } = c;
  const nav = () => page.getByLabel('Primary navigation');

  // CUJ-1a: First-Run 0-user screen (wrapped CLI command + Copy button + disabled form)
  await page.goto(baseUrl);
  await page.getByText(/No users configured yet/i).waitFor();
  await expect(page.getByRole('button', { name: 'Copy' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeDisabled();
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

  // CUJ-3a: Add Model (combobox manufacturer, auto-name from Manufacturer + Part #, category default ports hint, Save & Configure ->)
  await page.getByRole('button', { name: '+ Add Model' }).click();
  await page.getByRole('heading', { name: 'Add Equipment Model' }).waitFor();
  await page.getByLabel('Category', { exact: true }).selectOption('cat-mic');
  await expect(page.locator('.default-ports-hint')).toContainText(
    'Default I/O ports from Microphones:',
  );
  await expect(page.locator('.default-ports-hint')).toContainText('1× Mic Out (XLR 3-pin Male)');
  await page.getByRole('combobox', { name: 'Manufacturer', exact: true }).click();
  await page
    .getByRole('listbox', { name: 'Manufacturer' })
    .getByRole('option', { name: 'Shure', exact: true })
    .click();
  await page.getByLabel('Model / Part Number').fill('BETA52A');
  await expect(page.getByText('Will save as: Shure BETA52A')).toBeVisible();
  await page.getByLabel('Model Name').fill('Shure Beta 52A Kick Mic');
  await snap('cuj03-add-model-modal');
  await page.getByRole('button', { name: 'Save & Configure →' }).click();
  await page.getByRole('heading', { name: 'Shure Beta 52A Kick Mic' }).waitFor();
  await expect(page.getByRole('button', { name: 'Save Specs & Rules' }).first()).toBeVisible();
  // Verify Microphones category default port (1x Output Mic Out XLR 3-pin Male) was automatically pre-seeded,
  // editor starts collapsed, Edit works in-place, and + Add Port uses connector-first smart signal defaults
  const portPanel = page.locator('sm-model-ports-panel');
  await portPanel.scrollIntoViewIfNeeded();
  await expect(portPanel.getByText('Mic Out', { exact: true })).toBeVisible();
  await expect(portPanel.getByLabel('Direction', { exact: true })).toHaveCount(0);

  // Edit existing port in-place and verify connector + default signal preservation
  await portPanel.getByRole('button', { name: 'Edit Mic Out port' }).click();
  await expect(portPanel.getByRole('combobox', { name: 'Connector', exact: true })).toHaveValue(
    'XLR 3-pin Male',
  );
  await expect(
    portPanel.getByRole('button', { name: 'Remove Analog Mic / Line (Balanced)' }),
  ).toBeVisible();
  await expect(portPanel.getByRole('button', { name: /Remove DMX512/ })).toHaveCount(0);
  await portPanel.getByRole('button', { name: 'Save Port', exact: true }).click();
  await expect(portPanel.getByLabel('Direction', { exact: true })).toHaveCount(0);

  // Open compact + Add Port editor, verify connector-first combo jack defaults + numbered bank preview
  await portPanel.getByRole('button', { name: '+ Add Port', exact: true }).click();
  const portSignalsInput = portPanel.getByRole('combobox', { name: 'Signal Types', exact: true });
  await expect(portSignalsInput).toBeDisabled();
  await portPanel.getByRole('combobox', { name: 'Connector', exact: true }).click();
  await portPanel
    .getByRole('listbox', { name: 'Connector' })
    .getByRole('option', { name: /XLR \/ 1\/4" Combo Jack/ })
    .click();
  await expect(portSignalsInput).toBeEnabled();
  await expect(
    portPanel.getByRole('button', { name: 'Remove Analog Mic / Line (Balanced)' }),
  ).toBeVisible();
  await expect(
    portPanel.getByRole('button', { name: 'Remove Analog Instrument (Unbalanced)' }),
  ).toBeVisible();
  await portSignalsInput.click();
  await expect(
    portPanel.getByRole('listbox', { name: 'Signal Types' }).getByRole('option', { name: 'HDMI' }),
  ).toHaveCount(0);
  await portSignalsInput.press('Escape');
  await portPanel.getByLabel('Qty', { exact: true }).fill('4');
  await portPanel.getByLabel('Start #', { exact: true }).fill('5');
  await portPanel.getByLabel('Port Name / Prefix (optional)', { exact: true }).fill('In');
  await expect(portPanel.getByText('Channels: In 5, In 6, In 7, In 8')).toBeVisible();
  await portPanel.getByRole('button', { name: 'Add Port', exact: true }).scrollIntoViewIfNeeded();
  await snap('cuj03-model-ports-editor');
  await portPanel.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Save Specs & Rules' }).first().click();
  await page.getByRole('button', { name: 'Edit Specs & Ports' }).waitFor();

  // Onboard first serialized unit via Add Unit modal (verifying default Main Warehouse & next tag)
  await page.getByRole('button', { name: '+ Add Unit' }).first().click();
  await page.getByRole('heading', { name: 'Add Serialized Unit' }).waitFor();
  await expect(page.getByLabel('Asset Tag (blank for auto)')).toHaveAttribute(
    'placeholder',
    /00031/,
  );
  await expect(page.getByRole('combobox', { name: 'Home Location', exact: true })).toHaveValue(
    'Main Warehouse',
  );
  await page.getByLabel('Custom Name / Label').fill('Beta 52A #1');
  await page.getByLabel('Serial Number').fill('B52-9001');
  await snap('cuj03-add-unit-modal');
  await page.getByRole('button', { name: 'Save Unit' }).click();
  await page.getByRole('heading', { name: 'Add Serialized Unit' }).waitFor({ state: 'hidden' });
  await expect(page.getByRole('button', { name: 'Units (1)' })).toBeVisible();

  // Verify destructive Archive Model confirmation dialog (model has 1 unit -> Archive)
  await page.getByRole('button', { name: 'Archive Model' }).click();
  await page.getByRole('heading', { name: /Archive Model/i }).waitFor();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  // CUJ-3b & CUJ-4a: Add Cable smart defaults + auto-name, then Cable Read-Only -> Interconnect Editor -> Post-Save
  await nav()
    .getByRole('button', { name: /Catalog \(Models\)/ })
    .click();
  await page.getByLabel('Filter by category').selectOption('cat-cab');

  // Verify inline Cable Add Model: connector-first End A HDMI auto-mirrors End B, auto-fills HDMI signal, and auto-names
  await page.getByRole('button', { name: '+ Add Model' }).click();
  await page.getByRole('heading', { name: 'Add Equipment Model' }).waitFor();
  const addModal = page.locator('sm-add-model-modal');
  await addModal.getByRole('combobox', { name: 'End A connector 1', exact: true }).fill('HDMI');
  await addModal
    .getByRole('listbox', { name: 'End A connector 1' })
    .getByRole('option', { name: /HDMI Plug \(Male\)/ })
    .click();
  await expect(
    addModal.getByRole('combobox', { name: 'End B connector 1', exact: true }),
  ).toHaveValue('HDMI Plug (Male)');
  await expect(addModal.getByRole('button', { name: 'Remove HDMI' })).toBeVisible();
  await addModal.getByLabel(/Length/).fill('10');
  await expect(addModal.getByText('Will save as: HDMI Cable 10 ft')).toBeVisible();
  await snap('cuj04-add-cable-modal');
  const cableModalSignals = addModal.getByRole('combobox', { name: 'Signal Types', exact: true });
  await cableModalSignals.click();
  await expect(
    addModal
      .getByRole('listbox', { name: 'Signal Types' })
      .getByRole('option', { name: /Analog Mic \/ Line/ }),
  ).toHaveCount(0);
  await cableModalSignals.press('Escape');
  await addModal.getByRole('button', { name: 'Cancel', exact: true }).click();
  await addModal.getByRole('button', { name: 'Discard', exact: true }).click();

  await page.getByText('Little Bro 6x2 30ft Snake', { exact: true }).click();
  await page.getByRole('heading', { name: 'Little Bro 6x2 30ft Snake' }).waitFor();
  await expect(page.getByRole('heading', { name: 'Event Readiness' })).toBeVisible();
  await expect(page.getByText('Ports (0)')).toHaveCount(0);
  await snap('cuj03-model-readonly');

  await page.getByRole('button', { name: 'AV Specs & Readiness' }).click();
  await page.getByRole('button', { name: 'Edit Interconnect' }).click();
  // Verify cable models hide redundant Physical I/O Ports and use compact connector-filtered Signal Types token combobox
  await expect(page.getByRole('heading', { name: 'Physical I/O Ports' })).toHaveCount(0);
  await expect(page.getByText('Advanced: Manual Pack Readiness Overrides')).toBeVisible();
  const snakeSignals = page.getByRole('combobox', { name: 'Signal Types', exact: true });
  await snakeSignals.click();
  await expect(
    page.getByRole('listbox', { name: 'Signal Types' }).getByRole('option', { name: /AES3/ }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('listbox', { name: 'Signal Types' })
      .getByRole('option', { name: /AC Mains Power/ }),
  ).toHaveCount(0);
  await snakeSignals.press('Escape');
  await page.getByLabel('Coiled cable').check();
  await snap('cuj04-interconnect-editor');
  await page.getByRole('button', { name: 'Save Specs & Rules' }).first().click();
  await page.getByRole('button', { name: 'Edit Interconnect' }).waitFor();
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await expect(page.getByText(/30 ft coiled/)).toBeVisible();
  await snap('cuj04-interconnect-saved');

  // CUJ-3c: Model Edit Overview (locked tracking mode + single Cancel), Units Tab, Files & Acoustics
  await nav()
    .getByRole('button', { name: /Catalog \(Models\)/ })
    .click();
  await page.getByText('EV Everse 8 Powered Speaker', { exact: true }).click();
  await page.getByRole('heading', { name: 'EV Everse 8 Powered Speaker' }).waitFor();
  await page.getByRole('button', { name: 'Edit Overview' }).click();
  await expect(page.locator('#md-track')).toBeDisabled();
  await page.locator('#md-notes').fill('Battery-powered portable PA speaker with Bluetooth.');
  await snap('cuj03-model-edit-overview');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await page.getByRole('button', { name: 'Edit Overview' }).waitFor();
  await expect(page.getByText('Battery-powered portable PA speaker with Bluetooth.')).toBeVisible();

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
  await page
    .getByRole('region', { name: 'Notifications' })
    .getByText('Applied acoustic specs to model')
    .waitFor();
  // Verify canonical typed acoustic spec keys persisted in DB
  const ev8Specs = JSON.parse(
    db.get<{ specs_json: string }>(`SELECT specs_json FROM item_models WHERE id = 'mod-ev8'`)!
      .specs_json,
  ) as {
    coverageHorizontalDeg?: number;
    coverageVerticalDeg?: number;
    freqMinHz?: number;
    freqMaxHz?: number;
  };
  expect(ev8Specs.coverageHorizontalDeg).toBe(100);
  expect(ev8Specs.coverageVerticalDeg).toBe(100);
  expect(ev8Specs.freqMinHz).toBe(60);
  expect(ev8Specs.freqMaxHz).toBe(18500);
  await snap('cuj03-model-files-acoustics');

  // CUJ-4b: Bulk & Consumables — REAL Add (+), Inline Qty Edit, and Transfer Stock verification!
  await nav()
    .getByRole('button', { name: /Bulk & Consumables/ })
    .click();
  await page.getByRole('heading', { name: /Bulk/ }).waitFor();
  await expect(page.getByText('Black Gaffer Tape 2"')).toBeVisible();
  await snap('cuj04-bulk-stock');

  await page.getByRole('button', { name: '+ Add / Adjust Stock Pool' }).click();
  await page.getByRole('heading', { name: /Stock Pool/ }).waitFor();
  // Select XLR Cable 25 ft + Main Warehouse › Cable Bin A to trigger live existing-pool detection (12)
  await page.getByRole('combobox', { name: 'Bulk / Consumable Model', exact: true }).click();
  await page
    .getByRole('listbox', { name: 'Bulk / Consumable Model' })
    .getByRole('option', { name: /XLR Cable 25 ft/ })
    .click();
  await page.getByRole('combobox', { name: 'Storage Location', exact: true }).click();
  await page
    .getByRole('listbox', { name: 'Storage Location' })
    .getByRole('option', { name: /Cable Bin A/ })
    .click();
  await expect(page.getByText(/Existing pool in/)).toBeVisible();
  await page.getByLabel('Quantity to add').fill('2');
  await expect(page.getByText(/12 → 14/)).toBeVisible();
  await snap('cuj04-bulk-add-modal');
  await page.getByRole('button', { name: /Add 2/ }).click();
  await page.getByRole('heading', { name: /Stock Pool/ }).waitFor({ state: 'hidden' });
  expect(
    db.get<{ quantity: number }>(`SELECT quantity FROM bulk_stock WHERE id = 'bs-xlr-shop'`)
      ?.quantity,
  ).toBe(14);

  // Also exercise Set exact (=) mode via Add / Adjust Stock Pool modal (14 -> 13)
  await page.getByRole('button', { name: '+ Add / Adjust Stock Pool' }).click();
  await page.getByRole('heading', { name: /Stock Pool/ }).waitFor();
  await page.getByRole('combobox', { name: 'Bulk / Consumable Model', exact: true }).click();
  await page
    .getByRole('listbox', { name: 'Bulk / Consumable Model' })
    .getByRole('option', { name: /XLR Cable 25 ft/ })
    .click();
  await page.getByRole('combobox', { name: 'Storage Location', exact: true }).click();
  await page
    .getByRole('listbox', { name: 'Storage Location' })
    .getByRole('option', { name: /Cable Bin A/ })
    .click();
  await page.getByRole('button', { name: /Set exact/ }).click();
  await page.locator('sm-modal[open]').getByLabel('Quantity', { exact: true }).fill('13');
  await page.getByRole('button', { name: 'Set to 13' }).click();
  await page.getByRole('heading', { name: /Stock Pool/ }).waitFor({ state: 'hidden' });
  expect(
    db.get<{ quantity: number }>(`SELECT quantity FROM bulk_stock WHERE id = 'bs-xlr-shop'`)
      ?.quantity,
  ).toBe(13);

  // Restore via inline direct quantity input (13 -> 12)
  const xlrShopRow = page
    .locator('tr', { hasText: 'Cable Bin A' })
    .filter({ hasText: 'XLR Cable' });
  const inlineQty = xlrShopRow.getByLabel(/Quantity for XLR Cable/);
  await inlineQty.fill('12');
  await inlineQty.dispatchEvent('change');
  await expect
    .poll(
      () =>
        db.get<{ quantity: number }>(`SELECT quantity FROM bulk_stock WHERE id = 'bs-xlr-shop'`)
          ?.quantity,
    )
    .toBe(12);

  // Real Transfer Stock modal: transfer 1 XLR from Cable Bin A -> RF Rack A, verify, then transfer back
  await xlrShopRow.getByRole('button', { name: 'Transfer' }).click();
  await page.getByRole('heading', { name: 'Transfer Stock' }).waitFor();
  await page.getByRole('combobox', { name: 'Target Container', exact: true }).click();
  await page
    .getByRole('listbox', { name: 'Target Container' })
    .getByRole('option', { name: /00010/ })
    .click();
  await snap('cuj04-bulk-transfer-modal');
  await page
    .locator('sm-modal[open]')
    .getByRole('button', { name: 'Transfer', exact: true })
    .click();
  await page.getByRole('heading', { name: 'Transfer Stock' }).waitFor({ state: 'hidden' });
  expect(
    db.get<{ quantity: number }>(`SELECT quantity FROM bulk_stock WHERE id = 'bs-xlr-shop'`)
      ?.quantity,
  ).toBe(11);
  expect(
    db.get<{ quantity: number }>(`SELECT quantity FROM bulk_stock WHERE id = 'bs-xlr-rack'`)
      ?.quantity,
  ).toBe(5);
  // Transfer 1 back from RF Rack A -> Cable Bin A so CUJ-9 starts from 12 / 4 cleanly
  const xlrRackRow = page.locator('tr', { hasText: 'RF Rack A' }).filter({ hasText: 'XLR Cable' });
  await xlrRackRow.getByRole('button', { name: 'Transfer' }).click();
  await page.getByRole('heading', { name: 'Transfer Stock' }).waitFor();
  await page.getByRole('combobox', { name: 'Target Location', exact: true }).click();
  await page
    .getByRole('listbox', { name: 'Target Location' })
    .getByRole('option', { name: /Cable Bin A/ })
    .click();
  await page
    .locator('sm-modal[open]')
    .getByRole('button', { name: 'Transfer', exact: true })
    .click();
  await page.getByRole('heading', { name: 'Transfer Stock' }).waitFor({ state: 'hidden' });
  expect(
    db.get<{ quantity: number }>(`SELECT quantity FROM bulk_stock WHERE id = 'bs-xlr-shop'`)
      ?.quantity,
  ).toBe(12);

  // CUJ-5: Barcode Jump + Live Photo Upload -> Assets batch -> Print Labels handoff -> Report Issue -> 00011
  await topSearch.fill('00001');
  await topSearch.press('Enter');
  await page.getByRole('heading', { name: '00001' }).waitFor();
  expect(new URL(page.url()).pathname).toBe('/u/00001');
  // Upload real unit photo + admin-only receipt PDF (used in CUJ-12c to verify crew receipt redaction)
  await page.locator('sm-unit-sidebar input[type="file"]').setInputFiles({
    name: 'everse-front.png',
    mimeType: 'image/png',
    buffer: buildSamplePng(),
  });
  await page.getByText('everse-front.png', { exact: true }).waitFor();
  await page.locator('sm-unit-sidebar').getByLabel('Attachment kind').selectOption('receipt');
  await page.locator('sm-unit-sidebar input[type="file"]').setInputFiles({
    name: 'everse-receipt.pdf',
    mimeType: 'application/pdf',
    buffer: buildSampleManualPdf(),
  });
  await page.getByText('everse-receipt.pdf', { exact: true }).waitFor();
  await snap('cuj05-barcode-jump');

  await nav()
    .getByRole('button', { name: /Assets \(Units\)/ })
    .click();
  await page.getByRole('heading', { name: /All Assets/ }).waitFor();
  await page.getByLabel('Select 00001').check();
  await page.getByLabel('Select 00002').check();
  await page.getByRole('button', { name: 'Print Labels' }).waitFor();
  await snap('cuj05-assets');

  // Verify Assets -> Labels deep-link handoff preserves batch selection
  await page.getByRole('button', { name: 'Print Labels' }).click();
  await page.getByLabel('Label print layout').waitFor();
  await expect(page.getByRole('button', { name: 'Print 2 Labels' })).toBeEnabled();

  await nav()
    .getByRole('button', { name: /Assets \(Units\)/ })
    .click();
  await page.getByText('00002', { exact: true }).click();
  await page.getByRole('heading', { name: '00002' }).waitFor();
  await page.getByRole('button', { name: '+ Report Issue' }).click();
  await page.getByLabel('Issue Title').fill('Crackling HF compression driver');
  await page.getByLabel('Severity').selectOption('blocking');
  await page.getByLabel('Details').fill('Distorts above -6 dB during soundcheck');
  await snap('cuj05-unit-report-issue');
  await page.getByRole('button', { name: 'Submit Issue' }).click();
  await expect(page.getByText('Needs Repair', { exact: true }).first()).toBeVisible();
  await snap('cuj05-unit-needs-repair');

  await nav()
    .getByRole('button', { name: /Assets \(Units\)/ })
    .click();
  await page.getByText('00011', { exact: true }).click();
  await page.getByRole('heading', { name: '00011' }).waitFor();
  await expect(page.getByText('Current Location', { exact: true })).toBeVisible();
  await snap('cuj05-unit-readonly');

  await page.getByRole('button', { name: 'Edit Unit' }).click();
  await page.locator('#u-order').fill('SW-2026-9910');
  await page.locator('#u-pdate').fill('2026-03-01');
  await snap('cuj05-unit-edit');
  await page.getByRole('button', { name: 'Save Unit' }).first().click();
  await page.getByRole('button', { name: 'Edit Unit' }).waitFor();
  await expect(page.getByText('SW-2026-9910', { exact: true })).toBeVisible();

  // CUJ-6: Containers (expand nested bulk + REAL Move submit + restore) & Code128 Labels + Avery 5160 print
  await nav()
    .getByRole('button', { name: /Containers & Labels/ })
    .click();
  await page.getByRole('heading', { name: /Containers/ }).waitFor();
  await page.getByRole('button', { name: /4 bulk/ }).click();
  await snap('cuj06-containers');

  // REAL Move submit (testing non-container attachable parent 00002!) + restore back to 00001
  const bagRow = page.locator('.node-card', { hasText: '00003' }).first();
  await bagRow.getByRole('button', { name: 'Move' }).click();
  await page.getByRole('heading', { name: /Move 00003/ }).waitFor();
  await page.getByRole('combobox', { name: /Parent Container \/ Unit/ }).click();
  await page
    .getByRole('listbox', { name: /Parent Container \/ Unit/ })
    .getByRole('option', { name: /00002/ })
    .click();
  await snap('cuj06-container-move-modal');
  await page.getByRole('button', { name: 'Save Placement' }).click();
  await page.getByRole('heading', { name: /Move 00003/ }).waitFor({ state: 'hidden' });
  expect(
    db.get<{ parent_unit_id: string | null }>(
      `SELECT parent_unit_id FROM asset_units WHERE id = 'u-bag1'`,
    )?.parent_unit_id,
  ).toBe('u-ev2');
  // Move 00003 back onto 00001 so CUJ-9 packs 00001 + attached 00003 cleanly
  await page
    .locator('.node-card', { hasText: '00003' })
    .first()
    .getByRole('button', { name: 'Move' })
    .click();
  await page.getByRole('combobox', { name: /Parent Container \/ Unit/ }).click();
  await page
    .getByRole('listbox', { name: /Parent Container \/ Unit/ })
    .getByRole('option', { name: /00001/ })
    .click();
  await page.getByRole('button', { name: 'Save Placement' }).click();
  await page.getByRole('heading', { name: /Move 00003/ }).waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: 'Printable Code128 Labels' }).click();
  await page.getByLabel('Label print layout').waitFor();
  await expect(page.getByRole('button', { name: 'Print 0 Labels' })).toBeDisabled();
  await page.getByLabel('Include label for 00001').check();
  await page.getByLabel('Include label for 00005').check();
  await page.getByLabel('Include label for 00010').check();
  await expect(page.getByRole('button', { name: 'Print 3 Labels' })).toBeEnabled();
  await snap('cuj06-labels');
  await page.getByLabel('Label print layout').selectOption('avery5160');
  await page.emulateMedia({ media: 'print' });
  await snapFull('cuj06-labels-avery5160-print');
  await page.emulateMedia({ media: 'screen' });

  // CUJ-7: Kits (Pin preservation on edit, Create New Kit, Confirmed Delete)
  await nav().getByRole('button', { name: /^Kits/ }).click();
  await page.getByRole('heading', { name: /Kits/ }).waitFor();
  await expect(page.getByRole('button', { name: 'Pin: 00005' })).toBeVisible();
  await snap('cuj07-kits');

  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await page.getByRole('heading', { name: 'Edit Gear Kit' }).waitFor();
  await snap('cuj07-kit-edit-modal');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await page.getByRole('heading', { name: 'Edit Gear Kit' }).waitFor({ state: 'hidden' });
  await expect(page.getByRole('button', { name: 'Pin: 00005' })).toBeVisible();
  expect(
    db.get<{ pinned_unit_id: string | null }>(
      `SELECT pinned_unit_id FROM kit_items WHERE kit_id = 'kit-acoustic' AND model_id = 'mod-sq5'`,
    )?.pinned_unit_id,
  ).toBe('u-sq5');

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

  const duoCard = page.locator('.card', { hasText: 'Vocal Duo Mic Pack' });
  await duoCard.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('heading', { name: /Delete Gear Kit/i }).waitFor();
  await page.getByRole('button', { name: 'Delete Kit' }).click();
  await expect(page.getByText('Vocal Duo Mic Pack', { exact: true })).toHaveCount(0);
}
