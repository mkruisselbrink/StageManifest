// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & screenshot steps for CUJ-8 and CUJ-9
 * (Events List with overlap badges & Past/Closed sections, live Repair Event
 * creation, searchable Apply Kit, Back to Planned confirmation, Duplicate +
 * confirmed Cancel Event + closed-event notes-only immutability, WSS Export &
 * Import round-trip, Plan Pinning & Line Notes, Waiver & unified inline
 * Container Exclusions, Full Pack -> Unplanned Scan Override -> full-page
 * 3-section Print Pack Sheet -> Offline Venue Mode -> 409 Incomplete Pack ->
 * On-Site -> Return check-off -> 409 Unreturned & Bulk Write-Off -> Returned DB check).
 */

import type { CujDomainSuiteDoc } from './cuj-spec.js';
import fs from 'node:fs';
import { expect, type BrowserContext } from '@playwright/test';
import type { CujRunnerContext } from './cuj-inventory.js';

/** Co-located CUJ documentation spec rendered to `docs/cujs/events-and-packing.md`. */
export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'events-and-packing',
  title: 'Kits, Event Planning, Pack/Return & Offline Mode',
  summary:
    'Reusable gear kits, event creation/planning, WSS import/export round-trip, cable/RF readiness waivers, container child exclusions, active packing, print pack sheets, offline venue mode, and 409 lifecycle/return gates.',
  scriptPath: 'docs/scripts/cuj-events-and-packing.ts',
  journeys: [
    {
      id: 'CUJ-7',
      title: 'Building & Managing Reusable Kits',
      routes: '`/kits`',
      steps: [
        'Displays saved gear templates with clickable model links, pinned-unit badges (`Pin: 00005`), item notes (`FOH`, `Mains`, `Main + mic runs`), **Edit**, and confirmed **Delete** (`<sm-confirm-dialog>`).',
        'Clicking **Edit** opens the **Edit Gear Kit** modal preserving and editing `pinnedUnitId` and item notes (verified across save), alongside live **+ New Kit** creation and confirmed deletion.',
      ],
      shots: [
        {
          shot: 'cuj07-kits',
          caption: 'CUJ-7a Reusable Gear Kits List',
        },
        {
          shot: 'cuj07-kit-edit-modal',
          caption: 'CUJ-7b Edit Gear Kit Modal',
        },
      ],
    },
    {
      id: 'CUJ-8',
      title: 'Event Planning, Creation, Readiness, Waivers & Container Exclusions',
      routes: '`/events`, `/events/:id`',
      steps: [
        '**Events & Pack Lists** (`/events`) groups events into **Upcoming & Active** and **Past & Closed**, displays full `Start – End` windows, surfaces `Overlaps: Courtyard Jazz Quartet` warning pills on overlapping shows, and provides **Duplicate** and **+ New Event**.',
        'Submitting **+ New Event** creates `Repair Bench: EW-D Ch 2` (`Repair` kind) live; applying `Small Acoustic PA` via the searchable `<sm-kit-picker>` merges kit items with pinned `00005`; **Back to Planned** confirmation and duplicating + confirmed **Cancel Event** (enforcing closed-event notes-only immutability) populate **Past & Closed**.',
        'Opening **Civic Center Summer Gala** shows the formatted window with timezone abbreviation (`PDT`), venue, address, client, contact, crew notes, verified **SpeakerSim (.wss)** export/import round-trip, humanized `Manually Added` source pills, inline unit pinning & line notes, unified inline `▸ Contains 2 units + 1 bulk pool` container disclosure with health badges, **Event & Stage Plot Readiness**, and **Availability & Conflicts**.',
        'Clicking **Edit Event** opens the unified timezone-consistent event metadata & crew notes editor.',
        'Clicking **House-Supplied** on `Speaker Stand` shows `2 needed · 2 waived (house)` + **Clear Waiver**, and expanding `▸ Contains 2 units + 1 bulk pool` directly under the Gear List lets admins **Exclude** broken `00012 (EW-D Ch 2)` (`Needs Repair`, `Blocking Issue`) cleanly without a duplicate side panel.',
      ],
      shots: [
        {
          shot: 'cuj08-events-list',
          caption: 'CUJ-8a Events & Pack Lists Directory with Overlap Warnings',
        },
        {
          shot: 'cuj08-new-event-modal',
          caption: 'CUJ-8b New Event Modal',
        },
        {
          shot: 'cuj08-repair-event',
          caption: 'CUJ-8c Live Repair Event with Applied Gear Kit',
        },
        {
          shot: 'cuj08-event-plan',
          caption: 'CUJ-8d Event Plan & Readiness',
        },
        {
          shot: 'cuj08-event-edit-modal',
          caption: 'CUJ-8e Edit Event Modal',
        },
        {
          shot: 'cuj08-event-overrides-waiver',
          caption: 'CUJ-8f House Waiver Applied & Container Child Excluded',
        },
      ],
    },
    {
      id: 'CUJ-9',
      title: 'Packing, Print Pack Sheet, Offline Mode, `409` Gates & Return Lifecycle',
      routes: '`/events/:id` → `Pack & Return`',
      steps: [
        'While an event is `planned`, **Pack & Return** presents **Start Packing** alongside an expanded **Planned Gear Preview** showing mounted/contained children (`00011`, excluded `00012`, and `Container Bulk` XLRs) and consumables (`Black Gaffer Tape 2"`).',
        'Clicking **Start Packing** materializes the pack snapshot: scanning unplanned `00020` triggers the `409` **Unplanned Gear — Add to Event?** gate; scanning `00001` assigns & packs it (auto-nesting `↳ 00003`), then **`Pack + Contents`** on `00001` packs `00003` in one batch; `00010` offers both individual `Pack` and **`Pack + Contents`** (packed individually so `00011` stays unpacked); green `✓ Packed` states highlight progress while hiding dead `Return` buttons during Packing; and **Bulk & Consumable Items** distinguishes bound warehouse pools (`From Main Warehouse › Cable Bin A`, `Packed: 1/2`) from container contents (`In 00010 · RF Rack A`) with stock-capped quantities.',
        'Switching to `@media print` renders the full-page 3-section fixed-column **Pack Sheet** (`<sm-event-pack-sheet>`): **1. Serialized Gear & Containers** (nested child units, container bulk, and struck-through `EXCLUDED` mounted children), **2. Unassigned Serialized Gear** (write-in blanks), and **3. Loose Bulk & Consumables** (resolved storage bin, `—` IN for consumables), plus effective unit weight, replacement value, and print timestamp.',
        'Clicking **Pin Offline** caches the read-only venue bundle so switching offline displays the **Offline — Read-Only Venue Mode** banner while preserving accurate pack/return status badges.',
        'Attempting **Mark Packed** with unchecked items triggers the server `409` **Incomplete Pack — Confirm Transition** modal enumerating both unpacked units (`00011`: `Not packed`) and unassigned serialized models (`EV Everse 8`: `1 of 2 assigned`, `SQ-5`: `0 of 1 assigned`) plus provenance-labeled bulk items.',
        'Advancing to **Load Out (On Site)** shows static `Packed` badges on packed units, hides `Return` on never-packed units (`00011`, labeled `Not packed`), and provides individual `Return` plus **`Return + Contents`** shortcuts (`00001` + attached `00003` returned together via **`Return + Contents`**; `00010` and `1×` loose XLR left unreturned).',
        'Attempting **Mark Returned** triggers the server `409` **Unreturned Items — Confirm Return** modal listing **only** packed-and-unreturned items (`00010` + `1× XLR Cable 25 ft`; already-returned `00003` and never-packed `00011` are programmatically verified absent), offering both **Mark unreturned serialized units as Missing** and **Deduct unreturned bulk items from stock (write off loss)**.',
        'Confirming transitions the event to `Returned`: DB assertions verify `00010` is `Missing`, unpacked `00011` remains `Available`, consumable `Black Gaffer Tape 2"` auto-decremented `10 → 8`, and written-off `XLR Cable 25 ft` decremented `12 → 11` (sidebar total `26 → 23`).',
      ],
      shots: [
        {
          shot: 'cuj09-event-pack-planned',
          caption: 'CUJ-9a Pack & Return in Planned State with Container Preview',
        },
        {
          shot: 'cuj09-event-pack-active',
          caption: 'CUJ-9b Active Packing Mode with Serialized & Bulk Check-Off',
        },
        {
          shot: 'cuj09-event-pack-sheet-print',
          caption: 'CUJ-9c Dedicated Printable Pack Sheet (@media print)',
        },
        {
          shot: 'cuj09-event-offline',
          caption: 'CUJ-9d Offline Venue Mode',
        },
        {
          shot: 'cuj09-event-pack-confirm409',
          caption: 'CUJ-9e 409 Incomplete Pack Confirmation Modal',
        },
        {
          shot: 'cuj09-event-return-active',
          caption: 'CUJ-9f On-Site Active Return Check-Off',
        },
        {
          shot: 'cuj09-event-return-confirm409',
          caption: 'CUJ-9g 409 Unreturned Items Confirmation Modal',
        },
        {
          shot: 'cuj09-event-returned',
          caption: 'CUJ-9h Completed Returned Event State',
        },
      ],
    },
  ],
};

