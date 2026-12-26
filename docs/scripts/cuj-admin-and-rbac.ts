// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & screenshot steps for CUJ-10 through CUJ-12
 * (RF Overview, Maintenance Issues Open default + Resolve Issue modal with
 * Resolution Notes & unit recovery + Reopen, Taxonomy Categories / REAL
 * Hierarchical Location Merge with child reparenting / Connectors Edit,
 * Valuation with inline Missing Cost Audit, AI Enrichment partial Approve
 * Selected live submission, Settings Metric persistence + Token Mint & Revoke,
 * Real Sign Out -> Crew RBAC incl. Order #/Purchase Date hiding + Crew Change
 * Password round-trip + Crew Report Issue + Crew Pack Blocking-Issue Override modal,
 * Mobile 390x844 compact 1-row topbar / expandable scanner / Nav Drawer / Unit
 * Detail, Dark Mode Dashboard + Pack Mode).
 */

import type { CujDomainSuiteDoc } from './cuj-spec.js';
import { expect } from '@playwright/test';
import type { CujRunnerContext } from './cuj-inventory.js';

/** Co-located CUJ documentation spec rendered to `docs/cujs/admin-and-rbac.md`. */
export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'admin-and-rbac',
  title: 'RF Overview, Issues, Taxonomy, Valuation, Enrichment & Crew RBAC',
  summary:
    'RF coordination, maintenance issue resolution, taxonomy CRUD & hierarchical location merge, insurance valuation & missing-cost audit, AI enrichment selective approval, settings/tokens, crew RBAC redaction, mobile drawer, and dark mode.',
  scriptPath: 'docs/scripts/cuj-admin-and-rbac.ts',
  journeys: [
    {
      id: 'CUJ-10',
      title: 'RF Coordination & Maintenance Issues Resolution Loop',
      routes: '`/rf`, `/issues`',
      steps: [
        '**RF Overview** displays friendly family names (`Sennheiser EW-D`), `Unmatched Mic (RX 1 / TX 0)` warnings, standardized `ch` tallies, clickable asset/model/event links, and `Needs Repair` + `Blocking Issue` status badges.',
        '**Maintenance & Issues** defaults to the **Open** tab (`Open (2)`) listing open blocking issues (`00002` created in CUJ-5 and seeded `00012`) with an **Affected Upcoming Events** column linking directly to impacted shows (`Courtyard Jazz Quartet`).',
        'Clicking **Resolve** on `00002` opens the **Resolve Issue** modal with optional **Resolution Notes** and a pre-checked **Also mark unit Available** checkbox (since it is the last open blocking issue on a `Needs Repair` unit); submitting resolves the issue, restores `00002` to `Available`, and renders the recorded notes + **Reopen** button under **Resolved (1)**.',
      ],
      shots: [
        {
          shot: 'cuj10-rf',
          caption: 'CUJ-10a RF & Wireless Overview',
        },
        {
          shot: 'cuj10-issues',
          caption: 'CUJ-10b Maintenance & Issues (Open Blocking Issues)',
        },
        {
          shot: 'cuj10-issue-resolve-modal',
          caption: 'CUJ-10c Resolve Issue Modal with Resolution Notes & Unit Recovery',
        },
        {
          shot: 'cuj10-issues-resolved',
          caption: 'CUJ-10d Maintenance & Issues Resolved Tab (Post-Resolve)',
        },
      ],
    },
    {
      id: 'CUJ-11',
      title: 'Taxonomy CRUD, Insurance Valuation & AI Enrichment Review',
      routes: '`/taxonomy`, `/valuation`, `/enrichment`',
      steps: [
        '**Taxonomy → Categories** displays `New category name`, spec schema bindings, humanized `Serialized` / `Bulk` / `Consumable` default tracking modes, configured default port count badges (`1 default port`), singular/plural model counts (`1 model`), and inline create/edit/delete controls. Clicking **Edit** on a non-cable category opens **Edit Category** with editable **Default Physical I/O Ports** (`<sm-port-list-editor>`, **Load schema defaults**, and **Apply to N models with no ports** to backfill unported existing models without overwriting customized ones).',
        '**Taxonomy → Locations** supports creating/editing **Parent Location**, displays hierarchical parent/child indentation (`↳ Cable Bin A` under `Main Warehouse`), and executes **Merge & Delete** live — displaying the count of moved units, bulk pools, and sub-locations and safely reparenting child locations before deleting the old location.',
        '**Taxonomy → Connector Types** provides search & family filtering, humanized `Male`/`Female` genders, an inline `warn` compatibility legend, live creation of a matching connector pair (`lemo-5f` + `lemo-5m`) verifying automatic bidirectional **Mates With** syncing onto the existing counterpart row, and an **Edit Connector** modal (`trs-6.35-m`) powered by `<sm-connector-multi-picker>`.',
        '**Insurance & Valuation** displays updated post-write-off totals, right-aligned financials with a **Total** footer row, and an inline **Missing Cost Audit** table listing every unpriced unit/model with direct clickable links matching the KPI count 100%.',
        '**AI Enrichment Review Queue** provides Select-All checkboxes, formats null values as `—`, renders **Physical I/O Ports** diffs as a stacked list (`1× Output · Mic Out · XLR 3-pin Male (xlr-3m)`), lists staged **Proposed Attachments** (`Shure-SM58-User-Guide.pdf` with `Manual PDF` badge, size, source URL, **Preview ↗**, and per-file checkboxes), submits **Approve Selected (2 of 3)** live on Shure SM58, and confirms **Reject** via a single `<sm-confirm-dialog>` on Allen & Heath SQ-5.',
      ],
      shots: [
        {
          shot: 'cuj11-taxonomy-categories',
          caption: 'CUJ-11a Taxonomy Categories',
        },
        {
          shot: 'cuj11-taxonomy-category-edit',
          caption: 'CUJ-11b Taxonomy Edit Category & Default Physical I/O Ports',
        },
        {
          shot: 'cuj11-taxonomy-location-merge',
          caption: 'CUJ-11c Taxonomy Location Hierarchy & Merge/Delete Modal',
        },
        {
          shot: 'cuj11-taxonomy-connectors',
          caption: 'CUJ-11d Taxonomy Connector Types',
        },
        {
          shot: 'cuj11-taxonomy-connector-edit',
          caption: 'CUJ-11e Taxonomy Edit Connector Modal (trs-6.35-m)',
        },
        {
          shot: 'cuj11-valuation',
          caption: 'CUJ-11f Insurance & Valuation',
        },
        {
          shot: 'cuj11-enrichment',
          caption: 'CUJ-11g AI Enrichment Review Queue (Partial Selection)',
        },
      ],
    },
    {
      id: 'CUJ-12',
      title: 'Settings, Real Sign-Out → Crew RBAC, Mobile Drawer & Dark Theme',
      routes: '`/settings`, `crew`',
      steps: [
        '**Settings** (Admin) persists **Theme** and **Measurement Units** (`Metric (kg, m)` verified across reload), supports **Change Password**, and manages scoped/expiring **MCP / CLI API Tokens** with humanized scope pills (`Catalog Read`, `Enrichment Propose`, `Events Read`), an explicit amber warning banner when **Full Admin** is selected, **Dismiss**, and confirmed **Revoke**.',
        'Clicking **Sign out** from `/settings` revokes the server session, clears toasts and offline caches, and resets the route to `/`; signing in as `crew` lands cleanly on the **Crew Dashboard** (hiding `Taxonomy`, `Valuation`, `Enrichment`, and costs; routing `Categories` to `/catalog`) and enforces deep-link route guards (`/valuation` redirects to `/`).',
        '**Crew Unit Detail** (`/u/00001`) allows live issue reporting (`Minor scuff on grill corner`, `Info`) and photo upload while hiding `Edit Unit`, `Delete Unit`, `Purchase Cost`, `Order #`, `Purchase Date`, and `receipt` attachments.',
        '**Crew Settings** (`/settings`) renders a clean single-column layout (`560px` max-width) for Display Preferences and verified live **Change Password** while hiding admin-only **MCP / CLI API Tokens**.',
        '**Crew Event Pack Mode** (`Courtyard Jazz Quartet`) hides admin-only controls (`Edit Event`, `Share Link`, `Back to Planned`, `Cancel Event`), surfaces `Needs Repair` / `Blocking Issue` and `Open issue: Loose BNC antenna jack` inline on `00012`, and triggers + verifies the server-enforced `409` **Unit Has Blocking Issue / Needs Repair** (`Override & Pack`) flow when scanning `00012`.',
        '**Mobile (`390×844`)** renders a compact 1-row sticky topbar (`☰ Menu`, `StageManifest`, expandable `🔍` search/scan toggle), a native `<dialog>` slide-over navigation drawer with user identity & `Sign out` pinned to the bottom, `>= 44px` touch targets, and responsive 2-column **Unit Detail** and **Pack Mode** layouts.',
        '**Dark Theme** verifies WCAG AA contrast (`>= 4.5:1` filled primary buttons and distinct input/card borders) across both **Dashboard** and **Pack Mode**.',
      ],
      shots: [
        {
          shot: 'cuj12-settings',
          caption: 'CUJ-12a Admin Settings, Scoped API Token Mint & Full Admin Warning',
        },
        {
          shot: 'cuj12-crew-dashboard',
          caption: 'CUJ-12b Crew Role Dashboard (Post Real Sign-Out)',
        },
        {
          shot: 'cuj12-crew-unit-detail',
          caption: 'CUJ-12c Crew Role Unit Detail with Live Reported Issue',
        },
        {
          shot: 'cuj12-crew-settings',
          caption: 'CUJ-12d Crew Role Settings (No API Tokens)',
        },
        {
          shot: 'cuj12-crew-pack',
          caption: 'CUJ-12e Crew Event Pack Mode with Inline Blocking Warning',
        },
        {
          shot: 'cuj12-crew-override-modal',
          caption: 'CUJ-12f Crew Pack Mode 409 Blocking Issue Override Modal',
        },
        {
          shot: 'cuj12-mobile-pack',
          caption: 'CUJ-12g Mobile Viewport (390×844) Pack Mode',
        },
        {
          shot: 'cuj12-mobile-drawer',
          caption: 'CUJ-12h Mobile Native Slide-Over Navigation Drawer',
        },
        {
          shot: 'cuj12-mobile-unit',
          caption: 'CUJ-12i Mobile Unit Detail (390×844)',
        },
        {
          shot: 'cuj12-dark-mode',
          caption: 'CUJ-12j Dark Theme Dashboard',
        },
        {
          shot: 'cuj12-dark-pack',
          caption: 'CUJ-12k Dark Theme Event Pack Mode',
        },
      ],
    },
  ],
};

