// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Playwright E2E test for Slice 5 embedded stage plot hosting, `MessageChannel`
 * handshake, live readiness shortfall reconciliation, advancing packet modal,
 * and public `/share/:token` rendering from `derivedExports`.
 */

import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  createAppServer,
  hashPassword,
  loadServerConfig,
  type AppServerHandle,
} from '@stagemanifest/server';

const MOCK_GUEST_HTML = `<!doctype html>
<html>
  <head><meta charset="utf-8"><title>Mock WebStagePlot Guest</title></head>
  <body>
    <main>
      <h1 id="guest-title">Mock WebStagePlot</h1>
      <div id="guest-meta">Waiting for init...</div>
      <button id="btn-dirty" type="button">Mark Dirty</button>
      <button id="btn-save" type="button">Save Plot</button>
      <div id="save-status"></div>
    </main>
    <script>
      let port = null;
      let initPayload = null;

      window.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'init' && event.ports && event.ports[0]) {
          port = event.ports[0];
          initPayload = event.data;
          document.getElementById('guest-meta').textContent =
            initPayload.eventContext.name + ' | ' + initPayload.eventContext.documentLabel + ' | mode=' + initPayload.mode;
          port.onmessage = (portEvent) => {
            const msg = portEvent.data;
            if (msg && msg.type === 'rpc-response' && msg.requestId === 'save-1') {
              document.getElementById('save-status').textContent =
                msg.ok ? 'Saved rev ' + msg.result.revision : 'Save error: ' + msg.error.message;
            }
          };
          port.start();
        }
      });

      document.getElementById('btn-dirty').addEventListener('click', () => {
        if (port) port.postMessage({ type: 'dirty-changed', dirty: true });
      });

      document.getElementById('btn-save').addEventListener('click', () => {
        if (!port || !initPayload) return;
        port.postMessage({
          type: 'rpc-request',
          requestId: 'save-1',
          method: 'save',
          payload: {
            baseRevision: initPayload.revision,
            documentJson: JSON.stringify({ version: 1, savedByMock: true }),
            summary: {
              schemaVersion: 1,
              appKind: 'stageplot',
              generatorVersion: 1,
              title: initPayload.eventContext.documentLabel || 'Main Stage',
              linkedModelDemands: [
                { modelId: 'm-sm58', modelName: 'Shure SM58', quantity: 3 }
              ],
              cableRunDemands: [],
              capabilityDemands: [],
              preflight: {
                errorCount: 0,
                warningCount: 1,
                highlights: [
                  { severity: 'warning', code: 'CHECK_POWER', title: 'Verify stage drop voltage', actName: 'Headliner' }
                ]
              },
              unlinkedAdvisories: []
            },
            derivedExports: {
              schemaVersion: 1,
              patchSheet: {
                acts: [
                  {
                    actId: 'emb-act-1',
                    actName: 'Headliner',
                    actKind: 'act',
                    inputs: [
                      { ch: 1, source: 'Lead Vox', micType: 'SM58', stand: 'Tall Boom', phantom48v: false, nodeHop: 'SB1-1', owner: 'ours' }
                    ],
                    outputs: [],
                    nodes: [],
                    powerCircuits: [
                      { label: 'Stage Left 20A', role: 'audio_iso', voltage: 120, breakerAmps: 20, totalWatts: 480, totalAmps: 4.0, loadPercent: 20, dropCount: 1, downstreamLabels: ['FOH Rack'] }
                    ]
                  }
                ]
              },
              plotSvgs: [
                {
                  actId: 'emb-act-1',
                  actName: 'Headliner',
                  colorMode: 'print_bw',
                  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect x="10" y="10" width="180" height="80" fill="#ffffff" stroke="#000000"/><text x="20" y="55" font-size="14" fill="#000000">Main Stage Plot</text></svg>'
                }
              ]
            }
          }
        });
      });

      window.parent.postMessage({
        type: 'ready',
        protocolVersion: 1,
        supportedProtocolVersions: [1],
        appKind: 'stageplot'
      }, '*');
    </script>
  </body>
</html>`;

let guestMode: 'legacy' | 'switching' = 'legacy';

