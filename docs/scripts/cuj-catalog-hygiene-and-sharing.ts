// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & Retina screenshot steps for Catalog Hygiene, Taxonomy, Enrichment, Sharing & RF Overlap CUJs:
 * - CUJ-15: User-Editable Stand & Mount Types (`/taxonomy` -> Stand Model Specs propagation)
 * - CUJ-16: Transactional Model Merge (`/models/:id` -> Impact Preview -> Merge & Delete Source)
 * - CUJ-17: Targeted Bulk Edit (`/assets` & `/catalog` multi-select batch edit modals)
 * - CUJ-18: Unit-Level & Batch AI Enrichment (`/enrichment` Units tab & batch review bar)
 * - CUJ-19: Shareable & Revocable Read-Only Links (Create modal, public `/share/:token`, `/settings` audit & revoke)
 */

import type { CujDomainSuiteDoc } from './cuj-spec.js';
import { expect } from '@playwright/test';
import type { CujRunnerContext } from './cuj-inventory.js';

/** Co-located CUJ documentation spec rendered to `docs/cujs/catalog-hygiene-and-sharing.md`. */
export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'catalog-hygiene-and-sharing',
  title: 'Catalog Hygiene, Stand Types, Enrichment, Sharing & RF Overlaps',
  summary:
    'User-editable Stand & Mount Types taxonomy, transactional Model Merge, targeted Bulk Edit for Assets & Catalog, Unit-Level & Batch AI Enrichment, Shareable & Revocable Read-Only Links, typed AV specs & Spec Hygiene cleanup, numeric RF MHz overlap warnings, and empty bulk pool / model permanent deletion.',
  scriptPath: 'docs/scripts/cuj-catalog-hygiene-and-sharing.ts',
  journeys: [
    {
      id: 'CUJ-15',
      title: 'User-Editable Stand & Mount Types Taxonomy',
      routes: '`/taxonomy` → `/models/:id` (Stand Specs)',
      steps: [
        '**Manage Stand & Mount Types (`/taxonomy`):** Open **Taxonomy & Directory** → **Stand Types** confirming all 10 built-in stand/mount types (`Tall Boom` 5 ft, `Extra-Tall / Light Stand` 10 ft, `Catalog Only` speaker/utility mounts, etc.); create a custom `Overhead Choir Boom` (`12 ft` default elevation, `Show in Patch List` enabled, note `Counterweighted 12ft boom`) and confirm its `Custom` badge and `Patch List & Catalog` scope pill.',
        '**Immediate Propagation to Catalog Stand Specs (`/models/:id`):** Open `K&M 210/9 Tall Boom Stand` → **Specs & Ports** → **Edit Specs & Ports** and confirm `Overhead Choir Boom` appears immediately in the dynamic **Stand Type** selector.',
      ],
      shots: [
        {
          shot: 'cuj15-taxonomy-stands',
          caption: 'CUJ-15 Stand & Mount Types Taxonomy with Custom Overhead Choir Boom',
        },
      ],
    },
    {
      id: 'CUJ-16',
      title: 'Transactional Model Merge',
      routes: '`/models/:id` → `Merge…`',
      steps: [
        '**Impact Preview & Blank Spec Fill:** Open a duplicate serialized model (`Shure SM58 (Duplicate Import)`), click **Merge…**, select `Shure SM58` in the searchable `<sm-model-picker>`, and verify the live Impact Preview (units, bulk pools, kits, events, attachments, AI proposals) plus the **Fill blank target fields from source model** checklist.',
        '**Atomic Execution & Redirect:** Click **Merge & Delete Source**; verify all units, references, and blank target metadata move atomically to `Shure SM58`, the source model is deleted, and the app navigates directly to the surviving target model.',
      ],
      shots: [
        {
          shot: 'cuj16-model-merge',
          caption: 'CUJ-16 Transactional Model Merge Modal with Live Impact Preview',
        },
      ],
    },
    {
      id: 'CUJ-17',
      title: 'Targeted Bulk Edit',
      routes: '`/assets` & `/catalog`',
      steps: [
        '**All Assets Bulk Edit (`/assets`):** Multi-select serialized units in the All Assets table, click **Bulk Edit…** in the action bar, set wireless **RF Band** / **RF Range (MHz)** spec overrides and an appended shop note, and apply atomically across all selected units.',
        '**Catalog Bulk Edit (`/catalog`):** Multi-select catalog models in the Equipment Catalog table, click **Bulk Edit…**, and batch-update Category/Manufacturer or **Apply Category Default I/O Ports** to unported models.',
      ],
      shots: [
        {
          shot: 'cuj17-assets-bulk-edit',
          caption:
            'CUJ-17a All Assets Targeted Bulk Edit Modal (Status, RF Spec Overrides & Notes)',
        },
        {
          shot: 'cuj17-catalog-bulk-edit',
          caption:
            'CUJ-17b Equipment Catalog Targeted Bulk Edit Modal (Category, Manufacturer & Default Ports)',
        },
      ],
    },
    {
      id: 'CUJ-18',
      title: 'Unit-Level & Batch AI Enrichment',
      routes: '`/enrichment` → `Units` & Batch Review',
      steps: [
        '**Units Tab & Per-Field Diff Cards:** Open **AI Enrichment Review Queue** (`/enrichment`), switch to the **Units (2)** tab confirming unit-level diff cards with asset tags, model names, per-field `Serial Number`, `RF Band`, `RF Range (MHz)`, `Notes`, and custom spec override checkboxes.',
        '**Batch Review Bar:** Check **Select all visible** to surface **Approve Selected (2)** and **Reject Selected (2)**, execute **Approve Selected (2)**, and verify both non-stale proposals apply cleanly and clear the queue.',
      ],
      shots: [
        {
          shot: 'cuj18-enrichment-units',
          caption: 'CUJ-18 Unit-Level AI Enrichment Review Queue & Batch Approval Bar',
        },
      ],
    },
    {
      id: 'CUJ-19',
      title: 'Shareable & Revocable Read-Only Links',
      routes: '`/events/:id` → `/share/:token` → `/settings`',
      steps: [
        '**Create Single-Act Share Link:** From `Summer Park Festival`, click **Share Link**, label it `Summer Park — Headliner Advancing`, scope it to the single Headliner act (excluding other acts), check **Event Pack List** and **Include Internal Notes** (unchecked/redacted by default) so patch notes and planned gear display in the shared packet, and click **Create & Copy Link**.',
        '**Unauthenticated Public Read-Only View (`/share/:token`):** Open the generated link in a fresh unauthenticated browser context confirming the branded read-only header, zero sidebar/admin chrome, single-act embedded Stage Plot SVG (`<img src="blob:...">`) with **Export SVG**, Print B&amp;W / Color toggle, AC Power Schedule, Patch List, Event Pack List, and `Cache-Control: no-store`.',
        '**Usage Audit & Instant Revoke (`/settings`):** Open **Settings → Shareable Read-Only Links**, verify `Views: 1`, expand **Access Log** confirming the `Human` visit entry, click **Revoke**, and confirm status flips to `Revoked` (returning `410 Gone` immediately).',
      ],
      shots: [
        {
          shot: 'cuj19-share-modal',
          caption: 'CUJ-19a Create Shareable Read-Only Link Modal',
        },
        {
          shot: 'cuj19-share-public-event',
          caption: 'CUJ-19b Public Unauthenticated Single-Act Event Advancing Share View',
        },
        {
          shot: 'cuj19-share-public-power',
          caption: 'CUJ-19c Public Share View — Single-Act AC Power Circuit Schedule',
        },
        {
          shot: 'cuj19-share-public-patch',
          caption: 'CUJ-19d Public Share View — Single-Act Input & Output Patch List',
        },
        {
          shot: 'cuj19-share-public-pack',
          caption: 'CUJ-19e Public Share View — Event Pack List',
        },
        {
          shot: 'cuj19-share-public-mobile',
          caption: 'CUJ-19f Mobile (390×844) Public Unauthenticated Share View (Stage Plot)',
        },
        {
          shot: 'cuj19-share-public-mobile-power',
          caption: 'CUJ-19g Mobile (390×844) Public Unauthenticated Share View (AC Power Schedule)',
        },
        {
          shot: 'cuj19-share-public-mobile-patch',
          caption: 'CUJ-19h Mobile (390×844) Public Unauthenticated Share View (Patch List)',
        },
        {
          shot: 'cuj19-share-settings',
          caption: 'CUJ-19i Settings Shareable Read-Only Links Audit Table & Access Log',
        },
        {
          shot: 'cuj19-share-revoked',
          caption: 'CUJ-19j Revoked Share Link Public Error Screen (410 Gone)',
        },
        {
          shot: 'cuj19-share-expired',
          caption: 'CUJ-19k Expired Share Link Public Error Screen (410 Gone)',
        },
      ],
    },
    {
      id: 'CUJ-20',
      title: 'Typed AV Specs, Hygiene Cleanup & Metadata Enrichment',
      routes: '`/models/:id`, `/enrichment`',
      steps: [
        '**Non-Blocking Spec & Port Hygiene Warnings (`/models/:id`):** Open a migrated microphone model (`MKE 2 Gold (Legacy Import)`) carrying a stale non-schema key (`monoInputs`) and a `Lavalier` vs. `xlr-3m` default-port mismatch; confirm the **Spec & Port Hygiene Warnings (2)** banner renders with one-click **Move unknown keys to Custom** and **Remove stale keys** actions, and verify **Power & Physical Traits** (`Power Draw (W): 2`) alongside the typed `Structured AV Specs` card. Clicking **Move unknown keys to Custom** clears the `monoInputs` warning live.',
        '**Metadata Cleanup, Key Deletion & Attachment Reclassification (`/enrichment`):** Review a staged model cleanup proposal renaming the model (`Sennheiser MKE 2 Gold Lavalier`), populating `Model / Part Number` (`MKE 2-EW Gold`), updating typed acoustic fields (`Freq Min`/`Freq Max`, `Mic Type`, `Pickup Pattern`), swapping the port to `LEMO 3-pin Plug (Male)`, proposing explicit deletion (`Remove key` red-strikethrough badge) of `specs.custom.monoInputs`, and proposing an attachment reclassification (`mke2-polar-plot.png`: `Photo → Polar Pattern` with inline thumbnail); click **Approve All** to apply atomically.',
      ],
      shots: [
        {
          shot: 'cuj20-hygiene-and-typed-specs',
          caption: 'CUJ-20a Model Spec & Port Hygiene Warnings Banner and Power & Physical Traits',
        },
        {
          shot: 'cuj20-typed-specs-edit',
          caption:
            'CUJ-20b Typed AV Specs Edit Mode (Selects, Multi-Select Pickup Pattern Chips & Power/Rack Traits)',
        },
        {
          shot: 'cuj20-enrichment-cleanup',
          caption: 'CUJ-20c Model Metadata Cleanup & Null Spec Key Deletion in Enrichment Queue',
        },
      ],
    },
    {
      id: 'CUJ-21',
      title: 'Numeric RF MHz Overlap Detection & Empty Bulk Pool / Model Deletion',
      routes: '`/rf`, `/models/:id`',
      steps: [
        '**Numeric RF MHz Overlap Warnings (`/rf`, Light & Dark Mode):** Open **RF & Wireless Overview** with two wireless groups whose `rfMinMhz`–`rfMaxMhz` bounds intersect (`Q1-6` `470–526 MHz` and `R1-6` `520–576 MHz`); confirm numeric MHz range pills on each band header and the **Frequency Overlap Warnings (1)** card highlighting `520–526 MHz shared between Q1-6 (470–526 MHz) and R1-6 (520–576 MHz)` in both Light and Dark themes.',
        '**Mixed-Qty Bulk Stock Pool Removal & Permanent Bulk Model Deletion (`/models/:id`):** Open a bulk model (`White Spike Tape 1/2"`) with both an active pool (`4`) and an unreferenced `0`-qty pool; confirm aligned `Transfer` / `Remove Pool` rows, click **Remove Pool** to delete the empty pool cleanly, then zero the remaining pool and verify **Delete Model** opens the permanent delete confirmation dialog.',
      ],
      shots: [
        {
          shot: 'cuj21-rf-overlaps',
          caption: 'CUJ-21a RF Overview with Numeric MHz Bounds & Frequency Overlap Warnings',
        },
        {
          shot: 'cuj21-rf-overlaps-dark',
          caption: 'CUJ-21b RF Overview Frequency Overlap Warnings in Dark Mode',
        },
        {
          shot: 'cuj21-bulk-empty-pool-delete',
          caption: 'CUJ-21c Bulk Model with Mixed Active & Empty 0-Qty Pools Showing Remove Pool',
        },
      ],
    },
    {
      id: 'CUJ-22',
      title: 'MCP Creation Proposals: New Models, Linked Units, Bulk Stock & Duplicate Retargeting',
      routes: '`/enrichment`',
      steps: [
        '**Creation Proposals Queue (`/enrichment` → `New Creations`):** Stage a batch invoice containing a brand-new model (`Radial J48 Active DI`) with a linked `×2` unit creation proposal (cost `$0.00`, deferred new manufacturer & supplier), a duplicate model proposal (`Shure SM-58 Vocal Mic`) with a linked unit, and a bulk stock addition (`+10`); verify the **New Creations** tab, duplicate **Possible existing catalog match** banner, and inline pre-approval overrides.',
        '**Duplicate Retargeting & Atomic `Approve Model + Linked`:** Click **Use Existing Model (& Re-link 1)** on the duplicate proposal to re-point its linked unit onto the existing `Shure SM58` model, then click **Approve Model + 1 Linked** on `Radial J48 Active DI` and verify the new model, deferred manufacturer/supplier, and 2 sequentially tagged `$0.00` units are created atomically.',
      ],
      shots: [
        {
          shot: 'cuj22-creation-proposals',
          caption:
            'CUJ-22a New Creations Queue with Duplicate Match Warning, Linked Units & Bulk Stock',
        },
      ],
    },
    {
      id: 'CUJ-23',
      title: 'Wireless Families Taxonomy & Cross-Family RF Role Grouping',
      routes: '`/taxonomy?tab=wireless_families`, `/rf`',
      steps: [
        '**Wireless Families Registry (`/taxonomy` → `Wireless Families`):** Open the **Wireless Families** tab and verify seeded bidirectional compatibility pairs (`Sennheiser EW-D ↔ Sennheiser EW-DX`, `Sennheiser EW G3 ↔ EW G4`, `Shure PSM 900 ↔ PSM 1000`).',
        '**Cross-Family Combined RF Band Card & Role Dividers (`/rf`):** With an `EW-DX` mic transmitter in `Q1-6` alongside existing `EW-D` receivers in `Q1-6`, open **RF & Wireless Overview** and confirm both families combine into one `Sennheiser EW-D / Sennheiser EW-DX` band card with **Mic Receivers** and **Mic Transmitters** divider rows.',
      ],
      shots: [
        {
          shot: 'cuj23-taxonomy-wireless',
          caption: 'CUJ-23a Wireless Families Taxonomy with Bidirectional Compatibility Badges',
        },
        {
          shot: 'cuj23-rf-combined-roles',
          caption:
            'CUJ-23b RF Overview Combining EW-D + EW-DX with Mic Receivers / Mic Transmitters Dividers',
        },
      ],
    },
  ],
};

