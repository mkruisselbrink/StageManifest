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
}
