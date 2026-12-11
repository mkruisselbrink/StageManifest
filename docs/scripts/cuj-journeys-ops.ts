// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & screenshot steps for CUJ-8 and CUJ-9
 * (Events List with overlap badges & Past/Closed sections, live Repair Event
 * creation, Duplicate Event + Apply Kit with pinned unit, Event Plan / Edit /
 * Waiver / inline Container Exclusions, Full Pack -> Print Pack Sheet -> Offline
 * Venue Mode -> 409 Incomplete Pack assertion -> On-Site -> Return check-off ->
 * 409 Unreturned assertion (P0-1 + N5) -> Returned DB verification).
 */

import { expect, type BrowserContext } from '@playwright/test';
import type { CujRunnerContext } from './cuj-journeys-inventory.js';

/** Executes CUJ-8 and CUJ-9 with real mutating UI interactions and DB assertions. */
export async function runEventLifecycleJourneys(
  c: CujRunnerContext,
  ctx: BrowserContext,
): Promise<void> {
  const { page, db, snap } = c;
  const nav = () => page.getByLabel('Primary navigation');

  // CUJ-8a: Events List (with overlap warnings) & Live Repair Event Creation
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByRole('heading', { name: /Events & Pack Lists/ }).waitFor();
  await expect(page.getByText(/Overlaps: Courtyard Jazz Quartet/)).toBeVisible();
  await snap('cuj08-events-list');

  await page.getByRole('button', { name: '+ New Event' }).click();
  await page.getByRole('heading', { name: 'New Event' }).waitFor();
  await page.getByLabel('Event Name').fill('Repair Bench: EW-D Ch 2');
  await page.getByLabel('Kind', { exact: true }).selectOption('repair');
  await page.getByLabel('Venue').fill('Shop Bench');
  await snap('cuj08-new-event-modal');
  await page.getByRole('button', { name: 'Create Event' }).click();
  await page.getByRole('heading', { name: 'Repair Bench: EW-D Ch 2' }).waitFor();

  // Verify Apply Kit (with pinned 00005 from Small Acoustic PA) + Duplicate Event + Cancel
  await page.getByLabel('Apply kit').selectOption('kit-acoustic');
  await page.getByRole('button', { name: 'Apply Kit' }).click();
  await expect(
    page.getByRole('button', { name: 'Allen & Heath SQ-5 Console', exact: true }),
  ).toBeVisible();
  await snap('cuj08-repair-event');

  // Return to Events list, duplicate the Repair event, cancel the copy to populate Past / Closed
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  const repairRow = page.locator('article', { hasText: 'Repair Bench: EW-D Ch 2' }).first();
  await repairRow.getByRole('button', { name: 'Duplicate' }).click();
  await page.getByRole('heading', { name: /Repair Bench: EW-D Ch 2 \(Copy\)/ }).waitFor();
  await page.getByRole('button', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Cancel Event' }).click();
  await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();

  // CUJ-8b: Civic Center Summer Gala — Plan, Readiness, Conflicts, Edit, Waive & Exclusions
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await expect(page.getByRole('heading', { name: /Past & Closed/ })).toBeVisible();
  await page.getByText('Civic Center Summer Gala', { exact: true }).click();
  await page.getByRole('heading', { name: 'Civic Center Summer Gala' }).waitFor();
  await expect(page.getByText(/Needs Repair: 00002/)).toBeVisible();
  await snap('cuj08-event-plan');

  await page.getByRole('button', { name: 'Edit Event' }).click();
  await page.getByRole('heading', { name: 'Edit Event' }).waitFor();
  await snap('cuj08-event-edit-modal');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  // Waive house Speaker Stands and verify clearer readiness wording
  await page.getByRole('button', { name: 'Waive (House)' }).nth(1).click();
  await page.getByRole('button', { name: 'Clear Waiver' }).waitFor();
  await expect(page.getByText(/2 needed · 2 waived\s+\(house\)/)).toBeVisible();

  // Expand inline container child disclosure and exclude broken 00012
  await page.locator('sm-event-gear-list summary').first().click();
  const exclusionsCard = page.locator('section.card', {
    has: page.getByRole('heading', { name: /Container Children & Exclusions/ }),
  });
  await exclusionsCard.scrollIntoViewIfNeeded();
  await exclusionsCard.getByRole('button', { name: 'Exclude' }).nth(1).click();
  await expect(exclusionsCard.getByText('Excluded', { exact: true }).first()).toBeVisible();
  await snap('cuj08-event-overrides-waiver');
  await page.evaluate(() => window.scrollTo(0, 0));

  // CUJ-9a: Planned preview -> Start Packing -> Scan 00001 + Pack 00010 + Pack 1 XLR + Pack 2 Gaffer Tape
  await page.getByRole('button', { name: 'Pack & Return' }).click();
  await page.getByText('Event is still in Planned status.').waitFor();
  await snap('cuj09-event-pack-planned');

  await page.getByRole('button', { name: 'Start Packing' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
  await page.getByRole('heading', { name: /Bulk & Consumable Items/ }).waitFor();

  const packScan = page
    .getByRole('main')
    .getByRole('searchbox', { name: 'Scan barcode or enter asset tag' });
  const packUnits = page.locator('sm-event-pack-units');
  await packScan.fill('00001');
  await packScan.press('Enter');
  await expect(
    packUnits
      .locator('.item-row', { hasText: '00001' })
      .first()
      .getByRole('button', { name: '✓ Packed' }),
  ).toBeVisible();
  // Pack RF Rack A (00010) while intentionally leaving mounted 00011 unpacked (P0-1 test!)
  const rackRow = packUnits.locator('.item-row', { hasText: '00010' }).first();
  await rackRow.getByRole('button', { name: 'Pack', exact: true }).click();
  await expect(rackRow.getByRole('button', { name: '✓ Packed' })).toBeVisible();

  // Bind loose XLR row to Cable Bin A pool and pack 1; pack all 2 rolls of consumable Gaffer Tape
  const packBulk = page.locator('sm-event-pack-bulk');
  await packBulk.getByLabel('Source stock pool for XLR Cable 25 ft').selectOption('bs-xlr-shop');
  const looseXlrRow = packBulk
    .locator('.item-row', { hasText: 'XLR Cable 25 ft' })
    .filter({ hasText: 'Loose / Manual' });
  await looseXlrRow.getByLabel('Increase packed quantity').click();
  const gaffRow = packBulk.locator('.item-row', { hasText: 'Black Gaffer Tape 2"' });
  await gaffRow.getByRole('button', { name: 'Pack All' }).click();
  await expect(gaffRow.getByRole('button', { name: '✓ Packed' })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await snap('cuj09-event-pack-active');

  // CUJ-9b: Dedicated @media print Pack Sheet preview (no toast, accurate counts)
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => window.scrollTo(0, 0));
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

  // CUJ-9d: Trigger 409 Incomplete Pack -> Assert N3 unassigned models listed -> Confirm -> On Site
  const packModals = page.locator('sm-event-pack-modals');
  await page.getByRole('button', { name: 'Mark Packed' }).click();
  const pack409Heading = packModals.getByRole('heading', { name: /Incomplete Pack/ });
  await pack409Heading.waitFor();
  const packModalList = packModals.locator('ul.inc-list');
  await expect(
    packModalList.getByText(/Allen & Heath SQ-5 Console.*0 of\s+1 assigned/s),
  ).toBeVisible();
  await expect(
    packModalList.getByText(/EV Everse 8 Powered Speaker.*1 of\s+2 assigned/s),
  ).toBeVisible();
  await expect(packModalList.getByText(/00011.*Not packed/s)).toBeVisible();
  await snap('cuj09-event-pack-confirm409');
  await packModals.getByRole('button', { name: 'Confirm Anyway' }).click();
  await page.getByRole('button', { name: 'Load Out (On Site)' }).waitFor();

  await page.getByRole('button', { name: 'Load Out (On Site)' }).click();
  await page.getByRole('button', { name: 'Mark Returned' }).waitFor();

  // Verify Return button on unpacked 00011 is disabled (P0-1)
  const rf1Row = packUnits.locator('.item-row', { hasText: '00011' }).first();
  await expect(rf1Row.getByRole('button', { name: 'Return' })).toBeDisabled();

  // Return ONLY 00001 (leaving 00010 and 1 loose XLR Cable unreturned)
  const ev1Row = packUnits.locator('.item-row', { hasText: '00001' }).first();
  await ev1Row.getByRole('button', { name: 'Return', exact: true }).click();
  await expect(ev1Row.getByRole('button', { name: '✓ Returned' })).toBeVisible();
  await snap('cuj09-event-return-active');

  // Trigger 409 Unreturned Items -> Programmatically assert P0-1 + N5!
  await page.getByRole('button', { name: 'Mark Returned' }).click();
  await packModals.getByRole('heading', { name: /Unreturned Items — Confirm Return/ }).waitFor();
  const returnModalList = packModals.locator('ul.inc-list');
  await expect(returnModalList.getByText(/00010.*Not returned/s)).toBeVisible();
  await expect(returnModalList.getByText(/XLR Cable 25 ft.*0\/1 returned/s)).toBeVisible();
  // Critical P0-1 regression check: unpacked 00011 MUST NOT appear in Unreturned Items!
  await expect(returnModalList.getByText(/00011/)).toHaveCount(0);

  await packModals.getByLabel('Mark unreturned serialized units as Missing').check();
  await packModals.getByLabel('Deduct unreturned bulk items from stock (write off loss)').check();
  await snap('cuj09-event-return-confirm409');
  await packModals.getByRole('button', { name: 'Confirm Anyway' }).click();
  await expect(page.getByText('Returned', { exact: true }).first()).toBeVisible();
  await snap('cuj09-event-returned');

  // Verify DB invariants post-return:
  // 1) Packed+unreturned 00010 marked missing; 2) Unpacked 00011 stays available (P0-1);
  // 3) Consumable Gaffer Tape auto-decremented 10 -> 8; 4) Reusable XLR written off 12 -> 11 (N5).
  const rackStatus = db.get<{ status: string }>(
    `SELECT status FROM asset_units WHERE id = 'u-rack'`,
  );
  const rf1Status = db.get<{ status: string }>(`SELECT status FROM asset_units WHERE id = 'u-rf1'`);
  const gaffQty = db.get<{ quantity: number }>(
    `SELECT quantity FROM bulk_stock WHERE id = 'bs-gaff-shop'`,
  );
  const xlrQty = db.get<{ quantity: number }>(
    `SELECT quantity FROM bulk_stock WHERE id = 'bs-xlr-shop'`,
  );
  expect(rackStatus?.status).toBe('missing');
  expect(rf1Status?.status).toBe('available');
  expect(gaffQty?.quantity).toBe(8);
  expect(xlrQty?.quantity).toBe(11);

  // Start packing Courtyard Jazz Quartet so Crew Pack Mode, N2 Override & Dark Pack have an active gig
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Courtyard Jazz Quartet', { exact: true }).click();
  await page.getByRole('button', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Start Packing' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
}
