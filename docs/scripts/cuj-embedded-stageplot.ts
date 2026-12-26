// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & Retina screenshot steps for Embedded Stage Plots,
 * Live `WebStagePlot` Studio Integration, Cross-App Readiness Reconciliation,
 * Unified Advancing Packet (`@media print`), and Crew Offline Venue Preview.
 */

import type { CujDomainSuiteDoc } from './cuj-spec.js';
import { expect, type BrowserContext } from '@playwright/test';
import type { DatabaseAdapter } from '@stagemanifest/server';
import type { CujRunnerContext } from './cuj-inventory.js';

const FEST_BASE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 400">
  <rect width="720" height="400" fill="#f8fafc"/>
  <rect x="40" y="28" width="640" height="240" rx="8" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
  <rect x="280" y="18" width="160" height="20" rx="4" fill="#0f172a"/><text x="360" y="32" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#ffffff">BACKSTAGE / UPSTAGE</text>
  <rect x="40" y="280" width="640" height="92" rx="6" fill="#f1f5f9" stroke="#cbd5e1" stroke-dasharray="6 4"/>
  <text x="360" y="58" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#0f172a">Amphitheater Main Stage (Festival Base)</text>
  <circle cx="130" cy="110" r="16" fill="#0284c7"/><text x="130" y="144" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">Main L (Everse 8)</text>
  <circle cx="590" cy="110" r="16" fill="#0284c7"/><text x="590" y="144" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">Main R (Everse 8)</text>
  <rect x="101" y="190" width="118" height="32" rx="5" fill="#0f766e"/><text x="160" y="210" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#ffffff">DX168 Stagebox</text>
  <rect x="298" y="140" width="124" height="32" rx="5" fill="#334155"/><text x="360" y="160" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#ffffff">Lead Vox (SM58)</text>
  <rect x="305" y="294" width="110" height="36" rx="6" fill="#0f766e"/><text x="360" y="316" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#ffffff">FOH SQ-5</text>
  <rect x="275" y="344" width="170" height="20" rx="4" fill="#0f172a"/><text x="360" y="358" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#ffffff">▼ AUDIENCE / FOH ▼</text>
</svg>`;

const FEST_HEADLINER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 400">
  <rect width="720" height="400" fill="#f8fafc"/>
  <rect x="40" y="28" width="640" height="240" rx="8" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
  <rect x="280" y="18" width="160" height="20" rx="4" fill="#0f172a"/><text x="360" y="32" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#ffffff">BACKSTAGE / UPSTAGE</text>
  <rect x="40" y="280" width="640" height="92" rx="6" fill="#f1f5f9" stroke="#cbd5e1" stroke-dasharray="6 4"/>
  <text x="360" y="58" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#0f172a">Summer Park Festival — Headliner Stage Plot</text>
  <circle cx="130" cy="110" r="16" fill="#0284c7"/><text x="130" y="144" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">Main L (Everse 8)</text>
  <circle cx="590" cy="110" r="16" fill="#0284c7"/><text x="590" y="144" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">Main R (Everse 8)</text>
  <rect x="101" y="190" width="118" height="32" rx="5" fill="#0f766e"/><text x="160" y="210" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#ffffff">DX168 Stagebox</text>
  <rect x="210" y="120" width="112" height="30" rx="5" fill="#7c3aed"/><text x="266" y="139" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#ffffff">Headliner Sax</text>
  <rect x="348" y="140" width="124" height="30" rx="5" fill="#334155"/><text x="410" y="159" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#ffffff">Lead Vox (SM58)</text>
  <rect x="305" y="294" width="110" height="36" rx="6" fill="#0f766e"/><text x="360" y="316" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#ffffff">FOH SQ-5</text>
  <rect x="275" y="344" width="170" height="20" rx="4" fill="#0f172a"/><text x="360" y="358" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#ffffff">▼ AUDIENCE / FOH ▼</text>
</svg>`;

const FEST_BASE_SVG_BW = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 400">
  <rect width="720" height="400" fill="#ffffff"/>
  <rect x="40" y="28" width="640" height="240" rx="8" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
  <rect x="280" y="18" width="160" height="20" rx="4" fill="#0f172a"/><text x="360" y="32" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#ffffff">BACKSTAGE / UPSTAGE</text>
  <rect x="40" y="280" width="640" height="92" rx="6" fill="#ffffff" stroke="#475569" stroke-dasharray="6 4"/>
  <text x="360" y="58" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#0f172a">Amphitheater Main Stage (Festival Base)</text>
  <circle cx="130" cy="110" r="16" fill="#ffffff" stroke="#0f172a" stroke-width="2"/><text x="130" y="144" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">Main L (Everse 8)</text>
  <circle cx="590" cy="110" r="16" fill="#ffffff" stroke="#0f172a" stroke-width="2"/><text x="590" y="144" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">Main R (Everse 8)</text>
  <rect x="101" y="190" width="118" height="32" rx="5" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/><text x="160" y="210" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#0f172a">DX168 Stagebox</text>
  <rect x="298" y="140" width="124" height="32" rx="5" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/><text x="360" y="160" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#0f172a">Lead Vox (SM58)</text>
  <rect x="305" y="294" width="110" height="36" rx="6" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/><text x="360" y="316" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">FOH SQ-5</text>
  <rect x="275" y="344" width="170" height="20" rx="4" fill="#0f172a"/><text x="360" y="358" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#ffffff">▼ AUDIENCE / FOH ▼</text>
