// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Two-origin live integration E2E test:
 * - Origin A: real WebStagePlot Vite dev server (`http://127.0.0.1:<wspPort>/?embed=1`)
 * - Origin B: real StageManifest HTTP server (`http://127.0.0.1:<smPort>`) with `STAGEPLOT_APP_URL`
 * Exercises cross-origin `MessageChannel` handshake, `Event Gear` live placed/packed counters,
 * `StageManifest Model` combobox linking, `Save to StageManifest`, readiness panel reconciliation,
 * live `catalog-updated` push without reloading the iframe, Advancing Packet, and `/share/:token`.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type Locator } from '@playwright/test';
import {
  createAppServer,
  hashPassword,
  loadServerConfig,
  type AppServerHandle,
} from '@stagemanifest/server';

const DEFAULT_WEBSTAGEPLOT_DIR = path.resolve(import.meta.dirname, '../../../../WebStagePlot');

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close();
        reject(new Error('Failed to bind free port'));
        return;
      }
      const { port } = addr;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on('error', reject);
  });
}

async function waitForHttpReady(url: string, proc: ChildProcess, logs: string[]): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) {
      throw new Error(`WebStagePlot dev server exited early (${proc.exitCode}):\n${logs.join('')}`);
    }
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still booting.
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for WebStagePlot dev server at ${url}:\n${logs.join('')}`);
}

let appHandle: AppServerHandle | null = null;
let wspProc: ChildProcess | null = null;
let dataDir = '';
let baseUrl = '';
let wspUrl = '';
let wspOrigin = '';

function resolveConfiguredStagePlot():
  | { readonly mode: 'external'; readonly url: string; readonly origin: string }
  | { readonly mode: 'spawn'; readonly dir: string; readonly viteBin: string }
  | { readonly mode: 'skip' } {
  const envUrl = process.env.STAGEPLOT_APP_URL?.trim();
  if (envUrl) {
    const parsed = new URL(envUrl);
    return { mode: 'external', url: parsed.toString(), origin: parsed.origin };
  }
  const candidateDir = process.env.WEBSTAGEPLOT_DIR?.trim()
    ? path.resolve(process.env.WEBSTAGEPLOT_DIR.trim())
    : DEFAULT_WEBSTAGEPLOT_DIR;
  const pkgPath = path.join(candidateDir, 'package.json');
  const viteBin = path.join(candidateDir, 'node_modules/vite/bin/vite.js');
  if (fs.existsSync(pkgPath) && fs.existsSync(viteBin)) {
    return { mode: 'spawn', dir: candidateDir, viteBin };
  }
  return { mode: 'skip' };
}

test.beforeAll(async () => {
  const resolved = resolveConfiguredStagePlot();
  test.skip(
    resolved.mode === 'skip',
    'Requires STAGEPLOT_APP_URL or sibling ../WebStagePlot checkout',
  );
  if (resolved.mode === 'skip') return;

  if (resolved.mode === 'external') {
    wspUrl = resolved.url;
    wspOrigin = resolved.origin;
  } else {
    const wspPort = await getFreePort();
    wspUrl = `http://127.0.0.1:${wspPort}`;
    wspOrigin = wspUrl;
    const wspLogs: string[] = [];
    wspProc = spawn(
      process.execPath,
      [resolved.viteBin, '--host', '127.0.0.1', '--port', String(wspPort), '--strictPort'],
      { cwd: resolved.dir, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    wspProc.stdout?.on('data', (chunk) => wspLogs.push(String(chunk)));
    wspProc.stderr?.on('data', (chunk) => wspLogs.push(String(chunk)));
    await waitForHttpReady(wspUrl, wspProc, wspLogs);
  }

  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-two-origin-e2e-'));
  const staticDir = path.resolve(import.meta.dirname, '../../dist');
  const config = loadServerConfig({
    HOST: '127.0.0.1',
    PORT: '0',
    DATA_DIR: dataDir,
    STATIC_DIR: staticDir,
    PUBLIC_ORIGIN: 'http://127.0.0.1',
    STAGEPLOT_APP_URL: wspUrl,
    SCRYPT_COST_N: '16384',
  });
  appHandle = createAppServer(config, { quiet: true });
  const info = await appHandle.start();
  baseUrl = info.url;
  (appHandle.config as { publicOrigin: string }).publicOrigin = baseUrl;

  const now = new Date().toISOString();
  const adminHash = await hashPassword('admin-pass-123', 16384);
  appHandle.db.run(
    `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at)
     VALUES ('u-admin', 'admin@example.com', 'Stage Admin', ?, 'admin', ?, ?)`,
    adminHash,
    now,
    now,
  );
  appHandle.db.run(
    `INSERT INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, sort_order)
     VALUES
       ('cat-pa', 'pa-speakers', 'PA Speakers', 'speaker', 'serialized', 1),
       ('cat-mic', 'microphones', 'Microphones', 'microphone', 'serialized', 2)`,
  );
  appHandle.db.run(
    `INSERT INTO item_models (id, slug, name, category_id, tracking_mode, specs_json, ports_json, requirements_json, provides_json, created_at, updated_at)
     VALUES
       ('m-k12', 'qsc-k12-2', 'QSC K12.2', 'cat-pa', 'serialized', '{"schemaVersion":1,"wssBuiltinSpeakerId":"qsc-k12-2","powerDrawWatts":350,"custom":{}}', '{"schemaVersion":1,"items":[{"direction":"in","connector":"xlr-combo-f","signal":"audio-analog-mic-line","count":2,"label":"Ch A/B"}]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?),
       ('m-sm58', 'shure-sm58', 'Shure SM58', 'cat-mic', 'serialized', '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?)`,
    now,
    now,
    now,
    now,
  );
  for (let i = 1; i <= 4; i++) {
    appHandle.db.run(
      `INSERT INTO asset_units (id, model_id, asset_tag, status, created_at, updated_at)
       VALUES (?, 'm-k12', ?, 'available', ?, ?)`,
      `u-k12-${i}`,
      `SM-K12-${i}`,
      now,
      now,
    );
    appHandle.db.run(
      `INSERT INTO asset_units (id, model_id, asset_tag, status, created_at, updated_at)
       VALUES (?, 'm-sm58', ?, 'available', ?, ?)`,
      `u-sm58-${i}`,
      `SM-58-${i}`,
      now,
      now,
    );
  }
  appHandle.db.run(
    `INSERT INTO events (id, name, venue, start_at, end_at, status, created_at, updated_at)
     VALUES ('ev-two-origin', 'Cross-Origin Fest', 'Civic Auditorium', '2026-11-12T18:00:00.000Z', '2026-11-12T23:00:00.000Z', 'planned', ?, ?)`,
    now,
    now,
  );
  appHandle.db.run(
    `INSERT INTO event_items (id, event_id, model_id, quantity, source, created_at)
     VALUES ('ei-k12', 'ev-two-origin', 'm-k12', 2, 'manual', ?)`,
    now,
  );
});

