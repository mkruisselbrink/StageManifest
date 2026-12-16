// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & Retina screenshot steps for Milestone 5 CUJs:
 * - CUJ-15: User-Editable Stand & Mount Types (`/taxonomy` -> Patch List -> Stage Plot auto-elevation)
 * - CUJ-16: Transactional Model Merge (`/models/:id` -> Impact Preview -> Merge & Delete Source)
 * - CUJ-17: Targeted Bulk Edit (`/assets` & `/catalog` multi-select batch edit modals)
 * - CUJ-18: Unit-Level & Batch AI Enrichment (`/enrichment` Units tab & batch review bar)
 * - CUJ-19: Shareable & Revocable Read-Only Links (Create modal, public `/share/:token`, `/settings` audit & revoke)
 */

import { expect } from '@playwright/test';
import type { CujRunnerContext } from './cuj-journeys-inventory.js';

/** Runs Milestone 5 Critical User Journeys (CUJ-15 through CUJ-19). */
export async function runMilestone5Journeys(ctx: CujRunnerContext): Promise<void> {
  const { page, baseUrl, snapFull, snap, db } = ctx;

  // --- CUJ-15: User-Editable Stand & Mount Types Taxonomy ---
  await page.goto(`${baseUrl}/taxonomy`);
  await expect(page.getByRole('heading', { name: 'Taxonomy & Directory' })).toBeVisible();
  await page.getByRole('button', { name: /Stand Types \(/ }).click();
  await expect(page.getByText('Extra-Tall / Light Stand')).toBeVisible();
  await expect(page.getByText('10 ft')).toBeVisible();

  // Create a custom stand type with 12 ft default elevation
  await page.getByLabel('New Stand / Mount Type').fill('Overhead Choir Boom');
  await page.getByLabel('Default Elev (ft)').fill('12');
  await page.locator('#st-notes').fill('Counterweighted 12ft boom');
  await page.getByRole('button', { name: '+ Add', exact: true }).click();
  await expect(page.getByText('Overhead Choir Boom', { exact: true })).toBeVisible();
  await expect(page.getByText('12 ft', { exact: true })).toBeVisible();
  const dismissToast = page.getByRole('button', { name: 'Dismiss notification' });
  if (await dismissToast.isVisible()) await dismissToast.click();
  await snapFull('cuj15-taxonomy-stands');

  // Verify custom stand type is immediately selectable on Event Patch List & auto-elevates on Stage Plot
  await page.goto(`${baseUrl}/events/evt-fest?tab=patch`);
  const patchTab = page.locator('sm-event-patch-tab');
  await expect(patchTab.getByRole('heading', { name: /Input Patch/ })).toBeVisible();
  const rows = patchTab.locator('sm-event-patch-inputs tbody tr');
  const beforeCount = await rows.count();
  await patchTab.getByRole('button', { name: '+ Add Channel' }).click();
  await expect(rows).toHaveCount(beforeCount + 1);
  const newRow = rows.last();
  const sourceInput = newRow.locator('input[type="text"]').first();
  await sourceInput.fill('Choir OH');
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/inputs/') && r.request().method() === 'PATCH'),
    sourceInput.press('Tab'),
  ]);
  const standSelect = newRow.locator('select').first();
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/inputs/') && r.request().method() === 'PATCH'),
    standSelect.selectOption('overhead_choir_boom'),
  ]);
  await expect(standSelect).toHaveValue('overhead_choir_boom');

  // Switch to Stage Plot, place Choir OH from the tray, and confirm its elevation auto-defaults to 12 ft
  await page.getByRole('tab', { name: 'Stage Plot' }).click();
  const spTab = page.locator('sm-event-stage-plot-tab');
  await expect(spTab.locator('sm-stage-plot-canvas')).toBeVisible();
  const choirTray = spTab.locator('.tray-item', { hasText: 'Choir OH' });
  await choirTray.getByRole('button', { name: 'Place' }).click();
  await expect(spTab.locator('sm-stage-plot-canvas').getByText(/Choir OH.*↑12ft/)).toBeVisible();

  // --- CUJ-16: Transactional Model Merge ---
  const now = new Date().toISOString();
  const dupSpecs = JSON.stringify({
    schemaVersion: 1,
    custom: { capsule: 'Cardioid Dynamic' },
    micType: 'Dynamic',
  });
  db.run(`INSERT OR IGNORE INTO item_models
    (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, default_replacement_cost_cents, weight_grams, specs_json, ports_json, requirements_json, provides_json, notes, created_at, updated_at)
    VALUES
    ('mod-sm58-dup', 'shure-sm58-dup', 'Shure SM58 (Duplicate Import)', 'SM58-LC', 'mfr-shure', 'cat-mic', 'serialized', 0, 9900, 298, '${dupSpecs}', '{"schemaVersion":1,"items":[{"direction":"out","connector":"xlr-3m","signal":"audio-analog-mic-line","count":1}]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', 'Imported duplicate batch', '${now}', '${now}')`);
  db.run(`INSERT OR IGNORE INTO asset_units
    (id, model_id, asset_tag, name, serial, home_location_id, status, spec_overrides_json, notes, created_at, updated_at)
    VALUES
    ('unit-sm58-dup-1', 'mod-sm58-dup', '00099', 'SM58 Dup Spare', 'SN-DUP-99', 'loc-shop', 'available', '{"schemaVersion":1,"custom":{}}', '', '${now}', '${now}')`);

  await page.goto(`${baseUrl}/models/mod-sm58-dup`);
  await expect(page.getByRole('heading', { name: 'Shure SM58 (Duplicate Import)' })).toBeVisible();
  await page.getByRole('button', { name: 'Merge…' }).click();
  const mergeModal = page.locator('sm-model-merge-modal');
  await expect(mergeModal.getByText('Merge Model into Another Model')).toBeVisible();
  const targetPicker = mergeModal.locator('sm-model-picker input');
  await targetPicker.click();
  await targetPicker.fill('SM58');
  await mergeModal
    .locator('sm-model-picker [role="option"]', { hasText: 'Shure SM58' })
    .first()
    .click();
  await expect(mergeModal.getByText(/Impact Preview:/)).toBeVisible();
  await expect(mergeModal.getByText('Serialized Units')).toBeVisible();
  await snap('cuj16-model-merge');

  await mergeModal.getByRole('button', { name: 'Merge & Delete Source' }).click();
  await expect(page.getByRole('heading', { name: 'Shure SM58' })).toBeVisible();
  const dismissAfterMerge = page.getByRole('button', { name: 'Dismiss notification' });
  if (await dismissAfterMerge.isVisible()) await dismissAfterMerge.click();

  // --- CUJ-17: Targeted Bulk Edit (/assets & /catalog) ---
  await page.goto(`${baseUrl}/assets`);
  await expect(page.getByRole('heading', { name: 'All Assets (Serialized Units)' })).toBeVisible();
  const assetChecks = page.locator('sm-assets-view tbody input[type="checkbox"]');
  await assetChecks.nth(0).check();
  await assetChecks.nth(1).check();
  await page.getByRole('button', { name: 'Bulk Edit…' }).click();
  const assetsBulkModal = page.locator('sm-assets-bulk-edit-modal');
  await expect(assetsBulkModal.getByText('Bulk Edit 2 Selected Units')).toBeVisible();
  await assetsBulkModal.getByLabel('RF Band Override').fill('G57');
  await assetsBulkModal.getByLabel('RF Range (MHz) Override').fill('470-608');
  await assetsBulkModal.getByLabel('Append Note').fill('Verified RF scan 2026');
  await snap('cuj17-assets-bulk-edit');
  await assetsBulkModal.getByRole('button', { name: 'Apply to Selected' }).click();
  const dismissAssetsBulk = page.getByRole('button', { name: 'Dismiss notification' });
  if (await dismissAssetsBulk.isVisible()) await dismissAssetsBulk.click();

  await page.goto(`${baseUrl}/catalog`);
  await expect(page.getByRole('heading', { name: 'Equipment Catalog' })).toBeVisible();
  const modelChecks = page.locator('sm-catalog-view tbody input[type="checkbox"]');
  await modelChecks.nth(0).check();
  await modelChecks.nth(1).check();
  await page.getByRole('button', { name: 'Bulk Edit…' }).click();
  const catBulkModal = page.locator('sm-catalog-bulk-edit-modal');
  await expect(catBulkModal.getByText('Bulk Edit 2 Selected Models')).toBeVisible();
  await catBulkModal.getByLabel(/default I\/O ports/i).check();
  await snap('cuj17-catalog-bulk-edit');
  await catBulkModal.getByRole('button', { name: 'Apply to Selected' }).click();

  // --- CUJ-18: Unit-Level & Batch AI Enrichment ---
  const wirelessRows = db.all<{ id: string; updated_at: string }>(
    `SELECT u.id, u.updated_at FROM asset_units u
     JOIN item_models m ON m.id = u.model_id
     WHERE m.name LIKE '%EW-D%' OR m.name LIKE '%Wireless%'
     ORDER BY u.asset_tag ASC LIMIT 2`,
  );
  const unitRows =
    wirelessRows.length >= 2
      ? wirelessRows
      : db.all<{ id: string; updated_at: string }>(
          `SELECT id, updated_at FROM asset_units ORDER BY asset_tag ASC LIMIT 2`,
        );
  if (unitRows.length >= 2) {
    const u1 = unitRows[0]!;
    const u2 = unitRows[1]!;
    db.run(`INSERT OR IGNORE INTO unit_enrichment_proposals
      (id, unit_id, base_updated_at, proposed_spec_overrides_json, proposed_serial_number, proposed_weight_grams_override, proposed_notes, source_summary, status, created_at)
      VALUES
      ('up-cuj18-1', '${u1.id}', '${u1.updated_at}', '{"schemaVersion":1,"rfBand":"Q1-6","rfRangeMhz":"470.2-526","custom":{"firmware":"2.5.1"}}', 'SN-2026-RX1', NULL, 'Chassis label OCR verified', 'MCP Label Photo OCR', 'pending', '${now}'),
      ('up-cuj18-2', '${u2.id}', '${u2.updated_at}', '{"schemaVersion":1,"rfBand":"R1-6","custom":{}}', 'SN-2026-RX2', NULL, NULL, 'MCP Batch Rack Scan', 'pending', '${now}')`);
  }

  await page.goto(`${baseUrl}/enrichment`);
  await expect(page.getByRole('heading', { name: 'AI Enrichment Review Queue' })).toBeVisible();
  await page.getByRole('tab', { name: /Units \(2\)/ }).click();
  await expect(page.getByText('SN-2026-RX1')).toBeVisible();
  // Uncheck Notes on Card 1 to demonstrate partial per-field selection alongside batch approval
  await page.getByLabel('Approve Notes').first().uncheck();
  await page.getByLabel('Select all visible').check();
  await expect(page.getByRole('button', { name: 'Approve 2 Proposals' })).toBeVisible();
  await snapFull('cuj18-enrichment-units');
  await page.getByRole('button', { name: 'Approve 2 Proposals' }).click();
  await expect(page.getByText('No pending AI enrichment proposals.')).toBeVisible();

  // --- CUJ-19: Shareable & Revocable Read-Only Links ---
  // Seed an older revoked Catalog List link first so Settings shows Active + Revoked rows side by side
  const earlier = new Date(Date.now() - 86400_000 * 3).toISOString();
  const revokedTime = new Date(Date.now() - 86400_000).toISOString();
  db.run(`INSERT OR IGNORE INTO share_links
    (id, token, label, target_kind, event_id, act_id, scope_json, expires_at, revoked_at, access_count, last_accessed_at, created_at)
    VALUES
    ('sl-cuj19-revoked', 'sm_share_cuj19_revoked_catalog', 'Client Rental Catalog — Q3 Draft', 'filtered_catalog', NULL, NULL, '{"detailLevel":"models"}', NULL, '${revokedTime}', 4, '${revokedTime}', '${earlier}')`);

  await page.goto(`${baseUrl}/events/evt-fest`);
  await expect(page.getByRole('heading', { name: 'Summer Park Festival' })).toBeVisible();
  await page.getByRole('button', { name: 'Share Link' }).click();
  const shareModal = page.locator('sm-share-link-modal');
  await expect(shareModal.getByText('Share Read-Only Link')).toBeVisible();
  await shareModal.getByLabel('Link Label').fill('Summer Park — Headliner Advancing');
  const actSelect = shareModal.getByLabel('Scope (Full Event or Single Act)');
  const actOptions = await actSelect.locator('option').allInnerTexts();
  const headlinerOpt = actOptions.find((t) => t.includes('Headliner'));
  if (headlinerOpt) await actSelect.selectOption({ label: headlinerOpt });
  await snap('cuj19-share-modal');

  await shareModal.getByRole('button', { name: 'Create & Copy Link' }).click();
  await expect(shareModal.getByText('Live Read-Only Link Created')).toBeVisible();
  const shareUrl = await shareModal.locator('input[readonly]').inputValue();
  const shareToken = shareUrl.split('/share/')[1] ?? '';
  await shareModal.getByRole('button', { name: 'Done' }).click();

  // Simulate a Slackbot preview unfurl on the active link (recorded as Bot, not counted as Human view)
  if (shareToken) {
    await page.request.get(`${baseUrl}/api/share/${shareToken}`, {
      headers: { 'User-Agent': 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)' },
    });
  }

  // Visit the public read-only share URL in a clean unauthenticated browser context
  const pubContext = await page
    .context()
    .browser()!
    .newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
  const pubPage = await pubContext.newPage();
  await pubPage.goto(shareUrl);
  await expect(pubPage.getByText('Read-Only Shared Link')).toBeVisible();
  await expect(
    pubPage.getByRole('heading', { name: 'Summer Park — Headliner Advancing' }),
  ).toBeVisible();
  await pubPage.screenshot({
    path: `${process.cwd()}/docs/cujs/images/cuj19-share-public-event.png`,
    fullPage: true,
  });
  await pubContext.close();

  // Verify usage hit count & access log (Human + Bot) in Settings -> Shareable Read-Only Links, then Revoke
  await page.goto(`${baseUrl}/settings`);
  const shareCard = page.locator('sm-settings-share-links');
  await expect(shareCard.getByText('Summer Park — Headliner Advancing')).toBeVisible();
  await shareCard.getByRole('button', { name: 'Access Log' }).first().click();
  await expect(shareCard.getByText('Human')).toBeVisible();
  await expect(shareCard.getByText('Bot')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await snapFull('cuj19-share-settings');
  await shareCard.getByRole('button', { name: 'Revoke' }).first().click();
  await shareCard.locator('sm-confirm-dialog').getByRole('button', { name: 'Revoke' }).click();
  await expect(shareCard.getByText('Revoked', { exact: true }).first()).toBeVisible();

  // --- CUJ-20: Typed AV Specs, Hygiene Cleanup Banner & Metadata Cleanup Enrichment ---
  const now20 = new Date().toISOString();
  const micCat = db.get<{ id: string }>(
    "SELECT id FROM categories WHERE spec_schema_key = 'microphone' LIMIT 1",
  );
  if (micCat) {
    db.run(
      `INSERT OR IGNORE INTO item_models
        (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, is_public,
         default_replacement_cost_cents, weight_grams, image_attachment_id, wss_builtin_speaker_id,
         specs_json, ports_json, requirements_json, provides_json, provides_internally_json,
         enrichment_status, archived_at, notes, created_at, updated_at)
       VALUES
        ('mod-cuj20-lav', 'mke2-legacy-cuj20', 'MKE 2 Gold (Legacy Import)', NULL, NULL, ?, 'serialized', 0, 0,
         NULL, 15, NULL, NULL,
         '{"schemaVersion":1,"custom":{},"formFactor":"Lavalier","monoInputs":2,"powerDrawWatts":2}',
         '{"schemaVersion":1,"items":[{"direction":"out","connector":"xlr-3m","signal":"audio-analog-mic-line","count":1,"label":"Mic Out"}]}',
         '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
         'unreviewed', NULL, '', ?, ?)`,
      micCat.id,
      now20,
      now20,
    );

    await page.goto(`${baseUrl}/models/mod-cuj20-lav?tab=specs`);
    const hygieneBanner = page.locator('[data-testid="spec-hygiene-banner"]');
    await expect(hygieneBanner).toBeVisible();
    await expect(hygieneBanner.getByText('monoInputs')).toBeVisible();
    await expect(hygieneBanner.getByText('Lavalier')).toBeVisible();
    await snapFull('cuj20-hygiene-and-typed-specs');

    await hygieneBanner.getByRole('button', { name: 'Move unknown keys to Custom' }).click();
    await expect(hygieneBanner.getByText('monoInputs')).toHaveCount(0);
    const dismissBtn = page.getByRole('button', { name: 'Dismiss notification' });
    if (await dismissBtn.count()) await dismissBtn.first().click();

    // Enter Edit Specs & Ports mode to verify typed selects, multi-select enum chips, and Power & Physical Traits
    await page.getByRole('button', { name: 'Edit Specs & Ports' }).click();
    await expect(page.getByText('Editing AV Specs, Ports & Readiness')).toBeVisible();
    await snapFull('cuj20-typed-specs-edit');
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Refresh updated_at and stage a metadata cleanup + null spec-key deletion enrichment proposal
    const freshMod = db.get<{ updated_at: string }>(
      "SELECT updated_at FROM item_models WHERE id = 'mod-cuj20-lav'",
    );
    db.run(
      `INSERT OR IGNORE INTO enrichment_proposals
        (id, model_id, base_updated_at, proposed_name, proposed_model_number, proposed_manufacturer_id, proposed_category_id,
         proposed_specs_json, proposed_ports_json, proposed_requirements_json, proposed_provides_json, proposed_provides_internally_json,
         proposed_weight_grams, proposed_notes, source_summary, created_by_token_id, status, created_at, reviewed_at)
       VALUES
        ('prop-cuj20-cleanup', 'mod-cuj20-lav', ?, 'Sennheiser MKE 2 Gold Lavalier', 'MKE 2-EW Gold', NULL, NULL,
         '{"schemaVersion":1,"micType":"Electret","pickupPatterns":["Omni"],"freqMinHz":20,"freqMaxHz":20000,"custom":{"monoInputs":null}}',
         '{"schemaVersion":1,"items":[{"direction":"out","connector":"lemo-3-m","signal":"audio-analog-mic-line","count":1,"label":"Mic Out"}]}',
         NULL, NULL, NULL, NULL, NULL, 'Automated catalog hygiene & datasheet pass', NULL, 'pending', ?, NULL)`,
      freshMod?.updated_at ?? now20,
      now20,
    );

    await page.goto(`${baseUrl}/enrichment`);
    await expect(page.getByText('Sennheiser MKE 2 Gold Lavalier')).toBeVisible();
    await expect(page.getByText('Remove key')).toBeVisible();
    await snapFull('cuj20-enrichment-cleanup');

    await page.getByRole('button', { name: 'Approve All' }).first().click();
    await expect(page.getByText('Sennheiser MKE 2 Gold Lavalier')).toHaveCount(0);
  }

  // --- CUJ-21: Numeric RF MHz Overlap Detection & Empty Bulk Stock Pool / Model Deletion ---
  const rfCat = db.get<{ id: string }>(
    "SELECT id FROM categories WHERE spec_schema_key = 'wireless' LIMIT 1",
  );
  if (rfCat) {
    db.run(
      `INSERT OR IGNORE INTO item_models
        (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, is_public,
         default_replacement_cost_cents, weight_grams, image_attachment_id, wss_builtin_speaker_id,
         specs_json, ports_json, requirements_json, provides_json, provides_internally_json,
         enrichment_status, archived_at, notes, created_at, updated_at)
       VALUES
        ('mod-cuj21-rf-q', 'ewd-em-q16-cuj21', 'Sennheiser EW-D EM (Q1-6)', 'EW-D EM', NULL, ?, 'serialized', 0, 0,
         NULL, 1000, NULL, NULL,
         '{"schemaVersion":1,"custom":{},"wirelessType":"mic-rx","systemFamily":"Sennheiser EW-D","band":"Q1-6","rfMinMhz":470,"rfMaxMhz":526,"rfChannelCount":1,"rackUnits":0.5,"powerDrawWatts":6}',
         '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
         'verified', NULL, '', ?, ?),
        ('mod-cuj21-rf-r', 'ewd-em-r16-cuj21', 'Sennheiser EW-D EM (R1-6)', 'EW-D EM', NULL, ?, 'serialized', 0, 0,
         NULL, 1000, NULL, NULL,
         '{"schemaVersion":1,"custom":{},"wirelessType":"mic-rx","systemFamily":"Sennheiser EW-D","band":"R1-6","rfMinMhz":520,"rfMaxMhz":576,"rfChannelCount":1,"rackUnits":0.5,"powerDrawWatts":6}',
         '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
         'verified', NULL, '', ?, ?)`,
      rfCat.id,
      now20,
      now20,
      rfCat.id,
      now20,
      now20,
    );
    db.run(
      `INSERT OR IGNORE INTO asset_units
        (id, model_id, asset_tag, name, serial, order_number, parent_unit_id, mount_kind, home_location_id,
         purchase_cost_cents, purchase_date, supplier_id, warranty_months, weight_grams_override,
         spec_overrides_json, status, notes, created_at, updated_at)
       VALUES
        ('u-cuj21-q', 'mod-cuj21-rf-q', 'RF-Q16', 'EW-D RX Q1-6', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '{"schemaVersion":1,"custom":{}}', 'available', '', ?, ?),
        ('u-cuj21-r', 'mod-cuj21-rf-r', 'RF-R16', 'EW-D RX R1-6', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '{"schemaVersion":1,"custom":{}}', 'available', '', ?, ?)`,
      now20,
      now20,
      now20,
      now20,
    );

    await page.goto(`${baseUrl}/rf`);
    const overlapCard = page.locator('[data-testid="rf-overlap-warnings"]');
    await expect(overlapCard).toBeVisible();
    await expect(overlapCard.getByText('520–526 MHz')).toBeVisible();
    await snapFull('cuj21-rf-overlaps');

    // Toggle dark mode briefly to verify dark-mode warning border contrast on RF overlaps
    await page.getByRole('button', { name: /Dark/ }).click();
    await snapFull('cuj21-rf-overlaps-dark');
    await page.getByRole('button', { name: /Light/ }).click();
  }

  // Mixed-qty bulk pools (active + empty 0-qty) alignment, empty pool removal, and permanent Delete Model confirmation
  const anyCat = db.get<{ id: string }>('SELECT id FROM categories LIMIT 1');
  const anyLoc = db.get<{ id: string }>('SELECT id FROM locations LIMIT 1');
  if (anyCat) {
    db.run(
      `INSERT OR IGNORE INTO item_models
        (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, is_public,
         default_replacement_cost_cents, weight_grams, image_attachment_id, wss_builtin_speaker_id,
         specs_json, ports_json, requirements_json, provides_json, provides_internally_json,
         enrichment_status, archived_at, notes, created_at, updated_at)
       VALUES
        ('mod-cuj21-bulk', 'spike-tape-cuj21', 'White Spike Tape 1/2"', 'ST-05', NULL, ?, 'bulk', 0, 0,
         NULL, 120, NULL, NULL,
         '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}',
         '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
         'verified', NULL, '', ?, ?)`,
      anyCat.id,
      now20,
      now20,
    );
    db.run(
      `INSERT OR IGNORE INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, notes, updated_at)
       VALUES ('bs-cuj21-empty', 'mod-cuj21-bulk', NULL, NULL, 0, 'Empty pool', ?)`,
      now20,
    );
    if (anyLoc) {
      db.run(
        `INSERT OR IGNORE INTO bulk_stock (id, model_id, location_id, container_unit_id, quantity, notes, updated_at)
         VALUES ('bs-cuj21-active', 'mod-cuj21-bulk', ?, NULL, 4, 'Active pool', ?)`,
        anyLoc.id,
        now20,
      );
    }

    await page.goto(`${baseUrl}/models/mod-cuj21-bulk?tab=units`);
    await expect(page.getByRole('button', { name: 'Remove Pool' })).toBeVisible();
    await snapFull('cuj21-bulk-empty-pool-delete');

    await page.getByRole('button', { name: 'Remove Pool' }).click();
    await expect(page.getByRole('button', { name: 'Remove Pool' })).toHaveCount(0);

    // Zero out the remaining active pool -> hero switches to Delete Model and opens permanent delete confirmation
    if (anyLoc) {
      db.run("UPDATE bulk_stock SET quantity = 0 WHERE id = 'bs-cuj21-active'");
      await page.reload();
      await expect(page.getByRole('button', { name: 'Delete Model', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Delete Model', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Permanently Delete Model?' })).toBeVisible();
      await page.getByRole('button', { name: 'Cancel' }).click();
    }
  }
}