</svg>`;

const FEST_HEADLINER_SVG_BW = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 400">
  <rect width="720" height="400" fill="#ffffff"/>
  <rect x="40" y="28" width="640" height="240" rx="8" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
  <rect x="280" y="18" width="160" height="20" rx="4" fill="#0f172a"/><text x="360" y="32" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#ffffff">BACKSTAGE / UPSTAGE</text>
  <rect x="40" y="280" width="640" height="92" rx="6" fill="#ffffff" stroke="#475569" stroke-dasharray="6 4"/>
  <text x="360" y="58" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#0f172a">Summer Park Festival — Headliner Stage Plot</text>
  <circle cx="130" cy="110" r="16" fill="#ffffff" stroke="#0f172a" stroke-width="2"/><text x="130" y="144" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">Main L (Everse 8)</text>
  <circle cx="590" cy="110" r="16" fill="#ffffff" stroke="#0f172a" stroke-width="2"/><text x="590" y="144" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">Main R (Everse 8)</text>
  <rect x="101" y="190" width="118" height="32" rx="5" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/><text x="160" y="210" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#0f172a">DX168 Stagebox</text>
  <rect x="210" y="120" width="112" height="30" rx="5" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/><text x="266" y="139" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#0f172a">Headliner Sax</text>
  <rect x="348" y="140" width="124" height="30" rx="5" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/><text x="410" y="159" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#0f172a">Lead Vox (SM58)</text>
  <rect x="305" y="294" width="110" height="36" rx="6" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/><text x="360" y="316" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#0f172a">FOH SQ-5</text>
  <rect x="275" y="344" width="170" height="20" rx="4" fill="#0f172a"/><text x="360" y="358" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#ffffff">▼ AUDIENCE / FOH ▼</text>
</svg>`;

function buildFestDerivedExports() {
  return {
    schemaVersion: 1,
    plotSvgs: [
      {
        actId: 'act-base',
        actName: 'Festival Base',
        colorMode: 'print_bw',
        svg: FEST_BASE_SVG_BW,
      },
      {
        actId: 'act-base',
        actName: 'Festival Base',
        colorMode: 'print_color',
        svg: FEST_BASE_SVG,
      },
      {
        actId: 'act-headliner',
        actName: 'Headliner',
        colorMode: 'print_bw',
        svg: FEST_HEADLINER_SVG_BW,
      },
      {
        actId: 'act-headliner',
        actName: 'Headliner',
        colorMode: 'print_color',
        svg: FEST_HEADLINER_SVG,
      },
    ],
    patchSheet: {
      acts: [
        {
          actId: 'act-base',
          actName: 'Festival Base',
          actKind: 'festival_base',
          inputs: [
            {
              ch: 1,
              source: 'Lead Vox',
              micType: 'Shure SM58 Vocal Mic',
              phantom48v: false,
              stand: 'Tall Boom',
              nodeHop: 'DX168 Ch 1 -> FOH SQ-5 Ch 1',
              owner: 'ours',
              notes: 'Foam windscreen fitted',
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
              notes: 'House main LR matrix',
            },
          ],
          nodes: [
            { id: 'n-sq5', label: 'FOH SQ-5 Console', kind: 'mixer', owner: 'ours' },
            {
              id: 'n-dx168',
              label: 'DX168 Stagebox',
              kind: 'stagebox',
              owner: 'ours',
              upstreamLabel: 'FOH SQ-5 Console',
              trunkLabel: '100 ft Cat6',
            },
          ],
          powerCircuits: [
            {
              label: 'SL 20A',
              role: 'pa',
              voltage: 120,
              breakerAmps: 20,
              totalWatts: 800,
              totalAmps: 6.7,
              loadPercent: 33,
              dropCount: 1,
              downstreamLabels: ['Main L (Everse 8)'],
            },
          ],
        },
        {
          actId: 'act-headliner',
          actName: 'Headliner',
          actKind: 'act',
          inputs: [
            {
              ch: 1,
              source: 'Lead Vox',
              micType: 'Shure SM58 Vocal Mic',
              phantom48v: false,
              stand: 'Tall Boom',
              nodeHop: 'DX168 Ch 1 -> FOH SQ-5 Ch 1',
              owner: 'ours',
              notes: 'Foam windscreen fitted',
            },
            {
              ch: 2,
              source: 'Headliner Sax',
              micType: 'Neumann KM 184 Condenser',
              phantom48v: true,
              stand: 'Tall Boom',
              nodeHop: 'DX168 Ch 2 -> FOH SQ-5 Ch 2',
              owner: 'ours',
              notes: 'Clip shockmount, -10 dB pad',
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
              notes: 'House main LR matrix',
            },
            {
              out: 'Mix 1',
              busName: 'Wedge 1 (Vox)',
              format: 'Mono',
              destination: 'Stage Center Monitor',
              nodeHop: 'DX168 Out 1',
              owner: 'ours',
              notes: 'Pre-fader center wedge',
            },
          ],
          nodes: [
            { id: 'n-sq5', label: 'FOH SQ-5 Console', kind: 'mixer', owner: 'ours' },
            {
              id: 'n-dx168',
              label: 'DX168 Stagebox',
              kind: 'stagebox',
              owner: 'ours',
              upstreamLabel: 'FOH SQ-5 Console',
              trunkLabel: '100 ft Cat6',
            },
          ],
          powerCircuits: [
            {
              label: 'SL 20A',
              role: 'pa',
              voltage: 120,
              breakerAmps: 20,
              totalWatts: 1020,
              totalAmps: 8.5,
              loadPercent: 43,
              dropCount: 1,
              downstreamLabels: ['Main L (Everse 8)', 'FOH SQ-5'],
            },
            {
              label: 'SR 20A',
              role: 'backline',
              voltage: 120,
              breakerAmps: 20,
              totalWatts: 1990,
              totalAmps: 16.6,
              loadPercent: 83,
              dropCount: 1,
              downstreamLabels: ['Main R (Everse 8)', 'Backline Amp'],
            },
          ],
        },
      ],
    },
  };
}

