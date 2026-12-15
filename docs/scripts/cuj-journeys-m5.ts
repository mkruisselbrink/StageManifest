// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & Retina screenshot steps for Milestone 5 CUJs:
 * - CUJ-15: User-Editable Stand & Mount Types (`/taxonomy` -> Patch List -> Stage Plot auto-elevation)
 */

import { expect } from '@playwright/test';
import type { CujRunnerContext } from './cuj-journeys-inventory.js';

/** Runs Milestone 5 Critical User Journeys (currently CUJ-15). */
export async function runMilestone5Journeys(ctx: CujRunnerContext): Promise<void> {
  const { page, baseUrl, snapFull } = ctx;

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
}
