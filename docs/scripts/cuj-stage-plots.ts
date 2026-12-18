// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & Retina screenshot steps for CUJ-14:
 * Interactive 2D Stage Plot Canvas, Festival Base inheritance, 3D verticality
 * cable lengths, AC Power Circuit Schedule (normal + 80% amber warning),
 * multi-tap stage stringer, Advancing Packet `@media print`, and Dark Mode.
 */

import type { CujDomainSuiteDoc } from './cuj-spec.js';
import { expect } from '@playwright/test';
import type { DatabaseAdapter } from '@stagemanifest/server';
import type { CujRunnerContext } from './cuj-inventory.js';

function seedStagePlotFixtures(db: DatabaseAdapter): void {
  const now = new Date().toISOString();

  // Add realistic AC electrical ratings to existing speakers & console
  db.run(
    `UPDATE item_models SET specs_json = json_set(specs_json, '$.acPowerWatts', 800, '$.powered', json('true')) WHERE id = 'mod-ev8'`,
  );
  db.run(
    `UPDATE item_models SET specs_json = json_set(specs_json, '$.acPowerWatts', 220) WHERE id = 'mod-sq5'`,
  );

  const stripSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    acMaxAmps: 15,
    interconnect: {
      signalTypes: ['power-ac'],
      lengthFt: 15,
      lengthM: 4.57,
      endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
      endB: { form: 'chassis', connectors: [{ connectorType: 'nema-5-15-f', count: 6 }] },
    },
  });
  const stringerSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    acMaxAmps: 15,
    interconnect: {
      signalTypes: ['power-ac'],
      lengthFt: 50,
      lengthM: 15.24,
      endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
      endB: { form: 'chassis', connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
      midTaps: [
        { offsetFt: 10, connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
        { offsetFt: 20, connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
        { offsetFt: 30, connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
        { offsetFt: 40, connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
      ],
    },
  });
  const acExtSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: {},
    acMaxAmps: 15,
    interconnect: {
      signalTypes: ['power-ac'],
      lengthFt: 25,
      lengthM: 7.62,
      endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-f', count: 1 }] },
    },
  });

  db.run(`INSERT OR IGNORE INTO item_models
    (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, default_replacement_cost_cents, weight_grams, specs_json, ports_json, requirements_json, provides_json, created_at, updated_at)
    VALUES
    ('mod-strip-15', 'power-strip-15ft', '15ft 6-Outlet Stage Strip', 'PSTRIP-15', NULL, 'cat-cab', 'bulk', 0, 4500, 1200, '${stripSpecs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-stringer-50', 'stringer-50ft-5tap', '50ft 5-Tap Stage Stringer', 'STR-50-5', NULL, 'cat-cab', 'bulk', 0, 11500, 3400, '${stringerSpecs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
    ('mod-ac-ext25', 'ac-ext-25ft', '25ft 12AWG AC Extension Cord', 'ACEXT-25', NULL, 'cat-cab', 'bulk', 0, 3900, 1600, '${acExtSpecs}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}')`);

  db.run(`INSERT OR IGNORE INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, notes, updated_at) VALUES
    ('bs-strip-15', 'mod-strip-15', 'loc-shelf', NULL, 4, 'AC Power Trunk', '${now}'),
    ('bs-stringer-50', 'mod-stringer-50', 'loc-shelf', NULL, 2, 'AC Power Trunk', '${now}'),
    ('bs-ac-ext25', 'mod-ac-ext25', 'loc-shelf', NULL, 6, 'AC Power Trunk', '${now}')`);

  db.run(`INSERT OR IGNORE INTO event_items (id, event_id, model_id, quantity, source, created_at) VALUES
    ('ei-fest-strip', 'evt-fest', 'mod-strip-15', 2, 'manual', '${now}'),
    ('ei-fest-stringer', 'evt-fest', 'mod-stringer-50', 1, 'manual', '${now}'),
    ('ei-fest-ac25', 'evt-fest', 'mod-ac-ext25', 4, 'manual', '${now}')`);

  // Find Festival Base act on evt-fest (created during CUJ-13)
  const baseAct = db.get<{ id: string }>(
    `SELECT id FROM event_acts WHERE event_id = 'evt-fest' AND act_kind = 'festival_base' LIMIT 1`,
  );
  const firstAct = db.get<{ id: string }>(
    `SELECT id FROM event_acts WHERE event_id = 'evt-fest' AND act_kind = 'act' ORDER BY sort_order ASC LIMIT 1`,
  );
  const targetActId = baseAct?.id ?? firstAct?.id;
  if (!targetActId) return;

  // Look up real patch devices & Ch 1-2 inputs seeded during CUJ-13 so placed nodes aren't duplicated in "Place from Patch List"
  const dxDev = db.get<{ id: string }>(
    `SELECT id FROM event_patch_devices WHERE event_id = 'evt-fest' AND role = 'stagebox' LIMIT 1`,
  );
  const fohDev = db.get<{ id: string }>(
    `SELECT id FROM event_patch_devices WHERE event_id = 'evt-fest' AND role = 'mixer' LIMIT 1`,
  );
  const mainsInputs = db.all<{ id: string }>(
    `SELECT id FROM event_input_patches WHERE event_id = 'evt-fest' AND act_id = ? AND channel_number IN (1, 2)`,
    targetActId,
  );

  const nodes = {
    schemaVersion: 1,
    items: [
      {
        id: 'sp-main-l',
        kind: 'speaker',
        label: 'Main L',
        xFt: 4,
        yFt: 18,
        elevationFt: 6,
        rotationDeg: 0,
        widthFt: 2.5,
        depthFt: 2,
        modelId: 'mod-ev8',
        assignedUnitId: null,
        patchDeviceId: null,
        inputPatchIds: [],
        outputPatchIds: [],
        manualPowerWatts: null,
        owner: 'ours',
        notes: '',
      },
      {
        id: 'sp-main-r',
        kind: 'speaker',
        label: 'Main R',
        xFt: 28,
        yFt: 18,
        elevationFt: 6,
        rotationDeg: 0,
        widthFt: 2.5,
        depthFt: 2,
        modelId: 'mod-ev8',
        assignedUnitId: null,
        patchDeviceId: null,
        inputPatchIds: [],
        outputPatchIds: [],
        manualPowerWatts: null,
        owner: 'ours',
        notes: '',
      },
      {
        id: 'sp-mains-tree',
        kind: 'station',
        label: 'Mains Tree (Ch 1–2)',
        xFt: 16,
        yFt: 13,
        elevationFt: 10,
        rotationDeg: 0,
        widthFt: 4.5,
        depthFt: 2.2,
        modelId: null,
        assignedUnitId: null,
        patchDeviceId: null,
        inputPatchIds: mainsInputs.map((r) => r.id),
        outputPatchIds: [],
        manualPowerWatts: null,
        owner: 'ours',
        notes: 'Extra-tall orchestra stand',
      },
      {
        id: 'sp-drums',
        kind: 'station',
        label: 'Drums Riser',
        xFt: 16,
        yFt: 6,
        elevationFt: 1,
        rotationDeg: 0,
        widthFt: 6,
        depthFt: 4,
        modelId: null,
        assignedUnitId: null,
        patchDeviceId: null,
        inputPatchIds: [],
        outputPatchIds: [],
        manualPowerWatts: null,
        owner: 'artist',
        notes: '',
      },
      {
        id: 'sp-guitar',
        kind: 'station',
        label: 'Guitar Rig',
        xFt: 23,
        yFt: 11,
        elevationFt: 0,
        rotationDeg: 0,
        widthFt: 3.5,
        depthFt: 2.5,
        modelId: null,
        assignedUnitId: null,
        patchDeviceId: null,
        inputPatchIds: [],
        outputPatchIds: [],
        manualPowerWatts: 1200, // + Main R 800W = 2000W / 120V = 16.7A on 20A (83% amber warning)
        owner: 'artist',
        notes: '',
      },
      {
        id: 'sp-dx168',
        kind: 'device',
        label: 'DX168 Stagebox',
        xFt: 7,
        yFt: 6,
        elevationFt: 0,
        rotationDeg: 0,
        widthFt: 3.2,
        depthFt: 2,
        modelId: 'mod-dx168',
        assignedUnitId: null,
        patchDeviceId: dxDev?.id ?? null,
        inputPatchIds: [],
        outputPatchIds: [],
        manualPowerWatts: 60,
        owner: 'ours',
        notes: '',
      },
      {
        id: 'sp-strip-sl',
        kind: 'power_distro',
        label: 'SL Strip',
        xFt: 9,
        yFt: 13,
        elevationFt: 0,
        rotationDeg: 0,
        widthFt: 2.6,
        depthFt: 1.6,
        modelId: 'mod-strip-15',
        assignedUnitId: null,
        patchDeviceId: null,
        inputPatchIds: [],
        outputPatchIds: [],
        manualPowerWatts: null,
        owner: 'ours',
        notes: '',
      },
      {
        id: 'sp-foh',
        kind: 'device',
        label: 'FOH SQ-5',
        xFt: 16,
        yFt: 30,
        elevationFt: 3,
        rotationDeg: 0,
        widthFt: 4.5,
        depthFt: 2.5,
        modelId: 'mod-sq5',
        assignedUnitId: null,
        patchDeviceId: fohDev?.id ?? null,
        inputPatchIds: [],
        outputPatchIds: [],
        manualPowerWatts: null,
        owner: 'ours',
        notes: '',
      },
    ],
  };

  const drops = {
    schemaVersion: 1,
    items: [
      {
        id: 'drop-sl',
        label: 'SL 20A',
        xFt: 2,
        yFt: 11,
        voltage: 120,
        breakerAmps: 20,
        connectorType: 'nema-5-15-f',
        outletCount: 2,
        circuitLabel: 'Panel A #1',
        notes: '',
      },
      {
        id: 'drop-sr',
        label: 'SR 20A',
        xFt: 30,
        yFt: 11,
        voltage: 120,
        breakerAmps: 20,
        connectorType: 'nema-5-15-f',
        outletCount: 2,
        circuitLabel: 'Panel A #3',
        notes: '',
      },
    ],
  };

  const runs = {
    schemaVersion: 1,
    items: [
      {
        id: 'run-drums-sig',
        kind: 'signal',
        label: 'Kick XLR',
        fromEndpoint: { kind: 'node', id: 'sp-drums' },
        toEndpoint: { kind: 'node', id: 'sp-dx168' },
        waypoints: [],
        verticalExtraFt: 0,
        slackPercent: 10,
        slackFt: 2,
        signalType: 'audio-analog-mic-line',
        cableModelId: null,
        linkedInputPatchId: null,
        linkedOutputPatchId: null,
        linkedDeviceId: null,
        cordOwner: 'ours',
        notes: '',
      },
      {
        id: 'run-mains-sig',
        kind: 'signal',
        label: 'Mains L/R XLR',
        fromEndpoint: { kind: 'node', id: 'sp-mains-tree' },
        toEndpoint: { kind: 'node', id: 'sp-dx168' },
        waypoints: [],
        verticalExtraFt: 0,
        slackPercent: 10,
        slackFt: 2,
        signalType: 'audio-analog-mic-line',
        cableModelId: null,
        linkedInputPatchId: mainsInputs[0]?.id ?? null,
        linkedInputPatchIds: mainsInputs.map((i) => i.id),
        quantity: 2,
        linkedOutputPatchId: null,
        linkedDeviceId: null,
        cordOwner: 'ours',
        notes: '',
      },
      {
        id: 'run-slink',
        kind: 'signal',
        label: 'SLink Trunk',
        fromEndpoint: { kind: 'node', id: 'sp-dx168' },
        toEndpoint: { kind: 'node', id: 'sp-foh' },
        waypoints: [
          { xFt: 0.9, yFt: 7 },
          { xFt: 0.9, yFt: 28 },
        ],
        verticalExtraFt: 0,
        slackPercent: 10,
        slackFt: 5,
        signalType: 'audio-digital-slink',
        cableModelId: 'mod-cat6-100',
        linkedInputPatchId: null,
        linkedOutputPatchId: null,
        linkedDeviceId: null,
        cordOwner: 'ours',
        notes: '',
      },
      {
        id: 'run-sl-strip',
        kind: 'power',
        label: 'SL Strip Cord',
        fromEndpoint: { kind: 'power_drop', id: 'drop-sl' },
        toEndpoint: { kind: 'node', id: 'sp-strip-sl' },
        waypoints: [],
        verticalExtraFt: 0,
        slackPercent: 10,
        slackFt: 1,
        signalType: 'power-ac',
        cableModelId: null,
        linkedInputPatchId: null,
        linkedOutputPatchId: null,
        linkedDeviceId: null,
        cordOwner: 'ours',
        notes: '',
      },
      {
        id: 'run-sl-mainl',
        kind: 'power',
        label: 'Main L AC',
        fromEndpoint: { kind: 'node', id: 'sp-strip-sl' },
        toEndpoint: { kind: 'node', id: 'sp-main-l' },
        waypoints: [],
        verticalExtraFt: 0,
        slackPercent: 10,
        slackFt: 2,
        signalType: 'power-ac',
        cableModelId: null,
        linkedInputPatchId: null,
        linkedOutputPatchId: null,
        linkedDeviceId: null,
        cordOwner: 'ours',
        notes: '',
      },
      {
        id: 'run-sl-dx',
        kind: 'power',
        label: 'DX168 AC',
        fromEndpoint: { kind: 'node', id: 'sp-strip-sl' },
        toEndpoint: { kind: 'node', id: 'sp-dx168' },
        waypoints: [],
        verticalExtraFt: 0,
        slackPercent: 0,
        slackFt: 2,
        signalType: 'power-ac',
        cableModelId: null,
        linkedInputPatchId: null,
        linkedOutputPatchId: null,
        linkedDeviceId: null,
        cordOwner: 'built_in',
        notes: '',
      },
      {
        id: 'run-sr-mainr',
        kind: 'power',
        label: 'Main R AC',
        fromEndpoint: { kind: 'power_drop', id: 'drop-sr' },
        toEndpoint: { kind: 'node', id: 'sp-main-r' },
        waypoints: [],
        verticalExtraFt: 0,
        slackPercent: 10,
        slackFt: 2,
        signalType: 'power-ac',
        cableModelId: null,
        linkedInputPatchId: null,
        linkedOutputPatchId: null,
        linkedDeviceId: null,
        cordOwner: 'ours',
        notes: '',
      },
      {
        id: 'run-sr-guitar',
        kind: 'power',
        label: 'Guitar Rig AC',
        fromEndpoint: { kind: 'power_drop', id: 'drop-sr' },
        toEndpoint: { kind: 'node', id: 'sp-guitar' },
        waypoints: [],
        verticalExtraFt: 0,
        slackPercent: 10,
        slackFt: 2,
        signalType: 'power-ac',
        cableModelId: null,
        linkedInputPatchId: null,
        linkedOutputPatchId: null,
        linkedDeviceId: null,
        cordOwner: 'artist',
        notes: '',
      },
    ],
  };

  db.run(
    `INSERT OR REPLACE INTO event_stage_plots
     (id, event_id, act_id, width_ft, depth_ft, foh_depth_ft, left_wing_ft, right_wing_ft, backstage_depth_ft, display_unit, grid_size_ft, underlay_attachment_id, underlay_config_json, nodes_json, power_drops_json, cable_runs_json, suppressed_base_ids_json, notes, created_at, updated_at)
     VALUES ('sp-fest-base', 'evt-fest', ?, 32, 20, 14, 6, 4, 4, 'ft', 2, NULL, NULL, ?, ?, ?, '[]', 'Shared Festival Base house PA & AC drops', ?, ?)`,
    targetActId,
    JSON.stringify(nodes),
    JSON.stringify(drops),
    JSON.stringify(runs),
    now,
    now,
  );
}