function seedEmbeddedStagePlotFixtures(db: DatabaseAdapter): void {
  const now = new Date().toISOString();
  db.run(
    `INSERT OR IGNORE INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, default_ports_json, sort_order)
     VALUES ('cat-stand', 'stands', 'Stands', 'stand', 'bulk', '{"schemaVersion":1,"items":[]}', 8)`,
  );
  const tallStandSpecs = JSON.stringify({ schemaVersion: 1, custom: {}, standType: 'tall_boom' });
  db.run(
    `INSERT OR IGNORE INTO item_models
      (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, default_replacement_cost_cents, weight_grams, specs_json, ports_json, requirements_json, provides_json, created_at, updated_at)
     VALUES
      ('mod-stand-tall', 'km-210-9', 'K&M 210/9 Tall Boom Stand', '21090', NULL, 'cat-stand', 'bulk', 0, 8900, 3100, ?, '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[{"kind":"mic-stand","capacity":1}]}', ?, ?)`,
    tallStandSpecs,
    now,
    now,
  );
  db.run(
    `INSERT OR IGNORE INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, notes, updated_at)
     VALUES ('bs-stand-tall', 'mod-stand-tall', 'loc-shop', NULL, 6, 'Stand bag A', ?)`,
    now,
  );
  db.run(
    `INSERT OR IGNORE INTO events
      (id, name, event_kind, venue, address, client, contact_name, contact_phone, crew_notes, start_at, end_at, status, created_at, updated_at)
     VALUES
      ('evt-fest', 'Summer Park Festival', 'gig', 'Amphitheater Main Stage', '800 Park Blvd', 'City Music Trust', 'Elena Cho', '555-0199', 'Multi-stage advancing with FOH SQ-5 & Everse 8 mains.', '2026-08-22T17:00:00.000Z', '2026-08-23T05:00:00.000Z', 'planned', ?, ?)`,
    now,
    now,
  );
  db.run(
    `INSERT OR IGNORE INTO event_items (id, event_id, model_id, quantity, source, created_at) VALUES
      ('ei-fest-sq5', 'evt-fest', 'mod-sq5', 1, 'manual', ?),
      ('ei-fest-ev8', 'evt-fest', 'mod-ev8', 2, 'manual', ?),
      ('ei-fest-xlr', 'evt-fest', 'mod-xlr25', 4, 'manual', ?)`,
    now,
    now,
    now,
  );
}

