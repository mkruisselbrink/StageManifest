// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Playwright E2E tests for M5 WebSpeakerSim embedded hosting:
 * - Event Detail Acoustic Sim tab (`?tab=speakersim`, `+ Create Acoustic Sim`, mock guest
 *   `scope: 'event'`, `request-asset`, `save` with `EMBED_DOMAIN_GROUPS` `pa_speakers`/`subwoofers` +
 *   `plotSvgs`, readiness `max()` reconciliation, `/share/:token` rendering, and offline `plotSvgs` fallback)
 * - Model Detail `<sm-model-acoustics-card>` (`scope: 'model'`, `request-asset`, admin `applyModelSpecs`
 *   persisting model specs + caching `acousticSummary`, non-admin `view` mode + `FORBIDDEN` rejection,
 *   Mode 2 `<sbus-speaker-acoustics-card>` fallback + slotted `Apply Specs to Model`, and Mode 3
 *   offline read-only `<sbus-speaker-acoustics-card>` omitting `Apply Specs to Model`)
 */

import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { EMBED_DOMAIN_GROUPS } from '@stagemanifest/core';
import { expect, test } from '@playwright/test';
import {
  createAppServer,
  hashPassword,
  loadServerConfig,
  saveAttachment,
  type AppServerHandle,
} from '@stagemanifest/server';

const SAMPLE_SUMMARY = {
  summaryVersion: 1,
  speakerId: 'box-110x20',
  name: 'SoundTools LineArray 110x20',
  manufacturer: 'SoundTools Pro',
  category: 'point-source',
  symmetry: 'quadrant',
  dimensionsMeters: { width: 0.56, height: 0.3, depth: 0.42 },
  nominalDispersionDeg: { horizontal: 110, vertical: 20 },
  passbandHz: { low3dB: 55, high3dB: 18000 },
  sensitivity1W1mDbSpl: 100,
  maxContinuousSpl1mDb: 134,
  onAxis: { frequenciesHz: [50, 100, 500, 1000, 4000, 16000], magDb: [-3, 0, 0, 0, -0.5, -2] },
  horizontalPolar: [{ frequencyHz: 2000, anglesDeg: [-90, 0, 90], attenuationDb: [-12, 0, -12] }],
  verticalPolar: [{ frequencyHz: 2000, anglesDeg: [-90, 0, 90], attenuationDb: [-18, 0, -18] }],
};

