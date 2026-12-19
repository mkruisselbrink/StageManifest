// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Production-build Playwright E2E tests served via `vite preview` (`startVitePreviewServer`)
 * verifying Vite `__vitePreload` + `vite:preloadError` handling, `main.ts` once-reload loop
 * guard, route lazy-load fallback + Retry recovery, and Help modal update fallback + Reload.
 */

import net from 'node:net';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { startVitePreviewServer, type VitePreviewServer } from 'stagebus/doc-tools';

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function mockAuthenticatedApi(page: Page): Promise<void> {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });

    if (p === '/api/auth/me') {
      return json({
        authenticated: true,
        hasUsers: true,
        user: { id: 'u-admin', email: 'admin@example.com', name: 'Stage Admin', role: 'admin' },
        instanceCurrency: 'USD',
        instanceTimezone: 'UTC',
        companyName: 'StageCo',
      });
    }
    if (p === '/api/enrichment/pending-count') return json({ count: 0 });
    if (p === '/api/categories') return json({ categories: [] });
    if (p === '/api/manufacturers') return json({ manufacturers: [] });
    if (p === '/api/suppliers') return json({ suppliers: [] });
    if (p === '/api/locations') return json({ locations: [] });
    if (p === '/api/signal-types') return json({ signalTypes: [] });
    if (p === '/api/connector-types') return json({ connectorTypes: [] });
    if (p === '/api/stand-types') return json({ standTypes: [] });
    if (p === '/api/wireless-families') return json({ wirelessFamilies: [] });
    if (p === '/api/models') return json({ models: [] });
    if (p === '/api/units') return json({ units: [] });
    if (p === '/api/bulk-stock') return json({ bulkStock: [] });
    if (p === '/api/kits') return json({ kits: [], kitItems: [] });
    if (p === '/api/issues') return json({ issues: [] });
    if (p === '/api/events') return json({ events: [] });
    if (p === '/api/activity') return json({ activity: [] });
    if (p === '/api/valuation') {
      return json({
        currency: 'USD',
        valuation: {
          totalPurchaseCostCents: 0,
          totalReplacementValueCents: 0,
          byCategory: [],
          missingCostItems: [],
        },
        eventValuation: null,
      });
    }
    return json({});
  });
}

let preview: VitePreviewServer | null = null;

test.use({ serviceWorkers: 'block' });

test.beforeAll(async () => {
  const port = await getFreePort();
  preview = await startVitePreviewServer({
    cwd: path.resolve(import.meta.dirname, '../..'),
    viteBin: path.resolve(import.meta.dirname, '../../../node_modules/.bin/vite'),
    port,
    host: '127.0.0.1',
    label: 'StageManifest',
  });
});

test.afterAll(() => {
  preview?.stop();
  preview = null;
});

test('shows route fallback on aborted lazy route chunk in vite preview and recovers on Retry', async ({
  page,
}) => {
  await mockAuthenticatedApi(page);

  let abortValuation = true;
  await page.route('**/assets/sm-valuation-view-*.js', (route) => {
    if (abortValuation) return route.abort();
    return route.continue();
  });

  await page.goto(preview!.url);
  await expect(page.getByRole('heading', { name: 'Inventory Dashboard' })).toBeVisible();

  await page.getByRole('button', { name: 'Valuation' }).click();

  const fallback = page.getByTestId('route-load-fallback');
  await expect(fallback).toBeVisible();
  await expect(fallback).toContainText("Couldn't load. Reload to update");
  await expect(page.getByTestId('btn-sw-reload')).toBeVisible();

  abortValuation = false;
  await page.getByTestId('lazy-retry-btn').click();

  await expect(page.getByRole('heading', { name: 'Insurance & Valuation' })).toBeVisible();
  await expect(fallback).toBeHidden();
});

test('shows help-modal-fallback with Apply update & reload when swUpdateReady and help chunk aborts', async ({
  page,
}) => {
  await mockAuthenticatedApi(page);

  let abortTaxonomy = true;
  let abortHelp = true;
  await page.route('**/assets/sm-taxonomy-view-*.js', (route) => {
    if (abortTaxonomy) return route.abort();
    return route.continue();
  });
  await page.route('**/assets/sbus-help-modal-*.js', (route) => {
    if (abortHelp) return route.abort();
    return route.continue();
  });

  await page.goto(preview!.url);
  await expect(page.getByRole('heading', { name: 'Inventory Dashboard' })).toBeVisible();

  // Trigger a chunk preload failure so swUpdateReady becomes true
  await page.getByRole('button', { name: 'Taxonomy' }).click();
  await expect(page.getByTestId('btn-sw-reload')).toBeVisible();

  // Open Help while help chunk is also unavailable
  await page.getByTestId('btn-help').click();
  const helpFallback = page.getByTestId('help-modal-fallback');
  await expect(helpFallback).toBeVisible();
  await expect(helpFallback).toContainText('New version available');

  const applyBtn = page.getByTestId('btn-help-apply-update');
  await expect(applyBtn).toBeVisible();

  // Clicking Apply update & reload reloads the current /taxonomy page cleanly once chunks are reachable
  abortTaxonomy = false;
  abortHelp = false;
  await Promise.all([page.waitForNavigation(), applyBtn.click()]);
  await expect(page.getByRole('heading', { name: 'Taxonomy & Directory' })).toBeVisible();
});

test('guards main.ts boot chunk reload with sessionStorage sm:preload-reloaded and renders root fallback', async ({
  page,
}) => {
  await mockAuthenticatedApi(page);

  let abortBoot = true;
  await page.route('**/assets/boot-app-*.js', (route) => {
    if (abortBoot) return route.abort();
    return route.continue();
  });

  await page.goto(preview!.url);

  // First failure triggers one automatic reload (setting sm:preload-reloaded), second renders root fallback
  const alert = page.locator('[role="alert"]');
  await expect(alert).toBeVisible({ timeout: 10_000 });
  await expect(alert).toContainText("Couldn't load. Reload to update");

  const flag = await page.evaluate(() => sessionStorage.getItem('sm:preload-reloaded'));
  expect(flag).toBe('1');

  // Clicking Reload clears the broken state once chunk is reachable and clears sm:preload-reloaded
  abortBoot = false;
  await Promise.all([
    page.waitForNavigation(),
    alert.getByRole('button', { name: 'Reload' }).click(),
  ]);
  await expect(page.getByRole('heading', { name: 'Inventory Dashboard' })).toBeVisible();
  const clearedFlag = await page.evaluate(() => sessionStorage.getItem('sm:preload-reloaded'));
  expect(clearedFlag).toBeNull();
});