/** Co-located CUJ documentation spec rendered to `docs/cujs/embedded-stageplot.md`. */
export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'embedded-stageplot',
  title: 'Embedded WebStagePlot Studio, Readiness Reconciliation & Advancing',
  summary:
    'Two-origin embedded WebStagePlot editor inside flex-fill 100dvh Event workspace, in-embed [Main Stage ▾] [+] [⋯] document switching & Fullscreen mode, live Event Gear placement & StageManifest Model linking, cross-app Readiness shortfall reconciliation with live catalog-updated push, unified Advancing Packet printing, dark mode, mobile responsiveness, and offline fallback outer doc bar + stored SVG/patch previews.',
  scriptPath: 'docs/scripts/cuj-embedded-stageplot.ts',
  journeys: [
    {
      id: 'CUJ-13',
      title:
        'Embedded WebStagePlot Studio, In-Embed Multi-Stage Switching & Readiness Reconciliation',
      routes: '`/events/:id?tab=stage-plot` & `?tab=plan`',
      steps: [
        '**Live Embedded Studio (`Stage Plot & Patch`):** Open `Summer Park Festival` → **Stage Plot & Patch**, verify the compact 1-row Event header and flex-fill desktop container (zero outer page scrollbar, outer doc bar hidden while live guest is connected), and launch `Main Stage` inside `<sm-embed-app-frame>` (falling back cleanly to the compact fallback outer doc bar + stored `derivedExports` SVG/patch previews when offline or unconfigured). Verify `Event Gear` tracks packed counts (`0 / 2 placed`), place `EV Everse 8 Powered Speaker`, link a Vocal Mic to `Shure SM58 Vocal Mic`, click **Save to StageManifest**, add `VIP Courtyard` and switch back to `Main Stage` via the in-embed `[Main Stage ▾] [+] [⋯]` switcher, and verify Fullscreen mode.',
        '**Readiness Reconciliation, Cable Runs, Advisories & Live `catalog-updated` Push:** Switch to **Plan & Readiness** confirming `embeddedModelDemands` surfaces `Shure SM58 Vocal Mic` (`Short 1`) alongside `embeddedPreflight`; click **`+ Add 1 to Event`** to resolve the shortfall and verify live `catalog-updated` pushes updated `1 / 1 placed` counters into the embedded editor without reloading the iframe. Also verify `Stage Plot Pre-Flight` highlights, length-aware `Length-Verified Stage Cable Runs` (`Too Short` / `OK`), and `Stage Plot Advisories` (`Unlinked Gear`).',
        '**Dark Mode Theme Propagation:** Switch **Settings → Theme** to `Dark`, return to **Stage Plot & Patch**, and verify `resolveEmbedTheme` keeps the embedded canvas and controls legible in dark mode.',
      ],
      shots: [
        {
          shot: 'cuj13-embedded-stageplot-studio',
          caption:
            'CUJ-13a Flex-Fill Embedded WebStagePlot Studio & In-Embed Main Stage ▾ / + / ⋯ Switcher',
        },
        {
          shot: 'cuj13-embedded-patch-drawer',
          caption: 'CUJ-13b Embedded WebStagePlot Expanded Patch Drawer',
        },
        {
          shot: 'cuj13-embedded-tech-pack',
          caption: 'CUJ-13c Embedded WebStagePlot 2. Tech Pack View (Patch, Nodes & Power)',
        },
        {
          shot: 'cuj13-readiness-reconciliation',
          caption: 'CUJ-13d Plan & Readiness Reconciliation with Embedded Model Demands',
        },
        {
          shot: 'cuj13-readiness-warnings-advisories',
          caption:
            'CUJ-13e Plan & Readiness Pre-Flight Warnings, Length-Verified Cable Runs & Unlinked Advisories',
        },
        {
          shot: 'cuj13-readiness-error',
          caption: 'CUJ-13f Plan & Readiness Blocking Pre-Flight Error State',
        },
        {
          shot: 'cuj13-stageplot-dark',
          caption: 'CUJ-13g Stage Plot & Patch in Dark Mode',
        },
        {
          shot: 'cuj13-readiness-dark',
          caption: 'CUJ-13h Plan & Readiness Shortfalls & Conflicts in Dark Mode',
        },
      ],
    },
    {
      id: 'CUJ-14',
      title: 'Unified Advancing Packet, Mobile Layout & Crew Offline Stage Plot Preview',
      routes: '`/events/:id` (`Advancing Packet`, `@media print`, Crew Offline)',
      steps: [
        '**Advancing Packet Configuration & `@media print`:** Open **Advancing Packet**, select `Main Stage: Headliner` from the Stage Plot / Act picker (omitting `VIP Courtyard`), toggle **Stage Plot (vector SVG)**, **AC Power Circuit Schedule**, and **Input / Output Patch List**, and print US Letter Portrait output.',
        '**Mobile (`390×844`) & Crew Offline Venue Preview:** Verify zero horizontal page overflow at `390×844`, pin the event offline via **⋯ → Pin Offline**, go offline (`Offline — Read-Only Venue Mode`), and confirm **Stage Plot & Patch** displays the offline fallback outer doc bar (`⋯` options) and renders stored `derivedExports.plotSvgs` (`<img src="blob:...">`) + `patchSheet` tables with `"Offline preview — connect once to load the interactive Stage Plot editor"`.',
      ],
      shots: [
        {
          shot: 'cuj14-advancing-modal',
          caption: 'CUJ-14a Print Advancing Packet Modal with Act / Stage Layer Picker',
        },
        {
          shot: 'cuj14-advancing-print',
          caption:
            'CUJ-14b Printable Advancing Packet — Vector Stage Plot, AC Circuits & Patch List (@media print)',
        },
        {
          shot: 'cuj14-stageplot-mobile',
          caption: 'CUJ-14c Mobile (390×844) Event Stage Plot & Patch Tab',
        },
        {
          shot: 'cuj14-offline-stageplot-preview',
          caption: 'CUJ-14d Crew Offline Read-Only Stored Stage Plot & Patch Preview',
        },
        {
          shot: 'cuj14-offline-stageplot-power',
          caption: 'CUJ-14e Crew Offline Read-Only AC Power Schedule Preview',
        },
        {
          shot: 'cuj14-offline-stageplot-patch',
          caption: 'CUJ-14f Crew Offline Read-Only Patch List Preview',
        },
        {
          shot: 'cuj14-offline-mobile',
          caption: 'CUJ-14g Mobile (390×844) Crew Offline Stored Stage Plot Preview',
        },
      ],
    },
  ],
};