/** Runs Catalog Hygiene, Taxonomy, Enrichment, Sharing & RF Overlap CUJs (CUJ-15 through CUJ-21). */
export async function runCatalogHygieneAndSharingJourneys(ctx: CujRunnerContext): Promise<void> {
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

  // Verify custom stand type is immediately selectable on Catalog Stand Model Specs
  await page.goto(`${baseUrl}/models/mod-stand-tall?tab=specs&edit=1`);
  const standTypeSelect = page.getByLabel('Stand Type');
  await expect(standTypeSelect).toBeVisible();
  await expect(standTypeSelect.locator('option[value="overhead_choir_boom"]')).toHaveCount(1);
  await standTypeSelect.selectOption('overhead_choir_boom');
  await expect(standTypeSelect).toHaveValue('overhead_choir_boom');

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
    ('sl-cuj19-revoked', 'sm_share_cuj19_revoked_catalog', 'Client Rental Catalog — Q3 Draft', 'filtered_catalog', NULL, NULL, '{"detailLevel":"models"}', NULL, '${revokedTime}', 4, '${revokedTime}', '${earlier}'),
    ('sl-cuj19-expired', 'sm_share_cuj19_expired_adv', 'Summer Park — Early Advance Draft', 'event_advancing', 'evt-fest', NULL, '{"includeStagePlot":true,"includePowerSchedule":true,"includePatchList":true}', '${revokedTime}', NULL, 2, '${revokedTime}', '${earlier}')`);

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
  await shareModal.getByLabel(/Event Pack List/).check();
  await shareModal.getByLabel('Include Internal Notes').check();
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
  await expect(pubPage.locator('img.embedded-svg-img').first()).toBeVisible();
  await expect(pubPage.getByRole('button', { name: 'B&W Print' })).toBeVisible();
  await expect(pubPage.getByRole('button', { name: 'Color' })).toBeVisible();
  await pubPage.screenshot({
    path: `${process.cwd()}/docs/cujs/images/cuj19-share-public-event.png`,
    fullPage: true,
  });

  await pubPage.getByRole('tab', { name: 'AC Power Schedule' }).click();
  await expect(pubPage.getByText('SR 20A')).toBeVisible();
  await expect(pubPage.getByText('83%')).toBeVisible();
  await pubPage.screenshot({
    path: `${process.cwd()}/docs/cujs/images/cuj19-share-public-power.png`,
    fullPage: true,
  });
  await pubPage.getByRole('tab', { name: 'Patch List' }).click();
  await expect(pubPage.getByText('Headliner Sax')).toBeVisible();
  await expect(pubPage.getByText('DX168 Ch 2 → FOH SQ-5 Ch 2')).toBeVisible();
  await pubPage.screenshot({
    path: `${process.cwd()}/docs/cujs/images/cuj19-share-public-patch.png`,
    fullPage: true,
  });

  await pubPage.getByRole('tab', { name: /Pack List/ }).click();
  await expect(pubPage.getByText('EV Everse 8 Powered Speaker')).toBeVisible();
  await pubPage.screenshot({
    path: `${process.cwd()}/docs/cujs/images/cuj19-share-public-pack.png`,
    fullPage: true,
  });

  await pubPage.getByRole('tab', { name: 'Stage Plot' }).click();
  await pubPage.setViewportSize({ width: 390, height: 844 });
  await pubPage.waitForTimeout(150);
  const shareMobileOverflow = await pubPage.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2,
  );
  expect(shareMobileOverflow).toBe(false);
  await pubPage.screenshot({
    path: `${process.cwd()}/docs/cujs/images/cuj19-share-public-mobile.png`,
    fullPage: true,
  });

  await pubPage.getByRole('tab', { name: 'AC Power Schedule' }).click();
  await expect(pubPage.getByText('SR 20A')).toBeVisible();
  await pubPage.waitForTimeout(100);
  const powerMobileOverflow = await pubPage.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2,
  );
  expect(powerMobileOverflow).toBe(false);
  await pubPage.screenshot({
    path: `${process.cwd()}/docs/cujs/images/cuj19-share-public-mobile-power.png`,
    fullPage: true,
  });
  await pubPage.getByRole('tab', { name: 'Patch List' }).click();
  await expect(pubPage.getByText('Foam windscreen fitted')).toBeVisible();
  await pubPage.waitForTimeout(100);
  const patchMobileOverflow = await pubPage.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2,
  );
  expect(patchMobileOverflow).toBe(false);
  await pubPage.screenshot({
    path: `${process.cwd()}/docs/cujs/images/cuj19-share-public-mobile-patch.png`,
    fullPage: true,
  });
  await pubContext.close();

  // Verify usage hit count & access log (Human + Bot) in Settings -> Shareable Read-Only Links, then Revoke
  await page.goto(`${baseUrl}/settings`);
  const shareCard = page.locator('sm-settings-share-links');
  await expect(shareCard.getByText('Summer Park — Headliner Advancing')).toBeVisible();
  await shareCard.getByRole('button', { name: 'Access Log' }).first().click();
  await expect(shareCard.getByText('Human', { exact: true }).first()).toBeVisible();
  await expect(shareCard.getByText('Bot', { exact: true }).first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await snapFull('cuj19-share-settings');
  await shareCard.getByRole('button', { name: 'Revoke' }).first().click();
  await shareCard.locator('sm-confirm-dialog').getByRole('button', { name: 'Revoke' }).click();
  await expect(shareCard.getByText('Revoked', { exact: true }).first()).toBeVisible();

  const revContext = await page
    .context()
    .browser()!
    .newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
    });
  const revPage = await revContext.newPage();
  await revPage.goto(shareUrl);
  await expect(revPage.getByRole('heading', { name: 'Shared Link Unavailable' })).toBeVisible();
  await expect(revPage.getByText(/revoked|no longer active|410/i).first()).toBeVisible();
  await revPage.screenshot({
    path: `${process.cwd()}/docs/cujs/images/cuj19-share-revoked.png`,
  });
  await revPage.goto(`${baseUrl}/share/sm_share_cuj19_expired_adv`);
  await expect(revPage.getByRole('heading', { name: 'Shared Link Unavailable' })).toBeVisible();
  await expect(revPage.getByText('Expired', { exact: true })).toBeVisible();
  await expect(revPage.getByText('This shared link has expired.')).toBeVisible();
  await revPage.screenshot({
    path: `${process.cwd()}/docs/cujs/images/cuj19-share-expired.png`,
  });
  await revContext.close();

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

    // Upload a misclassified polar plot PNG as `photo` on mod-cuj20-lav so the cleanup proposal can reclassify it
    const lavPolarPng = Buffer.from(
      await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 240;
        c.height = 240;
        const g = c.getContext('2d')!;
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, 240, 240);
        g.strokeStyle = '#cbd5e1';
        g.beginPath();
        g.arc(120, 120, 90, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = '#0f766e';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(120, 120, 72, 0, Math.PI * 2);
        g.stroke();
        return c.toDataURL('image/png').split(',')[1]!;
      }),
      'base64',
    );
    await page.getByRole('tab', { name: /Files & Acoustics/ }).click();
    await page.getByLabel('Attachment kind').selectOption('photo');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'mke2-polar-plot.png',
      mimeType: 'image/png',
      buffer: lavPolarPng,
    });
    await page.getByText('mke2-polar-plot.png', { exact: true }).waitFor();
    const misclassifiedAtt = db.get<{ id: string }>(
      "SELECT id FROM attachments WHERE entity_id = 'mod-cuj20-lav' AND filename = 'mke2-polar-plot.png' LIMIT 1",
    );

    // Refresh updated_at and stage a metadata cleanup + null spec-key deletion + attachment reclassification proposal
    const freshMod = db.get<{ updated_at: string }>(
      "SELECT updated_at FROM item_models WHERE id = 'mod-cuj20-lav'",
    );
    db.run(
      `INSERT OR IGNORE INTO enrichment_proposals
        (id, model_id, base_updated_at, proposed_name, proposed_model_number, proposed_manufacturer_id, proposed_category_id,
         proposed_specs_json, proposed_ports_json, proposed_requirements_json, proposed_provides_json, proposed_provides_internally_json,
         proposed_weight_grams, proposed_notes, proposed_attachment_reclassifications_json, source_summary, created_by_token_id, status, created_at, reviewed_at)
       VALUES
        ('prop-cuj20-cleanup', 'mod-cuj20-lav', ?, 'Sennheiser MKE 2 Gold Lavalier', 'MKE 2-EW Gold', NULL, NULL,
         '{"schemaVersion":1,"micType":"Electret","pickupPatterns":["Omni"],"freqMinHz":20,"freqMaxHz":20000,"custom":{"monoInputs":null}}',
         '{"schemaVersion":1,"items":[{"direction":"out","connector":"lemo-3-m","signal":"audio-analog-mic-line","count":1,"label":"Mic Out"}]}',
         NULL, NULL, NULL, NULL, NULL, ?, 'Automated catalog hygiene, visual chart audit & datasheet pass', NULL, 'pending', ?, NULL)`,
      freshMod?.updated_at ?? now20,
      misclassifiedAtt
        ? JSON.stringify([
            { attachmentId: misclassifiedAtt.id, proposedKind: 'polar_pattern_chart' },
          ])
        : null,
      now20,
    );

    await page.goto(`${baseUrl}/enrichment`);
    await expect(page.getByText('Sennheiser MKE 2 Gold Lavalier')).toBeVisible();
    await expect(page.getByText('Remove key')).toBeVisible();
    await expect(page.getByText('Proposed Attachment Reclassifications (1)')).toBeVisible();
    await expect(page.getByText('mke2-polar-plot.png')).toBeVisible();
    await snapFull('cuj20-enrichment-cleanup');

    await page.getByRole('button', { name: 'Approve All' }).first().click();
    await expect(page.getByText('Sennheiser MKE 2 Gold Lavalier')).toHaveCount(0);
    if (misclassifiedAtt) {
      const updatedKind = db.get<{ kind: string }>(
        'SELECT kind FROM attachments WHERE id = ?',
        misclassifiedAtt.id,
      )?.kind;
      expect(updatedKind).toBe('polar_pattern_chart');
    }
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

  // --- CUJ-22: MCP Creation Proposals (New Model + Linked Unit + Bulk Stock + Duplicate Retargeting) ---
  const micCat22 =
    db.get<{ id: string }>(
      "SELECT id FROM categories WHERE spec_schema_key = 'microphone' LIMIT 1",
    ) ?? anyCat;
  const cableCat22 =
    db.get<{ id: string }>("SELECT id FROM categories WHERE spec_schema_key = 'cable' LIMIT 1") ??
    micCat22;
  const mainLoc22 =
    db.get<{ id: string }>('SELECT id FROM locations WHERE parent_location_id IS NULL LIMIT 1') ??
    anyLoc;
  const sm58Row = db.get<{ id: string }>(
    "SELECT id FROM item_models WHERE name LIKE '%SM58%' LIMIT 1",
  );
  if (micCat22 && cableCat22 && mainLoc22) {
    const cNow = new Date().toISOString();
    db.run(
      `INSERT INTO model_creation_proposals
        (id, name, model_number, category_id, manufacturer_id, manufacturer_name, tracking_mode, is_container,
         default_replacement_cost_cents, weight_grams, specs_json, ports_json, requirements_json, provides_json,
         provides_internally_json, notes, source_summary, status, created_at)
       VALUES
        ('mcp-cuj22-di', 'Radial J48 Active DI', 'J48', ?, NULL, 'Radial Engineering', 'serialized', 0,
         24900, 720, '{"schemaVersion":1,"phantomPower":true,"custom":{"pad":"-15 dB","groundLift":"Yes"}}',
         '{"schemaVersion":1,"items":[{"id":"p-in","label":"Instrument In","direction":"in","connector":"ts-6.35-f","signals":["audio-analog-inst"],"count":1},{"id":"p-out","label":"Balanced Out","direction":"out","connector":"xlr-3m","signals":["audio-analog-mic-line"],"count":1}]}',
         '{"schemaVersion":1,"items":[{"kind":"xlr-cable","quantity":1}]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
         '48V phantom-powered active direct box with merge & high-pass filter.', 'Sweetwater invoice #SW-500', 'pending', ?),
        ('mcp-cuj22-cable', 'Mogami Gold Stage 50 ft', 'GOLD-STAGE-50', ?, NULL, 'Mogami', 'bulk', 0,
         11900, 840, '{"schemaVersion":1,"interconnect":{"signalTypes":["audio-analog-mic-line"],"lengthFt":50,"lengthM":null,"coiled":false,"endA":{"form":"flying","connectors":[{"connectorType":"xlr-3f","count":1}]},"endB":{"form":"flying","connectors":[{"connectorType":"xlr-3m","count":1}]}},"custom":{}}',
         '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
         'Quad balanced mic cable with Neutrik gold XLR ends.', 'Sweetwater invoice #SW-502', 'pending', ?),
        ('mcp-cuj22-dup', 'Shure SM-58 Vocal Mic', 'SM58-LC', ?, NULL, 'Shure', 'serialized', 0,
         9900, 298, '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}',
         '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
         '', 'Sweetwater invoice #SW-501', 'pending', ?)`,
      micCat22.id,
      cNow,
      cableCat22.id,
      cNow,
      micCat22.id,
      cNow,
    );
    db.run(
      `INSERT INTO unit_creation_proposals
        (id, model_id, model_creation_proposal_id, quantity, name, status, home_location_id,
         spec_overrides_json, purchase_date, purchase_cost_cents, supplier_name, order_number,
         warranty_months, notes, source_summary, proposal_status, created_unit_ids_json, created_at)
       VALUES
        ('ucp-cuj22-di', NULL, 'mcp-cuj22-di', 2, 'J48 DI', 'available', ?,
         '{"schemaVersion":1,"custom":{}}', '2026-01-10', 0, 'Sweetwater', 'SW-500',
         36, '', 'Sweetwater invoice #SW-500', 'pending', '[]', ?),
        ('ucp-cuj22-dup', NULL, 'mcp-cuj22-dup', 1, 'SM58 Spare', 'available', ?,
         '{"schemaVersion":1,"custom":{}}', '2026-01-11', 9900, 'Sweetwater', 'SW-501',
         24, '', 'Sweetwater invoice #SW-501', 'pending', '[]', ?)`,
      mainLoc22.id,
      cNow,
      mainLoc22.id,
      cNow,
    );
    db.run(
      `INSERT INTO bulk_stock_proposals
        (id, model_id, model_creation_proposal_id, mode, quantity, location_id, notes, source_summary, status, created_at)
       VALUES
        ('bsp-cuj22-1', 'mod-cuj21-bulk', NULL, 'add', 10, ?, 'Restock order', 'B&H invoice #BH-99', 'pending', ?)`,
      mainLoc22.id,
      cNow,
    );

    await page.goto(`${baseUrl}/enrichment`);
    await page.getByRole('tab', { name: /New Creations \(/ }).click();
    await expect(page.getByText('Radial J48 Active DI').first()).toBeVisible();
    await expect(page.getByText('XLR 3-pin Female ── 50 ft ── XLR 3-pin Male')).toBeVisible();
    await expect(page.getByText('Possible existing catalog match')).toBeVisible();
    await snapFull('cuj22-creation-proposals');

    // Retarget duplicate SM-58 proposal onto existing SM58 model
    if (sm58Row) {
      await page
        .getByRole('button', { name: /Use Existing Model/ })
        .first()
        .click();
      await expect(page.getByText('Possible existing catalog match')).toHaveCount(0);
    }

    // Approve Radial J48 Active DI + its 2 linked units in one click
    await page.getByRole('button', { name: /Approve Model \+ 2 units/ }).click();
    await expect(
      page.locator('sm-enrichment-creations').getByText('Radial J48 Active DI'),
    ).toHaveCount(0);
    const createdDiUnits = db.get<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM asset_units u JOIN item_models m ON m.id = u.model_id WHERE m.name = 'Radial J48 Active DI' AND u.purchase_cost_cents = 0`,
    )?.cnt;
    expect(createdDiUnits).toBe(2);
  }

  // --- CUJ-23: Wireless Families Taxonomy & Cross-Family RF Role Grouping ---
  await page.goto(`${baseUrl}/taxonomy?tab=wireless_families`);
  await expect(page.getByRole('heading', { name: 'Taxonomy & Directory' })).toBeVisible();
  await expect(page.getByText('Sennheiser EW-DX', { exact: true }).first()).toBeVisible();
  await snapFull('cuj23-taxonomy-wireless');

  const rfCat23 = db.get<{ id: string }>(
    "SELECT id FROM categories WHERE spec_schema_key = 'wireless' LIMIT 1",
  );
  if (rfCat23) {
    const rNow = new Date().toISOString();
    db.run(
      `INSERT OR IGNORE INTO item_models
        (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, is_public,
         default_replacement_cost_cents, weight_grams, image_attachment_id, wss_builtin_speaker_id,
         specs_json, ports_json, requirements_json, provides_json, provides_internally_json,
         enrichment_status, archived_at, notes, created_at, updated_at)
       VALUES
        ('mod-cuj23-ewdx', 'ew-dx-sk-q16', 'Sennheiser EW-DX SK (Q1-6)', 'EW-DX SK', NULL, ?, 'serialized', 0, 0,
         59900, 145, NULL, NULL,
         '{"schemaVersion":1,"systemFamily":"Sennheiser EW-DX","wirelessType":"mic-tx","band":"Q1-6","rfMinMhz":470,"rfMaxMhz":526,"custom":{}}',
         '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}',
         '{"schemaVersion":1,"items":[]}', 'verified', NULL, '', ?, ?)`,
      rfCat23.id,
      rNow,
      rNow,
    );
    db.run(
      `INSERT OR IGNORE INTO asset_units
        (id, model_id, asset_tag, name, serial, status, spec_overrides_json, notes, created_at, updated_at)
       VALUES
        ('u-cuj23-ewdx-1', 'mod-cuj23-ewdx', 'RF-TX1', 'EW-DX Bodypack 1', 'EWDX-101', 'available', '{"schemaVersion":1,"custom":{}}', '', ?, ?)`,
      rNow,
      rNow,
    );

    await page.goto(`${baseUrl}/rf`);
    await expect(
      page.getByText('Sennheiser EW-D / Sennheiser EW-DX', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Mic Receivers', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Mic Transmitters', { exact: true }).first()).toBeVisible();
    await snapFull('cuj23-rf-combined-roles');
  }
}