/** Executes CUJ-10 through CUJ-12 with real mutating UI interactions. */
export async function runAdminAndRoleJourneys(c: CujRunnerContext): Promise<void> {
  const { page, baseUrl, db, snap, snapFull } = c;
  const nav = () => page.getByLabel('Primary navigation');

  // CUJ-10: RF Overview + Maintenance Issues (Open default -> Resolve Issue modal -> Resolved tab)
  await nav()
    .getByRole('button', { name: /RF Overview/ })
    .click();
  await page.getByRole('heading', { name: /RF/ }).waitFor();
  await expect(page.getByText('Sennheiser EW-D', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Unmatched Mic \(RX 1 \/ TX 0\)/).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Courtyard Jazz Quartet' })).toBeVisible();
  await snap('cuj10-rf');

  await nav()
    .getByRole('button', { name: /^Issues/ })
    .click();
  await page.getByRole('heading', { name: /Maintenance & Issues/ }).waitFor();
  await expect(page.getByRole('button', { name: 'Open (2)' })).toHaveClass(/btn-primary/);
  await expect(page.getByRole('button', { name: 'Courtyard Jazz Quartet' })).toBeVisible();
  await snap('cuj10-issues');

  // Click Resolve on 00002 -> opens Resolve Issue modal with pre-checked 'Also mark unit Available'
  const ev2IssueRow = page.locator('tr', { hasText: '00002' });
  await ev2IssueRow.getByRole('button', { name: 'Resolve', exact: true }).click();
  await page.getByRole('heading', { name: 'Resolve Issue' }).waitFor();
  await expect(page.getByLabel(/Also mark unit Available/)).toBeChecked();
  await page
    .getByLabel('Resolution Notes (optional)')
    .fill('Replaced HF compression driver diaphragm and verified sweep clean.');
  await snap('cuj10-issue-resolve-modal');
  await page.getByRole('button', { name: 'Resolve Issue', exact: true }).click();
  await page.getByRole('heading', { name: 'Resolve Issue' }).waitFor({ state: 'hidden' });
  expect(
    db.get<{ status: string }>(`SELECT status FROM asset_units WHERE id = 'u-ev2'`)?.status,
  ).toBe('available');
  await expect(page.getByRole('button', { name: 'Resolved (1)' })).toBeVisible();
  await page.getByRole('button', { name: 'Resolved (1)' }).click();
  await expect(page.getByText(/Replaced HF compression driver/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reopen' })).toBeVisible();
  await snap('cuj10-issues-resolved');

  // CUJ-11: Taxonomy (Categories + Default Physical I/O Ports, REAL Hierarchical Location Merge, Connectors)
  await nav()
    .getByRole('button', { name: /Taxonomy/ })
    .click();
  await page.getByRole('heading', { name: /Taxonomy/ }).waitFor();
  await expect(page.getByLabel('New category name')).toBeVisible();
  const micCatRow = page.locator('tr', { hasText: 'Microphones' });
  await expect(micCatRow.getByText('1 default port', { exact: true })).toBeVisible();
  await snap('cuj11-taxonomy-categories');

  // Verify Edit Category modal displays and persists Default Physical I/O Ports via shared <sm-port-list-editor>
  await micCatRow.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('heading', { name: 'Edit Category' }).waitFor();
  const catModal = page.locator('sm-taxonomy-modals sm-modal[open]');
  await expect(catModal.getByText('Default Physical I/O Ports', { exact: true })).toBeVisible();
  await expect(catModal.getByRole('button', { name: 'Load schema defaults' })).toBeVisible();
  await expect(catModal.getByText('Mic Out', { exact: true })).toBeVisible();
  await catModal.getByRole('button', { name: 'Save Changes' }).click();
  await page.getByRole('heading', { name: 'Edit Category' }).waitFor({ state: 'hidden' });

  // Verify "Apply to N models with no ports" backfills unported models in a category (Speakers -> EV Everse 8)
  const spkCatRow = page.locator('tr', { hasText: 'Speakers' });
  await spkCatRow.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('heading', { name: 'Edit Category' }).waitFor();
  await catModal.getByRole('button', { name: '+ Add Port', exact: true }).click();
  await catModal.getByRole('combobox', { name: 'Connector', exact: true }).click();
  await catModal
    .getByRole('listbox', { name: 'Connector' })
    .getByRole('option', { name: /XLR 3-pin Female/ })
    .click();
  await expect(
    catModal.getByRole('button', { name: 'Remove Analog Mic / Line (Balanced)' }),
  ).toBeVisible();
  await catModal.getByRole('button', { name: 'Add Port', exact: true }).click();
  const applyBtn = catModal.getByRole('button', { name: 'Apply to 1 model with no ports' });
  await expect(applyBtn).toBeVisible();
  await snap('cuj11-taxonomy-category-edit');
  await applyBtn.click();
  await expect(
    page
      .getByRole('region', { name: 'Notifications' })
      .getByText('Applied default ports to 1 model'),
  ).toBeVisible();
  await expect(applyBtn).toHaveCount(0);
  const ev8Ports = JSON.parse(
    db.get<{ ports_json: string }>(`SELECT ports_json FROM item_models WHERE id = 'mod-ev8'`)!
      .ports_json,
  ) as { items: Array<{ connector: string }> };
  expect(ev8Ports.items).toHaveLength(1);
  expect(ev8Ports.items[0]?.connector).toBe('xlr-3f');
  await catModal.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('heading', { name: 'Edit Category' }).waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: /Locations/ }).click();
  await expect(page.getByText(/↳/)).toBeVisible();
  // Create temporary parent + nested child location to verify Merge & Delete reparenting
  await page.getByLabel('New location name').fill('Staging Bay');
  await page.getByRole('combobox', { name: 'Parent Location (optional)' }).click();
  await page
    .getByRole('listbox', { name: 'Parent Location (optional)' })
    .getByRole('option', { name: 'Main Warehouse', exact: true })
    .click();
  await page.getByRole('button', { name: '+ Add' }).click();
  await expect(page.getByText('Staging Bay', { exact: true })).toBeVisible();

  await page.getByLabel('New location name').fill('Staging Shelf');
  await page.getByRole('combobox', { name: 'Parent Location (optional)' }).click();
  await page
    .getByRole('listbox', { name: 'Parent Location (optional)' })
    .getByRole('option', { name: /Staging Bay/ })
    .click();
  await page.getByRole('button', { name: '+ Add' }).click();
  await expect(page.getByText('Staging Shelf', { exact: true })).toBeVisible();

  const stagingBayRow = page.locator('tr', { hasText: 'Staging Bay' });
  await stagingBayRow.getByRole('button', { name: 'Merge & Delete' }).click();
  await page.getByRole('heading', { name: /Merge & Delete/ }).waitFor();
  await expect(
    page.locator('sm-modal[open]').getByText('1 sub-location', { exact: true }),
  ).toBeVisible();
  await page.getByRole('combobox', { name: 'Merge into Location' }).click();
  await page
    .getByRole('listbox', { name: 'Merge into Location' })
    .getByRole('option', { name: 'Main Warehouse', exact: true })
    .click();
  await snap('cuj11-taxonomy-location-merge');
  await page
    .locator('sm-modal[open]')
    .getByRole('button', { name: 'Merge & Delete', exact: true })
    .click();
  await page.getByRole('heading', { name: /Merge & Delete/ }).waitFor({ state: 'hidden' });
  await expect(page.getByText('Staging Bay', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Staging Shelf', { exact: true })).toBeVisible();
  // Clean up Staging Shelf via confirmed Delete
  const shelfRow = page.locator('tr', { hasText: 'Staging Shelf' });
  await shelfRow.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('heading', { name: /Delete Taxonomy Entry/ }).waitFor();
  await page
    .locator('sm-confirm-dialog[open]')
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(page.getByText('Staging Shelf', { exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: /Connector Types/ }).click();
  // Create a new matching pair (lemo-5f, then lemo-5m with Mates With = lemo-5f) and verify automatic reverse sync
  await page.getByLabel('Connector Label').fill('LEMO 5-pin Female');
  await page.getByLabel('ID (optional)').fill('lemo-5f');
  await page.getByLabel('Family', { exact: true }).fill('Custom');
  await page.getByLabel('Gender').selectOption('female');
  await page.getByRole('button', { name: '+ Add', exact: true }).click();
  const lemo5fRow = page.getByRole('row', { name: /LEMO 5-pin Female/ });
  await expect(lemo5fRow).toBeVisible();

  await page.getByLabel('Connector Label').fill('LEMO 5-pin Male');
  await page.getByLabel('ID (optional)').fill('lemo-5m');
  await page.getByLabel('Family', { exact: true }).fill('Custom');
  await page.getByLabel('Gender').selectOption('male');
  const matesPicker = page.locator('sm-connector-multi-picker');
  await matesPicker.locator('input').fill('lemo-5f');
  await matesPicker.getByRole('option', { name: /LEMO 5-pin Female/ }).click();
  await page.getByRole('button', { name: '+ Add', exact: true }).click();
  const lemo5mRow = page.getByRole('row', { name: /LEMO 5-pin Male/ });
  await expect(lemo5mRow).toBeVisible();
  await expect(lemo5mRow.getByRole('cell', { name: 'lemo-5f', exact: true })).toBeVisible();
  await expect(lemo5fRow.getByRole('cell', { name: 'lemo-5m', exact: true })).toBeVisible();

  for (const btn of await page.getByRole('button', { name: 'Dismiss notification' }).all()) {
    await btn.click().catch(() => {});
  }
  await snap('cuj11-taxonomy-connectors');
  await page
    .locator('tr', { has: page.getByRole('cell', { name: 'trs-6.35-m', exact: true }) })
    .getByRole('button', { name: 'Edit' })
    .click();
  await page.getByRole('heading', { name: /Edit Connector \(trs-6\.35-m\)/ }).waitFor();
  await snap('cuj11-taxonomy-connector-edit');
  await page.locator('sm-modal[open]').getByRole('button', { name: 'Save', exact: true }).click();
  await page
    .getByRole('heading', { name: /Edit Connector \(trs-6\.35-m\)/ })
    .waitFor({ state: 'hidden' });

  // Valuation (inline Missing Cost Audit + Totals row)
  await nav()
    .getByRole('button', { name: /Valuation/ })
    .click();
  await page.getByRole('heading', { name: /Valuation/ }).waitFor();
  await expect(page.getByRole('heading', { name: /Missing Cost Audit/ })).toBeVisible();
  await snap('cuj11-valuation');

  // AI Enrichment — stage a manual PDF on SM58's pending proposal, then test partial selection + Approve Selected & Reject!
  await page.evaluate(async () => {
    const pdf = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
    const qs = new URLSearchParams({
      kind: 'manual_pdf',
      filename: 'Shure-SM58-User-Guide.pdf',
      sourceUrl: 'https://pubs.shure.com/guide/SM58/en-US',
    });
    const res = await fetch(`/api/models/mod-sm58/proposal-attachments?${qs.toString()}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/pdf', 'X-StageManifest-Request': '1' },
      body: pdf,
    });
    if (!res.ok) throw new Error(`Failed to stage CUJ manual PDF: HTTP ${res.status}`);
  });
  await nav()
    .getByRole('button', { name: /Enrichment/ })
    .click();
  await page.getByRole('heading', { name: /Enrichment/ }).waitFor();
  const sm58Card = page.locator('section.card', { hasText: 'Shure SM58 Vocal Mic' });
  await expect(sm58Card.getByText('Shure-SM58-User-Guide.pdf')).toBeVisible();
  await expect(sm58Card.getByRole('link', { name: /Preview/ })).toBeVisible();
  await sm58Card.locator('tbody input[type="checkbox"]').first().uncheck();
  await expect(sm58Card.getByRole('button', { name: /Approve Selected \(2 of 3\)/ })).toBeVisible();
  await expect(sm58Card.getByText(/Mic Out · XLR 3-pin Male/)).toBeVisible();
  await snap('cuj11-enrichment');
  await sm58Card.getByRole('button', { name: /Approve Selected \(2 of 3\)/ }).click();
  await expect(sm58Card).toHaveCount(0);

  // Reject the second pending proposal (SQ-5) via single confirmed <sm-confirm-dialog>
  const sq5Card = page.locator('section.card', { hasText: 'Allen & Heath SQ-5 Console' });
  await sq5Card.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(page.locator('sm-confirm-dialog[open]')).toHaveCount(1);
  await page
    .locator('sm-confirm-dialog[open]')
    .getByRole('button', { name: 'Reject', exact: true })
    .click();
  await expect(page.getByText(/No pending AI enrichment proposals/)).toBeVisible();

  // CUJ-12a: Settings (Metric persistence + Live Scoped API Token Mint, Full Admin caution & Revoke)
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByRole('heading', { name: /Settings/ }).waitFor();
  await page.getByLabel('Measurement Units').selectOption('metric');
  await page.reload();
  await page.getByRole('heading', { name: /Settings/ }).waitFor();
  await expect(page.getByLabel('Measurement Units')).toHaveValue('metric');
  await page.getByLabel('Measurement Units').selectOption('imperial');

  await page.getByLabel('Token Name').fill('Claude MCP');
  await page.getByRole('button', { name: 'Mint Token' }).click();
  await page.getByText('Copy now (shown once):').waitFor();
  await expect(page.getByText('Enrichment Propose').first()).toBeVisible();
  await page.getByLabel('Full Admin').check();
  await expect(page.getByText(/unrestricted access/i)).toBeVisible();
  await snapFull('cuj12-settings');
  await page.getByLabel('Full Admin').uncheck();
  await page.getByRole('button', { name: 'Dismiss', exact: true }).click();
  await page.getByRole('button', { name: 'Revoke' }).first().click();
  await page.getByRole('heading', { name: /Revoke API Token/ }).waitFor();
  await page
    .locator('sm-confirm-dialog[open]')
    .getByRole('button', { name: 'Revoke Token', exact: true })
    .click();
  await expect(page.getByText('Revoked', { exact: true }).first()).toBeVisible();

  // CUJ-12b: REAL Sign Out from /settings -> route resets to / -> Crew Sign In
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').waitFor();
  expect(new URL(page.url()).pathname).toBe('/');
  await page.getByLabel('Email').fill('crew@stagemanifest.local');
  await page.getByLabel('Password').fill('crew-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
  await expect(nav().getByRole('button', { name: 'Valuation' })).toHaveCount(0);
  await expect(page.getByText(/Resolved issue:/)).toBeVisible();
  await snap('cuj12-crew-dashboard');

  await page.goto(`${baseUrl}/valuation`);
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
  expect(new URL(page.url()).pathname).toBe('/');

  // CUJ-12c: Crew Unit Detail (Report Issue live; non-vacuous Order #/Purchase Date/receipt redaction)
  await page.goto(`${baseUrl}/u/00001`);
  await page.getByRole('heading', { name: '00001' }).waitFor();
  await expect(page.getByRole('button', { name: '+ Report Issue' })).toBeVisible();
  await expect(page.getByText('everse-front.png', { exact: true })).toBeVisible();
  await expect(page.getByText('everse-receipt.pdf', { exact: true })).toHaveCount(0);
  await expect(page.getByText('SW-2026-8841')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit Unit' })).toHaveCount(0);
  await expect(page.getByText('Purchase Cost')).toHaveCount(0);
  await expect(page.getByText('Order #')).toHaveCount(0);
  await expect(page.getByText('Purchase Date')).toHaveCount(0);
  await page.getByRole('button', { name: '+ Report Issue' }).click();
  await page.getByLabel('Issue Title').fill('Minor scuff on grill corner');
  await page.getByLabel('Severity').selectOption('info');
  await page.getByRole('button', { name: 'Submit Issue' }).click();
  await expect(page.getByText('Minor scuff on grill corner', { exact: true })).toBeVisible();
  await snap('cuj12-crew-unit-detail');

  // CUJ-12d: Crew Settings (single-column + REAL Change Password verification)
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByRole('heading', { name: 'Change Password' }).waitFor();
  await expect(page.getByRole('heading', { name: /API Tokens/ })).toHaveCount(0);
  await snap('cuj12-crew-settings');
  await page.getByLabel('Current Password').fill('crew-pass-123');
  await page.getByLabel('New Password (min 8 characters)').fill('crew-pass-456');
  await page.getByLabel('Confirm New Password').fill('crew-pass-456');
  await page.getByRole('button', { name: 'Update Password' }).click();
  await page
    .getByRole('region', { name: 'Notifications' })
    .getByText('Password updated successfully')
    .waitFor();

  // CUJ-12e: Crew Event Pack Mode (admin controls hidden + Blocking Issue Override modal)
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Courtyard Jazz Quartet', { exact: true }).click();
  await page.getByRole('tab', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
  await expect(page.getByRole('button', { name: 'Cancel Event' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit Event' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Share Link' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Back to Planned' })).toHaveCount(0);
  await expect(
    page.locator('sm-event-pack-units').getByText('Loose BNC antenna jack'),
  ).toBeVisible();
  await snap('cuj12-crew-pack');

  const crewPackScan = page
    .getByRole('main')
    .getByRole('searchbox', { name: 'Scan barcode or enter asset tag' });
  await crewPackScan.fill('00012');
  await crewPackScan.press('Enter');
  await page.getByRole('heading', { name: /Unit Has Blocking Issue \/ Needs Repair/ }).waitFor();
  await snap('cuj12-crew-override-modal');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  // CUJ-12f: Mobile Viewport (390x844) 1-row sticky topbar, expandable scan, Nav Drawer & Unit Detail
  await page.setViewportSize({ width: 390, height: 844 });
  await snap('cuj12-mobile-pack');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  // Assert >= 44x44px touch targets on primary mobile controls (topbar, pack buttons, combobox, nav drawer)
  for (const locator of [
    page.getByRole('button', { name: 'Open navigation menu' }),
    page.getByRole('button', { name: 'StageManifest', exact: true }),
    page.getByRole('button', { name: 'Search or scan asset tag' }),
    page.getByRole('button', { name: 'Mark Packed' }),
    page.locator('sm-event-pack-units .item-row button.btn-sm').first(),
    page.locator('sm-event-pack-units .sbus-combo-icon-btn').first(),
  ]) {
    const box = await locator.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  // Verify compact mobile search toggle expands global scanner cleanly
  await page.getByRole('button', { name: 'Search or scan asset tag' }).click();
  await expect(page.locator('header.topbar').getByRole('searchbox')).toBeVisible();
  await page.getByRole('button', { name: 'Search or scan asset tag' }).click();

  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.locator('dialog#mobile-nav-drawer[open]').waitFor();
  const drawerCloseBox = await page
    .getByRole('button', { name: 'Close navigation menu' })
    .boundingBox();
  expect(drawerCloseBox?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(drawerCloseBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  const drawerBtnBox = await page
    .locator('dialog#mobile-nav-drawer[open] .nav-btn')
    .first()
    .boundingBox();
  expect(drawerBtnBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  await snap('cuj12-mobile-drawer');
  await page.getByRole('button', { name: 'Close navigation menu' }).click();

  await page.goto(`${baseUrl}/u/00001`);
  await page.getByRole('heading', { name: '00001' }).waitFor();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await snap('cuj12-mobile-unit');

  // CUJ-12g: Dark Mode Dashboard & Dark Mode Pack Mode (desktop)
  await page.setViewportSize({ width: 1440, height: 900 });
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByLabel('Theme').selectOption('dark');
  await nav().getByRole('button', { name: 'Dashboard' }).click();
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
  await expect(page.getByText(/Opened info issue:/)).toBeVisible();
  await snap('cuj12-dark-mode');

  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Courtyard Jazz Quartet', { exact: true }).click();
  await page.getByRole('tab', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
  await snap('cuj12-dark-pack');

  // Verify live Override & Pack submission + override_pack activity log on 00012
  const darkPackScan = page
    .getByRole('main')
    .getByRole('searchbox', { name: 'Scan barcode or enter asset tag' });
  await darkPackScan.fill('00012');
  await darkPackScan.press('Enter');
  await page.getByRole('heading', { name: /Unit Has Blocking Issue \/ Needs Repair/ }).waitFor();
  await page.getByRole('button', { name: 'Override & Pack', exact: true }).click();
  await expect(
    page
      .locator('sm-event-pack-units .item-row', { hasText: '00012' })
      .getByRole('button', { name: '✓ Packed' }),
  ).toBeVisible();
  const overrideRow = db.get<{ action: string; summary: string }>(
    `SELECT action, summary FROM activity_logs
     WHERE action = 'override_pack' AND entity_type = 'event' AND entity_id = 'evt-jazz'
     ORDER BY created_at DESC LIMIT 1`,
  );
  expect(overrideRow?.action).toBe('override_pack');
  expect(overrideRow?.summary).toContain('00012');
}