const MOCK_SWITCHING_GUEST_HTML = `<!doctype html>
<html>
  <head><meta charset="utf-8"><title>Mock Switching Guest</title></head>
  <body>
    <main>
      <div id="guest-doc-info">Waiting...</div>
      <div id="guest-siblings"></div>
      <button id="btn-doc-dirty" type="button">Dirty</button>
      <button id="btn-doc-create" type="button">+ Create</button>
      <button id="btn-doc-select-2" type="button">Select 2nd</button>
      <button id="btn-doc-rename" type="button">Rename Active</button>
      <button id="btn-doc-delete-2" type="button">Delete 2nd</button>
      <button id="btn-doc-fullscreen" type="button">Fullscreen</button>
    </main>
    <script>
      let port = null;
      let initPayload = null;
      let docs = [];
      let activeId = '';

      function renderDocs(nextActiveId) {
        activeId = nextActiveId;
        document.getElementById('guest-siblings').textContent =
          docs.map((d) => (d.id === activeId ? '*' : '') + d.label + '@r' + d.revision).join(' | ');
      }

      window.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'init' && event.ports && event.ports[0]) {
          port = event.ports[0];
          initPayload = event.data;
          docs = initPayload.siblingDocuments || [];
          document.getElementById('guest-doc-info').textContent =
            initPayload.documentId + '|canManage=' + String(Boolean(initPayload.canManageDocuments));
          renderDocs(initPayload.documentId);
          port.onmessage = (portEvent) => {
            const msg = portEvent.data;
            if (!msg || typeof msg.type !== 'string') return;
            if (msg.type === 'documents-updated') {
              docs = msg.documents || [];
              document.getElementById('guest-doc-info').textContent =
                msg.activeDocumentId + '|canManage=' + String(Boolean(msg.canManageDocuments));
              renderDocs(msg.activeDocumentId);
            }
          };
          port.start();
        }
      });

      document.getElementById('btn-doc-dirty').addEventListener('click', () => {
        if (port) port.postMessage({ type: 'dirty-changed', dirty: true });
      });
      document.getElementById('btn-doc-create').addEventListener('click', () => {
        if (port) port.postMessage({ type: 'document-action', action: 'create' });
      });
      document.getElementById('btn-doc-select-2').addEventListener('click', () => {
        const other = docs.find((d) => d.id !== activeId);
        if (port && other) port.postMessage({ type: 'document-action', action: 'select', documentId: other.id });
      });
      document.getElementById('btn-doc-rename').addEventListener('click', () => {
        if (port && activeId) port.postMessage({ type: 'document-action', action: 'rename', documentId: activeId });
      });
      document.getElementById('btn-doc-delete-2').addEventListener('click', () => {
        const target = docs.find((d) => d.label === 'Acoustic B Live') || docs.find((d) => d.id !== activeId);
        if (port && target) port.postMessage({ type: 'document-action', action: 'delete', documentId: target.id });
      });
      document.getElementById('btn-doc-fullscreen').addEventListener('click', () => {
        if (port) port.postMessage({ type: 'toggle-fullscreen' });
      });

      window.parent.postMessage({
        type: 'ready',
        protocolVersion: 1,
        supportedProtocolVersions: [1],
        appKind: 'stageplot',
        supportsDocumentSwitching: true
      }, '*');
    </script>
  </body>
</html>`;

let appHandle: AppServerHandle | null = null;
let guestServer: http.Server | null = null;
let dataDir = '';
let baseUrl = '';
let guestUrl = '';