const MOCK_GUEST_HTML = `<!doctype html>
<html>
  <head><meta charset="utf-8"><title>Mock WebSpeakerSim Guest</title></head>
  <body>
    <main>
      <h1 id="guest-title">Mock WebSpeakerSim</h1>
      <div id="guest-meta">Waiting for init...</div>
      <button id="btn-request-asset" type="button">Request Asset</button>
      <div id="asset-status"></div>
      <button id="btn-dirty" type="button">Mark Dirty</button>
      <button id="btn-save" type="button">Save Acoustic Sim</button>
      <div id="save-status"></div>
      <button id="btn-apply-specs" type="button">Apply Specs to Model</button>
      <div id="apply-status"></div>
    </main>
    <script>
      let port = null;
      let initPayload = null;
      const SAMPLE_SUMMARY = ${JSON.stringify(SAMPLE_SUMMARY)};

      function sendRpc(requestId, method, payload) {
        if (!port) return;
        port.postMessage({ type: 'rpc-request', requestId, method, payload });
      }

      window.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'init' && event.ports && event.ports[0]) {
          port = event.ports[0];
          initPayload = event.data;
          if (initPayload.scope === 'model' && initPayload.modelContext) {
            document.getElementById('guest-meta').textContent =
              initPayload.modelContext.modelName +
              ' | scope=model | mode=' +
              initPayload.mode +
              ' | canApply=' +
              String(Boolean(initPayload.modelContext.canApplySpecs));
          } else {
            document.getElementById('guest-meta').textContent =
              initPayload.eventContext.name +
              ' | ' +
              initPayload.eventContext.documentLabel +
              ' | scope=event | mode=' +
              initPayload.mode;
          }
          port.onmessage = (portEvent) => {
            const msg = portEvent.data;
            if (!msg || msg.type !== 'rpc-response') return;
            if (msg.requestId === 'asset-1') {
              document.getElementById('asset-status').textContent = msg.ok
                ? 'Asset ' + msg.result.filename + ' (' + msg.result.bytes.byteLength + ' bytes)'
                : 'Asset error: ' + msg.error.code + ': ' + msg.error.message;
            } else if (msg.requestId === 'save-1') {
              document.getElementById('save-status').textContent = msg.ok
                ? 'Saved rev ' + msg.result.revision
                : 'Save error: ' + msg.error.message;
            } else if (msg.requestId === 'apply-1') {
              document.getElementById('apply-status').textContent = msg.ok
                ? 'Applied cached=' + String(msg.result.cachedOnAttachment)
                : 'Apply error: ' + msg.error.code + ': ' + msg.error.message;
            }
          };
          port.start();
        }
      });

      document.getElementById('btn-request-asset').addEventListener('click', () => {
        if (!initPayload) return;
        let assetId = '';
        if (initPayload.scope === 'model') {
          assetId = initPayload.modelContext?.attachments?.[0]?.assetId || '';
        } else {
          const item = (initPayload.catalogContext?.packedItems || []).find(
            (i) => i.attachments && i.attachments.length > 0,
          );
          assetId = item ? item.attachments[0].assetId : '';
        }
        sendRpc('asset-1', 'request-asset', { assetId });
      });

      document.getElementById('btn-dirty').addEventListener('click', () => {
        if (port) port.postMessage({ type: 'dirty-changed', dirty: true });
      });

      document.getElementById('btn-save').addEventListener('click', () => {
        if (!initPayload) return;
        sendRpc('save-1', 'save', {
          baseRevision: initPayload.revision,
          documentJson: JSON.stringify({ format: 'wss-project-v1', savedByMock: true }),
          summary: {
            schemaVersion: 1,
            appKind: 'speakersim',
            generatorVersion: 1,
            title: initPayload.eventContext.documentLabel || 'PA Acoustic Sim',
            linkedModelDemands: [
              {
                modelId: 'm-la',
                modelName: 'SoundTools LineArray',
                quantity: 3,
                domainGroup: '${EMBED_DOMAIN_GROUPS.PA_SPEAKERS}',
              },
              {
                modelId: 'm-sub',
                modelName: 'QSC KS118 Sub',
                quantity: 2,
                domainGroup: '${EMBED_DOMAIN_GROUPS.SUBWOOFERS}',
              },
            ],
            cableRunDemands: [],
            capabilityDemands: [],
            preflight: {
              errorCount: 0,
              warningCount: 1,
              highlights: [
                {
                  severity: 'warning',
                  code: 'SUB_BOUNDARY_NULL',
                  title: 'Verify subwoofer spacing near stage wall',
                },
              ],
            },
            unlinkedAdvisories: [],
          },
          derivedExports: {
            schemaVersion: 1,
            plotSvgs: [
              {
                actId: 'sim-main',
                actName: 'PA Acoustic Sim',
                colorMode: 'print_color',
                svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect x="6" y="6" width="228" height="108" fill="#101828" stroke="#38bdf8"/><text x="18" y="64" font-size="13" fill="#e0f2fe">SPL Coverage Heatmap (Color)</text></svg>',
              },
              {
                actId: 'sim-main',
                actName: 'PA Acoustic Sim',
                colorMode: 'print_bw',
                svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect x="6" y="6" width="228" height="108" fill="#ffffff" stroke="#000000"/><text x="18" y="64" font-size="13" fill="#000000">SPL Coverage Heatmap (B&amp;W)</text></svg>',
              },
            ],
          },
        });
      });

      document.getElementById('btn-apply-specs').addEventListener('click', () => {
        if (!initPayload || !initPayload.modelContext) return;
        const attId = initPayload.modelContext.attachments?.[0]?.assetId;
        sendRpc('apply-1', 'apply-model-specs', {
          modelId: initPayload.modelContext.modelId,
          ...(attId ? { attachmentId: attId } : {}),
          summary: SAMPLE_SUMMARY,
        });
      });

      window.parent.postMessage({
        type: 'ready',
        protocolVersion: 1,
        supportedProtocolVersions: [1],
        appKind: 'speakersim',
      }, '*');
    </script>
  </body>
</html>`;

let appHandle: AppServerHandle | null = null;
let guestServer: http.Server | null = null;
let dataDir = '';
let baseUrl = '';
let guestUrl = '';
let gllAttachmentId = '';

