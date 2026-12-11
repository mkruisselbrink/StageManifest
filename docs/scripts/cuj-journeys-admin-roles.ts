// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & screenshot steps for CUJ-10 through CUJ-12
 * (RF Overview, Maintenance Issues + Resolve loop, Taxonomy Categories /
 * Hierarchical Locations Merge / Connectors Edit, Valuation, Enrichment partial
 * Approve Selected, Settings scoped API tokens + Full Admin caution, Real Sign
 * Out -> Crew RBAC, Crew Report Issue, Crew Pack N2 Blocking Issue Override
 * modal, Mobile 390x844 Pack + Native Nav Drawer + Unit Detail, Dark Mode).
 */

import { expect } from '@playwright/test';
import type { CujRunnerContext } from './cuj-journeys-inventory.js';

/** Executes CUJ-10 through CUJ-12 with real mutating UI interactions. */
export async function runAdminAndRoleJourneys(c: CujRunnerContext): Promise<void> {
  const { page, baseUrl, snap } = c;
  const nav = () => page.getByLabel('Primary navigation');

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

  await page.getByRole('button', { name: 'Resolve', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Resolved (1)' })).toBeVisible();
  await page.getByRole('button', { name: 'Resolved (1)' }).click();
  await snap('cuj10-issues-resolved');

  // CUJ-11: Taxonomy (Categories, Hierarchical Locations Merge, Connectors + Edit), Valuation, Enrichment
  await nav()
    .getByRole('button', { name: /Taxonomy/ })
    .click();
  await page.getByRole('heading', { name: /Taxonomy/ }).waitFor();
  await expect(page.getByLabel('New category name')).toBeVisible();
  await snap('cuj11-taxonomy-categories');

  await page.getByRole('button', { name: /Locations/ }).click();
  await expect(page.getByText(/↳/)).toBeVisible();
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
  // Uncheck one proposed field to verify partial Approve Selected (1 of 2) & humanized values
  await page.getByRole('checkbox').first().uncheck();
  await expect(page.getByRole('button', { name: /Approve Selected \(1 of 2\)/ })).toBeVisible();
  await expect(page.getByText('XLR 3-pin Male (xlr-3m)')).toBeVisible();
  await snap('cuj11-enrichment');

  // CUJ-12a: Settings (Change Password + Live Scoped API Token Mint + Full Admin caution)
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByRole('heading', { name: /Settings/ }).waitFor();
  await page.getByLabel('Token Name').fill('Claude MCP');
  await page.getByRole('button', { name: 'Mint Token' }).click();
  await page.getByText('Copy now (shown once):').waitFor();
  await expect(page.getByText('Enrichment Propose').first()).toBeVisible();
  await page.getByLabel('Full Admin').check();
  await expect(page.getByText(/unrestricted access/i)).toBeVisible();
  await snap('cuj12-settings');
  await page.getByLabel('Full Admin').uncheck();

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

  await page.goto(`${baseUrl}/valuation`);
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
  expect(new URL(page.url()).pathname).toBe('/');

  // CUJ-12c: Crew Unit Detail (Report Issue live as crew; Edit/Delete/Costs hidden)
  await page.goto(`${baseUrl}/u/00001`);
  await page.getByRole('heading', { name: '00001' }).waitFor();
  await expect(page.getByRole('button', { name: '+ Report Issue' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit Unit' })).toHaveCount(0);
  await expect(page.getByText('Purchase Cost')).toHaveCount(0);
  await page.getByRole('button', { name: '+ Report Issue' }).click();
  await page.getByLabel('Issue Title').fill('Minor scuff on grill corner');
  await page.getByLabel('Severity').selectOption('info');
  await page.getByRole('button', { name: 'Submit Issue' }).click();
  await expect(page.getByText('Minor scuff on grill corner', { exact: true })).toBeVisible();
  await snap('cuj12-crew-unit-detail');

  // CUJ-12d: Crew Settings
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByRole('heading', { name: 'Change Password' }).waitFor();
  await expect(page.getByRole('heading', { name: /API Tokens/ })).toHaveCount(0);
  await snap('cuj12-crew-settings');

  // CUJ-12e: Crew Event Pack Mode (admin controls hidden + N2 Blocking Issue Override modal)
  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Courtyard Jazz Quartet', { exact: true }).click();
  await page.getByRole('button', { name: 'Pack & Return' }).click();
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

  // CUJ-12f: Mobile Viewport (390x844) Pack Mode, Native Nav Drawer & Mobile Unit Detail
  await page.setViewportSize({ width: 390, height: 844 });
  await snap('cuj12-mobile-pack');

  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.locator('dialog#mobile-nav-drawer[open]').waitFor();
  await snap('cuj12-mobile-drawer');
  await page.getByRole('button', { name: 'Close navigation menu' }).click();

  await page.goto(`${baseUrl}/u/00001`);
  await page.getByRole('heading', { name: '00001' }).waitFor();
  await snap('cuj12-mobile-unit');

  // CUJ-12g: Dark Mode Dashboard & Dark Mode Pack Mode (desktop)
  await page.setViewportSize({ width: 1440, height: 900 });
  await nav()
    .getByRole('button', { name: /Settings/ })
    .click();
  await page.getByLabel('Theme').selectOption('dark');
  await nav().getByRole('button', { name: 'Dashboard' }).click();
  await page.getByRole('heading', { name: 'Inventory Dashboard' }).waitFor();
  await snap('cuj12-dark-mode');

  await nav()
    .getByRole('button', { name: /^Events/ })
    .click();
  await page.getByText('Courtyard Jazz Quartet', { exact: true }).click();
  await page.getByRole('button', { name: 'Pack & Return' }).click();
  await page.getByRole('button', { name: 'Mark Packed' }).waitFor();
  await snap('cuj12-dark-pack');
}