/** Executes CUJ-8 and CUJ-9 with real mutating UI interactions and DB assertions. */
export async function runEventLifecycleJourneys(
  c: CujRunnerContext,
  ctx: BrowserContext,
): Promise<void> {
  const { page, db, snap, snapFull } = c;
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

  // Apply Kit via searchable <sm-kit-picker> (verifying pinned 00005 from Small Acoustic PA)
  await page.getByRole('combobox', { name: 'Apply kit', exact: true }).click();
  await page
    .getByRole('listbox', { name: 'Apply kit' })
    .getByRole('option', { name: 'Small Acoustic PA', exact: true })
    .click();
  await page.getByRole('button', { name: 'Apply Kit' }).click();
  await expect(
    page.getByRole('button', { name: 'Allen & Heath SQ-5 Console', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '00005', exact: true })).toBeVisible();
  await snap('cuj08-repair-event');

  // Verify Back to Planned confirmation gate (Start Packing -> Back to Planned -> Confirm -> Planned)
  await page.getByRole('tab', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Start Packing' }).click();
  await page.getByRole('button', { name: 'Back to Planned' }).waitFor();
  await page.getByRole('button', { name: 'Back to Planned' }).click();
  await page.getByRole('heading', { name: /Revert Event to Planned/ }).waitFor();
  await page.getByRole('button', { name: 'Revert to Planned' }).click();
  await page.getByText('Event is still in Planned status.').waitFor();

  // Duplicate the Repair event, confirm Cancel Event dialog, verify closed-event immutability
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  const repairRow = page.locator('article', { hasText: 'Repair Bench: EW-D Ch 2' }).first();
  await repairRow.getByRole('button', { name: 'Duplicate' }).click();
  await page.getByRole('heading', { name: /Repair Bench: EW-D Ch 2 \(Copy\)/ }).waitFor();
  await page.getByRole('tab', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Cancel Event' }).click();
  await page.getByRole('heading', { name: 'Cancel Event?' }).waitFor();
  await page
    .locator('sm-confirm-dialog[open]')
    .getByRole('button', { name: 'Cancel Event', exact: true })
    .click();
  await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit Notes' })).toBeVisible();
  // Verify closed-event notes-only Edit Notes modal submits cleanly
  await page.getByRole('button', { name: 'Edit Notes' }).click();
  await page.getByRole('heading', { name: 'Edit Event Notes' }).waitFor();
  await page.getByLabel('Internal Notes').fill('Cancelled — repaired in-house.');
  await page.getByRole('button', { name: 'Save Notes' }).click();
  await page.getByRole('heading', { name: 'Edit Event Notes' }).waitFor({ state: 'hidden' });

  // CUJ-8b: Civic Center Summer Gala — Plan, Readiness, WSS Export/Import, Edit, Pin, Note, Waiver & Exclusions
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await expect(page.getByRole('heading', { name: /Past & Closed/ })).toBeVisible();
  await page.getByText('Civic Center Summer Gala', { exact: true }).click();
  await page.getByRole('heading', { name: 'Civic Center Summer Gala' }).waitFor();
  await expect(page.getByText(/Needs Repair: 00002/)).toBeVisible();
  await snapFull('cuj08-event-plan');

  // Real WSS Export -> verify JSON -> real WSS Import round-trip
  await page.locator('details.desktop-tools summary').click();
  const [wssDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export .wss-project.json' }).click(),
  ]);
  const wssPath = await wssDownload.path();
  expect(wssPath).toBeTruthy();
  const wssJson = fs.readFileSync(wssPath!, 'utf-8');
  expect(wssJson).toContain('ev-everse-8');
  await page
    .locator('input[type="file"][accept=".json"]')
    .first()
    .setInputFiles({
      name: 'gala-layout.wss-project.json',
      mimeType: 'application/json',
      buffer: Buffer.from(wssJson, 'utf-8'),
    });
  await page
    .getByRole('region', { name: 'Notifications' })
    .getByText(/Imported speakers from gala-layout\.wss-project\.json/)
    .waitFor();
  await expect(page.getByText('WSS Import', { exact: true })).toBeVisible();
  // Remove the extra WSS-imported speaker line via confirmed Remove dialog so Gala stays at 2 Everse 8s
  const wssRow = page.locator('sm-event-gear-list .item-row', { hasText: 'WSS Import' });
  await wssRow.getByLabel(/Remove EV Everse 8 Powered Speaker/).click();
  await page.getByRole('heading', { name: 'Remove Item from Event?' }).waitFor();
  await page
    .locator('sm-confirm-dialog[open]')
    .getByRole('button', { name: 'Remove', exact: true })
    .click();
  await expect(page.getByText('WSS Import', { exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Edit Event' }).click();
  await page.getByRole('heading', { name: 'Edit Event' }).waitFor();
  await page.getByLabel('Internal Notes').fill('Confirmed south dock loading pass.');
  await snap('cuj08-event-edit-modal');
  await page.getByRole('button', { name: 'Save Event' }).click();
  await page.getByRole('heading', { name: 'Edit Event' }).waitFor({ state: 'hidden' });

  // Add a gear line note on Allen & Heath SQ-5 Console
  await page.getByLabel('Edit note for Allen & Heath SQ-5 Console').click();
  await page.getByPlaceholder(/Line note/).fill('FOH center booth');
  await page
    .locator('sm-event-gear-list')
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  await expect(page.getByText('Note: FOH center booth')).toBeVisible();

  // Waive house Speaker Stands and verify clearer readiness wording
  await page.getByRole('button', { name: 'House-Supplied' }).nth(1).click();
  await page.getByRole('button', { name: 'Clear Waiver' }).waitFor();
  await expect(page.getByText(/2 needed · 2 waived\s+\(house\)/)).toBeVisible();

  // Expand unified inline Container Children under Gear List & exclude broken 00012
  const gearList = page.locator('sm-event-gear-list');
  await gearList.locator('summary').first().click();
  const rf2ChildRow = gearList.locator('.child-row', { hasText: '00012' });
  await rf2ChildRow.getByRole('button', { name: 'Exclude' }).click();
  await expect(rf2ChildRow.getByText('Excluded', { exact: true })).toBeVisible();
  await snap('cuj08-event-overrides-waiver');
  await page.evaluate(() => window.scrollTo(0, 0));

  // CUJ-9a: Planned preview -> Start Packing -> Scan 00001 + Unplanned Scan -> Pack 00010 + Bulk
  await page.getByRole('tab', { name: 'Pack & Return' }).click();
  await page.getByText('Event is still in Planned status.').waitFor();
  await snap('cuj09-event-pack-planned');

  await page.getByRole('button', { name: 'Start Packing' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
  await page.getByRole('heading', { name: /Bulk & Consumable Items/ }).waitFor();

  const packScan = page
    .getByRole('main')
    .getByRole('searchbox', { name: 'Scan barcode or enter asset tag' });
  const packUnits = page.locator('sm-event-pack-units');
  const packModals = page.locator('sm-event-pack-modals');

  // Unplanned scan verification: scan 00020 (not on Gala) -> triggers 409 modal -> Cancel
  await packScan.fill('00020');
  await packScan.press('Enter');
  await packModals.getByRole('heading', { name: /Unplanned Gear/ }).waitFor();
  await packModals
    .locator('sm-modal[open]')
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();

  await packScan.fill('00001');
  await packScan.press('Enter');
  const ev1PackRow = packUnits.locator('.item-row', { hasText: '00001' }).first();
  await expect(ev1PackRow.getByRole('button', { name: '✓ Packed' })).toBeVisible();
  // Pack attached tote bag 00003 via Pack + Contents batch shortcut on 00001
  await ev1PackRow.getByRole('button', { name: 'Pack + Contents' }).click();
  await expect(
    packUnits
      .locator('.item-row', { hasText: '00003' })
      .first()
      .getByRole('button', { name: '✓ Packed' }),
  ).toBeVisible();

  // Pack RF Rack A (00010) individually (leaving mounted 00011 unpacked to verify unpacked return handling; verify Pack + Contents visible)
  const rackRow = packUnits.locator('.item-row', { hasText: '00010' }).first();
  await expect(rackRow.getByRole('button', { name: 'Pack + Contents' })).toBeVisible();
  await rackRow.getByRole('button', { name: 'Pack', exact: true }).click();
  await expect(rackRow.getByRole('button', { name: '✓ Packed' })).toBeVisible();

  // Bind loose XLR row to Cable Bin A pool, wait for binding update, pack 1, then pack all 2 rolls of Gaffer Tape
  const packBulk = page.locator('sm-event-pack-bulk');
  const looseXlrRow = packBulk
    .locator('.item-row', { hasText: 'XLR Cable 25 ft' })
    .filter({ has: page.getByLabel('Source stock pool for XLR Cable 25 ft') });
  await looseXlrRow.getByLabel('Source stock pool for XLR Cable 25 ft').selectOption('bs-xlr-shop');
  await expect(looseXlrRow.getByLabel('Source stock pool for XLR Cable 25 ft')).toHaveValue(
    'bs-xlr-shop',
  );
  await looseXlrRow.getByLabel('Increase packed quantity').click();
  await expect(looseXlrRow.getByText('Packed: 1/2')).toBeVisible();
  const gaffRow = packBulk.locator('.item-row', { hasText: 'Black Gaffer Tape 2"' });
  await gaffRow.getByRole('button', { name: 'Pack All' }).click();
  await expect(gaffRow.getByRole('button', { name: '✓ Packed' })).toBeVisible();
  for (const btn of await page.getByRole('button', { name: 'Dismiss notification' }).all()) {
    await btn.click().catch(() => {});
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await snapFull('cuj09-event-pack-active');

  // CUJ-9b: Dedicated @media print 3-section Pack Sheet (fullPage capture!)
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await snapFull('cuj09-event-pack-sheet-print');
  await page.emulateMedia({ media: 'screen' });

  // CUJ-9c: Pin Offline & Offline Venue Mode banner
  await page.getByRole('button', { name: 'Pin Offline' }).click();
  await page.getByText('Pinned Offline').waitFor();
  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.getByText(/Read-Only Venue Mode/i).waitFor();
  for (const btn of await page.getByRole('button', { name: 'Dismiss notification' }).all()) {
    await btn.click().catch(() => {});
  }
  await snap('cuj09-event-offline');
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(300);

  // CUJ-9d: Trigger 409 Incomplete Pack -> Assert unassigned serialized models listed -> Confirm -> On Site
  await page.getByRole('button', { name: 'Mark Packed' }).click();
  await packModals.getByRole('heading', { name: /Incomplete Pack/ }).waitFor();
  const packModalList = packModals.locator('ul.inc-list');
  await expect(
    packModalList.getByText(/Allen & Heath SQ-5 Console.*0 of\s+1 assigned/s),
  ).toBeVisible();
  await expect(
    packModalList.getByText(/EV Everse 8 Powered Speaker.*1 of\s+2 assigned/s),
  ).toBeVisible();
  await expect(packModalList.getByText(/00011.*Not packed/s)).toBeVisible();
  await snap('cuj09-event-pack-confirm409');
  await packModals.getByRole('button', { name: 'Confirm & Mark Packed' }).click();
  await page.getByRole('button', { name: 'Depart / On Site' }).waitFor();

  await page.getByRole('button', { name: 'Depart / On Site' }).click();
  await page.getByRole('button', { name: 'Mark Returned' }).waitFor();

  // Verify never-packed 00011 shows 'Not packed' and has no active Return button
  const rf1Row = packUnits.locator('.item-row', { hasText: '00011' }).first();
  await expect(rf1Row.getByText('Not packed', { exact: true })).toBeVisible();
  await expect(rf1Row.getByRole('button', { name: 'Return' })).toHaveCount(0);

  // Return 00001 + attached 00003 together via Return + Contents (leaving 00010 and 1 loose XLR unreturned)
  const ev1Row = packUnits.locator('.item-row', { hasText: '00001' }).first();
  await expect(ev1Row.getByRole('button', { name: 'Return + Contents' })).toBeVisible();
  await ev1Row.getByRole('button', { name: 'Return + Contents' }).click();
  await expect(ev1Row.getByRole('button', { name: '✓ Returned' })).toBeVisible();
  await expect(
    packUnits
      .locator('.item-row', { hasText: '00003' })
      .first()
      .getByRole('button', { name: '✓ Returned' }),
  ).toBeVisible();
  for (const btn of await page.getByRole('button', { name: 'Dismiss notification' }).all()) {
    await btn.click().catch(() => {});
  }
  await snap('cuj09-event-return-active');

  // Trigger 409 Unreturned Items -> verify only packed unreturned items are listed + bulk write-off option
  await page.getByRole('button', { name: 'Mark Returned' }).click();
  await packModals.getByRole('heading', { name: /Unreturned Items — Confirm Return/ }).waitFor();
  const returnModalList = packModals.locator('ul.inc-list');
  await expect(returnModalList.getByText(/00010.*Not returned/s)).toBeVisible();
  await expect(returnModalList.getByText(/XLR Cable 25 ft.*0\/1 returned/s)).toBeVisible();
  await expect(returnModalList.getByText(/00003/)).toHaveCount(0);
  await expect(returnModalList.getByText(/00011/)).toHaveCount(0);

  await packModals.getByLabel('Mark unreturned serialized units as Missing').check();
  await packModals.getByLabel('Deduct unreturned bulk items from stock (write off loss)').check();
  await snap('cuj09-event-return-confirm409');
  await packModals.getByRole('button', { name: 'Confirm & Close Event' }).click();
  await expect(page.getByText('Returned', { exact: true }).first()).toBeVisible();
  await snap('cuj09-event-returned');

  // Verify DB invariants post-return:
  expect(
    db.get<{ status: string }>(`SELECT status FROM asset_units WHERE id = 'u-rack'`)?.status,
  ).toBe('missing');
  expect(
    db.get<{ status: string }>(`SELECT status FROM asset_units WHERE id = 'u-rf1'`)?.status,
  ).toBe('available');
  expect(
    db.get<{ quantity: number }>(`SELECT quantity FROM bulk_stock WHERE id = 'bs-gaff-shop'`)
      ?.quantity,
  ).toBe(8);
  expect(
    db.get<{ quantity: number }>(`SELECT quantity FROM bulk_stock WHERE id = 'bs-xlr-shop'`)
      ?.quantity,
  ).toBe(11);

  // Start packing Courtyard Jazz Quartet so Crew Pack Mode, Blocking-Issue Override & Dark Pack have an active gig
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Courtyard Jazz Quartet', { exact: true }).click();
  await page.getByRole('tab', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Start Packing' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
}