/** Executes CUJ-13 and CUJ-14 with live browser interactions and Retina screenshots. */
export async function runEmbeddedStagePlotJourneys(
  c: CujRunnerContext,
  ctx: BrowserContext,
): Promise<void> {
  const { page, baseUrl, db, hasLiveWebStagePlot, snap, snapFull } = c;
  const nav = () => page.getByLabel('Primary navigation');
  const dismissToasts = async () => {
    const closeBtn = page.getByRole('button', { name: 'Close notification' });
    while ((await closeBtn.count()) > 0 && (await closeBtn.first().isVisible())) {
      await closeBtn.first().click();
    }
    await page.mouse.move(0, 0);
  };

  seedEmbeddedStagePlotFixtures(db);

  // Switch back to Light mode and Admin session cleanly after CUJ-12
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

  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Summer Park Festival', { exact: true }).click();
  await page.getByRole('heading', { name: 'Summer Park Festival' }).waitFor();

  const summaryJson = JSON.stringify({
    schemaVersion: 1,
    appKind: 'stageplot',
    generatorVersion: 1,
    title: 'Main Stage',
    linkedModelDemands: [
      {
        modelId: 'mod-ev8',
        modelName: 'EV Everse 8 Powered Speaker',
        quantity: 2,
        domainGroup: 'pa_speakers',
      },
      { modelId: 'mod-sm58', modelName: 'Shure SM58 Vocal Mic', quantity: 1 },
    ],
    cableRunDemands: [
      {
        id: 'run-vox-1',
        label: 'Lead Vox XLR',
        signalType: 'audio-analog-mic-line',
        requiredLengthFt: 25,
        sourceConnectorType: 'xlr-3m',
        destinationConnectorType: 'xlr-3f',
        readinessKind: 'xlr-cable',
        quantity: 2,
      },
    ],
    capabilityDemands: [],
    preflight: { errorCount: 0, warningCount: 1, highlights: [] },
    unlinkedAdvisories: [],
  });
  const derivedJson = JSON.stringify(buildFestDerivedExports());

  if (hasLiveWebStagePlot) {
    await page.getByRole('tab', { name: 'Stage Plot & Patch' }).click();
    await page.getByRole('button', { name: '+ Create Main Stage Plot' }).click();

    const frame = page.frameLocator('sm-embed-app-frame iframe');
    await frame.locator('[data-testid="wsp-save-btn"]').waitFor({ timeout: 15_000 });

    const openEventGear = async () => {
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

    await openEventGear();
    await frame.locator('[data-packed-model-id="mod-ev8"]').waitFor({ state: 'visible' });
    await expect(frame.locator('[data-testid="packed-counter-mod-ev8"]')).toContainText(
      '0 / 2 placed',
    );
    await frame.locator('[data-packed-model-id="mod-ev8"]').click();
    await expect(frame.locator('[data-testid="packed-counter-mod-ev8"]')).toContainText(
      '1 / 2 placed',
    );

    await openEventGear();
    await frame.locator('#wsp-lib-tab-library').click();
    await frame.locator('[data-library-id="node-stagebox-32"]').click();
    const nodeLabelInput = frame.locator('#wsp-node-label');
    if (!(await nodeLabelInput.isVisible())) {
      await frame.locator('[data-testid="wsp-toggle-inspector"]').click();
      await nodeLabelInput.waitFor();
    }
    await nodeLabelInput.fill('SB-A');

    await openEventGear();
    await frame.locator('#wsp-lib-tab-library').click();
    await frame.locator('[data-library-id="gear-vox-mic"]').click();
    const linkerInput = frame.locator('[data-testid="wsp-model-linker-input"]');
    if (!(await linkerInput.isVisible())) {
      await frame.locator('[data-testid="wsp-toggle-inspector"]').click();
      await linkerInput.waitFor();
    }
    await linkerInput.scrollIntoViewIfNeeded();
    await linkerInput.click();
    await linkerInput.fill('Shure SM58');
    await frame.getByRole('option', { name: /Shure SM58 Vocal Mic/ }).click();
    await expect(frame.locator('[data-testid="wsp-model-linked-badge"]')).toBeVisible();
    await frame.locator('#wsp-item-label').fill('Vox 1');
    const routeTargetSelect = frame.locator('select[aria-label="Mic Out route target"]');
    await routeTargetSelect.scrollIntoViewIfNeeded();
    await routeTargetSelect.selectOption('patch_node');

    const preSaveExpand = frame.getByRole('button', { name: /Expand/ });
    if (await preSaveExpand.isVisible()) {
      await preSaveExpand.click();
      await frame.locator('input[aria-label="48V phantom power for Ch 1"]').waitFor();
      const colsToggle = frame.locator('[data-testid="wsp-console-columns-toggle"]');
      if ((await colsToggle.getAttribute('aria-pressed')) !== 'true') {
        await colsToggle.click();
      }
      await frame.locator('input[aria-label="48V phantom power for Ch 1"]').check();
      await frame.locator('input[aria-label="Notes for Ch 1"]').fill('Foam windscreen fitted');

      const addChBtn = frame.getByRole('button', { name: '+ Add Channel' });
      await addChBtn.click();
      await frame.locator('input[aria-label="Source name for Ch 2"]').fill('Kick');
      await frame.locator('input[aria-label="Mic or DI for Ch 2"]').fill('Beta 52A');
      await frame.locator('select[aria-label="Stand type for Ch 2"]').selectOption('short_boom');

      await addChBtn.click();
      await frame.locator('input[aria-label="Source name for Ch 3"]').fill('Keys L');
      await frame.locator('input[aria-label="Mic or DI for Ch 3"]').fill('Radial J48 DI');
      await frame.locator('select[aria-label="Stand type for Ch 3"]').selectOption('none');
      await frame.locator('input[aria-label="Notes for Ch 3"]').fill('Stereo DI pair');

      await addChBtn.click();
      await frame.locator('input[aria-label="Source name for Ch 4"]').fill('Keys R');
      await frame.locator('input[aria-label="Mic or DI for Ch 4"]').fill('Radial J48 DI');
      await frame.locator('select[aria-label="Stand type for Ch 4"]').selectOption('none');
      await frame.locator('button[aria-label="Toggle stereo pair for Ch 3"]').click();
      await page.waitForTimeout(100);

      const preSaveCollapse = frame.getByRole('button', { name: /Collapse/ });
      if (await preSaveCollapse.isVisible()) {
        await preSaveCollapse.click();
        await page.waitForTimeout(100);
      }
    }

    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/events/evt-fest/documents/') && res.request().method() === 'PUT',
      ),
      frame.locator('[data-testid="wsp-save-btn"]').click(),
    ]);

    // Verify flex-fill (zero outer page scrollbar) & hidden outer doc bar while live guest is connected
    await expect(page.locator('sm-event-embedded-doc-host .ed-doc-bar')).toHaveCount(0);
    const hasOuterScroll = await page.evaluate(
      () => document.documentElement.scrollHeight > window.innerHeight + 2,
    );
    expect(hasOuterScroll).toBe(false);

    // Create VIP Courtyard and switch back to Main Stage via the in-embed [Main Stage ▾] [+] [⋯] switcher
    await frame.locator('[data-testid="wsp-embed-doc-add"]').click();
    await page.locator('#ed-new-label').fill('VIP Courtyard');
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(frame.locator('[data-testid="wsp-embed-doc-switcher"]')).toContainText(
      'VIP Courtyard',
      { timeout: 15_000 },
    );
    await frame.locator('[data-testid="wsp-embed-doc-switcher"]').click();
    await frame
      .locator('[data-testid^="wsp-embed-doc-option-"]')
      .filter({ hasText: 'Main Stage' })
      .click();
    await expect(frame.locator('[data-testid="wsp-embed-doc-switcher"]')).toContainText(
      'Main Stage',
      { timeout: 15_000 },
    );
    await frame.locator('[data-testid="wsp-save-btn"]').waitFor({
      state: 'visible',
      timeout: 15_000,
    });
    await frame.locator('[data-testid="wsp-lib-tab-event-gear"]').waitFor({
      state: 'attached',
      timeout: 15_000,
    });

    // Verify Fullscreen toggle keeps in-embed switcher active, then exit Fullscreen
    await frame.locator('[data-testid="wsp-embed-fullscreen-btn"]').click();
    await expect(
      page.locator('sm-event-embedded-doc-host sm-embed-app-frame .embed-shell.is-fullscreen'),
    ).toBeVisible();
    await expect(frame.locator('[data-testid="wsp-embed-doc-switcher"]')).toContainText(
      'Main Stage',
    );
    await frame.locator('[data-testid="wsp-embed-fullscreen-btn"]').click();
    await expect(
      page.locator('sm-event-embedded-doc-host sm-embed-app-frame .embed-shell.is-fullscreen'),
    ).toHaveCount(0);

    await dismissToasts();
    await frame
      .getByText('Saved to StageManifest')
      .waitFor({ state: 'hidden', timeout: 5000 })
      .catch(() => {});
    await snap('cuj13-embedded-stageplot-studio');

    const expandDrawerBtn = frame.getByRole('button', { name: /Expand/ });
    if (await expandDrawerBtn.isVisible()) {
      await expandDrawerBtn.click();
      await page.waitForTimeout(150);
      await snap('cuj13-embedded-patch-drawer');
      const collapseDrawerBtn = frame.getByRole('button', { name: /Collapse/ });
      if (await collapseDrawerBtn.isVisible()) {
        await collapseDrawerBtn.click();
        await page.waitForTimeout(100);
      }
    }

    const techPackBtn = frame.getByText('2. Tech Pack', { exact: true });
    if (await techPackBtn.isVisible()) {
      await techPackBtn.click();
      await page.waitForTimeout(200);
      await snap('cuj13-embedded-tech-pack');
      await frame.getByText('1. Editor', { exact: true }).click();
      await page.waitForTimeout(150);
    }
  } else {
    const now = new Date().toISOString();
    db.run(
      `INSERT OR IGNORE INTO event_embedded_documents
        (id, event_id, app_kind, label, sort_order, revision, document_json, document_sha256, summary_json, summary_sha256, derived_exports_json, updated_by_user_id, updated_at)
       VALUES
        ('doc-fest-main', 'evt-fest', 'stageplot', 'Main Stage', 0, 1, '{"schemaVersion":1}', 'sha-doc-fest', ?, 'sha-sum-fest', ?, NULL, ?)`,
      summaryJson,
      derivedJson,
      now,
    );
    await page.goto(`${baseUrl}/events/evt-fest?tab=stage-plot`);
    await page.locator('sm-embed-app-frame img.embedded-svg-img').first().waitFor();
    await snap('cuj13-embedded-stageplot-studio');
  }

  // Verify Plan & Readiness reconciliation (`+ Add 1 to Event`) and live catalog-updated push
  await page.getByRole('tab', { name: 'Plan & Readiness' }).click();
  const demands = page.locator('[data-testid="embedded-model-demands"]');
  await expect(demands).toContainText('Shure SM58 Vocal Mic');
  await expect(demands).toContainText('Short 1');
  await dismissToasts();
  await snap('cuj13-readiness-reconciliation');

  await demands.getByRole('button', { name: '+ Add 1 to Event' }).click();
  await expect(demands).toContainText('OK');

  if (hasLiveWebStagePlot) {
    await page.getByRole('tab', { name: 'Stage Plot & Patch' }).click();
    const frame = page.frameLocator('sm-embed-app-frame iframe');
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
    await expect(frame.locator('[data-testid="packed-counter-mod-sm58"]')).toContainText(
      '1 / 1 placed',
    );
  }

  // Enrich Main Stage summary & derived exports with cable runs, preflight highlights, advisories, and multi-act exports
  const enrichedSummaryJson = JSON.stringify({
    schemaVersion: 1,
    appKind: 'stageplot',
    generatorVersion: 1,
    title: 'Main Stage',
    linkedModelDemands: [
      {
        modelId: 'mod-ev8',
        modelName: 'EV Everse 8 Powered Speaker',
        quantity: 2,
        domainGroup: 'pa_speakers',
      },
      { modelId: 'mod-sm58', modelName: 'Shure SM58 Vocal Mic', quantity: 1 },
    ],
    cableRunDemands: [
      {
        id: 'run-vox-1',
        label: 'Lead Vox XLR',
        signalType: 'audio-analog-mic-line',
        requiredLengthFt: 25,
        sourceConnectorType: 'xlr-3m',
        destinationConnectorType: 'xlr-3f',
        readinessKind: 'xlr-cable',
        quantity: 2,
      },
      {
        id: 'run-foh-short',
        label: 'FOH Return Line',
        signalType: 'audio-analog-mic-line',
        requiredLengthFt: 50,
        sourceConnectorType: 'xlr-3m',
        destinationConnectorType: 'xlr-3f',
        readinessKind: 'xlr-cable',
        quantity: 1,
      },
    ],
    capabilityDemands: [],
    preflight: {
      errorCount: 0,
      warningCount: 2,
      highlights: [
        {
          severity: 'warning',
          code: 'AC_LOAD_83',
          title: 'SR 20A circuit at 83% (>80% continuous)',
          actName: 'Headliner',
        },
        {
          severity: 'warning',
          code: 'CABLE_SLACK',
          title: 'Verify 50 ft stage-right snake slack',
          actName: 'Headliner',
        },
      ],
    },
    unlinkedAdvisories: [
      {
        label: 'Guest Keyboard Mono DI',
        entityKind: 'item',
        actName: 'Headliner',
        reason: 'Not linked to a StageManifest catalog model',
      },
    ],
  });
  db.run(
    `UPDATE event_embedded_documents SET summary_json = ?, derived_exports_json = ? WHERE event_id = 'evt-fest' AND sort_order = 0`,
    enrichedSummaryJson,
    derivedJson,
  );
  await page.goto(`${baseUrl}/events/evt-fest?tab=plan`);
  await expect(page.locator('[data-testid="embedded-preflight-summary"]')).toContainText(
    '2 warnings',
  );
  await expect(page.locator('[data-testid="embedded-cable-runs"]')).toContainText('×2');
  await expect(page.locator('[data-testid="embedded-cable-runs"]')).toContainText(
    'XLR-3M → XLR-3F',
  );
  await expect(page.locator('[data-testid="embedded-cable-runs"]')).toContainText('Too Short');
  await expect(page.locator('[data-testid="embedded-advisories"]')).toContainText(
    'Guest Keyboard Mono DI',
  );
  await dismissToasts();
  await snapFull('cuj13-readiness-warnings-advisories');

  // Also verify blocking Error Pre-Flight state (1 error, 2 warnings), then restore warnings-only summary
  const errorSummaryJson = JSON.stringify({
    ...JSON.parse(enrichedSummaryJson),
    preflight: {
      errorCount: 1,
      warningCount: 2,
      highlights: [
        {
          severity: 'error',
          code: 'AC_OVERLOAD_105',
          title: 'SR 20A circuit overloaded at 105% (>100% breaker limit)',
          actName: 'Headliner',
        },
        {
          severity: 'warning',
          code: 'AC_LOAD_83',
          title: 'SL 20A circuit at 83% (>80% continuous)',
          actName: 'Headliner',
        },
        {
          severity: 'warning',
          code: 'CABLE_SLACK',
          title: 'Verify 50 ft stage-right snake slack',
          actName: 'Headliner',
        },
      ],
    },
  });
  db.run(
    `UPDATE event_embedded_documents SET summary_json = ? WHERE event_id = 'evt-fest' AND sort_order = 0`,
    errorSummaryJson,
  );
  await page.goto(`${baseUrl}/events/evt-fest?tab=plan`);
  await expect(page.locator('[data-testid="embedded-preflight-summary"]')).toContainText('1 error');
  await dismissToasts();
  await snapFull('cuj13-readiness-error');
  db.run(
    `UPDATE event_embedded_documents SET summary_json = ? WHERE event_id = 'evt-fest' AND sort_order = 0`,
    enrichedSummaryJson,
  );

  await page.goto(`${baseUrl}/events/evt-fest?tab=stage-plot`);
  await expect(page.getByRole('heading', { name: 'Summer Park Festival' })).toBeVisible();

  // CUJ-13d: Dark mode Stage Plot verification
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByLabel('Theme').selectOption('dark');
  await page.goto(`${baseUrl}/events/evt-fest?tab=stage-plot`);
  if (hasLiveWebStagePlot) {
    await page
      .frameLocator('sm-embed-app-frame iframe')
      .locator('[data-testid="wsp-save-btn"]')
      .waitFor({ timeout: 15_000 });
  }
  await dismissToasts();
  await snap('cuj13-stageplot-dark');
  await page.goto(`${baseUrl}/events/evt-fest?tab=plan`);
  await expect(page.locator('[data-testid="embedded-preflight-summary"]')).toBeVisible();
  await dismissToasts();
  await snapFull('cuj13-readiness-dark');
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByLabel('Theme').selectOption('light');

  // CUJ-14a/b: Advancing Packet modal & US Letter @media print (scoped strictly to Main Stage: Headliner)
  await page.goto(`${baseUrl}/events/evt-fest?tab=stage-plot`);
  await page.getByRole('button', { name: 'Advancing Packet', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Advancing Packet' })).toBeVisible();
  const actSelect = page.getByLabel('Stage Plot / Act');
  if (await actSelect.isVisible()) {
    const headlinerVal = await actSelect
      .locator('option')
      .evaluateAll((opts) =>
        opts.find((o) => o.textContent?.includes('Headliner'))?.getAttribute('value'),
      );
    if (headlinerVal) await actSelect.selectOption(headlinerVal);
  }
  await snap('cuj14-advancing-modal');

  await page.evaluate(() => {
    window.print = () => {};
  });
  await page.getByRole('button', { name: 'Print Packet', exact: true }).click();
  await page.setViewportSize({ width: 730, height: 1056 });
  await page.emulateMedia({ media: 'print' });
  const advPacket = page.locator('sm-event-advancing-packet[active]');
  await expect(advPacket).toBeVisible();
  await expect(advPacket.locator('img.embedded-svg-img').first()).toBeVisible();
  await expect(advPacket.getByText('Headliner Sax')).toBeVisible();
  await expect(advPacket.getByText('VIP Courtyard')).toHaveCount(0);
  await snapFull('cuj14-advancing-print');
  await page.emulateMedia({ media: 'screen' });
  await page.setViewportSize({ width: 1440, height: 900 });

  // CUJ-14c: Mobile (390x844) layout without horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2,
  );
  expect(mobileOverflow).toBe(false);
  await dismissToasts();
  await snap('cuj14-stageplot-mobile');
  await page.setViewportSize({ width: 1440, height: 900 });

  // CUJ-14d: Crew Pin Offline -> Offline stored SVG + Patch preview
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').fill('crew@stagemanifest.local');
  await page.getByLabel('Password').fill('crew-pass-456');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();

  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Summer Park Festival', { exact: true }).click();
  await page.getByRole('button', { name: 'More event actions' }).click();
  await page.getByRole('button', { name: 'Pin Offline', exact: true }).click();
  await page
    .getByRole('region', { name: 'Notifications' })
    .getByText('Pinned read-only venue bundle offline')
    .waitFor();

  await ctx.setOffline(true);
  await page.getByRole('tab', { name: 'Stage Plot & Patch' }).click();
  await expect(page.getByText(/Offline — Read-Only Venue Mode/)).toBeVisible();
  await expect(page.locator('sm-event-embedded-doc-host .ed-doc-bar')).toBeVisible();
  await expect(
    page.locator('sm-event-embedded-doc-host .ed-doc-bar').getByRole('button', {
      name: 'Stage Plot options',
    }),
  ).toBeVisible();
  await expect(
    page.getByText('Offline preview — connect once to load the interactive Stage Plot editor'),
  ).toBeVisible();
  await expect(page.locator('sm-embed-app-frame img.embedded-svg-img').first()).toBeVisible();
  await dismissToasts();
  await snap('cuj14-offline-stageplot-preview');

  await page.locator('sm-embed-app-frame').getByRole('tab', { name: 'AC Power Schedule' }).click();
  await expect(page.locator('sm-embed-app-frame').getByText('SL 20A')).toBeVisible();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(100);
  await snap('cuj14-offline-stageplot-power');

  await page.locator('sm-embed-app-frame').getByRole('tab', { name: 'Patch List' }).click();
  await expect(page.locator('sm-embed-app-frame').getByText('Lead Vox')).toBeVisible();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(100);
  await snap('cuj14-offline-stageplot-patch');

  await page.locator('sm-embed-app-frame').getByRole('tab', { name: 'Stage Plot' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const offlineMobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2,
  );
  expect(offlineMobileOverflow).toBe(false);
  await snap('cuj14-offline-mobile');
  await page.setViewportSize({ width: 1440, height: 900 });

  // Restore online Admin session cleanly for CUJ-15..23
  await ctx.setOffline(false);
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').fill('admin@stagemanifest.local');
  await page.getByLabel('Password').fill('admin-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
}