test.beforeAll(async () => {
  guestServer = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(MOCK_GUEST_HTML);
  });
  await new Promise<void>((resolve) => {
    guestServer!.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = guestServer.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind guest server');
  guestUrl = `http://127.0.0.1:${addr.port}`;

  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-emb-ss-e2e-'));
  const staticDir = path.resolve(import.meta.dirname, '../../dist');
  const config = loadServerConfig({
    HOST: '127.0.0.1',
    PORT: '0',
    DATA_DIR: dataDir,
    STATIC_DIR: staticDir,
    PUBLIC_ORIGIN: 'http://127.0.0.1',
    SPEAKERSIM_APP_URL: guestUrl,
    SCRYPT_COST_N: '16384',
  });
  appHandle = createAppServer(config, { quiet: true });
  const info = await appHandle.start();
  baseUrl = info.url;
  (appHandle.config as { publicOrigin: string }).publicOrigin = baseUrl;

  const now = new Date().toISOString();
  const adminHash = await hashPassword('admin-pass-123', 16384);
  const crewHash = await hashPassword('crew-pass-456', 16384);
  appHandle.db.run(
    `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at)
     VALUES
       ('u-admin', 'admin@example.com', 'Stage Admin', ?, 'admin', ?, ?),
       ('u-crew', 'crew@stagemanifest.local', 'Stage Crew', ?, 'crew', ?, ?)`,
    adminHash,
    now,
    now,
    crewHash,
    now,
    now,
  );
  appHandle.db.run(
    `INSERT INTO categories (id, slug, name, spec_schema_key, default_tracking_mode, sort_order)
     VALUES
       ('cat-pa', 'pa-speakers', 'PA Speakers', 'speaker', 'serialized', 1),
       ('cat-sub', 'subwoofers', 'Subwoofers', 'speaker', 'serialized', 2)`,
  );
  appHandle.db.run(
    `INSERT INTO item_models (id, slug, name, category_id, tracking_mode, wss_builtin_speaker_id, specs_json, ports_json, requirements_json, provides_json, created_at, updated_at)
     VALUES
       ('m-la', 'soundtools-linearray', 'SoundTools LineArray', 'cat-pa', 'serialized', NULL, '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?),
       ('m-sub', 'qsc-ks118-sub', 'QSC KS118 Sub', 'cat-sub', 'serialized', 'builtin-sub-18-reflex', '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?),
       ('m-top-builtin', 'stagetop-12', 'StageTop 12', 'cat-pa', 'serialized', 'builtin-top-12-90x60', '{"schemaVersion":1,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?)`,
    now,
    now,
    now,
    now,
    now,
    now,
  );
  for (let i = 1; i <= 4; i++) {
    appHandle.db.run(
      `INSERT INTO asset_units (id, model_id, asset_tag, status, created_at, updated_at)
       VALUES (?, 'm-la', ?, 'available', ?, ?)`,
      `u-la-${i}`,
      `SM-LA-${i}`,
      now,
      now,
    );
    appHandle.db.run(
      `INSERT INTO asset_units (id, model_id, asset_tag, status, created_at, updated_at)
       VALUES (?, 'm-sub', ?, 'available', ?, ?)`,
      `u-sub-${i}`,
      `SM-SUB-${i}`,
      now,
      now,
    );
  }

  const fakeGllBytes = Buffer.from('EGLL_MOCK_GLL_BINARY_PAYLOAD', 'utf8');
  const gllAtt = saveAttachment(appHandle.db, appHandle.config.uploadsDir, {
    entityType: 'model',
    entityId: 'm-la',
    kind: 'gll_data',
    filename: 'linearray.gll',
    declaredMimeType: 'application/octet-stream',
    data: fakeGllBytes,
    nowIso: now,
  });
  gllAttachmentId = gllAtt.id;

  appHandle.db.run(
    `INSERT INTO events (id, name, venue, start_at, end_at, status, created_at, updated_at)
     VALUES ('ev-emb-ss-1', 'Autumn Acoustic Fest', 'Town Hall', '2026-10-12T18:00:00.000Z', '2026-10-12T23:00:00.000Z', 'planned', ?, ?)`,
    now,
    now,
  );
  appHandle.db.run(
    `INSERT INTO event_items (id, event_id, model_id, quantity, source, created_at)
     VALUES ('ei-la-1', 'ev-emb-ss-1', 'm-la', 1, 'manual', ?)`,
    now,
  );

  // Companion StagePlot doc demanding 1x m-la in pa_speakers so speakersim's 3x reconciles via max(1, 3) = 3
  const spSummary = {
    schemaVersion: 1,
    appKind: 'stageplot',
    generatorVersion: 1,
    title: 'Main Stage',
    linkedModelDemands: [
      {
        modelId: 'm-la',
        modelName: 'SoundTools LineArray',
        quantity: 1,
        domainGroup: EMBED_DOMAIN_GROUPS.PA_SPEAKERS,
      },
    ],
    cableRunDemands: [],
    capabilityDemands: [],
    preflight: { errorCount: 0, warningCount: 0, highlights: [] },
    unlinkedAdvisories: [],
  };
  const spDocJson = JSON.stringify({ format: 'stage-plot-v1', schemaVersion: 1 });
  const spDocSha = createHash('sha256').update(spDocJson, 'utf8').digest('hex');
  const spSummaryJson = JSON.stringify(spSummary);
  const spSummarySha = createHash('sha256').update(spSummaryJson, 'utf8').digest('hex');
  appHandle.db.run(
    `INSERT INTO event_embedded_documents (id, event_id, app_kind, label, sort_order, revision, document_json, document_sha256, summary_json, summary_sha256, derived_exports_json, updated_at, updated_by_user_id)
     VALUES ('doc-sp-comp', 'ev-emb-ss-1', 'stageplot', 'Main Stage', 0, 1, ?, ?, ?, ?, NULL, ?, 'u-admin')`,
    spDocJson,
    spDocSha,
    spSummaryJson,
    spSummarySha,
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

test('embeds guest speakersim iframe, streams asset, reconciles PA/sub demands, renders share view, and falls back offline', async ({
  page,
  context,
}) => {
  await page.goto(baseUrl);
  await page.getByLabel('Email').fill('admin@example.com');
  await page.getByLabel('Password').fill('admin-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Inventory Dashboard' })).toBeVisible();

  await page.goto(`${baseUrl}/events/ev-emb-ss-1?tab=speakersim`);
  await expect(page.getByRole('button', { name: '+ Create Acoustic Sim' })).toBeVisible();
  await page.getByRole('button', { name: '+ Create Acoustic Sim' }).click();

  const frameEl = page.locator('sm-embed-app-frame iframe');
  await expect(frameEl).toBeVisible();
  const guest = page.frameLocator('sm-embed-app-frame iframe');
  await expect(guest.locator('#guest-meta')).toContainText(
    'Autumn Acoustic Fest | PA Acoustic Sim | scope=event | mode=edit',
  );

  // Verify request-asset streams .gll attachment bytes cleanly
  await guest.locator('#btn-request-asset').click();
  await expect(guest.locator('#asset-status')).toContainText('Asset linearray.gll (28 bytes)');

  // Verify dirty flag & save with EMBED_DOMAIN_GROUPS + plotSvgs
  await guest.locator('#btn-dirty').click();
  await expect(page.locator('[data-testid="embed-dirty-badge"]')).toBeVisible();

  await guest.locator('#btn-save').click();
  await expect(guest.locator('#save-status')).toContainText('Saved rev 2');
  await expect(page.locator('[data-testid="embed-dirty-badge"]')).toHaveCount(0);

  // Legacy guest without supportsDocumentSwitching shows slim outer doc bar with Rev/Rename/Delete in ⋯
  await expect(page.locator('.ed-doc-bar')).toBeVisible();
  await page.getByRole('button', { name: 'Acoustic Sim options' }).click();
  await expect(page.locator('#ed-doc-more-popover')).toContainText('Rev 2');
  await expect(page.locator('#ed-doc-more-popover')).toContainText('Rename Sim');
  await expect(page.locator('#ed-doc-more-popover')).toContainText('Delete Sim');
  await page.keyboard.press('Escape');

  // Switch to Plan & Readiness -> verify preflight + max(stageplot=1, speakersim=3) = 3 & subwoofers = 2
  await page.getByRole('tab', { name: 'Plan & Readiness' }).click();
  await expect(page.locator('[data-testid="embedded-preflight-summary"]')).toContainText(
    '1 warning',
  );
  const demandsBlock = page.locator('[data-testid="embedded-model-demands"]');
  await expect(demandsBlock).toContainText('SoundTools LineArray');
  await expect(demandsBlock).toContainText('Planned 1 / 3 needed · Group: PA Speakers');
  await expect(demandsBlock).toContainText('QSC KS118 Sub');
  await expect(demandsBlock).toContainText('Planned 0 / 2 needed · Group: Subwoofers');

  // Reconcile both shortfalls via 1-click "+ Add 2 to Event"
  await expect(demandsBlock.getByRole('button', { name: /\+ Add/ })).toHaveCount(2);
  await demandsBlock.getByRole('button', { name: '+ Add 2 to Event' }).first().click();
  await expect(demandsBlock.getByRole('button', { name: /\+ Add/ })).toHaveCount(1);
  await demandsBlock.getByRole('button', { name: '+ Add 2 to Event' }).first().click();
  await expect(demandsBlock.getByRole('button', { name: /\+ Add/ })).toHaveCount(0);
  await expect(demandsBlock).toContainText('OK');

  // Share view renders stored plotSvgs
  await page.getByRole('button', { name: 'Share Link' }).click();
  await page.getByRole('button', { name: 'Create & Copy Link' }).click();
  const shareUrl = await page.locator('sm-share-link-modal input[readonly]').inputValue();
  expect(shareUrl).toContain('/share/sm_share_');
  await page.locator('sm-share-link-modal').getByRole('button', { name: 'Done' }).click();

  const sharePage = await context.newPage();
  await sharePage.goto(shareUrl);
  await expect(sharePage.locator('sm-share-view img.embedded-svg-img')).toBeVisible();
  await sharePage.close();

  // Pin Offline (tucked inside ⋯ More event actions) -> go offline -> verify offline fallback + slim doc bar
  await page.getByRole('button', { name: 'More event actions' }).click();
  await page.getByRole('button', { name: 'Pin Offline' }).click();
  await page.getByRole('button', { name: 'More event actions' }).click();
  await expect(page.getByRole('button', { name: '✓ Pinned Offline' })).toBeVisible();

  await context.setOffline(true);
  await page.getByRole('tab', { name: 'Acoustic Sim' }).click();
  await expect(page.locator('[data-testid="embed-offline-fallback"]')).toBeVisible();
  await expect(page.locator('sm-embed-app-frame img.embedded-svg-img').first()).toBeVisible();
  await expect(page.locator('.ed-doc-bar')).toBeVisible();
  await page.getByRole('button', { name: 'Acoustic Sim options' }).click();
  await expect(page.locator('#ed-doc-more-popover')).toContainText('Read-only · Rev 2');
  await context.setOffline(false);
});

test('Model Detail sm-model-acoustics-card covers Mode 1 (admin & crew), Mode 2 unconfigured fallback, and Mode 3 offline read-only', async ({
  page,
  context,
}) => {
  // Sign in as admin and open Model Detail -> Files & Acoustics (Mode 1)
  await page.goto(baseUrl);
  await page.getByLabel('Email').fill('admin@example.com');
  await page.getByLabel('Password').fill('admin-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Inventory Dashboard' })).toBeVisible();

  await page.goto(`${baseUrl}/models/m-la`);
  await page.getByRole('tab', { name: /Files & Acoustics/ }).click();

  const liveCard = page.locator('[data-testid="model-acoustics-live"]');
  await expect(liveCard).toBeVisible();
  await expect(liveCard.locator('iframe')).toHaveAttribute('src', /view=speaker-card/);

  const guest = liveCard.frameLocator('iframe');
  await expect(guest.locator('#guest-meta')).toContainText(
    'SoundTools LineArray | scope=model | mode=edit | canApply=true',
  );

  // Verify model-scoped request-asset & admin apply-model-specs persisting specs + acousticSummary cache
  await guest.locator('#btn-request-asset').click();
  await expect(guest.locator('#asset-status')).toContainText('Asset linearray.gll (28 bytes)');

  await guest.locator('#btn-apply-specs').click();
  await expect(guest.locator('#apply-status')).toContainText('Applied cached=true');

  const updatedModelPayload = await page.evaluate(async () => {
    const res = await fetch('/api/models/m-la');
    return (await res.json()) as {
      model: { specs: Record<string, unknown> };
      attachments: Array<{ id: string; metadata: { acousticSummary?: { speakerId: string } } }>;
    };
  });
  expect(updatedModelPayload.model.specs.maxSplDb).toBe(134);
  expect(updatedModelPayload.model.specs.coverageHorizontalDeg).toBe(110);
  expect(updatedModelPayload.model.specs.coverageVerticalDeg).toBe(20);
  expect(updatedModelPayload.model.specs.freqMinHz).toBe(55);
  expect(updatedModelPayload.model.specs.freqMaxHz).toBe(18000);
  expect(
    updatedModelPayload.attachments.find((a) => a.id === gllAttachmentId)?.metadata.acousticSummary
      ?.speakerId,
  ).toBe('box-110x20');

  // Non-admin crew user: receives mode=view & canApply=false, RPC apply-model-specs rejected FORBIDDEN
  await page.getByRole('button', { name: /Settings/ }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').fill('crew@stagemanifest.local');
  await page.getByLabel('Password').fill('crew-pass-456');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Inventory Dashboard' })).toBeVisible();

  await page.goto(`${baseUrl}/models/m-la`);
  await page.getByRole('tab', { name: /Files & Acoustics/ }).click();
  await expect(guest.locator('#guest-meta')).toContainText(
    'SoundTools LineArray | scope=model | mode=view | canApply=false',
  );
  await guest.locator('#btn-apply-specs').click();
  await expect(guest.locator('#apply-status')).toContainText('Apply error: FORBIDDEN');

  // Sign back in as admin to test Mode 2 (SPEAKERSIM_APP_URL unconfigured) and Mode 3 (offline)
  await page.getByRole('button', { name: /Settings/ }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').fill('admin@example.com');
  await page.getByLabel('Password').fill('admin-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Inventory Dashboard' })).toBeVisible();

  // Mode 2: Override GET /api/models/:id to simulate SPEAKERSIM_APP_URL='' while real PATCH persists
  await page.route('**/api/models/*', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue();
      return;
    }
    const resp = await route.fetch();
    const json = (await resp.json()) as Record<string, unknown>;
    await route.fulfill({
      response: resp,
      json: { ...json, speakersimAppUrl: '' },
    });
  });

  await page.goto(`${baseUrl}/models/m-la`);
  await page.getByRole('tab', { name: /Files & Acoustics/ }).click();

  const fallbackCard = page.locator('[data-testid="model-acoustics-fallback"]');
  await expect(fallbackCard).toBeVisible();
  await expect(fallbackCard.locator('sbus-speaker-acoustics-card')).toContainText(
    'SoundTools LineArray 110x20',
  );
  const applyBtn = fallbackCard.getByRole('button', { name: 'Apply Specs to Model' });
  await expect(applyBtn).toBeVisible();

  const patchPromise = page.waitForResponse(
    (res) => res.url().includes('/api/models/m-la') && res.request().method() === 'PATCH',
  );
  await applyBtn.click();
  const patchRes = await patchPromise;
  expect(patchRes.status()).toBe(200);

  // Model with built-in ID only (no cached summary) renders SPEAKERSIM_APP_URL unconfigured notice
  await page.goto(`${baseUrl}/models/m-top-builtin`);
  await page.getByRole('tab', { name: /Files & Acoustics/ }).click();
  await expect(page.locator('[data-testid="model-acoustics-notice"]')).toContainText(
    'SPEAKERSIM_APP_URL',
  );
  await page.unroute('**/api/models/*');

  // Mode 3: Pin event (with cached acousticSummary on m-la) -> go offline -> read-only card without Apply
  await page.getByRole('button', { name: /^Events/ }).click();
  await page.getByText('Autumn Acoustic Fest', { exact: true }).click();
  await page.getByRole('button', { name: 'More event actions' }).click();
  await page
    .getByRole('button', { name: /Pin Offline|Refresh Offline/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'More event actions' }).click();
  await expect(page.getByRole('button', { name: '✓ Pinned Offline' })).toBeVisible();

  await context.setOffline(true);
  await page.getByRole('button', { name: /Catalog \(Models\)/ }).click();
  await page.getByText('SoundTools LineArray', { exact: true }).click();
  await page.getByRole('tab', { name: /Files & Acoustics/ }).click();

  const offlineCard = page.locator('[data-testid="model-acoustics-offline"]');
  await expect(offlineCard).toBeVisible();
  await expect(offlineCard.locator('sbus-speaker-acoustics-card')).toContainText(
    'SoundTools LineArray 110x20',
  );
  await expect(offlineCard.getByRole('button', { name: 'Apply Specs to Model' })).toHaveCount(0);
  await context.setOffline(false);
});
