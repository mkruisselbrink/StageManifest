// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & Retina screenshot steps for CUJ-13:
 * Multi-hop Patch Devices, Stereo Pair + structured Shared Stand, Live Hardware
 * Validation & Row Details Modal, Festival Base + Clone Act + Changeover Matrix,
 * Cross-Act Peak Rollup & Pack List Sync + Two-Tier Cable Readiness handoff,
 * `@media print` Patch Sheet, On-Site Admin edit, Crew Offline Read-Only, Mobile
 * (`390×844`), and Dark Mode contrast.
 */

import type { CujDomainSuiteDoc } from './cuj-spec.js';
import { expect, type BrowserContext } from '@playwright/test';
import type { DatabaseAdapter } from '@stagemanifest/server';
import type { CujRunnerContext } from './cuj-inventory.js';

function seedPatchFixtures(db: DatabaseAdapter): void {
  const now = new Date().toISOString();
  db.run(
    `INSERT OR IGNORE INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, default_ports_json, sort_order)
     VALUES ('cat-stand', 'stands', 'Stands', 'stand', 'bulk', '{"schemaVersion":1,"items":[]}', 8)`,
  );

  const dx168Specs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    preampCount: 16,
    outputCount: 8,
  });
  const dx168Ports = JSON.stringify({
    schemaVersion: 1,
    items: [
      { direction: 'in', connector: 'xlr-3f', signal: 'audio-analog-mic-line', count: 16 },
      { direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 8 },
      {
        direction: 'bidirectional',
        connector: 'ethercon-f',
        signal: 'audio-digital-slink',
        count: 1,
      },
    ],
  });
  const km184Specs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    micType: 'Condenser',
    pickupPatterns: ['Cardioid'],
    formFactor: 'Small Diaphragm',
    phantomPowerRequired: true,
  });
  const catBoxSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    interconnect: {
      signalTypes: ['audio-analog-cat', 'audio-analog-mic-line'],
      lengthFt: 0,
      lengthM: 0,
      endA: { form: 'chassis', connectors: [{ connectorType: 'xlr-3f', count: 4 }] },
      endB: { form: 'chassis', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
    },
  });
  const cat6Specs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    interconnect: {
      signalTypes: ['audio-digital-slink', 'audio-analog-cat', 'network-ethernet'],
      lengthFt: 100,
      lengthM: 30.48,
      endA: { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
    },
  });
  const tallStandSpecs = JSON.stringify({ schemaVersion: 1, custom: {}, standType: 'tall_boom' });
  const xtallStandSpecs = JSON.stringify({ schemaVersion: 1, custom: {}, standType: 'extra_tall' });

  db.run(`INSERT OR IGNORE INTO item_models
    (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, default_replacement_cost_cents, weight_grams, specs_json, ports_json, requirements_json, provides_json, created_at, updated_at)
    VALUES
    ('mod-dx168', 'ah-dx168', 'Allen & Heath DX168 Stagebox', 'AH-DX168', 'mfr-ah', 'cat-mix', 'serialized', 0, 149900, 4800, '${dx168Specs}', '${dx168Ports}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-km184', 'neumann-km184', 'Neumann KM 184 Condenser', 'KM-184', NULL, 'cat-mic', 'serialized', 0, 84900, 80, '${km184Specs}', '{"schemaVersion":1,"items":[{"direction":"out","connector":"xlr-3m","signal":"audio-analog-mic-line","count":1}]}', '{"schemaVersion":1,"items":[{"kind":"xlr-cable","quantity":1}]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-catbox', 'cat-box-4ch', 'SoundTools CAT Box 4-Ch Send', 'CATBOX-F', NULL, 'cat-cab', 'serialized', 0, 14900, 450, '${catBoxSpecs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-cat6-100', 'cat6-100ft', 'Shielded Cat6 EtherCON 100 ft', 'CAT6-100', NULL, 'cat-cab', 'bulk', 0, 12900, 2100, '${cat6Specs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-stand-tall', 'km-210-9', 'K&M 210/9 Tall Boom Stand', '21090', NULL, 'cat-stand', 'bulk', 0, 8900, 3100, '${tallStandSpecs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[{"kind":"mic-stand","capacity":1}]}', '${now}', '${now}'),
    ('mod-stand-xtall', 'manfrotto-xtall', 'Manfrotto Extra-Tall Stand', '1004BAC', NULL, 'cat-stand', 'bulk', 0, 14500, 3000, '${xtallStandSpecs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[{"kind":"mic-stand","capacity":1}]}', '${now}', '${now}')`);

  db.run(`INSERT OR IGNORE INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, notes, updated_at) VALUES
    ('bs-cat6-100', 'mod-cat6-100', 'loc-shelf', NULL, 2, 'SLink / CAT trunks', '${now}'),
    ('bs-stand-tall', 'mod-stand-tall', 'loc-shop', NULL, 6, 'Stand bag A', '${now}'),
    ('bs-stand-xtall', 'mod-stand-xtall', 'loc-shop', NULL, 2, 'Orchestra mains', '${now}')`);

  db.run(`INSERT OR IGNORE INTO asset_units
    (id, model_id, asset_tag, name, serial, order_number, purchase_date, parent_unit_id, mount_kind, home_location_id, purchase_cost_cents, supplier_id, spec_overrides_json, status, created_at, updated_at)
    VALUES
    ('u-dx168-1', 'mod-dx168', '00041', 'FOH DX168', 'DX168-9001', NULL, NULL, NULL, NULL, 'loc-shop', 149900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-km184-1', 'mod-km184', '00042', 'KM 184 #1', 'KM184-101', NULL, NULL, NULL, NULL, 'loc-shop', 84900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-km184-2', 'mod-km184', '00043', 'KM 184 #2', 'KM184-102', NULL, NULL, NULL, NULL, 'loc-shop', 84900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-km184-3', 'mod-km184', '00044', 'KM 184 #3', 'KM184-103', NULL, NULL, NULL, NULL, 'loc-shop', 84900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}'),
    ('u-catbox-1', 'mod-catbox', '00045', 'CAT Box A', 'CATBOX-401', NULL, NULL, NULL, NULL, 'loc-shop', 14900, 'sup-sw', '{"schemaVersion":1,"custom":{}}', 'available', '${now}', '${now}')`);

  db.run(`INSERT OR IGNORE INTO events
    (id, name, event_kind, venue, address, client, contact_name, contact_phone, crew_notes, start_at, end_at, status, created_at, updated_at)
    VALUES
    ('evt-fest', 'Summer Park Festival', 'gig', 'Amphitheater Main Stage', '800 Park Blvd', 'City Music Trust', 'Elena Cho', '555-0199', 'Multi-act bill with shared orchestra mains & FOH DX168.', '2026-08-22T17:00:00.000Z', '2026-08-23T05:00:00.000Z', 'planned', '${now}', '${now}')`);

  db.run(`INSERT OR IGNORE INTO event_items (id, event_id, model_id, quantity, source, created_at) VALUES
    ('ei-fest-sq5', 'evt-fest', 'mod-sq5', 1, 'manual', '${now}'),
    ('ei-fest-ev8', 'evt-fest', 'mod-ev8', 2, 'manual', '${now}'),
    ('ei-fest-xlr', 'evt-fest', 'mod-xlr25', 4, 'manual', '${now}')`);
}

