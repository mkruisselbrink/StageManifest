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

import type { CujDomainSuiteDoc } from './cuj-spec.js';
import { expect, type Page } from '@playwright/test';
import type { DatabaseAdapter } from '@stagemanifest/server';
import {
  buildSampleManualPdf,
  buildSamplePng,
  buildSampleWssSpeakerJson,
  seedCujDatabase,
} from './cuj-seed.js';
import { buildSampleMultiBoxGllBuffer } from './cuj-embedded-speakersim.js';

/** Context passed into each CUJ journey module. */
export interface CujRunnerContext {
  readonly page: Page;
  readonly baseUrl: string;
  readonly db: DatabaseAdapter;
  readonly hasLiveWebStagePlot?: boolean;
  readonly hasLiveWebSpeakerSim?: boolean;
  readonly snap: (name: string) => Promise<void>;
  readonly snapFull: (name: string) => Promise<void>;
}

/** Co-located CUJ documentation spec rendered to `docs/cujs/inventory.md`. */
export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'inventory',
  title: 'Inventory, Catalog, Cables, Assets & Containers',
  summary:
    'First-run bootstrap, sign-in, dashboard triage, category-aware catalog browsing, model onboarding & acoustic profiles, unified cables/snakes & bulk stock, barcode jump, serialized unit detail, and hierarchical containers/Code128 labels.',
  scriptPath: 'docs/scripts/cuj-inventory.ts',
  journeys: [
    {
      id: 'CUJ-1',
      title: 'First-Run Bootstrap, Sign-In & Dashboard Triage',
      routes: '`/`',
      steps: [
        'Visiting a fresh instance with zero users renders the wrapped CLI admin bootstrap command with a **Copy command** button and disabled sign-in controls (`No users configured yet.`).',
        'Once users exist, unauthenticated visits render the Sign-In card.',
        'Signing in lands on the **Inventory Dashboard** with 6 KPI cards (`Assets (Units)`, `Models`, `Categories`, `Bulk & Consumables`, `Active Events`, `Open Issues`), a keyboard-accessible sortable **Categories Overview** table with humanized Schema badges, clickable **Metadata & Directory** links, **Upcoming Events** formatted in the configured `INSTANCE_TIMEZONE`, and **Recent Activity**.',
      ],
      shots: [
        {
          shot: 'cuj01-first-run',
          caption: 'CUJ-1a First-Run 0-User Bootstrap Screen',
        },
        {
          shot: 'cuj01-login',
          caption: 'CUJ-1b Sign-In Screen',
        },
        {
          shot: 'cuj01-dashboard',
          caption: 'CUJ-1c Inventory Dashboard',
        },
      ],
    },
    {
      id: 'CUJ-2',
      title: 'Browsing, Filtering & Comparing Gear in Catalog',
      routes: '`/catalog`',
      steps: [
        'Drilling into **Mixers & Interfaces** hides the redundant `CATEGORY` column, swaps generic `Specs` for `Preamps`, `Inputs` (`16 Mono / 3 Stereo`), `Outputs`, and `USB / Rec`, and surfaces `<sm-spec-filter-bar>` facets.',
        'Switching to **Cables** facets directly on `specs.interconnect` (**Signal**, **Connector**, **Length**) with clean `Signal` and `Interconnect` columns and proper singular/plural counts (`1 unit`).',
        'Applying a **Length** facet (`30 ft`) filters the Cables table live to `Little Bro 6x2 30ft Snake` and surfaces a `Clear (1)` reset control.',
        'Filtering to **Lenses** swaps the spec columns to `Mount`, `Focal Length` (`50 mm` primes & `24–105 mm` zooms), `Aperture` (`f/1.4`, `f/4`, `f/3.5–5.6`), and `Filter / IS` (`77 mm · IS`); filtering to **Cameras** shows `Mount`, `Sensor` (`Full Frame · 30.4 MP`, `MFT · 8.3 MP`), `Video` (`4K · 60 fps`), and `Media` (`CF, SD`, `USB-C SSD`).',
        'Switching to **Grid** mode displays catalog models as scannable equipment cards with unit/bulk totals, weights, and optical/video spec chips, and entering free text (`Everse`) in the top header bar filters the catalog live (`/catalog?q=Everse`).',
      ],
      shots: [
        {
          shot: 'cuj02-catalog-mixers',
          caption: 'CUJ-2a Catalog Filtered to Mixers & Interfaces',
        },
        {
          shot: 'cuj02-catalog-cables',
          caption: 'CUJ-2b Catalog Filtered to Cables',
        },
        {
          shot: 'cuj02-catalog-facet-applied',
          caption: 'CUJ-2c Catalog with Applied Length Facet (30 ft)',
        },
        {
          shot: 'cuj02-catalog-lenses',
          caption: 'CUJ-2d Catalog Filtered to Lenses (Focal Length, Aperture & Filter/IS)',
        },
        {
          shot: 'cuj02-catalog-cameras',
          caption: 'CUJ-2e Catalog Filtered to Cameras (Sensor, Video & Media)',
        },
        {
          shot: 'cuj02-catalog-grid',
          caption: 'CUJ-2f Catalog Grid View',
        },
      ],
    },
    {
      id: 'CUJ-3',
      title: 'Onboarding, Inspecting & Documenting a Model',
      routes: '`/models/:id`',
      steps: [
        'Clicking **+ Add Model** opens the streamlined creation modal with **Category → Tracking Mode** auto-sync, a live preview of category **Default Physical I/O Ports** (such as `1× Mic Out (XLR 3-pin Male)` on `Microphones`), a single-control searchable **Manufacturer** combobox, optional **Model Name** (auto-suggested from `<Manufacturer> <Part #>` such as `Shure BETA52A` or from inline cable details when `Cables` is selected), collapsible **Additional Details (Optional)** (Cost, Weight, Container, Notes) and **Initial Inventory (Optional)**, and **Save & Configure →** (`Shure Beta 52A Kick Mic` / `BETA52A` navigates directly into `/models/:id?tab=specs&edit=1`, where the `Microphones` category\'s default `1× Output · Mic Out · XLR 3-pin Male` port is pre-seeded and the collapsed-by-default **Physical I/O Ports** editor supports in-place row **Edit**, connector-first **Connector → Signal Types** token combobox with sensible per-connector defaults like `XLR / 1/4" Combo Jack` → Mic/Line + Instrument, and numbered channel banks like `In 5–8`).',
        "Clicking **+ Add Unit** opens **Add Serialized Unit** with a live next-tag placeholder (`Auto (next: TMP-0001)`), **Quantity** batch creation (`1..50`), **Custom Name / Label** (`Beta 52A #1`), container-first **Parent Container** combobox, and collapsible **Purchase Details** (`B52-9001` created live, updating `Units (1)`, followed by opening and cancelling the `Archive / Delete` confirmation dialog so the unpriced Beta 52A remains for CUJ-11's Valuation audit).",
        'Clicking any model opens a clean **Read-Only Overview** first (Model Summary, single Interconnect card, Event Readiness / Ports & Readiness—omitting hardware ports on cable models and auto-deriving cable capabilities from Interconnect—plus Manuals & Files) with unified **Edit Model** and modal-backed **+ Add Unit** actions in the hero header.',
        'Clicking **Edit Model** on Overview switches into the editable metadata form with a single **Cancel / Save Changes** action bar, searchable `<sm-manufacturer-picker>`, and locked **Tracking Mode** whenever units, bulk pools, or kits reference the model (saved live).',
        'Opening the **Units** tab lists serialized units (with inherited container/location paths) or bulk stock pools (with inline `−1`/`+1` and **+ Add / Adjust Stock Pool**).',
        'Uploading a PDF manual (`everse-8-user-manual.pdf`), raster **Frequency Response** & **Polar Pattern** charts (with inline admin reclassification), a binary `.gll` file (`GLL Data (.gll)`), and a `.wss-speaker.json` profile on **Files & Acoustics** renders the attachments manager, inline **Acoustic Reference Charts** side-by-side preview card, and `<sm-model-acoustics-card>` (live `?view=speaker-card` iframe or Mode 2 `<sbus-speaker-acoustics-card>` fallback) without hijacking the model hero photo, applying acoustic specs directly to the model via **Apply Specs to Model**.',
      ],
      shots: [
        {
          shot: 'cuj03-add-model-modal',
          caption: 'CUJ-3a Add Equipment Model Modal',
        },
        {
          shot: 'cuj03-model-ports-editor',
          caption: 'CUJ-3b Model Physical I/O Ports Editor (Signal-First & Named Port)',
        },
        {
          shot: 'cuj03-add-unit-modal',
          caption: 'CUJ-3c Add Serialized Unit Modal',
        },
        {
          shot: 'cuj03-model-readonly',
          caption: 'CUJ-3d Model Detail Read-Only Overview',
        },
        {
          shot: 'cuj03-model-edit-overview',
          caption: 'CUJ-3e Model Detail Edit Overview Mode',
        },
        {
          shot: 'cuj03-model-units-tab',
          caption: 'CUJ-3f Model Detail Units Tab',
        },
        {
          shot: 'cuj03-model-files-acoustics',
          caption: 'CUJ-3g Model Files & Acoustics Live PDF + WSS Upload',
        },
      ],
    },
    {
      id: 'CUJ-4',
      title: 'Defining & Stocking Cables, Snakes & Bulk/Consumable Stock',
      routes: '`/models/:id`, `/bulk`',
      steps: [
        'Opening **+ Add Model** while filtered to `Cables` embeds `<sm-interconnect-editor>` directly with a connector-first flow (picking `HDMI Plug (Male)` on End A auto-mirrors End B to `HDMI Plug (Male)`, auto-fills `HDMI` in the compact **Signal Types** token combobox, filters incompatible audio signals out of the dropdown, and auto-suggests `HDMI Cable 10 ft` when **Model Name** is left blank). Clicking **Edit Model** on **AV Specs & Readiness** opens the unified `<sm-interconnect-editor>` (**Cable / Fanout (flying lead)** vs **Box / Panel (chassis mount)** ends with smart opposite-end mirroring, compact single-row **Signal Types** token combobox paired alongside the preferred-unit length input and **Coiled cable** checkbox updating the summary live, auto-derived readiness status, sticky top **Cancel** / **Save Specs & Rules** bar, hidden redundant `Physical I/O Ports`, and manual readiness overrides tucked inside a collapsible `<details>` disclosure).',
        'Saving exits edit mode on **AV Specs & Readiness** with a non-blocking toast, and switching to **Overview** confirms the persisted `30 ft coiled` interconnect summary.',
        '**Bulk & Consumables** (`/bulk`) shows clickable model links, multi-pool model totals (`Model total: 16 across 2 pools`), humanized `Bulk` and `Consumable` (`Black Gaffer Tape 2"`) badges, inline direct quantity inputs + `−1` / `+1`, **+ Add / Adjust Stock Pool** modal (live existing-pool detection with **Add (`+`)** vs **Set exact (`=`)** toggle and `"12 → 14"` preview), and validated **Transfer Stock** modal (source summary banner + segmented destination picker, submitted and verified live).',
      ],
      shots: [
        {
          shot: 'cuj04-add-cable-modal',
          caption: 'CUJ-4a Add Cable Model Modal with Smart HDMI Defaults & Auto-Naming',
        },
        {
          shot: 'cuj04-interconnect-editor',
          caption: 'CUJ-4b Unified Interconnect Editor',
        },
        {
          shot: 'cuj04-interconnect-saved',
          caption: 'CUJ-4c Saved Interconnect Persisted on Model Overview',
        },
        {
          shot: 'cuj04-bulk-stock',
          caption: 'CUJ-4d Bulk & Consumable Stock Table',
        },
        {
          shot: 'cuj04-bulk-add-modal',
          caption: 'CUJ-4e Add / Set Bulk Stock Pool Modal',
        },
        {
          shot: 'cuj04-bulk-transfer-modal',
          caption: 'CUJ-4f Transfer Bulk Stock Modal',
        },
      ],
    },
    {
      id: 'CUJ-5',
      title: 'Barcode Jump, Assets Power Table, Unit Detail, Report Issue & Spec Overrides',
      routes: '`/assets`, `/u/:tag`',
      steps: [
        'Entering asset tag `00001` in the persistent top-bar **Scan tag or search catalog…** input jumps directly to `/u/00001` (`EV Everse 8 Powered Speaker · Everse 8 #1`) with its attached tote bag (`00003`, humanized `Attached` badge), live photo upload (`everse-front.png`), and humanized `Main / FOH` role.',
        '**All Assets** (`/assets`) supports keyboard-accessible sorting, hierarchical location filters, humanized container mount badges (`Attached`, `Mounted`), **Select All**, batch status updates, and verified batch **Print Labels** deep-link handoff.',
        'Clicking **+ Report Issue** on `00002` opens the **Report Unit Issue** modal; submitting a `Blocking` issue (`Crackling HF compression driver`) immediately marks `00002` as `Needs Repair` and displays the open blocking issue card with inline **Resolve**.',
        'Viewing `00011` renders the **Read-Only Unit View** separating stored condition (`Available`) from **Current Location** (`In Container` + `Inside RF Rack A` + `Home`), with inline Code128 barcode, humanized `Mic Receiver` & `Mounted` badges, highlighted `unit` RF overrides, and collapsible **Activity Timeline**.',
        'Clicking **Edit Unit** disables inherited `Home Location` while nested, uses single-control searchable comboboxes for cycle-guarded Parent Container and Supplier, syncs `unitSystem` on weight override (`Inherit from model`), and shows humanized inherited hints on **Unit Spec Overrides**.',
      ],
      shots: [
        {
          shot: 'cuj05-barcode-jump',
          caption: 'CUJ-5a Top-Bar Barcode Jump to Unit 00001',
        },
        {
          shot: 'cuj05-assets',
          caption: 'CUJ-5b All Assets Table with Batch Selection',
        },
        {
          shot: 'cuj05-unit-report-issue',
          caption: 'CUJ-5c Unit Detail Report Blocking Issue Modal',
        },
        {
          shot: 'cuj05-unit-needs-repair',
          caption: 'CUJ-5d Unit 00002 Marked Needs Repair Post-Issue',
        },
        {
          shot: 'cuj05-unit-readonly',
          caption: 'CUJ-5e Unit Detail Read-Only View (00011)',
        },
        {
          shot: 'cuj05-unit-edit',
          caption: 'CUJ-5f Unit Detail Edit Mode (00011)',
        },
      ],
    },
    {
      id: 'CUJ-6',
      title: 'Organizing Containers, Racks & Configurable Code128 Labels',
      routes: '`/containers`',
      steps: [
        'Hierarchical container tree starts collapsed by default with per-container disclosure toggles (`▸`/`▾`) and a top-level **Expand All** / **Collapse All** control that expand or collapse both child units and bulk pools together, auto-expanding matching containers during search, alongside clickable unit links, child/bulk count badges, humanized `Attached` / `Mounted` badges, and weight/value rollups.',
        'Clicking **Move** on any unit opens the **Move Placement** modal displaying full tag + name (`Move 00003 · Everse 8 Bag #1`) with cycle-guarded `<sm-unit-picker>` supporting both containers and attachable units (`00003` moved live onto `00002` and verified).',
        'Opening a container unit (`RF Rack A`) from `/containers` displays its unified **Contents / Children** sidebar powered by `getContainerNode` (listing both serialized child units like `00011` and positive-quantity bulk pools like `XLR Cable` `×4 Bulk` with rolled-up loaded weight), a contextual **← Back to Containers** button, and a **Manage Bulk →** handoff to `/bulk?holder=unit:<id>` pre-filtered to that container.',
        '**Printable Code128 Labels** starts with **zero labels selected** by default when opened directly (preserving pre-selection from Assets batch Print Labels and across filter changes), renders uniform-height cards with custom unit subtitles, and supports **Standard Grid**, **Avery 5160** (verified full-page `@media print` 3×10 layout), and **Thermal Roll** print layouts.',
      ],
      shots: [
        {
          shot: 'cuj06-containers',
          caption: 'CUJ-6a Containers & Racks Tree with Expanded Contents (Units & Bulk)',
        },
        {
          shot: 'cuj06-container-move-modal',
          caption: 'CUJ-6b Container Move Placement Modal',
        },
        {
          shot: 'cuj06-container-unit-contents',
          caption: 'CUJ-6c Container Unit Detail Showing Serialized Children & Bulk Contents',
        },
        {
          shot: 'cuj06-labels',
          caption: 'CUJ-6d Configurable Code128 Label Sheet',
        },
        {
          shot: 'cuj06-labels-avery5160-print',
          caption: 'CUJ-6e Avery 5160 Code128 Labels Print Layout (@media print)',
        },
      ],
    },
  ],
};

