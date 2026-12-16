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

import { expect } from '@playwright/test';
import type { CujRunnerContext } from './cuj-journeys-inventory.js';

/** Executes CUJ-10 through CUJ-12 with real mutating UI interactions. */
export async function runAdminAndRoleJourneys(c: CujRunnerContext): Promise<void> {
  const { page, baseUrl, db, snap } = c;
  const nav = () => page.getByLabel('Primary navigation');

  // CUJ-10: RF Overview + Maintenance Issues (Open default -> Resolve Issue modal -> Resolved tab)
  await nav()
    .getByRole('button', { name: /RF Overview/ })
    .click();
  await page.getByRole('heading', { name: /RF/ }).waitFor();
  await expect(page.getByText('Sennheiser EW-D', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Unmatched Mic \(RX 1 \/ TX 0\)/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Courtyard Jazz Quartet' })).toBeVisible();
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
  await expect(sm58Card.getByText(/Mic Out · XLR 3-pin Male \(xlr-3m\)/)).toBeVisible();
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
  await snap('cuj12-settings');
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
  await expect(page.getByRole('button', { name: 'Export WSS' })).toHaveCount(0);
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