/** Co-located CUJ documentation spec rendered to `docs/cujs/patch-lists.md`. */
export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'patch-lists',
  title: 'Event Patch Lists, Multi-Act Festival Base & Changeover Matrix',
  summary:
    'Multi-hop mixers/stageboxes/subsnakes, stereo pairs & structured shared stands, live hardware/cable validation, Festival House Base inheritance, side-by-side Changeover Matrix, cross-act peak Rollup & Pack List Sync, Two-Tier Cable Readiness, printable Patch Sheet, and crew offline read-only access.',
  scriptPath: 'docs/scripts/cuj-patch-lists.ts',
  journeys: [
    {
      id: 'CUJ-13',
      title:
        'Event Patch Lists, Multi-Hop Routing, Festival Changeover Matrix & Two-Tier Readiness',
      routes: '`/events/:id` → `Patch List`',
      steps: [
        '**Multi-Hop Patch Devices, Stereo Pair & Input/Output Patching:** Open `Summer Park Festival` → **Patch List**; quick-add `Allen & Heath SQ-5 Console` (`mixer`) from the Event Pack List, then add `DX168 Stagebox` (`upstream → SQ-5`, `100 ft` trunk) and `SL 6x2 Subsnake` (`upstream → DX168 Ch 1`); enable **Festival House Base** and add a Stereo Input Pair (`Orchestra Main L / R`, `Neumann KM 184 Condenser` auto-enabling `48V`, `Extra-Tall / Light Stand` + note `"K&M Stereo Bar"`, _"Share single stand"_ checked so `Ch 2` links `↳ Shared w/ Ch 1 (Orchestra Main L)` and both resolve the full 3-hop chain `SL 6x2 Subsnake Ch 1 → DX168 Stagebox Ch 1 → Allen & Heath SQ-5 Console Ch 1`); add `Kick`, `Lead Vox`, Stereo `Main PA L/R`, and `Wedge 1 (Vox)`.',
        '**Live Hardware Validation & Patch Row Details Modal:** Route `Wedge 1` through a send-only `SoundTools CAT Box 4-Ch Send`, disable `48V` on `Neumann KM 184`, collide `Ch 3` onto `SL 6x2 Subsnake Ch 2`, and specify a `50 ft` XLR run (vs packed `25 ft` XLRs); expand the collapsible **Hardware & Cable Validation** banner asserting `duplicate_hop_channel`, `hop_direction_mismatch`, `missing_phantom_48v`, and `cable_too_short` diagnostics (sorted errors first) alongside red/amber row indicators; open **Patch Row Details** (`Owner`, `Multi-Act Changeover Mode`, `Shared Stand With Channel`, `Stand / Mount Note`, `Signal Type`, `Explicit Cable Model`, and `Custom Multi-Hop Routing Chain Override`); restore `Wedge 1` + remove the send-only CAT Box and resolve all issues so error diagnostics clear to 0.',
        '**Festival Base Inheritance, Clone Act & Changeover Matrix:** Add **Act 1: Opener** inheriting Festival House Base, mark `Kick` as **Unused**, **Override** `Lead Vox` to `Neumann KM 184` (`+48V ON`), **Clone Act** into **Act 2: Headliner**, revert `Kick`, add a `Dedicated Pre-Wired` guest channel (`Ch 5 Headliner Sax`), and switch to **Changeover Matrix** verifying amber swap highlights (`+48V ON`), compact per-cell routing chains, guest addition badges (`Guest`), and struck-through `Unused` cells.',
        '**Cross-Act Peak Rollup, Pack List Sync & Two-Tier Cable Readiness:** Open **Rollup & Sync** confirming `Shared w/ Ch 1` counts **1** `Extra-Tall / Light Stand` (never double-counted), `Rigging: K&M Stereo Bar`, peak gear, `Shielded Cat6 EtherCON 100 ft` trunk suggestion, and peak `+4` `XLR Cable 25 ft` (never double-counted across acts); click **Sync Selected to Event Pack List**; switch to **Plan & Readiness** verifying synced items appear in the Gear List, `Mic Stand` readiness is `OK`, and the **Length-Verified in Patch List** Two-Tier Cable Readiness handoff card suppresses duplicate `XLR Cable` rows.',
        '**Printable Patch Sheet (`@media print`):** Capture full-page **Print Patch Sheet** under emulated print media confirming Input Patch, Output / Mix Patch, Multi-Hop Device Map, Event Stand & Rigging Summary, and multi-act Festival Changeover Matrix (both `Inputs` and `Outputs / Mixes` tables) with zero screen chrome.',
        '**On-Site Admin Edit, Crew Offline Read-Only, Mobile (`390×844`) & Dark Mode:** Advance `Summer Park Festival` to `on_site`, verify `admin` can still make soundcheck edits on the Patch List while **Peak Rollup** shows the locked Pack List Sync notice; sign in as `crew`, click **Pin Offline**, go offline (`Offline — Read-Only Venue Mode`), open **Patch List** confirming full read-only access (including persisted Act 2 soundcheck notes, offline Changeover Matrix, read-only offline Peak Rollup modal, and offline `@media print` Patch Sheet) with zero edit/sync controls, and verify `390×844` mobile dark-mode layout auto-collapses Patch Devices so Channel 1 is immediately visible above the fold with zero horizontal page overflow.',
      ],
      shots: [
        {
          shot: 'cuj13-patch-single',
          caption:
            'CUJ-13a Event Patch List with Multi-Hop Topology, Stereo Pair & Structured Shared Stand',
        },
        {
          shot: 'cuj13-patch-validation',
          caption: 'CUJ-13b Live Hardware & Cable Validation Banner',
        },
        {
          shot: 'cuj13-patch-row-modal',
          caption:
            'CUJ-13c Patch Row Details Modal (Ownership, Changeover, Shared Stand & Custom Hops)',
        },
        {
          shot: 'cuj13-patch-festival-matrix',
          caption: 'CUJ-13d Side-by-Side Festival Changeover Matrix',
        },
        {
          shot: 'cuj13-patch-rollup-sync',
          caption: 'CUJ-13e Cross-Act Peak Rollup & Pack List Sync Preview Modal',
        },
        {
          shot: 'cuj13-two-tier-readiness',
          caption: 'CUJ-13f Two-Tier Cable Readiness Handoff in Plan & Readiness',
        },
        {
          shot: 'cuj13-patch-print',
          caption:
            'CUJ-13g Dedicated Printable Patch Sheet & Festival Changeover Matrix (@media print)',
        },
        {
          shot: 'cuj13-patch-crew-offline',
          caption: 'CUJ-13h Crew Offline Read-Only Patch List',
        },
        {
          shot: 'cuj13-patch-mobile',
          caption: 'CUJ-13i Mobile (390×844) Dark-Mode Event Patch List',
        },
      ],
    },
  ],
};