/** Executes CUJ-1 through CUJ-7 with real mutating UI interactions. */
export async function runInventoryJourneys(c: CujRunnerContext): Promise<void> {
  const { page, baseUrl, db, hasLiveWebSpeakerSim, snap, snapFull } = c;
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

  const selectComboOption = async (label: string, optionName: string) => {
    await page.getByRole('combobox', { name: label, exact: true }).click();
    await page
      .getByRole('listbox', { name: label })
      .getByRole('option', { name: optionName, exact: true })
      .click();
  };

  await selectComboOption('Filter by category', 'Cables');
  await snap('cuj02-catalog-cables');

  await page.getByLabel('Length', { exact: true }).selectOption('30');
  await expect(page.locator('table').getByText('Little Bro 6x2 30ft Snake')).toBeVisible();
  await expect(page.locator('table').getByText('XLR Cable 25 ft')).toHaveCount(0);
  await snap('cuj02-catalog-facet-applied');

  await page.getByRole('button', { name: 'Reset filters' }).click();

  // Seed representative Lens and Camera models to verify dedicated optical/sensor columns & chips
  const nowCuj2 = '2026-06-01T00:00:00.000Z';
  db.run(
    `INSERT OR IGNORE INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, sort_order)
     VALUES
       ('cat-cuj02-lens', 'lenses', 'Lenses', 'lens', 'serialized', 80),
       ('cat-cuj02-cam', 'cameras', 'Cameras', 'camera', 'serialized', 81)`,
  );
  db.run(
    `INSERT OR IGNORE INTO item_models
       (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, is_public,
        default_replacement_cost_cents, weight_grams, image_attachment_id, wss_builtin_speaker_id,
        specs_json, ports_json, requirements_json, provides_json, provides_internally_json,
        enrichment_status, archived_at, notes, created_at, updated_at)
     VALUES
       ('mod-cuj02-lens-prime', 'canon-ef-50-14', 'Canon EF 50mm f/1.4 USM', 'EF 50mm f/1.4', NULL, 'cat-cuj02-lens', 'serialized', 0, 0,
        39900, 290, NULL, NULL,
        '{"schemaVersion":1,"custom":{},"lensMount":"Canon EF","frameSize":"Full Frame","focalLengthMinMm":50,"focalLengthMaxMm":50,"maxApertureWide":1.4,"maxApertureTele":1.4,"imageStabilized":false,"filterThreadMm":58}',
        '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
        'verified', NULL, '', ?, ?),
       ('mod-cuj02-lens-zoom', 'canon-ef-24-105-4l', 'Canon EF 24-105mm f/4L IS USM', 'EF 24-105mm f/4L', NULL, 'cat-cuj02-lens', 'serialized', 0, 0,
        109900, 670, NULL, NULL,
        '{"schemaVersion":1,"custom":{},"lensMount":"Canon EF","frameSize":"Full Frame","focalLengthMinMm":24,"focalLengthMaxMm":105,"maxApertureWide":4,"maxApertureTele":4,"imageStabilized":true,"filterThreadMm":77}',
        '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
        'verified', NULL, '', ?, ?),
       ('mod-cuj02-lens-var', 'canon-efm-18-55', 'Canon EF-M 18-55mm f/3.5-5.6 IS STM', 'EF-M 18-55mm', NULL, 'cat-cuj02-lens', 'serialized', 0, 0,
        29900, 210, NULL, NULL,
        '{"schemaVersion":1,"custom":{},"lensMount":"Canon EF-M","frameSize":"APS-C","focalLengthMinMm":18,"focalLengthMaxMm":55,"maxApertureWide":3.5,"maxApertureTele":5.6,"imageStabilized":true,"filterThreadMm":52}',
        '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
        'verified', NULL, '', ?, ?),
       ('mod-cuj02-cam-cinema', 'bmd-micro-studio-4k-g2', 'Blackmagic Micro Studio Camera 4K G2', 'CINSTUDMFT/UHD/MRG2', NULL, 'cat-cuj02-cam', 'serialized', 0, 0,
        99500, 300, NULL, NULL,
        '{"schemaVersion":1,"custom":{},"lensMount":"MFT","frameSize":"MFT","megapixels":8.3,"maxVideoResolution":"4K","maxVideoFps":60,"dynamicRangeStops":13,"ibis":false,"mediaTypes":["USB-C SSD"]}',
        '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
        'verified', NULL, '', ?, ?),
       ('mod-cuj02-cam-stills', 'canon-eos-5d-iv', 'Canon EOS 5D Mark IV', 'EOS 5D Mark IV', NULL, 'cat-cuj02-cam', 'serialized', 0, 0,
        249900, 890, NULL, NULL,
        '{"schemaVersion":1,"custom":{},"lensMount":"Canon EF","frameSize":"Full Frame","megapixels":30.4,"maxVideoResolution":"4K","maxVideoFps":30,"dynamicRangeStops":13.6,"ibis":false,"mediaTypes":["CF","SD"]}',
        '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
        'verified', NULL, '', ?, ?)`,
    nowCuj2,
    nowCuj2,
    nowCuj2,
    nowCuj2,
    nowCuj2,
    nowCuj2,
    nowCuj2,
    nowCuj2,
    nowCuj2,
    nowCuj2,
  );
  await page.reload();
  await page.getByRole('heading', { name: 'Equipment Catalog' }).waitFor();

  await selectComboOption('Filter by category', 'Lenses');
  await expect(page.getByRole('columnheader', { name: 'Focal Length' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Aperture' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Filter / IS' })).toBeVisible();
  await expect(page.locator('table').getByText('24–105 mm')).toBeVisible();
  await expect(page.locator('table').getByText('f/3.5–5.6')).toBeVisible();
  await expect(page.locator('table').getByText('77 mm · IS')).toBeVisible();
  await snap('cuj02-catalog-lenses');

  await selectComboOption('Filter by category', 'Cameras');
  await expect(page.getByRole('columnheader', { name: 'Sensor' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Video' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Media' })).toBeVisible();
  await expect(page.locator('table').getByText('Full Frame · 30.4 MP')).toBeVisible();
  await expect(page.locator('table').getByText('4K · 60 fps')).toBeVisible();
  await expect(page.locator('table').getByText('USB-C SSD')).toBeVisible();
  await snap('cuj02-catalog-cameras');

  // Clean up temporary lens/camera rows so downstream CUJ counts remain unchanged
  db.run(`DELETE FROM item_models WHERE id LIKE 'mod-cuj02-%'`);
  db.run(`DELETE FROM categories WHERE id IN ('cat-cuj02-lens', 'cat-cuj02-cam')`);
  await page.reload();
  await page.getByRole('heading', { name: 'Equipment Catalog' }).waitFor();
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
  await selectComboOption('Category', 'Microphones');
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
    /TMP-0001/,
  );
  await expect(page.getByRole('combobox', { name: 'Home Location', exact: true })).toHaveValue(
    'Main Warehouse',
  );
  await page.getByLabel('Custom Name / Label').fill('Beta 52A #1');
  await page.getByLabel('Serial Number').fill('B52-9001');
  await snap('cuj03-add-unit-modal');
  await page.getByRole('button', { name: 'Save Unit' }).click();
  await page.getByRole('heading', { name: 'Add Serialized Unit' }).waitFor({ state: 'hidden' });
  await expect(page.getByRole('tab', { name: 'Units (1)' })).toBeVisible();

  // Verify destructive Archive Model confirmation dialog (model has 1 unit -> Archive)
  await page.getByRole('button', { name: 'Archive Model' }).click();
  await page.getByRole('heading', { name: /Archive Model/i }).waitFor();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  // CUJ-3b & CUJ-4a: Add Cable smart defaults + auto-name, then Cable Read-Only -> Interconnect Editor -> Post-Save
  await nav()
    .getByRole('button', { name: /Catalog \(Models\)/ })
    .click();
  await selectComboOption('Filter by category', 'Cables');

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

  await page.getByRole('tab', { name: 'AV Specs & Readiness' }).click();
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
  await page.getByRole('tab', { name: 'Overview', exact: true }).click();
  await expect(page.locator('sm-interconnect-editor [aria-label*="30 ft coiled"]')).toBeVisible();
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

  await page.getByRole('tab', { name: 'Units (2)' }).click();
  await snap('cuj03-model-units-tab');

  await page.getByRole('tab', { name: /Files & Acoustics/ }).click();
  // Generate realistic synthetic FR and polar chart PNGs via offscreen canvas for crisp visual verification
  const frChartPng = Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 260;
      const g = c.getContext('2d')!;
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, c.width, c.height);
      g.strokeStyle = '#e2e8f0';
      g.lineWidth = 1;
      for (let x = 50; x <= 450; x += 50) {
        g.beginPath();
        g.moveTo(x, 28);
        g.lineTo(x, 224);
        g.stroke();
      }
      for (let y = 40; y <= 220; y += 36) {
        g.beginPath();
        g.moveTo(50, y);
        g.lineTo(450, y);
        g.stroke();
      }
      g.strokeStyle = '#2563eb';
      g.lineWidth = 3;
      g.beginPath();
      const pts: [number, number][] = [
        [50, 195],
        [90, 130],
        [140, 108],
        [210, 104],
        [290, 100],
        [360, 94],
        [410, 112],
        [450, 185],
      ];
      pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
      g.stroke();
      g.fillStyle = '#0f172a';
      g.font = 'bold 14px sans-serif';
      g.fillText('Frequency Response (60 Hz – 18.5 kHz, ±3 dB)', 50, 20);
      g.font = '11px sans-serif';
      g.fillStyle = '#475569';
      g.fillText('50 Hz', 42, 244);
      g.fillText('200 Hz', 130, 244);
      g.fillText('1 kHz', 235, 244);
      g.fillText('5 kHz', 338, 244);
      g.fillText('20 kHz', 420, 244);
      return c.toDataURL('image/png').split(',')[1]!;
    }),
    'base64',
  );
  const polarChartPng = Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 260;
      const g = c.getContext('2d')!;
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, c.width, c.height);
      const cx = 240;
      const cy = 140;
      g.strokeStyle = '#cbd5e1';
      g.lineWidth = 1;
      for (const r of [30, 60, 92]) {
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.stroke();
      }
      g.strokeStyle = '#0f766e';
      g.lineWidth = 3;
      g.beginPath();
      for (let deg = 0; deg <= 360; deg += 5) {
        const rad = (deg * Math.PI) / 180;
        const r = 46 * (1 + Math.cos(rad - Math.PI / 2));
        const x = cx + r * Math.cos(rad);
        const y = cy + r * Math.sin(rad);
        if (deg === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.stroke();
      g.fillStyle = '#0f172a';
      g.font = 'bold 14px sans-serif';
      g.fillText('Polar Directivity (1 kHz Cardioid / 100° × 100°)', 82, 22);
      g.font = '11px sans-serif';
      g.fillStyle = '#475569';
      g.fillText('0°', cx - 6, 40);
      g.fillText('180°', cx - 12, 248);
      return c.toDataURL('image/png').split(',')[1]!;
    }),
    'base64',
  );

  await page.getByLabel('Attachment kind').selectOption('manual_pdf');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'everse-8-user-manual.pdf',
    mimeType: 'application/pdf',
    buffer: buildSampleManualPdf(),
  });
  await page.getByText('everse-8-user-manual.pdf', { exact: true }).waitFor();
  // Upload FR chart initially as photo, then reclassify inline to frequency_response_chart
  await page.getByLabel('Attachment kind').selectOption('photo');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'everse-8-fr-plot.png',
    mimeType: 'image/png',
    buffer: frChartPng,
  });
  await page.getByText('everse-8-fr-plot.png', { exact: true }).waitFor();
  await page.getByLabel('Reclassify everse-8-fr-plot.png').selectOption('frequency_response_chart');
  await page
    .getByRole('region', { name: 'Notifications' })
    .getByText('Attachment type updated')
    .waitFor();
  await page.getByLabel('Attachment kind').selectOption('polar_pattern_chart');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'everse-8-polar-pattern.png',
    mimeType: 'image/png',
    buffer: polarChartPng,
  });
  await page
    .locator('sm-attachment-manager')
    .getByText('everse-8-polar-pattern.png', { exact: true })
    .waitFor();
  await page.getByLabel('Attachment kind').selectOption('gll_data');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'ev-everse-8.gll',
    mimeType: 'application/octet-stream',
    buffer: buildSampleMultiBoxGllBuffer('EV Everse 8', 'Electro-Voice'),
  });
  await page.getByText('ev-everse-8.gll', { exact: true }).waitFor();
  await expect(page.getByRole('region', { name: 'Acoustic Reference Charts' })).toBeVisible();
  await page.getByLabel('Attachment kind').selectOption('wss_speaker');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'ev-everse-8.wss-speaker.json',
    mimeType: 'application/json',
    buffer: Buffer.from(buildSampleWssSpeakerJson(), 'utf-8'),
  });
  if (hasLiveWebSpeakerSim) {
    const cardFrame = page.frameLocator('sm-model-acoustics-card iframe');
    await cardFrame.locator('[data-testid="speaker-card-view"]').waitFor({ timeout: 15_000 });
    const sourceSelect = cardFrame.locator('[data-testid="speaker-card-source-select"]');
    await expect(sourceSelect).toBeVisible();
    const wssOptVal = await sourceSelect
      .locator('option')
      .evaluateAll((opts) =>
        opts
          .find((o) => o.textContent?.includes('ev-everse-8.wss-speaker.json'))
          ?.getAttribute('value'),
      );
    expect(wssOptVal).toBeTruthy();
    await sourceSelect.selectOption(wssOptVal!);
    await cardFrame.getByText(/121 dB/).waitFor();
    await cardFrame.locator('[data-testid="btn-apply-model-specs"]').click();
    await expect(cardFrame.locator('[data-testid="speaker-card-apply-status"]')).toContainText(
      'Cached on attachment',
    );
  } else {
    await expect(page.locator('sm-model-acoustics-card iframe')).toHaveCount(0);
    await expect(page.locator('sm-model-acoustics-card sbus-speaker-acoustics-card')).toBeVisible();
    await page
      .locator('sm-model-acoustics-card')
      .getByText(/121 dB/)
      .waitFor();
    await page
      .locator('sm-model-acoustics-card')
      .getByRole('button', { name: 'Apply Specs to Model' })
      .click();
    await page
      .getByRole('region', { name: 'Notifications' })
      .getByText('Applied acoustic specs to model')
      .waitFor();
  }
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
  const dismissToast = page.getByRole('button', { name: 'Dismiss notification' });
  if (await dismissToast.count()) await dismissToast.first().click();
  await snapFull('cuj03-model-files-acoustics');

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
  const batchPrintBtn = page.locator('.batch-bar').getByRole('button', { name: /Print 2 Labels/ });
  await batchPrintBtn.waitFor();
  await snap('cuj05-assets');

  // Verify Assets -> Labels deep-link handoff preserves batch selection
  await batchPrintBtn.click();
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

  // CUJ-6: Containers (unified expand/collapse + search auto-expand + REAL Move submit + restore) & standalone /labels Code128 sheet + Avery 5160 print
  await nav()
    .getByRole('button', { name: /^Containers/ })
    .click();
  await page.getByRole('heading', { name: 'Containers & Racks' }).waitFor();
  // Collapsed by default: nested child unit 00011 is hidden until expanded
  const rxRow = page.locator('.node-card', { hasText: '00011' }).first();
  await expect(rxRow).toBeHidden();
  await page.getByRole('button', { name: 'Expand All' }).click();
  await expect(rxRow).toBeVisible();
  await snap('cuj06-containers');

  // Verify Collapse All hides children again and search auto-expands matching containers
  await page.getByRole('button', { name: 'Collapse All' }).click();
  await expect(rxRow).toBeHidden();
  const containerSearch = page.getByRole('searchbox', { name: 'Search containers and contents' });
  await containerSearch.fill('00011');
  await expect(rxRow).toBeVisible();
  await containerSearch.fill('');
  await expect(rxRow).toBeHidden();
  await page.getByRole('button', { name: 'Expand All' }).click();
  await expect(rxRow).toBeVisible();

  // Verify attached-only accessory parents (e.g. speaker 00001 with attached tote 00003) are NOT shown as containers
  await expect(page.locator('.node-card', { hasText: '00003' })).toHaveCount(0);

  // REAL Move submit on a real container child (00011 mounted in RF Rack A) -> top-level -> restore
  await rxRow.getByRole('button', { name: 'Move' }).click();
  await page.getByRole('heading', { name: /Move 00011/ }).waitFor();
  await page.locator('#mv-kind').selectOption('stored');
  await snap('cuj06-container-move-modal');
  await page.getByRole('button', { name: 'Save Placement' }).click();
  await page.getByRole('heading', { name: /Move 00011/ }).waitFor({ state: 'hidden' });
  expect(
    db.get<{ mount_kind: string | null }>(
      `SELECT mount_kind FROM asset_units WHERE asset_tag = '00011'`,
    )?.mount_kind,
  ).toBe('stored');
  // Restore 00011 back to mounted
  await page
    .locator('.node-card', { hasText: '00011' })
    .first()
    .getByRole('button', { name: 'Move' })
    .click();
  await page.locator('#mv-kind').selectOption('mounted');
  await page.getByRole('button', { name: 'Save Placement' }).click();
  await page.getByRole('heading', { name: /Move 00011/ }).waitFor({ state: 'hidden' });

  // Open container unit detail (RF Rack A) -> verify unified Contents / Children (units + bulk), loaded weight, Manage Bulk handoff & contextual Back
  await page
    .locator('.node-card', { hasText: 'RF Rack A' })
    .locator('button.link-btn')
    .first()
    .click();
  await page.getByRole('heading', { name: /Contents \/ Children/ }).waitFor();
  await expect(page.getByRole('button', { name: '← Back to Containers' })).toBeVisible();
  const sidebar = page.locator('sm-unit-sidebar');
  await expect(sidebar).toContainText('00011');
  await expect(sidebar).toContainText('XLR Cable');
  await expect(sidebar).toContainText('×4 Bulk');
  await expect(sidebar).toContainText('Loaded weight:');
  await snap('cuj06-container-unit-contents');

  await sidebar.getByRole('button', { name: 'Manage Bulk →' }).click();
  await expect(page).toHaveURL(/\/bulk\?holder=unit%3A/);
  await expect(page.getByRole('heading', { name: 'Bulk & Consumable Stock' })).toBeVisible();
  await expect(page.locator('tbody')).toContainText('XLR Cable');

  // Contextual Back from Bulk -> RF Rack A Unit Detail -> Containers
  await page.goBack();
  await page.getByRole('heading', { name: /Contents \/ Children/ }).waitFor();
  await page.getByRole('button', { name: '← Back to Containers' }).click();
  await page.getByRole('heading', { name: 'Containers & Racks' }).waitFor();

  // Verify attached accessory unit detail (/u/00003) displays 'Attached' & 'Attached to' (not 'Inside')
  await page.goto(`${baseUrl}/u/00003`);
  await expect(page.getByText('Attached to Everse 8 #1', { exact: true })).toBeVisible();

  await nav()
    .getByRole('button', { name: /Assets \(Units\)/ })
    .click();
  await page.getByRole('button', { name: 'Print Labels' }).click();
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
