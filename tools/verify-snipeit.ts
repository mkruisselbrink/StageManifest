// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CLI verification tool asserting lossless Snipe-IT backup import, per-table row
 * accounting (`imported + softDeleted + intentionallySkipped === totalRows`),
 * zero parent-child cycles, and exact purchase-cost totals.
 *
 * Usage:
 *   npm run verify:snipeit -- <path-to-backup.zip>
 *   npm run verify:snipeit -- --synthetic
 */

import fs from 'node:fs';
import { formatCents, sumCents, validateParentAssignment } from '@stagemanifest/core';
import { parseSnipeItBackupZip } from '@stagemanifest/snipeit-import';
import { buildSyntheticSnipeItZip } from '../packages/snipeit-import/src/fixtures/synthetic-snipeit.js';

async function main(): Promise<void> {
  const arg = process.argv[2];
  if (!arg) {
    console.error('Usage: npm run verify:snipeit -- <path-to-backup.zip | --synthetic>');
    process.exit(1);
  }

  const zipBytes =
    arg === '--synthetic' ? buildSyntheticSnipeItZip() : new Uint8Array(fs.readFileSync(arg));
  const plan = await parseSnipeItBackupZip(zipBytes);

  // 1. Assert strict per-table row accounting
  for (const row of plan.tableAccounting) {
    const accounted = row.imported + row.softDeleted + row.intentionallySkipped;
    if (accounted !== row.totalRows) {
      throw new Error(
        `Row accounting mismatch on "${row.table}": ${accounted} !== ${row.totalRows}`,
      );
    }
  }

  // 2. Assert zero parent-child cycles across all imported serialized units
  const unitsById = new Map(plan.units.map((u) => [u.id, u]));
  for (const unit of plan.units) {
    const check = validateParentAssignment(unit.id, unit.parentUnitId, unitsById);
    if (!check.ok) {
      throw new Error(`Invalid parent link on unit ${unit.assetTag}: ${check.message}`);
    }
  }

  // 3. Summarize totals
  const totalPurchaseCents = sumCents(plan.units.map((u) => u.purchaseCostCents));
  const containmentCount = plan.units.filter((u) => u.parentUnitId !== null).length;

  console.log(`Verified Snipe-IT backup (${plan.sqlDumpFilename}):`);
  console.log(`  Manufacturers: ${plan.manufacturers.length}`);
  console.log(`  Suppliers:     ${plan.suppliers.length}`);
  console.log(`  Locations:     ${plan.locations.length}`);
  console.log(`  Categories:    ${plan.categories.length}`);
  console.log(`  Models:        ${plan.models.length}`);
  console.log(`  Units:         ${plan.units.length} (${containmentCount} nested/attached)`);
  console.log(`  Bulk pools:    ${plan.bulkStock.length}`);
  console.log(`  Kits:          ${plan.kits.length} (${plan.kitItems.length} items)`);
  console.log(`  Issues:        ${plan.issues.length}`);
  console.log(`  Activity logs: ${plan.activityLogs.length}`);
  console.log(`  Attachments:   ${plan.attachments.length}`);
  console.log(`  Total cost:    ${formatCents(totalPurchaseCents)}`);

  if (plan.warnings.length > 0) {
    console.log(`  Warnings (${plan.warnings.length}):`);
    for (const w of plan.warnings.slice(0, 15)) {
      console.log(`    - ${w}`);
    }
  }
}

await main();