test.beforeAll(async () => {
  guestServer = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(guestMode === 'switching' ? MOCK_SWITCHING_GUEST_HTML : MOCK_GUEST_HTML);
  });
  await new Promise<void>((resolve) => {
    guestServer!.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = guestServer.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind guest server');
  guestUrl = `http://127.0.0.1:${addr.port}`;

  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-emb-e2e-'));
  const staticDir = path.resolve(import.meta.dirname, '../../dist');
  const config = loadServerConfig({
    HOST: '127.0.0.1',
    PORT: '0',
    DATA_DIR: dataDir,
    STATIC_DIR: staticDir,
    PUBLIC_ORIGIN: 'http://127.0.0.1',
    STAGEPLOT_APP_URL: guestUrl,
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
     VALUES ('cat-mic', 'microphones', 'Microphones', 'microphone', 'serialized', 1)`,
  );
  appHandle.db.run(
    `INSERT INTO item_models (id, slug, name, category_id, tracking_mode, specs_json, ports_json, requirements_json, provides_json, created_at, updated_at)
     VALUES ('m-sm58', 'shure-sm58', 'Shure SM58', 'cat-mic', 'serialized', '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?)`,
    now,
    now,
  );
  appHandle.db.run(
    `INSERT INTO events (id, name, venue, start_at, end_at, status, created_at, updated_at)
     VALUES ('ev-emb-1', 'Autumn Showcase', 'Town Hall', '2026-10-10T18:00:00.000Z', '2026-10-10T23:00:00.000Z', 'planned', ?, ?)`,
    now,
    now,
  );
  appHandle.db.run(
    `INSERT INTO event_items (id, event_id, model_id, quantity, source, created_at)
     VALUES ('ei-1', 'ev-emb-1', 'm-sm58', 1, 'manual', ?)`,
    now,
  );
});

test.afterAll(async () => {
  if (appHandle) await appHandle.close();
  if (guestServer) {
    await new Promise<void>((resolve) => guestServer!.close(() => resolve()));
  }
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

test('embeds guest stageplot iframe, reconciles readiness shortfalls, configures advancing packet, and renders share view', async ({
  page,
  context,
}) => {
  await page.goto(baseUrl);
  await page.getByLabel('Email').fill('admin@example.com');
  await page.getByLabel('Password').fill('admin-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  // Navigate directly to the seeded event's Stage Plot tab
  await page.goto(`${baseUrl}/events/ev-emb-1?tab=stage-plot`);
  await expect(page.getByRole('button', { name: '+ Create Main Stage Plot' })).toBeVisible();
  await page.getByRole('button', { name: '+ Create Main Stage Plot' }).click();

  // Verify iframe mounts and receives init via MessageChannel
  const frameEl = page.locator('sm-embed-app-frame iframe');
  await expect(frameEl).toBeVisible();
  const guest = page.frameLocator('sm-embed-app-frame iframe');
  await expect(guest.locator('#guest-meta')).toContainText(
    'Autumn Showcase | Main Stage | mode=edit',
  );

  // Legacy guest lacks supportsDocumentSwitching -> slim outer doc bar is shown with Rev N/Rename/Delete in ⋯
  await expect(page.locator('.ed-doc-bar')).toBeVisible();
  await page.getByRole('button', { name: 'Stage Plot options' }).click();
  await expect(page.locator('#ed-doc-more-popover')).toContainText('Rev 1');
  await expect(page.locator('#ed-doc-more-popover')).toContainText('Rename Stage');
  await expect(page.locator('#ed-doc-more-popover')).toContainText('Delete Stage');

  // Mark dirty and verify host dirty badge + save
  await guest.locator('#btn-dirty').click();
  await expect(page.locator('[data-testid="embed-dirty-badge"]')).toBeVisible();

  await guest.locator('#btn-save').click();
  await expect(guest.locator('#save-status')).toContainText('Saved rev 2');
  await expect(page.locator('[data-testid="embed-dirty-badge"]')).toHaveCount(0);

  // Switch to Plan tab and verify embedded preflight + model demand shortfall + 1-click fix
  await page.getByRole('tab', { name: 'Plan' }).click();
  await expect(page.locator('[data-testid="embedded-preflight-summary"]')).toContainText(
    '1 warning',
  );
  const demandsBlock = page.locator('[data-testid="embedded-model-demands"]');
  await expect(demandsBlock).toContainText('Shure SM58');
  await expect(demandsBlock).toContainText('Short 2');
  await demandsBlock.getByRole('button', { name: '+ Add 2 to Event' }).click();
  await expect(demandsBlock).toContainText('OK');

  // Advancing Packet modal omits legacy Signal Backbone Plot checkbox for embedded stage plots
  // (on Plan tab, Advancing Packet lives in the ⋯ More event actions overflow menu)
  await page.getByRole('button', { name: 'More event actions' }).click();
  await page.getByRole('button', { name: 'Advancing Packet' }).click();
  await expect(page.getByText('Stage Plot (vector SVG)')).toBeVisible();
  await expect(page.getByText('Signal Backbone Plot')).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel' }).click();

  // Create a public share link and verify <sm-share-view> renders blob SVG img & derived patch/power
  await page.getByRole('button', { name: 'Share' }).click();
  await page.getByRole('button', { name: 'Create & Copy Link' }).click();
  const shareUrl = await page.locator('sm-share-link-modal input[readonly]').inputValue();
  expect(shareUrl).toContain('/share/sm_share_');

  const sharePage = await context.newPage();
  await sharePage.goto(shareUrl);
  await expect(sharePage.locator('sm-share-view img.embedded-svg-img')).toBeVisible();
  await expect(sharePage.getByRole('button', { name: 'Stage Setup' })).toHaveCount(0);
  await expect(sharePage.getByRole('button', { name: 'Power & Backbone' })).toHaveCount(0);
  await expect(sharePage.getByRole('button', { name: 'Export SVG' })).toBeVisible();

  await sharePage.getByRole('tab', { name: 'AC Power Schedule' }).click();
  await expect(sharePage.getByText('Stage Left 20A')).toBeVisible();

  await sharePage.getByRole('tab', { name: 'Patch List' }).click();
  await expect(sharePage.getByText('Lead Vox')).toBeVisible();
  await sharePage.close();
});

test('capable guest hides outer doc bar, handles document-action & documents-updated, guards dirty switch/create, and keeps fullscreen on Escape modal', async ({
  page,
}) => {
  guestMode = 'switching';
  try {
    await page.goto(baseUrl);
    await page.getByLabel('Email').fill('admin@example.com');
    await page.getByLabel('Password').fill('admin-pass-123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    await page.goto(`${baseUrl}/events/ev-emb-1?tab=stage-plot`);
    const createInitial = page.getByRole('button', { name: '+ Create Main Stage Plot' });
    if (await createInitial.isVisible().catch(() => false)) {
      await createInitial.click();
    }
    const guest = page.frameLocator('sm-embed-app-frame iframe');
    await expect(guest.locator('#guest-siblings')).toContainText(/\*Main Stage@r[12]/);
    await expect(guest.locator('#guest-doc-info')).toContainText('canManage=true');
    // Capable live guest hides outer fallback doc bar
    await expect(page.locator('.ed-doc-bar')).toHaveCount(0);

    // 1. Create a second plot from guest document-action -> host modal -> guest receives documents-updated
    await guest.locator('#btn-doc-create').click();
    await expect(page.getByRole('heading', { name: 'Add Stage Plot' })).toBeVisible();
    await page.locator('#ed-new-label').fill('Acoustic B');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(guest.locator('#guest-siblings')).toContainText(
      /Main Stage@r[12] \| \*Acoustic B@r1/,
    );

    // 2. Rename active doc -> guest receives documents-updated
    await guest.locator('#btn-doc-rename').click();
    await expect(page.getByRole('heading', { name: 'Rename Stage Plot' })).toBeVisible();
    await expect(page.locator('#ed-rename-label')).toHaveValue('Acoustic B');
    await page.locator('#ed-rename-label').fill('Acoustic B Live');
    await page.getByRole('button', { name: 'Save Name' }).click();
    await expect(guest.locator('#guest-siblings')).toContainText('*Acoustic B Live@r2');

    // 3. Toggle Fullscreen -> open Create modal -> press Escape closes modal WITHOUT exiting Fullscreen
    await guest.locator('#btn-doc-fullscreen').click();
    await expect(page.locator('sm-embed-app-frame .embed-shell.is-fullscreen')).toBeVisible();
    await guest.locator('#btn-doc-create').click();
    await expect(page.getByRole('heading', { name: 'Add Stage Plot' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Add Stage Plot' })).toBeHidden();
    await expect(page.locator('sm-embed-app-frame .embed-shell.is-fullscreen')).toBeVisible();

    // 4. Dirty guest triggers Discard & Switch confirmation on select (after 5s saveNow timeout)
    await guest.locator('#btn-doc-dirty').click();
    await guest.locator('#btn-doc-select-2').click();
    await expect(
      page.getByRole('heading', { name: 'Discard Unsaved Stage Plot Changes?' }),
    ).toBeVisible({ timeout: 8000 });
    await page.getByRole('button', { name: 'Discard & Switch' }).click();
    await expect(guest.locator('#guest-siblings')).toContainText(/\*Main Stage@r[12]/);

    // 5. Dirty guest triggers Discard & Create confirmation on create
    await guest.locator('#btn-doc-dirty').click();
    await guest.locator('#btn-doc-create').click();
    await page.locator('#ed-new-label').fill('Stage C');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(
      page.getByRole('heading', { name: 'Discard Unsaved Stage Plot Changes?' }),
    ).toBeVisible({ timeout: 8000 });
    await page.getByRole('button', { name: 'Discard & Create' }).click();
    await expect(guest.locator('#guest-siblings')).toContainText('*Stage C@r1');

    // 6. Delete sibling via guest document-action
    await guest.locator('#btn-doc-delete-2').click();
    await expect(page.getByRole('heading', { name: 'Delete Stage Plot?' })).toBeVisible();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(guest.locator('#guest-siblings')).not.toContainText('Acoustic B Live');
  } finally {
    guestMode = 'legacy';
  }
});