test.afterAll(async () => {
  if (appHandle) await appHandle.close();
  if (wspProc && wspProc.exitCode === null) {
    wspProc.kill('SIGTERM');
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 2000);
      wspProc!.once('exit', () => {
        clearTimeout(t);
        resolve();
      });
    });
  }
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

test('two-origin live WebStagePlot integration, Event Gear placement, model linking, catalog-updated push, and share/packet export', async ({
  page,
  context,
}) => {
  // 1. Verify SPA CSP includes frame-src for configured WebStagePlot origin & sign in
  const rootResp = await page.goto(baseUrl);
  expect(rootResp?.headers()['content-security-policy']).toContain(`frame-src 'self' ${wspOrigin}`);

  await page.getByLabel('Email').fill('admin@example.com');
  await page.getByLabel('Password').fill('admin-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  await page.goto(`${baseUrl}/events/ev-two-origin?tab=stage-plot`);
  await expect(page.getByRole('button', { name: '+ Create Main Stage Plot' })).toBeVisible();
  await page.getByRole('button', { name: '+ Create Main Stage Plot' }).click();

  const iframeEl = page.locator('sm-embed-app-frame iframe');
  await expect(iframeEl).toBeVisible();
  await expect(iframeEl).toHaveAttribute(
    'src',
    new RegExp(`^${wspOrigin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`),
  );

  const frame = page.frameLocator('sm-embed-app-frame iframe');
  await expect(frame.locator('[data-testid="wsp-save-btn"]')).toContainText(
    'Save to StageManifest',
    { timeout: 15_000 },
  );
  await expect(frame.locator('wsp-start-picker')).toHaveCount(0);
  // Live capable guest hides outer fallback doc bar and renders in-embed switcher
  await expect(page.locator('.ed-doc-bar')).toHaveCount(0);
  await expect(frame.locator('[data-testid="wsp-embed-doc-switcher"]')).toContainText('Main Stage');

  // Programmatic layout & chrome budget assertions on desktop (1440x900 and 1280x800)
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(vp);
    await page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
    await expect
      .poll(async () => {
        const box = await iframeEl.boundingBox();
        return box ? { y: box.y, height: box.height } : null;
      })
      .toBeTruthy();
    const iframeBox = (await iframeEl.boundingBox())!;
    expect(iframeBox.y, `${vp.width}x${vp.height} top chrome <= 195px`).toBeLessThanOrEqual(195);
    if (vp.width === 1440) {
      await expect
        .poll(async () => (await iframeEl.boundingBox())?.height ?? 0)
        .toBeGreaterThan(680);
    }
    const scrollMetrics = await page.evaluate(() => {
      const app = document.querySelector('sm-app');
      const shell = app?.shadowRoot?.querySelector<HTMLElement>('.shell');
      const main = app?.shadowRoot?.querySelector<HTMLElement>('main');
      return {
        docScrollH: document.documentElement.scrollHeight,
        innerH: window.innerHeight,
        docOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        shellOverflowY: shell ? shell.scrollHeight - shell.clientHeight : 0,
        mainOverflowY: main ? main.scrollHeight - main.clientHeight : 0,
      };
    });
    expect(scrollMetrics.docScrollH).toBeLessThanOrEqual(scrollMetrics.innerH);
    expect(scrollMetrics.docOverflowX).toBeLessThanOrEqual(0);
    expect(scrollMetrics.shellOverflowY).toBeLessThanOrEqual(1);
    expect(scrollMetrics.mainOverflowY).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1280, height: 800 });

  // Track iframe navigations after initial load to prove catalog-updated does NOT reload the iframe
  let wspNavigationsAfterBoot = 0;
  page.on('framenavigated', (f) => {
    if (f !== page.mainFrame() && f.url().startsWith(wspOrigin)) {
      wspNavigationsAfterBoot += 1;
    }
  });

  // 2. Open Event Gear tab in real WebStagePlot, check 0 / 2 placed, place QSC K12.2 -> 1 / 2 placed
  const eventGearTab = frame.locator('[data-testid="wsp-lib-tab-event-gear"]');
  const ensureLibraryOpen = async () => {
    if (await eventGearTab.isVisible()) return;
    const backdrop = frame.locator('.wsp-tablet-backdrop');
    if (await backdrop.isVisible()) await backdrop.click();
    await frame.locator('[data-testid="wsp-toggle-library"]').click();
    await expect(eventGearTab).toBeVisible();
  };
  const ensureInspectorOpen = async (target: Locator) => {
    if (await target.isVisible()) return;
    const backdrop = frame.locator('.wsp-tablet-backdrop');
    if (await backdrop.isVisible()) await backdrop.click();
    await frame.locator('[data-testid="wsp-toggle-inspector"]').click();
    await expect(target).toBeVisible();
  };

  await ensureLibraryOpen();
  await eventGearTab.click();
  const k12Counter = frame.locator('[data-testid="packed-counter-m-k12"]');
  await expect(k12Counter).toContainText('0 / 2 placed');

  await frame.locator('[data-packed-model-id="m-k12"]').click();
  await expect(k12Counter).toContainText('1 / 2 placed');
  const modelLinkedBadge = frame.locator('[data-testid="wsp-model-linked-badge"]');
  await ensureInspectorOpen(modelLinkedBadge);

  // Place a generic Vocal Mic from All Gear and link it via the StageManifest Model combobox to Shure SM58
  await ensureLibraryOpen();
  await frame.locator('#wsp-lib-tab-library').click();
  await frame.locator('[data-library-id="gear-vox-mic"]').click();

  const modelLinkerInput = frame.locator('[data-testid="wsp-model-linker-input"]');
  await ensureInspectorOpen(modelLinkerInput);
  await modelLinkerInput.click();
  await frame.getByRole('option', { name: /Shure SM58/ }).click();
  await expect(modelLinkedBadge).toBeVisible();

  // Return to Event Gear tab before leaving so we can later assert live update without reloading
  await ensureLibraryOpen();
  await eventGearTab.click();
  await expect(k12Counter).toContainText('1 / 2 placed');

  // 3. Save to StageManifest -> verifies PUT /documents/:docId succeeds and readiness updates live
  const savePutPromise = page.waitForResponse(
    (res) =>
      res.url().includes('/api/events/ev-two-origin/documents/') &&
      res.request().method() === 'PUT',
  );
  await frame.locator('[data-testid="wsp-save-btn"]').click();
  const savePutRes = await savePutPromise;
  expect(savePutRes.status()).toBe(200);
  await expect(page.locator('[data-testid="embed-dirty-badge"]')).toHaveCount(0);

  // Switch to Plan tab -> check StageManifest Readiness shows Shure SM58 shortfall and reconcile
  await page.getByRole('tab', { name: 'Plan' }).click();
  const demandsBlock = page.locator('[data-testid="embedded-model-demands"]');
  await expect(demandsBlock).toContainText('Shure SM58');
  await expect(demandsBlock).toContainText('Short 1');

  // 4. Mutate packed quantity in Plan tab -> verify catalog-updated pushes live without reloading iframe
  await demandsBlock.getByRole('button', { name: '+ Add 1 to Event' }).click();
  await expect(demandsBlock).toContainText('OK');

  await page.getByRole('button', { name: 'Increase quantity of QSC K12.2' }).click();
  await expect(page.locator('sm-event-gear-list')).toContainText('3');

  // Switch back to Stage Plot tab: iframe did NOT reload and counters updated live!
  await page.getByRole('tab', { name: /Stage Plot/ }).click();
  expect(wspNavigationsAfterBoot).toBe(0);
  await ensureLibraryOpen();
  await eventGearTab.click();
  await expect(k12Counter).toContainText('1 / 3 placed');
  await expect(eventGearTab).toContainText('Event Gear (2)');
  await expect(frame.locator('[data-testid="packed-counter-m-sm58"]')).toContainText(
    '1 / 1 placed',
  );

  // 5. Verify Advancing Packet modal & Public Share View render real WebStagePlot plotSvgs
  await page.getByRole('button', { name: 'Advancing Packet' }).click();
  await expect(page.getByText('Stage Plot (vector SVG)')).toBeVisible();
  await expect(page.getByText('Signal Backbone Plot')).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: 'Share' }).click();
  await page.getByRole('button', { name: 'Create & Copy Link' }).click();
  const shareUrl = await page.locator('sm-share-link-modal input[readonly]').inputValue();
  expect(shareUrl).toContain('/share/sm_share_');

  const sharePage = await context.newPage();
  await sharePage.goto(shareUrl);
  const shareSvgImg = sharePage.locator('sm-share-view img.embedded-svg-img').first();
  await expect(shareSvgImg).toBeVisible();
  await expect(shareSvgImg).toHaveAttribute('src', /^blob:/);
  await expect(sharePage.getByRole('button', { name: 'Export SVG' })).toBeVisible();
  await sharePage.close();
  await page.locator('sm-share-link-modal').getByRole('button', { name: 'Done' }).click();

  // 6. In-embed document switcher: create, select, rename, Fullscreen + Escape modal guard, delete
  await frame.locator('[data-testid="wsp-embed-doc-add"]').click();
  await expect(page.getByRole('heading', { name: 'Add Stage Plot' })).toBeVisible();
  await page.locator('#ed-new-label').fill('B Stage Plot');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(frame.locator('[data-testid="wsp-embed-doc-switcher"]')).toContainText(
    'B Stage Plot',
    { timeout: 15_000 },
  );
  await expect(page.locator('.ed-doc-bar')).toHaveCount(0);

  await frame.locator('[data-testid="wsp-embed-doc-switcher"]').click();
  await expect(frame.locator('[data-testid^="wsp-embed-doc-option-"]')).toHaveCount(2);
  await frame.locator('[data-testid^="wsp-embed-doc-option-"]', { hasText: 'Main Stage' }).click();
  await expect(frame.locator('[data-testid="wsp-embed-doc-switcher"]')).toContainText(
    'Main Stage',
    {
      timeout: 15_000,
    },
  );

  await frame.locator('[data-testid="wsp-embed-doc-more"]').click();
  await frame.locator('[data-testid="wsp-embed-doc-rename"]').click();
  await expect(page.getByRole('heading', { name: 'Rename Stage Plot' })).toBeVisible();
  await page.locator('#ed-rename-label').fill('Main Stage Renamed');
  await page.getByRole('button', { name: 'Save Name' }).click();
  await expect(frame.locator('[data-testid="wsp-embed-doc-switcher"]')).toContainText(
    'Main Stage Renamed',
  );

  // Fullscreen overlay switching & Escape closes host modal without exiting Fullscreen
  await frame.locator('[data-testid="wsp-embed-fullscreen-btn"]').click();
  await expect(page.locator('sm-embed-app-frame .embed-shell.is-fullscreen')).toBeVisible();
  await frame.locator('[data-testid="wsp-embed-doc-add"]').click();
  await expect(page.getByRole('heading', { name: 'Add Stage Plot' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Add Stage Plot' })).toBeHidden();
  await expect(page.locator('sm-embed-app-frame .embed-shell.is-fullscreen')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('sm-embed-app-frame .embed-shell.is-fullscreen')).toBeHidden();

  // Delete B Stage Plot
  await frame.locator('[data-testid="wsp-embed-doc-switcher"]').click();
  await frame
    .locator('[data-testid^="wsp-embed-doc-option-"]', { hasText: 'B Stage Plot' })
    .click();
  await expect(frame.locator('[data-testid="wsp-embed-doc-switcher"]')).toContainText(
    'B Stage Plot',
    { timeout: 15_000 },
  );
  await frame.locator('[data-testid="wsp-embed-doc-more"]').click();
  await frame.locator('[data-testid="wsp-embed-doc-delete"]').click();
  await expect(page.getByRole('heading', { name: 'Delete Stage Plot?' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(frame.locator('[data-testid="wsp-embed-doc-switcher"]')).toContainText(
    'Main Stage Renamed',
    { timeout: 15_000 },
  );

  // 7. Verify Plan & Readiness + Pack & Return remain normal scrollable views (no data-embedded-fill)
  await page.getByRole('tab', { name: 'Plan & Readiness' }).click();
  await expect(page.locator('sm-event-overview-card')).toBeVisible();
  await expect(page.locator('sm-event-detail-view[data-embedded-fill]')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Pack & Return' }).click();
  await expect(page.locator('sm-event-detail-view[data-embedded-fill]')).toHaveCount(0);

  // 8. Responsive & Light/Dark verification across desktop, narrow desktop, and mobile
  await page.getByRole('tab', { name: 'Stage Plot & Patch' }).click();
  const responsiveCases = [
    { width: 1440, height: 900, theme: 'light' as const },
    { width: 1280, height: 800, theme: 'dark' as const },
    { width: 1024, height: 768, theme: 'light' as const },
    { width: 390, height: 844, theme: 'dark' as const },
  ];
  for (const rc of responsiveCases) {
    await page.setViewportSize({ width: rc.width, height: rc.height });
    await page.evaluate((theme) => {
      localStorage.setItem('sm-theme', JSON.stringify(theme));
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
    }, rc.theme);
    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflowX, `${rc.width}x${rc.height} (${rc.theme}) overflowX`).toBeLessThanOrEqual(0);
    const box = await iframeEl.boundingBox();
    expect(box).not.toBeNull();
    if (rc.width <= 640) {
      expect(box!.height).toBeLessThanOrEqual(680);
      await expect(page.locator('sm-event-detail-header .header-share-btn')).toBeHidden();
      await page.getByRole('button', { name: 'More event actions' }).click();
      await expect(page.locator('#ev-more-popover')).toContainText('Share Link');
      await page.keyboard.press('Escape');
    } else {
      await expect(page.locator('sm-event-detail-header .header-share-btn')).toBeVisible();
    }
  }
});
