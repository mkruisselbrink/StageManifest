// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & screenshot steps for CUJ-8 through CUJ-12
 * (Events List & New Event, Event Plan/Edit/Waive/Container Exclusions,
 * Full Pack → On-Site → Return → 409 Unreturned Gate → Returned lifecycle,
 * Print Pack Sheet preview, Offline Venue Mode, RF, Issues + Resolve loop,
 * Taxonomy Categories/Locations Merge/Connectors Edit, Valuation, Enrichment,
 * Settings, Real Sign-Out → Crew Dashboard/Unit/Pack/Settings, Mobile, Dark Mode).
 */

import { expect, type BrowserContext } from '@playwright/test';
import type { CujRunnerContext } from './cuj-journeys-inventory.js';

/** Executes CUJ-8 through CUJ-12 with real mutating UI interactions. */
export async function runOpsAndRoleJourneys(
  c: CujRunnerContext,
  ctx: BrowserContext,
): Promise<void> {
  const { page, baseUrl, snap } = c;
  const nav = () => page.getByLabel('Primary navigation');

  // CUJ-8a: Events List & New Event modal
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByRole('heading', { name: /Events & Pack Lists/ }).waitFor();
  await snap('cuj08-events-list');

  await page.getByRole('button', { name: '+ New Event' }).click();
  await page.getByRole('heading', { name: 'New Event' }).waitFor();
  await page.getByLabel('Event Name').fill('Repair Bench: EW-D Ch 2');
  await page.getByLabel('Kind', { exact: true }).selectOption('repair');
  await page.getByLabel('Venue').fill('Shop Bench');
  await snap('cuj08-new-event-modal');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  // CUJ-8b: Event Plan, Readiness, Conflicts, Edit Event, Waive & Container Child Exclusions
  await page.getByText('Civic Center Summer Gala').click();
  await page.getByRole('heading', { name: 'Civic Center Summer Gala' }).waitFor();
  await snap('cuj08-event-plan');

  await page.getByRole('button', { name: 'Edit Event' }).click();
  await page.getByRole('heading', { name: 'Edit Event' }).waitFor();
  await snap('cuj08-event-edit-modal');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  // Waive house-provided Speaker Stands and exclude broken 00012 from RF Rack A
  await page.getByRole('button', { name: 'Waive (House)' }).nth(1).click();
  await page.getByRole('button', { name: 'Clear Waiver' }).waitFor();
  const exclusionsHeading = page.getByRole('heading', { name: /Container Children & Exclusions/ });
  await exclusionsHeading.scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Exclude' }).nth(1).click();
  await expect(page.getByText('Excluded', { exact: true })).toBeVisible();
  await snap('cuj08-event-overrides-waiver');

  // Scroll back to top before switching tabs
  await page.evaluate(() => window.scrollTo(0, 0));

  // CUJ-9a: Planned state -> Active Packing (barcode scan + bulk pack) -> 409 Incomplete Pack gate
  await page.getByRole('button', { name: 'Pack & Return' }).click();
  await page.getByText('Event is still in Planned status.').waitFor();
  await snap('cuj09-event-pack-planned');

  await page.getByRole('button', { name: 'Start Packing' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
  await page.getByRole('heading', { name: /Bulk & Consumable Items/ }).waitFor();
  const packScan = page
    .getByRole('main')
    .getByRole('searchbox', { name: 'Scan barcode or enter asset tag' });
  await packScan.fill('00001');
  await packScan.press('Enter');
  await page.getByLabel('Increase packed quantity').first().click();
  await snap('cuj09-event-pack-active');

  // CUJ-9b: Dedicated @media print Pack Sheet preview
  await page.emulateMedia({ media: 'print' });
  await snap('cuj09-event-pack-sheet-print');
  await page.emulateMedia({ media: 'screen' });

  // CUJ-9c: Pin Offline & Offline Venue Mode banner
  await page.getByRole('button', { name: 'Pin Offline' }).click();
  await page.getByText('Pinned Offline').waitFor();
  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.getByText(/Read-Only Venue Mode/i).waitFor();
  await snap('cuj09-event-offline');
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(300);

  // CUJ-9d: Trigger real 409 Incomplete Pack gate -> Confirm Anyway -> Load Out (On Site) -> Return check-off -> 409 Unreturned gate -> Returned
  await page.getByRole('button', { name: 'Mark Packed' }).click();
  await page.getByRole('heading', { name: /Incomplete Pack/ }).waitFor();
  await snap('cuj09-event-pack-confirm409');
  await page.getByRole('button', { name: 'Confirm Anyway' }).click();
  await page.getByRole('button', { name: 'Load Out (On Site)' }).waitFor();

  await page.getByRole('button', { name: 'Load Out (On Site)' }).click();
  await page.getByRole('button', { name: 'Mark Returned' }).waitFor();
  // Return unit 00001 via Return button, leave others unreturned to trigger 409 Unreturned modal
  await page.getByRole('button', { name: 'Return', exact: true }).nth(1).click();
  await expect(page.getByRole('button', { name: '✓ Returned' }).first()).toBeVisible();
  await snap('cuj09-event-return-active');

  await page.getByRole('button', { name: 'Mark Returned' }).click();
  await page.getByRole('heading', { name: /Unreturned Items — Confirm Return/ }).waitFor();
  await expect(page.getByText('Mark unreturned serialized units as Missing')).toBeVisible();
  await snap('cuj09-event-return-confirm409');
  await page.getByRole('button', { name: 'Confirm Anyway' }).click();
  await expect(page.getByText('Returned', { exact: true }).first()).toBeVisible();

  // Start packing Courtyard Jazz Quartet so Crew Pack Mode & Mobile Pack Mode have an active packing gig
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Courtyard Jazz Quartet').click();
  await page.getByRole('button', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Start Packing' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();

  // CUJ-10: RF Overview + Maintenance Issues (open + real Resolve -> Resolved filter)
  await nav()
    .getByRole('button', { name: /RF Overview/ })
    .click();
  await page.getByRole('heading', { name: /RF/ }).waitFor();
  await snap('cuj10-rf');

  await nav()
    .getByRole('button', { name: /^Issues/ })
    .click();
  await page.getByRole('heading', { name: /Maintenance & Issues/ }).waitFor();
  await snap('cuj10-issues');

  // Resolve the Crackling HF compression driver issue and verify Resolved filter tab
  await page.getByRole('button', { name: 'Resolve', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Resolved (1)' })).toBeVisible();
  await page.getByRole('button', { name: 'Resolved (1)' }).click();
  await snap('cuj10-issues-resolved');

  // CUJ-11: Taxonomy (Categories, Locations Merge & Delete, Connectors + Edit Connector modal), Valuation, Enrichment
  await nav()
    .getByRole('button', { name: /Taxonomy/ })
    .click();
  await page.getByRole('heading', { name: /Taxonomy/ }).waitFor();
  await snap('cuj11-taxonomy-categories');

  await page.getByRole('button', { name: /Locations/ }).click();
  await page.getByRole('button', { name: 'Merge & Delete' }).first().click();
  await page.getByRole('heading', { name: /Merge & Delete/ }).waitFor();
  await snap('cuj11-taxonomy-location-merge');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.getByRole('button', { name: /Connector Types/ }).click();
  await snap('cuj11-taxonomy-connectors');
  await page
    .locator('tr', { has: page.getByRole('cell', { name: 'trs-6.35-m', exact: true }) })
    .getByRole('button', { name: 'Edit' })
    .click();
  await page.getByRole('heading', { name: /Edit Connector \(trs-6\.35-m\)/ }).waitFor();
  await snap('cuj11-taxonomy-connector-edit');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  await nav()
    .getByRole('button', { name: /Valuation/ })
    .click();
  await page.getByRole('heading', { name: /Valuation/ }).waitFor();
  await snap('cuj11-valuation');

  await nav()
    .getByRole('button', { name: /Enrichment/ })
    .click();
  await page.getByRole('heading', { name: /Enrichment/ }).waitFor();
  await snap('cuj11-enrichment');

  // CUJ-12a: Settings (Change Password + Live Scoped API Token Mint)
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByRole('heading', { name: /Settings/ }).waitFor();
  await page.getByLabel('Token Name').fill('Claude MCP');
  await page.getByRole('button', { name: 'Mint Token' }).click();
  await page.getByText('Copy now (shown once):').waitFor();
  await snap('cuj12-settings');

  // CUJ-12b: REAL Sign Out from /settings -> route resets to / -> Crew Sign In
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').waitFor();
  expect(new URL(page.url()).pathname).toBe('/');
  await page.getByLabel('Email').fill('crew@stagemanifest.local');
  await page.getByLabel('Password').fill('crew-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
  await expect(nav().getByRole('button', { name: 'Valuation' })).toHaveCount(0);
  await snap('cuj12-crew-dashboard');

  // Verify crew deep-link guard redirects /valuation -> /
  await page.goto(`${baseUrl}/valuation`);
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
  expect(new URL(page.url()).pathname).toBe('/');

  // CUJ-12c: Crew Unit Detail (Report Issue & Photo allowed; Edit/Delete/Costs hidden)
  await page.goto(`${baseUrl}/u/00001`);
  await page.getByRole('heading', { name: '00001' }).waitFor();
  await expect(page.getByRole('button', { name: '+ Report Issue' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit Unit' })).toHaveCount(0);
  await expect(page.getByText('Purchase Cost')).toHaveCount(0);
  await snap('cuj12-crew-unit-detail');

  // CUJ-12d: Crew Settings (Change Password allowed; API Tokens hidden)
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByRole('heading', { name: 'Change Password' }).waitFor();
  await expect(page.getByRole('heading', { name: /API Tokens/ })).toHaveCount(0);
  await snap('cuj12-crew-settings');

  // CUJ-12e: Crew Event Pack Mode (Cancel Event & Export WSS hidden!)
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Courtyard Jazz Quartet').click();
  await page.getByRole('button', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
  await expect(page.getByRole('button', { name: 'Cancel Event' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Export WSS' })).toHaveCount(0);
  await snap('cuj12-crew-pack');

  // CUJ-12f: Mobile Viewport (390x844) Pack Mode
  await page.setViewportSize({ width: 390, height: 844 });
  await snap('cuj12-mobile-pack');

  // CUJ-12g: Dark Mode Dashboard (desktop)
  await page.setViewportSize({ width: 1440, height: 900 });
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByLabel('Theme').selectOption('dark');
  await nav().getByRole('button', { name: 'Dashboard' }).click();
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
  await snap('cuj12-dark-mode');
}