/** Co-located CUJ documentation spec rendered to `docs/cujs/stage-plots.md`. */
export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'stage-plots',
  title: 'Interactive 2D Stage Plots, 3D Verticality & AC Power Budgeting',
  summary:
    'Interactive SVG stage plot canvas with Festival Base inheritance, 3D verticality cable runs, venue power drops, live 80%/100% AC circuit load verification, unified printable Advancing Packet, mobile layout, dark mode, and multi-tap stringer ratings.',
  scriptPath: 'docs/scripts/cuj-stage-plots.ts',
  journeys: [
    {
      id: 'CUJ-14',
      title: 'Interactive 2D Stage Plot, 3D Verticality, AC Power Budgeting & Advancing Packet',
      routes: '`/events/:id` → `Stage Plot`',
      steps: [
        '**Interactive SVG Stage Plot Canvas & Festival Base Layer:** Open `Summer Park Festival` → **Stage Plot**; verify the shared **Festival House Base** stage layout (32 ft × 20 ft stage + 14 ft Audience/FOH zone) with placed PA mains (`Main L`, `Main R` at 6 ft elevation), `Mains Tree (Ch 1–2)` station at 10 ft elevation, `Drums Riser`, `Guitar Rig`, `DX168 Stagebox`, `SL Strip` (15 ft built-in cord), `FOH SQ-5` console, and two labeled Venue Power Drops (`SL 20A` and `SR 20A`, each `20A / 120V`, `2× NEMA 5-15R Outlet`); verify only unplaced Patch List devices/channels appear in **Place from Patch List**.',
        '**3D Verticality & Cable Run Inspector:** Select `Mains L XLR` on the canvas verifying the selection halo, full 3D length breakdown (`Total: 26 ft (11.4 horiz + 10.0 elev/vert + 4.1 slack)`), human-readable inventory verdict (`Match: Too short (max 25 ft)`), healthy blue signal run (`Kick XLR · 13ft`) alongside red shortfall runs, `Cord Ownership`, and `Sync Length to Patch Row` controls.',
        '**Venue Power Drop Inspector & Multi-Act Festival Base Inheritance:** Select `SR 20A` to inspect voltage (`120V`), breaker rating (`20A`), and NEMA receptacle slots; switch to an individual act verifying inherited Festival Base nodes, place an unplaced channel from **Place from Patch List**, and save the updated Stage Plot.',
        '**AC Power Schedule & Cable Verification:** Verify the **AC Power Schedule & Cable Verification** panel showing `SL 20A` (`36%`, green bar, `7.2A · 860W`), `SR 20A` (`83%`, amber bar, `16.7A · 2000W`), errors sorted before warnings (`Mains L XLR`, `SLink Trunk`, `SR 20A` >80% continuous load warning, and unpowered `FOH SQ-5` warning).',
        '**Unified Advancing Packet Modal, `@media print`, Mobile (`390×844`) & Dark Mode:** Open **Advancing Packet**, select Stage Plot + AC Power Circuit Schedule + Patch Sheet, capture the modal and US Letter Portrait `@media print` confirming crisp vector SVG, circuit panel sub-labels, `83% ⚠ >80%` amber highlight, and clean section breaks into the full Patch Sheet & Festival Changeover Matrix; verify zero horizontal page overflow at `390×844` mobile and accessible dark-mode contrast on the Stage Plot canvas and power schedule.',
        '**Multi-Tap Stringer Read-Only Overview & AC Electrical Ratings Editor:** Open `50ft 5-Tap Stage Stringer` in read-only **Overview** to verify `Mid-cable taps:` (`@ 10 ft`, `@ 20 ft`, `@ 30 ft`, `@ 40 ft`), then open **AV Specs & Readiness** → **Edit Model** to verify editable intermediate stringer taps and the context-gated **AC Electrical Ratings** card (`5 AC outlets (from ports/ends)`, `Max Pass-Through / Strip (A): 15`) positioned below ports/interconnect.',
      ],
      shots: [
        {
          shot: 'cuj14-stage-plot-canvas',
          caption: 'CUJ-14a Interactive 2D Stage Plot Canvas & AC Power Schedule (Light Mode)',
        },
        {
          shot: 'cuj14-stage-plot-run-inspector',
          caption:
            'CUJ-14b Signal Cable Run Inspector with 3D Verticality Breakdown & Selection Halo',
        },
        {
          shot: 'cuj14-stage-plot-drop-inspector',
          caption: 'CUJ-14c Venue Power Drop Inspector (Voltage, Breaker & Receptacle Outlets)',
        },
        {
          shot: 'cuj14-advancing-modal',
          caption: 'CUJ-14d Print Advancing Packet Configuration Modal',
        },
        {
          shot: 'cuj14-advancing-print',
          caption:
            'CUJ-14e Unified Printable Advancing Packet — Stage Plot, AC Power Schedule & Patch Sheet (@media print)',
        },
        {
          shot: 'cuj14-stage-plot-mobile',
          caption: 'CUJ-14f Mobile (390×844) Stage Plot & Responsive AC Power Schedule',
        },
        {
          shot: 'cuj14-stage-plot-dark',
          caption: 'CUJ-14g Interactive 2D Stage Plot Canvas & AC Power Schedule (Dark Mode)',
        },
        {
          shot: 'cuj14-stringer-readonly',
          caption: 'CUJ-14h Multi-Tap Stringer Read-Only Overview with Mid-Cable Taps',
        },
        {
          shot: 'cuj14-stringer-ac-editor',
          caption: 'CUJ-14i Multi-Tap Stringer Interconnect & AC Electrical Ratings Editor',
        },
      ],
    },
  ],
};