/** Executes CUJ-13a through CUJ-13f with live browser mutations and Retina screenshots. */
export async function runPatchListJourneys(
  c: CujRunnerContext,
  ctx: BrowserContext,
): Promise<void> {
  const { page, db, snap, snapFull } = c;
  const nav = () => page.getByLabel('Primary navigation');
  const dismissToast = async () => {
    const btn = page.getByRole('button', { name: 'Dismiss notification' });
    if (await btn.isVisible()) await btn.click();
  };

  seedPatchFixtures(db);

  // Switch back to Light mode and Admin session cleanly for CUJ-13a–e
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByLabel('Theme').selectOption('light');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').waitFor();
  await page.getByLabel('Email').fill('admin@stagemanifest.local');
  await page.getByLabel('Password').fill('admin-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();

  // Open Summer Park Festival -> Patch List
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Summer Park Festival', { exact: true }).click();
  await page.getByRole('heading', { name: 'Summer Park Festival' }).waitFor();
  await page.getByRole('tab', { name: 'Patch List' }).click();
  await page.getByRole('heading', { name: 'Start Your Event Patch List' }).waitFor();

  // CUJ-13a: Quick-import SQ-5 mixer + Add multi-hop DX168 Stagebox & SL 6x2 Subsnake + Stereo Pair + Inputs/Outputs
  await page.getByRole('button', { name: /\+ Allen & Heath SQ-5 Console/ }).click();
  await expect(
    page.locator('sm-event-patch-header').getByText('Allen & Heath SQ-5 Console'),
  ).toBeVisible();

  const devModal = page.locator('sm-event-patch-device-modal sm-modal[open]');
  await page.getByRole('button', { name: '+ Add Patch Device' }).click();
  await devModal.getByLabel('Device Role').selectOption('stagebox');
  await devModal.getByLabel('Stage / Console Label *').fill('DX168 Stagebox');
  await devModal.getByRole('combobox', { name: 'Catalog Model' }).fill('DX168');
  await devModal.getByRole('option', { name: /Allen & Heath DX168 Stagebox/ }).click();
  await devModal
    .getByLabel('Connects Upstream Into')
    .selectOption({ label: 'Allen & Heath SQ-5 Console (mixer)' });
  await devModal.getByLabel('Upstream Start Send Ch').fill('1');
  await devModal.getByLabel('Trunk Cable Length (ft)').fill('100');
  await devModal.getByRole('button', { name: 'Add Device' }).click();
  await devModal.waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: '+ Add Patch Device' }).click();
  await devModal.getByLabel('Device Role').selectOption('subsnake');
  await devModal.getByLabel('Stage / Console Label *').fill('SL 6x2 Subsnake');
  await devModal.getByRole('combobox', { name: 'Catalog Model' }).fill('Little Bro');
  await devModal.getByRole('option', { name: /Little Bro 6x2 30ft Snake/ }).click();
  await devModal
    .getByLabel('Connects Upstream Into')
    .selectOption({ label: 'DX168 Stagebox (stagebox)' });
  await devModal.getByLabel('Upstream Start Send Ch').fill('1');
  await devModal.getByLabel('Upstream Start Return Ch').fill('1');
  await devModal.getByRole('button', { name: 'Add Device' }).click();
  await devModal.waitFor({ state: 'hidden' });
  await expect(
    page.locator('sm-event-patch-header').getByText(/→\s+DX168 Stagebox Ch 1\+/),
  ).toBeVisible();

  // Enable Festival House Base so our shared channels propagate into multi-act bill in CUJ-13c
  await page.getByRole('button', { name: 'Enable Festival House Base' }).click();
  await expect(page.getByRole('tab', { name: /Festival House Base/ })).toBeVisible();

  // Add Stereo Pair with structured Shared Stand (Orchestra Main L / R -> KM 184, Extra-Tall + K&M Stereo Bar)
  await page.getByRole('button', { name: '+ Add Stereo Pair' }).click();
  const stereoModal = page.locator('sm-event-patch-modals sm-modal[open]');
  await stereoModal.getByLabel('Base Source Name *').fill('Orchestra Main');
  await stereoModal.getByRole('combobox', { name: 'Stereo Mic or DI Model' }).fill('KM 184');
  await stereoModal.getByRole('option', { name: /Neumann KM 184 Condenser/ }).click();
  await expect(stereoModal.getByLabel('48V Phantom Power')).toBeChecked();
  await stereoModal.getByLabel('Stand Type').selectOption('extra_tall');
  await stereoModal.getByLabel('Stand / Mount Note').fill('K&M Stereo Bar');
  await stereoModal
    .getByLabel('Stage / Mixer Device')
    .selectOption({ label: 'SL 6x2 Subsnake (subsnake)' });
  await stereoModal.getByLabel('Start Device Ch (L / R)').fill('1');
  await stereoModal.getByRole('button', { name: 'Add L & R Channels' }).click();
  await stereoModal.waitFor({ state: 'hidden' });

  const inputs = page.locator('sm-event-patch-inputs');
  const pickInlineModel = async (
    scope: ReturnType<typeof page.locator>,
    label: string,
    query: string,
    optionRe: RegExp,
  ) => {
    const combo = scope.getByRole('combobox', { name: label });
    await combo.fill(query);
    await scope.getByRole('option', { name: optionRe }).click();
  };
  await expect(inputs.getByText('↳ Shared w/ Ch 1 (Orchestra Main L)')).toBeVisible();
  await expect(
    inputs.getByText(
      /SL 6x2 Subsnake Ch\s+1 → DX168 Stagebox Ch\s+1 → Allen & Heath SQ-5 Console Ch\s+1/,
    ),
  ).toBeVisible();

  // Add Ch 3 Kick & Ch 4 Lead Vox inline (via searchable inline <sm-model-picker>)
  await inputs.getByRole('button', { name: '+ Add Channel' }).click();
  await inputs.getByLabel('Channel 3 source').fill('Kick');
  await inputs.getByLabel('Channel 3 source').blur();
  await pickInlineModel(inputs, 'Channel 3 mic or DI', 'Beta 52A', /Shure Beta 52A Kick Mic/);
  await inputs.getByLabel('Channel 3 stand type').selectOption('low_kick');
  await inputs
    .getByLabel('Channel 3 stage or mixer device')
    .selectOption({ label: 'SL 6x2 Subsnake' });
  await inputs.getByLabel('Channel 3 device input number').fill('3');
  await inputs.getByLabel('Channel 3 device input number').blur();

  await inputs.getByRole('button', { name: '+ Add Channel' }).click();
  await inputs.getByLabel('Channel 4 source').fill('Lead Vox');
  await inputs.getByLabel('Channel 4 source').blur();
  await pickInlineModel(inputs, 'Channel 4 mic or DI', 'SM58', /Shure SM58 Vocal Mic/);
  await inputs
    .getByLabel('Channel 4 stage or mixer device')
    .selectOption({ label: 'DX168 Stagebox' });
  await inputs.getByLabel('Channel 4 device input number').fill('7');
  await inputs.getByLabel('Channel 4 device input number').blur();

  // Add Stereo Output Main PA L/R + Wedge 1
  const outputs = page.locator('sm-event-patch-outputs');
  await outputs.getByRole('button', { name: '+ Stereo Out' }).click();
  await pickInlineModel(
    outputs,
    'Output 1 destination model',
    'Everse 8',
    /EV Everse 8 Powered Speaker/,
  );
  await pickInlineModel(
    outputs,
    'Output 2 destination model',
    'Everse 8',
    /EV Everse 8 Powered Speaker/,
  );
  await outputs.getByRole('button', { name: '+ Add Output' }).click();
  await outputs.getByLabel('Output 3 bus name').fill('Wedge 1 (Vox)');
  await outputs.getByLabel('Output 3 bus name').blur();
  await outputs.getByLabel('Output 3 return device').selectOption({ label: 'SL 6x2 Subsnake' });
  await outputs.getByLabel('Output 3 return channel').fill('1');
  await outputs.getByLabel('Output 3 return channel').blur();
  await dismissToast();
  await page.evaluate(() => window.scrollTo(0, 0));
  await snapFull('cuj13-patch-single');

  // CUJ-13b: Live Hardware Validation (duplicate hop, missing 48V, cable too short, send-only CAT Box) + Row Details Modal
  await page.getByRole('button', { name: '+ Add Patch Device' }).click();
  await devModal.getByLabel('Device Role').selectOption('subsnake');
  await devModal.getByLabel('Stage / Console Label *').fill('CAT Box Send');
  await devModal.getByRole('combobox', { name: 'Catalog Model' }).fill('CAT Box');
  await devModal.getByRole('option', { name: /SoundTools CAT Box 4-Ch Send/ }).click();
  await devModal.getByRole('button', { name: 'Add Device' }).click();
  await devModal.waitFor({ state: 'hidden' });
  await outputs.getByLabel('Output 3 return device').selectOption({ label: 'CAT Box Send' });

  await inputs.getByLabel('Channel 1 48V phantom power').click(); // turn OFF 48V on KM 184 -> missing_phantom_48v
  await inputs.getByLabel('Channel 3 device input number').fill('2'); // collide with Ch 2 on SL Subsnake Ch 2!
  await inputs.getByLabel('Channel 3 device input number').blur();
  await inputs.getByLabel('Channel 4 cable length feet').fill('50'); // too short vs 25ft packed XLR
  await inputs.getByLabel('Channel 4 cable length feet').blur();

  const header = page.locator('sm-event-patch-header');
  await header.locator('.val-summary').click();
  await expect(header.getByText(/collides with Ch 2 on SL 6x2 Subsnake Ch 2/)).toBeVisible();
  await expect(header.getByText(/routes an output return through send-only device/)).toBeVisible();
  await expect(header.getByText(/requires 48V phantom power/)).toBeVisible();
  await expect(header.getByText(/needs 50 ft/)).toBeVisible();
  await expect(header.locator('.val-list .val-item').first()).toContainText('ERROR');
  await expect(inputs.locator('.row-issue-pill.error')).toHaveCount(1);
  await expect(inputs.locator('.row-issue-pill.warning')).toHaveCount(2);
  await dismissToast();
  await page.evaluate(() => window.scrollTo(0, 0));
  await snapFull('cuj13-patch-validation');

  // Open Patch Row Details Modal on Ch 1 -> set Changeover Mode = Shared House & capture modal
  await inputs.locator('tbody tr').first().getByRole('button', { name: 'Details' }).click();
  const rowModal = page.locator('sm-event-patch-row-modal sm-modal[open]');
  await rowModal.getByLabel('Multi-Act Changeover Mode').selectOption('shared_house');
  await snap('cuj13-patch-row-modal');
  await rowModal.getByRole('button', { name: 'Save Details' }).click();
  await rowModal.waitFor({ state: 'hidden' });

  // Fix send-only CAT Box return, Ch 1 48V, Ch 3 hop collision, and Ch 4 length so validation errors clear to 0
  await outputs.getByLabel('Output 3 return device').selectOption({ label: 'SL 6x2 Subsnake' });
  await outputs.getByLabel('Output 3 return channel').fill('1');
  await outputs.getByLabel('Output 3 return channel').blur();
  await header
    .locator('.device-chip', { hasText: 'CAT Box Send' })
    .getByRole('button', { name: 'Remove' })
    .click();
  await page
    .locator('sm-event-patch-tab sm-confirm-dialog[open]')
    .getByRole('button', { name: 'Remove Device' })
    .click();
  await expect(header.locator('.device-chip', { hasText: 'CAT Box Send' })).toHaveCount(0);

  await inputs.getByLabel('Channel 1 48V phantom power').click();
  await inputs.getByLabel('Channel 3 device input number').fill('3');
  await inputs.getByLabel('Channel 3 device input number').blur();
  await inputs.getByLabel('Channel 4 cable length feet').fill('25');
  await inputs.getByLabel('Channel 4 cable length feet').blur();
  await expect(header.locator('.val-banner.has-errors')).toHaveCount(0);
  // Collapse validation banner before capturing Changeover Matrix
  await header.locator('.val-summary').click();

  // CUJ-13c: Multi-Act Festival Base + Overrides + Unused + Clone Act + Dedicated Guest + Changeover Matrix
  await header.getByRole('button', { name: '+ Add Act' }).click();
  const actModal = page.locator('sm-event-patch-modals sm-modal[open]');
  await actModal.getByLabel('Act / Set Name *').fill('Act 1: Opener');
  await actModal.getByRole('button', { name: 'Add Act' }).click();
  await actModal.waitFor({ state: 'hidden' });

  // In Act 1: Mark Ch 3 Kick Unused, Override Ch 4 Lead Vox to Neumann KM 184 (+48V ON)
  await inputs
    .locator('tbody tr', { hasText: 'Kick' })
    .getByRole('button', { name: 'Unused' })
    .click();
  await expect(inputs.locator('tbody tr.row-unused')).toHaveCount(1);
  await inputs
    .locator('tbody tr', { hasText: 'Lead Vox' })
    .getByRole('button', { name: 'Override' })
    .click();
  await pickInlineModel(inputs, 'Channel 4 mic or DI', 'KM 184', /Neumann KM 184 Condenser/);

  // Clone Act 1 -> Act 2: Headliner, revert Ch 3 Kick, add Dedicated Pre-Wired Ch 5 Headliner Sax
  await header.getByRole('button', { name: 'Clone Act' }).click();
  await actModal.getByLabel('Act / Set Name *').fill('Act 2: Headliner');
  await actModal.getByRole('button', { name: 'Clone Act' }).click();
  await actModal.waitFor({ state: 'hidden' });

  await inputs.locator('tbody tr.row-unused').getByRole('button', { name: 'Revert' }).click();
  await inputs.getByRole('button', { name: '+ Add Channel' }).click();
  await inputs.getByLabel('Channel 5 source').fill('Headliner Sax');
  await inputs.getByLabel('Channel 5 source').blur();
  await pickInlineModel(inputs, 'Channel 5 mic or DI', 'SM58', /Shure SM58 Vocal Mic/);
  await inputs.locator('tbody tr').nth(4).getByRole('button', { name: 'Details' }).click();
  await rowModal.getByLabel('Multi-Act Changeover Mode').selectOption('dedicated_prewired');
  await rowModal.getByLabel('Stand Owner').selectOption('artist');
  await rowModal.getByRole('button', { name: 'Save Details' }).click();
  await rowModal.waitFor({ state: 'hidden' });

  // Open Changeover Matrix verifying amber swap, guest addition, routing lines, and unused strikethrough
  await header.getByRole('tab', { name: 'Changeover Matrix' }).click();
  const matrix = page.locator('sm-event-patch-matrix');
  await expect(matrix.getByText('Unused', { exact: true }).first()).toBeVisible();
  await expect(matrix.getByText('+48V ON', { exact: true }).first()).toBeVisible();
  await expect(matrix.getByText('Guest', { exact: true }).first()).toBeVisible();
  await expect(matrix.locator('.matrix-route').first()).toBeVisible();
  await dismissToast();
  await page.evaluate(() => window.scrollTo(0, 0));
  await snapFull('cuj13-patch-festival-matrix');

  // CUJ-13d: Cross-Act Peak Rollup & Sync Modal + Two-Tier Cable Readiness handoff
  await header.getByRole('button', { name: /Rollup & Sync/ }).click();
  const rollupModal = page.locator('sm-event-patch-rollup-modal sm-modal[open]');
  const xtallRow = rollupModal.locator('tr', { hasText: 'Extra-Tall / Light Stand' });
  await expect(xtallRow).toBeVisible();
  await expect(xtallRow.getByText('Rigging: K&M Stereo Bar')).toBeVisible();
  await expect(xtallRow.locator('td').nth(3)).toHaveText('1');
  await expect(rollupModal.getByText('Shielded Cat6 EtherCON 100 ft')).toBeVisible();
  const xlrRow = rollupModal.locator('tr', { hasText: 'XLR Cable 25 ft' });
  await expect(xlrRow).toBeVisible();
  await expect(xlrRow.locator('td').last()).toHaveText('+4');
  await expect(
    rollupModal.getByText('Venue / Artist provided (not synced to Pack List):'),
  ).toBeVisible();
  await expect(rollupModal.getByText('1× Tall Boom (Artist)')).toBeVisible();
  await snap('cuj13-patch-rollup-sync');

  await rollupModal.getByRole('button', { name: /Sync Selected to Event Pack List/ }).click();
  await rollupModal.waitFor({ state: 'hidden' });

  // Switch to Plan & Readiness -> verify synced items, Mic Stand OK, & Two-Tier Cable Readiness handoff
  await page.getByRole('tab', { name: 'Plan & Readiness' }).click();
  const gearList = page.locator('sm-event-gear-list');
  await expect(gearList.getByText('Allen & Heath DX168 Stagebox')).toBeVisible();
  await expect(gearList.getByText('Manfrotto Extra-Tall Stand')).toBeVisible();
  await expect(gearList.getByText('Shielded Cat6 EtherCON 100 ft')).toBeVisible();

  const readinessPanel = page.locator('sm-event-readiness-panel');
  await expect(readinessPanel.getByText('Length-Verified in Patch List')).toBeVisible();
  await expect(readinessPanel.getByRole('button', { name: 'Open Patch List →' })).toBeVisible();
  const micStandRow = readinessPanel.locator('.item-row', { hasText: 'Mic Stand' });
  await expect(micStandRow.getByText('OK', { exact: true })).toBeVisible();
  await expect(readinessPanel.locator('.item-row strong', { hasText: /^XLR Cable$/ })).toHaveCount(
    0,
  );
  await dismissToast();
  await page.evaluate(() => window.scrollTo(0, 0));
  await snap('cuj13-two-tier-readiness');

  // CUJ-13e: Dedicated @media print Patch Sheet & Changeover Matrix at US Letter Portrait width (730px printable area)
  await readinessPanel.getByRole('button', { name: 'Open Patch List →' }).click();
  await header.getByRole('tab', { name: /Act 2: Headliner/ }).click();
  await page.setViewportSize({ width: 730, height: 1056 });
  await page.emulateMedia({ media: 'print' });
  const patchSheet = page.locator('sm-event-patch-sheet');
  await expect(
    patchSheet.getByRole('heading', { name: 'Patch Devices & Multi-Hop Topology' }),
  ).toBeVisible();
  await expect(
    patchSheet.getByRole('heading', { name: /Input Patch — Act 2: Headliner/ }),
  ).toBeVisible();
  await expect(
    patchSheet.getByRole('heading', { name: /Output \/ Mix Patch — Act 2: Headliner/ }),
  ).toBeVisible();
  await expect(
    patchSheet.getByRole('heading', { name: 'Event Stand & Rigging Summary' }),
  ).toBeVisible();
  await expect(patchSheet.getByText('Our Stands')).toBeVisible();
  await expect(patchSheet.getByText('Artist-Provided Stands')).toBeVisible();
  await expect(
    patchSheet.getByRole('heading', { name: 'Festival Changeover Matrix' }),
  ).toBeVisible();
  await expect(patchSheet.getByRole('heading', { name: 'Inputs', exact: true })).toBeVisible();
  await expect(
    patchSheet.getByRole('heading', { name: 'Outputs / Mixes', exact: true }),
  ).toBeVisible();
  await expect(page.locator('sm-event-patch-tab')).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 0));
  await snapFull('cuj13-patch-print');
  await page.emulateMedia({ media: 'screen' });
  await page.setViewportSize({ width: 1440, height: 900 });

  // CUJ-13f: On-Site Admin Edit (while Sync is locked) -> Pin Offline -> Crew Offline Read-Only -> Mobile (390x844) & Dark Theme
  await page.getByRole('tab', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Start Packing' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
  await page.getByRole('button', { name: 'Mark Packed' }).click();
  await page
    .locator('sm-event-pack-modals')
    .getByRole('button', { name: 'Confirm & Mark Packed' })
    .click();
  await page.getByRole('button', { name: 'Depart / On Site' }).waitFor();
  await page.getByRole('button', { name: 'Depart / On Site' }).click();
  await page.getByRole('button', { name: 'Mark Returned' }).waitFor();

  // Verify admin can still edit Patch List while On Site (and Pack List Sync shows locked notice)
  await page.getByRole('tab', { name: 'Patch List' }).click();
  await header.getByRole('tab', { name: /Act 2: Headliner/ }).click();
  await inputs.getByLabel('Channel 5 notes').fill('Soundcheck: +3 dB trim');
  await inputs.getByLabel('Channel 5 notes').blur();
  await header.getByRole('button', { name: /Peak Rollup/ }).click();
  await expect(
    rollupModal.getByText(/Pack List Sync is available while the event is/),
  ).toBeVisible();
  await rollupModal.getByRole('button', { name: 'Close', exact: true }).first().click();

  // Sign out -> Sign in as Crew (crew-pass-456) -> Pin Offline -> Go Offline -> Verify Read-Only Patch List
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').waitFor();
  await page.getByLabel('Email').fill('crew@stagemanifest.local');
  await page.getByLabel('Password').fill('crew-pass-456');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();

  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Summer Park Festival', { exact: true }).click();
  await page.getByRole('button', { name: 'Pin Offline' }).click();
  await page.getByText('Pinned Offline').waitFor();

  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.getByText(/Read-Only Venue Mode/i).waitFor();
  await page.getByRole('tab', { name: 'Patch List' }).click();
  await expect(inputs.getByText('Orchestra Main L', { exact: true })).toBeVisible();
  await expect(inputs.getByRole('button', { name: '+ Add Channel' })).toHaveCount(0);
  await expect(header.getByRole('button', { name: '+ Add Act' })).toHaveCount(0);

  // Verify Act 2 soundcheck note persisted, Changeover Matrix works offline, Rollup modal is read-only offline, and print works offline
  await header.getByRole('tab', { name: /Act 2: Headliner/ }).click();
  await expect(inputs.getByText('Soundcheck: +3 dB trim')).toBeVisible();
  await header.getByRole('tab', { name: 'Changeover Matrix' }).click();
  await expect(matrix.getByText('Guest', { exact: true }).first()).toBeVisible();
  await header.getByRole('button', { name: /Peak Rollup/ }).click();
  await expect(rollupModal.getByText('Offline Venue Mode')).toBeVisible();
  await expect(rollupModal.getByRole('button', { name: /Sync Selected/ })).toHaveCount(0);
  await rollupModal.getByRole('button', { name: 'Close', exact: true }).first().click();
  await header.getByRole('tab', { name: /Act 2: Headliner/ }).click();
  await page.emulateMedia({ media: 'print' });
  await expect(
    patchSheet.getByRole('heading', { name: /Input Patch — Act 2: Headliner/ }),
  ).toBeVisible();
  await page.emulateMedia({ media: 'screen' });
  await dismissToast();
  await page.evaluate(() => window.scrollTo(0, 0));
  await snap('cuj13-patch-crew-offline');

  // Mobile 390x844 + Dark Mode contrast, auto-collapsed devices strip & zero horizontal page overflow check
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(250);
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByLabel('Theme').selectOption('dark');
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Summer Park Festival', { exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('tab', { name: 'Patch List' }).click();
  await page.waitForTimeout(250);
  await expect(header.getByRole('button', { name: /Show Topology/ })).toBeVisible();
  await expect(inputs.getByText('Orchestra Main L', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await dismissToast();
  await snap('cuj13-patch-mobile');
  await page.setViewportSize({ width: 1440, height: 900 });
}