/** Executes CUJ-14 Stage Plot, AC Power Schedule, Advancing Packet Print & Dark Mode checks. */
export async function runStagePlotJourneys(c: CujRunnerContext): Promise<void> {
  const { page, baseUrl, db, snap, snapFull } = c;
  seedStagePlotFixtures(db);

  // Sign back in as Admin and reset persisted Theme to Light Mode (CUJ-13 ends in Crew + Dark Mode)
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1440, height: 900 });
  const signOutBtn = page.getByRole('button', { name: 'Sign out' });
  if (await signOutBtn.isVisible()) {
    await signOutBtn.click();
    await page.getByLabel('Email').fill('admin@stagemanifest.local');
    await page.getByLabel('Password').fill('admin-pass-123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByLabel('Primary navigation')).toBeVisible();
  }
  await page.getByLabel('Primary navigation').getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Theme').selectOption('light');

  await page.goto(`${baseUrl}/events/evt-fest`);
  await page.getByRole('tab', { name: 'Stage Plot' }).click();

  const spTab = page.locator('sm-event-stage-plot-tab');
  await expect(spTab.getByText('AC Power Schedule & Cable Verification')).toBeVisible();
  await expect(spTab.locator('.power-panel').getByText('SL 20A', { exact: true })).toBeVisible();
  await expect(spTab.locator('.power-panel').getByText('SR 20A', { exact: true })).toBeVisible();
  await expect(spTab.getByText(/above 80% continuous load/i)).toBeVisible();

  await snapFull('cuj14-stage-plot-canvas');

  // Click a signal run to verify the 3D verticality length breakdown & human-readable match in the inspector
  await spTab
    .locator('sm-stage-plot-canvas')
    .getByText(/2× XLR · \d+ft/)
    .click();
  await expect(spTab.locator('sm-stage-plot-inspector').getByText(/Total: \d+ ft/)).toBeVisible();
  await expect(spTab.locator('sm-stage-plot-inspector').getByLabel('Bundle Qty')).toHaveValue('2');
  await expect(
    spTab.locator('sm-stage-plot-inspector').getByRole('button', { name: 'Split into 2 Runs' }),
  ).toBeVisible();
  await expect(spTab.locator('sm-stage-plot-inspector').getByText(/Too short/)).toBeVisible();
  await snapFull('cuj14-stage-plot-run-inspector');

  // Click a Venue Power Drop to verify the Power Drop inspector (voltage, breaker, NEMA receptacles)
  await spTab
    .locator('sm-stage-plot-canvas')
    .getByRole('button', { name: /SR 20A/ })
    .click();
  await expect(
    spTab.locator('sm-stage-plot-inspector').getByText('Venue Power Drop'),
  ).toBeVisible();
  await expect(spTab.locator('sm-stage-plot-inspector').getByLabel('Breaker (A)')).toHaveValue(
    '20',
  );
  await snapFull('cuj14-stage-plot-drop-inspector');

  // Verify Festival Base inheritance on a non-base Act + interactive Place from Patch List + Save Stage Plot
  const actSelect = spTab.locator('#sp-act');
  const actOptions = await actSelect
    .locator('option')
    .evaluateAll((opts) =>
      opts.map((o) => ({ value: (o as HTMLOptionElement).value, text: o.textContent ?? '' })),
    );
  const nonBaseAct = actOptions.find((o) => !o.text.includes('★'));
  const baseActOpt = actOptions.find((o) => o.text.includes('★'));
  if (nonBaseAct && baseActOpt) {
    await actSelect.selectOption(nonBaseAct.value);
    await expect(
      spTab.locator('sm-stage-plot-canvas').getByText('Main L', { exact: true }),
    ).toBeVisible();
    await spTab
      .locator('sm-stage-plot-inspector')
      .getByRole('button', { name: 'Back to palette' })
      .click()
      .catch(() => {});
    const placeBtn = spTab
      .locator('sm-stage-plot-inspector')
      .getByRole('button', { name: 'Place' })
      .first();
    if (await placeBtn.isVisible()) {
      await placeBtn.click();
      // Verify debounced auto-save settles cleanly to ✓ Saved without clicking Save
      await expect(spTab.getByText('✓ Saved')).toBeVisible({ timeout: 5000 });
    }
    await actSelect.selectOption(baseActOpt.value);
  }

  // Verify View Mode switching in the Stage Plot toolbar (Stage & Mics, Signal Backbone, AC Power, All)
  await spTab.getByRole('button', { name: 'Stage & Mics', exact: true }).click();
  await spTab.getByRole('button', { name: 'Signal Backbone', exact: true }).click();
  await spTab.getByRole('button', { name: 'AC Power', exact: true }).click();
  await spTab.getByRole('button', { name: 'All', exact: true }).click();

  // Open Advancing Packet print modal, verify split plots, capture modal & US Letter Portrait print preview
  await page.getByRole('button', { name: 'Advancing Packet', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Print Advancing Packet' })).toBeVisible();
  await expect(page.getByText('Stage & Mic Setup Plot (vector SVG)')).toBeVisible();
  await expect(page.getByText('Signal Backbone Plot (vector SVG)')).toBeVisible();
  await expect(page.getByText('AC Power Plot & Circuit Schedule', { exact: true })).toBeVisible();
  await snap('cuj14-advancing-modal');
  await page.evaluate(() => {
    window.print = () => {};
  });
  await page.getByRole('button', { name: 'Print Packet' }).click();
  await page.setViewportSize({ width: 730, height: 1056 });
  await page.emulateMedia({ media: 'print' });
  const advPacket = page.locator('sm-event-advancing-packet[active]');
  await expect(advPacket).toBeVisible();
  await expect(
    advPacket.getByRole('heading', { level: 1, name: /Stage & Mic Setup Plot/ }),
  ).toBeVisible();
  await expect(advPacket.getByRole('heading', { level: 1, name: /Signal Backbone/ })).toBeVisible();
  await expect(
    advPacket.getByRole('heading', { level: 1, name: /AC Power Plot & Circuit Schedule/ }),
  ).toBeVisible();
  await snapFull('cuj14-advancing-print');
  await page.emulateMedia({ media: 'screen' });
  await page.setViewportSize({ width: 1440, height: 900 });

  // Verify responsive Mobile (390×844) Stage Plot & horizontally scrollable AC Power table
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(spTab.getByText('AC Power Schedule & Cable Verification')).toBeVisible();
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2,
  );
  expect(hasHorizontalOverflow).toBe(false);
  await snapFull('cuj14-stage-plot-mobile');
  await page.setViewportSize({ width: 1440, height: 900 });

  // Verify Dark Mode contrast on Stage Plot canvas
  await page.getByLabel('Primary navigation').getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Theme').selectOption('dark');
  await page.goto(`${baseUrl}/events/evt-fest`);
  await page.getByRole('tab', { name: 'Stage Plot' }).click();
  await expect(spTab.getByText('AC Power Schedule & Cable Verification')).toBeVisible();
  await snapFull('cuj14-stage-plot-dark');
  await page.getByLabel('Primary navigation').getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Theme').selectOption('light');

  // Verify Multi-Tap Stringer read-only Overview shows mid-cable taps
  await page.goto(`${baseUrl}/models/mod-stringer-50`);
  await page.getByRole('heading', { name: '50ft 5-Tap Stage Stringer' }).waitFor();
  await expect(page.getByText('Mid-cable taps:')).toBeVisible();
  await expect(page.getByText(/@ 10 ft \(1× NEMA 5-15/)).toBeVisible();
  await snap('cuj14-stringer-readonly');

  // Verify Multi-Tap Stringer interconnect editor & gated AC Electrical Ratings card on an AC power model
  await page.goto(`${baseUrl}/models/mod-stringer-50?tab=specs&edit=1`);
  await page.getByRole('heading', { name: '50ft 5-Tap Stage Stringer' }).waitFor();
  await expect(page.getByText('AC Power Outlet (cap 5)')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Power & Physical Traits' })).toBeVisible();
  await expect(page.getByText('5 AC outlets (from ports/ends)')).toBeVisible();
  await expect(page.getByLabel('Max Pass-Through / Strip (A)')).toHaveValue('15');
  await snapFull('cuj14-stringer-ac-editor');
}
