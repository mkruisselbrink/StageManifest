// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Two-origin live integration E2E test:
 * - Origin A: real WebSpeakerSim Vite dev server (`http://127.0.0.1:<wssPort>/?embed=1`)
 * - Origin B: real StageManifest HTTP server (`http://127.0.0.1:<smPort>`) with `SPEAKERSIM_APP_URL`
 * Exercises cross-origin `MessageChannel` handshake, `.gll` `request-asset` streaming, multi-box
 * BoxType modal selection, `Save to StageManifest`, `max()` PA/sub readiness reconciliation with a
 * companion `stageplot` doc (`EMBED_DOMAIN_GROUPS`), live `catalog-updated` push without reloading
 * the iframe, `/share/:token` `plotSvgs` rendering, and Model Detail `.gll` `view=speaker-card`
 * with admin `Apply Specs to Model` (`metadata.acousticSummary` caching) + offline fallback.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { EMBED_DOMAIN_GROUPS } from '@stagemanifest/core';
import { expect, test } from '@playwright/test';
import {
  createAppServer,
  hashPassword,
  loadServerConfig,
  saveAttachment,
  type AppServerHandle,
} from '@stagemanifest/server';

const DEFAULT_WEBSPEAKERSIM_DIR = path.resolve(import.meta.dirname, '../../../../WebSpeakerSim');

class BinaryBuilder {
  private readonly bytes: number[] = [];

  public u8(v: number): this {
    this.bytes.push(v & 0xff);
    return this;
  }
  public i16(v: number): this {
    const buf = new ArrayBuffer(2);
    new DataView(buf).setInt16(0, v, true);
    return this.raw(new Uint8Array(buf));
  }
  public i32(v: number): this {
    const buf = new ArrayBuffer(4);
    new DataView(buf).setInt32(0, v, true);
    return this.raw(new Uint8Array(buf));
  }
  public f64(v: number): this {
    const buf = new ArrayBuffer(8);
    new DataView(buf).setFloat64(0, v, true);
    return this.raw(new Uint8Array(buf));
  }
  public vec3(x: number, y: number, z: number): this {
    return this.f64(x).f64(y).f64(z);
  }
  public ascii(s: string): this {
    for (let i = 0; i < s.length; i++) this.bytes.push(s.charCodeAt(i) & 0xff);
    return this;
  }
  public str(s: string): this {
    const encoded = new TextEncoder().encode(s);
    return this.i16(encoded.byteLength).raw(encoded);
  }
  public raw(arr: Uint8Array | readonly number[]): this {
    for (let i = 0; i < arr.length; i++) this.bytes.push(arr[i]! & 0xff);
    return this;
  }
  public toUint8Array(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

function wrapBlock(inner: BinaryBuilder | Uint8Array): Uint8Array {
  const payload = inner instanceof Uint8Array ? inner : inner.toUint8Array();
  return new BinaryBuilder()
    .i32(payload.byteLength + 4)
    .raw(payload)
    .toUint8Array();
}

function wrapObjectBuffer(items: readonly Uint8Array[]): Uint8Array {
  if (items.length === 0) return new BinaryBuilder().i32(0).toUint8Array();
  const b = new BinaryBuilder().i16(0).i16(0).i32(items.length);
  for (const item of items) b.raw(item);
  return wrapBlock(b);
}

function buildRecordBlock(values: Int16Array): Uint8Array {
  const b = new BinaryBuilder().i16(0).i16(0).i32(0).i32(values.length);
  for (let i = 0; i < values.length; i++) b.i16(values[i]!);
  return wrapBlock(b);
}

function buildTransferFunctionLsPs(levelDb: readonly number[]): Uint8Array {
  const lvl16 = Int16Array.from(levelDb.map((v) => Math.round(v / 0.01)));
  const ph16 = new Int16Array(levelDb.length);
  const seq = wrapBlock(
    new BinaryBuilder().i16(0).i16(0).raw(buildRecordBlock(lvl16)).raw(buildRecordBlock(ph16)),
  );
  return wrapBlock(
    new BinaryBuilder().i16(0).i16(0).i32(3).f64(50).i32(levelDb.length).raw(seq).f64(0.0),
  );
}

function buildMultiBoxGllBytes(
  systemName = 'SoundTools LineArray',
  manufacturer = 'SoundTools Pro',
): Uint8Array {
  const bandCount = 26;
  const onAxisCurve: number[] = [];
  for (let b = 0; b < bandCount; b++) {
    const f = 50 * Math.pow(2, b / 3);
    const lfDrop = f < 80 ? -3 * ((80 - f) / 30) : 0;
    const hfDrop = f > 10000 ? -2.5 * ((f - 10000) / 6000) : 0;
    onAxisCurve.push(99.5 + lfDrop + hfDrop);
  }
  const resBlock = wrapBlock(new BinaryBuilder().i16(0).i16(0).i32(1).i32(0).f64(45).f64(45));
  const polarAttenAtIndex = (idx: number, b: number): number => {
    const fScale = Math.min(1.2, Math.max(0.45, b / 14));
    if (idx === 0) return 0;
    if (idx === 4) return -24 * fScale;
    const isMer0 = idx >= 1 && idx <= 3;
    const isMer45 = idx >= 5 && idx <= 7;
    const polIdx = isMer0 ? idx - 1 : isMer45 ? idx - 5 : idx - 8;
    const baseByPolar = isMer0
      ? [-11.0, -21.0, -26.0][polIdx]!
      : isMer45
        ? [-5.5, -14.5, -22.0][polIdx]!
        : [-2.0, -9.5, -19.0][polIdx]!;
    return baseByPolar * fScale;
  };
  const responses: Uint8Array[] = [];
  for (let idx = 0; idx < 11; idx++) {
    const curve = Array.from({ length: bandCount }, (_, b) => polarAttenAtIndex(idx, b));
    responses.push(buildTransferFunctionLsPs(curve));
  }
  const balloon = wrapBlock(
    new BinaryBuilder()
      .i16(1)
      .i16(0)
      .i32(0)
      .raw(resBlock)
      .i32(responses.length)
      .raw(responses.reduce((acc, r) => Uint8Array.from([...acc, ...r]), new Uint8Array())),
  );
  const defBlock = wrapBlock(
    new BinaryBuilder()
      .i16(4)
      .i16(0)
      .str('Driver')
      .str(manufacturer)
      .str('Driver')
      .f64(50)
      .f64(18000)
      .i32(1)
      .raw(balloon)
      .i32(0)
      .f64(100)
      .raw(buildTransferFunctionLsPs(onAxisCurve)),
  );
  const sourceDefItem = wrapBlock(new BinaryBuilder().i16(0).i16(0).str('sd-main').raw(defBlock));
  const mkVertex = (x: number, y: number, z: number) =>
    wrapBlock(new BinaryBuilder().i16(0).i16(0).i32(0).vec3(x, y, z).str('').u8(0));
  const caseGeom = wrapBlock(
    new BinaryBuilder()
      .i16(0)
      .i16(0)
      .i32(0)
      .f64(0)
      .raw(wrapObjectBuffer([mkVertex(-150, -250, -150), mkVertex(150, 250, 150)]))
      .raw(wrapObjectBuffer([])),
  );
  const mkBox = (label: string, key: string, hDeg: number, vDeg: number) => {
    const placement = wrapBlock(
      new BinaryBuilder()
        .i16(0)
        .i16(0)
        .str('sd-main')
        .vec3(0, 0, 0)
        .vec3(0, 0, 0)
        .str('Driver')
        .str('p1'),
    );
    return wrapBlock(
      new BinaryBuilder()
        .i16(0)
        .i16(1)
        .str(label)
        .str(key)
        .raw(wrapObjectBuffer([placement]))
        .raw(
          wrapBlock(
            wrapBlock(
              new BinaryBuilder().i16(0).i16(0).str('In').str('ic').raw(wrapObjectBuffer([])),
            ),
          ),
        )
        .raw(caseGeom)
        .vec3(0, 0, 0)
        .vec3(0, 0, 0)
        .vec3(0, 0, 0)
        .f64(18)
        .f64(vDeg)
        .f64(hDeg),
    );
  };
  const dbBlock = wrapBlock(
    new BinaryBuilder()
      .i16(0)
      .i16(3)
      .i32(0)
      .i32(0)
      .i32(0)
      .raw(
        wrapObjectBuffer([
          mkBox('LineArray 80x15', 'bx-a', 80, 15),
          mkBox('LineArray 110x20', 'bx-b', 110, 20),
        ]),
      )
      .i32(0)
      .i32(0)
      .i32(0)
      .raw(wrapObjectBuffer([sourceDefItem]))
      .i32(0)
      .raw(wrapObjectBuffer([])),
  );
  const genSystem = wrapBlock(
    new BinaryBuilder()
      .i16(0)
      .i16(1)
      .str(systemName)
      .f64(2.0)
      .str('sys-mb')
      .i32(0)
      .str(manufacturer)
      .str(systemName)
      .str('')
      .str('')
      .str('')
      .str('')
      .i32(0)
      .raw(dbBlock)
      .i32(0),
  );
  return new BinaryBuilder()
    .ascii('EGLL')
    .i32(0)
    .str('EASE_GLL')
    .i16(6)
    .i16(0)
    .raw([1, 2, 3, 4])
    .i32(4)
    .raw([1, 2, 3, 4])
    .raw(genSystem)
    .toUint8Array();
}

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
      throw new Error(
        `WebSpeakerSim dev server exited early (${proc.exitCode}):\n${logs.join('')}`,
      );
    }
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still booting.
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for WebSpeakerSim dev server at ${url}:\n${logs.join('')}`);
}

let appHandle: AppServerHandle | null = null;
let wssProc: ChildProcess | null = null;
let dataDir = '';
let baseUrl = '';
let wssUrl = '';
let wssOrigin = '';
let gllAttId = '';

function resolveConfiguredSpeakerSim():
  | { readonly mode: 'external'; readonly url: string; readonly origin: string }
  | { readonly mode: 'spawn'; readonly dir: string; readonly viteBin: string }
  | { readonly mode: 'skip' } {
  const envUrl = process.env.SPEAKERSIM_APP_URL?.trim();
  if (envUrl) {
    const parsed = new URL(envUrl);
    return { mode: 'external', url: parsed.toString(), origin: parsed.origin };
  }
  const candidateDir = process.env.WEBSPEAKERSIM_DIR?.trim()
    ? path.resolve(process.env.WEBSPEAKERSIM_DIR.trim())
    : DEFAULT_WEBSPEAKERSIM_DIR;
  const pkgPath = path.join(candidateDir, 'package.json');
  const viteBin = path.join(candidateDir, 'node_modules/vite/bin/vite.js');
  if (fs.existsSync(pkgPath) && fs.existsSync(viteBin)) {
    return { mode: 'spawn', dir: candidateDir, viteBin };
  }
  return { mode: 'skip' };
}

test.beforeAll(async () => {
  const resolved = resolveConfiguredSpeakerSim();
  test.skip(
    resolved.mode === 'skip',
    'Requires SPEAKERSIM_APP_URL or sibling ../WebSpeakerSim checkout',
  );
  if (resolved.mode === 'skip') return;

  if (resolved.mode === 'external') {
    wssUrl = resolved.url;
    wssOrigin = resolved.origin;
  } else {
    const wssPort = await getFreePort();
    wssUrl = `http://127.0.0.1:${wssPort}`;
    wssOrigin = wssUrl;
    const wssLogs: string[] = [];
    wssProc = spawn(
      process.execPath,
      [resolved.viteBin, '--host', '127.0.0.1', '--port', String(wssPort), '--strictPort'],
      { cwd: resolved.dir, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    wssProc.stdout?.on('data', (chunk) => wssLogs.push(String(chunk)));
    wssProc.stderr?.on('data', (chunk) => wssLogs.push(String(chunk)));
    await waitForHttpReady(wssUrl, wssProc, wssLogs);
  }

  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-two-origin-ss-e2e-'));
  const staticDir = path.resolve(import.meta.dirname, '../../dist');
  const config = loadServerConfig({
    HOST: '127.0.0.1',
    PORT: '0',
    DATA_DIR: dataDir,
    STATIC_DIR: staticDir,
    PUBLIC_ORIGIN: 'http://127.0.0.1',
    SPEAKERSIM_APP_URL: wssUrl,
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
       ('cat-sub', 'subwoofers', 'Subwoofers', 'speaker', 'serialized', 2)`,
  );
  appHandle.db.run(
    `INSERT INTO item_models (id, slug, name, category_id, tracking_mode, wss_builtin_speaker_id, specs_json, ports_json, requirements_json, provides_json, created_at, updated_at)
     VALUES
       ('m-la', 'soundtools-linearray', 'SoundTools LineArray', 'cat-pa', 'serialized', NULL, '{"schemaVersion":1,"powerDrawWatts":450,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?),
       ('m-sub', 'qsc-ks118-sub', 'QSC KS118 Sub', 'cat-sub', 'serialized', 'builtin-sub-18-reflex', '{"schemaVersion":1,"powerDrawWatts":600,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', ?, ?)`,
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

  const gllAtt = saveAttachment(appHandle.db, appHandle.config.uploadsDir, {
    entityType: 'model',
    entityId: 'm-la',
    kind: 'gll_data',
    filename: 'soundtools-linearray.gll',
    declaredMimeType: 'application/octet-stream',
    data: buildMultiBoxGllBytes(),
    nowIso: now,
  });
  gllAttId = gllAtt.id;

  appHandle.db.run(
    `INSERT INTO events (id, name, venue, start_at, end_at, status, created_at, updated_at)
     VALUES ('ev-two-origin-ss', 'Cross-Origin Acoustic Fest', 'Civic Auditorium', '2026-11-15T18:00:00.000Z', '2026-11-15T23:00:00.000Z', 'planned', ?, ?)`,
    now,
    now,
  );
  appHandle.db.run(
    `INSERT INTO event_items (id, event_id, model_id, quantity, source, created_at)
     VALUES
       ('ei-la', 'ev-two-origin-ss', 'm-la', 2, 'manual', ?),
       ('ei-sub', 'ev-two-origin-ss', 'm-sub', 1, 'manual', ?)`,
    now,
    now,
  );

  // Seed companion Stage Plot doc with pa_speakers=1, subwoofers=3 to exercise max() reconciliation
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
      {
        modelId: 'm-sub',
        modelName: 'QSC KS118 Sub',
        quantity: 3,
        domainGroup: EMBED_DOMAIN_GROUPS.SUBWOOFERS,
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
     VALUES ('doc-sp-comp', 'ev-two-origin-ss', 'stageplot', 'Main Stage', 0, 1, ?, ?, ?, ?, NULL, ?, 'u-admin')`,
    spDocJson,
    spDocSha,
    spSummaryJson,
    spSummarySha,
    now,
  );
});

test.afterAll(async () => {
  if (appHandle) await appHandle.close();
  if (wssProc && wssProc.exitCode === null) {
    wssProc.kill('SIGTERM');
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 2000);
      wssProc!.once('exit', () => {
        clearTimeout(t);
        resolve();
      });
    });
  }
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

test('two-origin live WebSpeakerSim integration, .gll streaming, max() PA/sub reconciliation, speaker-card Apply Specs, and offline fallback', async ({
  page,
  context,
}) => {
  // 1. Verify SPA CSP includes frame-src for configured WebSpeakerSim origin & sign in
  const rootResp = await page.goto(baseUrl);
  expect(rootResp?.headers()['content-security-policy']).toContain(`frame-src 'self' ${wssOrigin}`);

  await page.getByLabel('Email').fill('admin@example.com');
  await page.getByLabel('Password').fill('admin-pass-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  await page.goto(`${baseUrl}/events/ev-two-origin-ss?tab=speakersim`);
  await expect(page.getByRole('button', { name: '+ Create Acoustic Sim' })).toBeVisible();
  await page.getByRole('button', { name: '+ Create Acoustic Sim' }).click();

  const iframeEl = page.locator('sm-embed-app-frame iframe');
  await expect(iframeEl).toBeVisible();
  await expect(iframeEl).toHaveAttribute(
    'src',
    new RegExp(`^${wssOrigin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`),
  );

  const frame = page.frameLocator('sm-embed-app-frame iframe');
  await expect(frame.locator('[data-testid="wss-embed-save-btn"]')).toContainText(
    'Save to StageManifest',
    { timeout: 15_000 },
  );
  await expect(frame.locator('wss-start-picker')).toHaveCount(0);
  // Live capable guest hides outer fallback doc bar and renders in-embed switcher
  await expect(page.locator('.ed-doc-bar')).toHaveCount(0);
  await expect(frame.locator('[data-testid="wss-embed-doc-switcher"]')).toContainText(
    'PA Acoustic Sim',
  );

  // Desktop 1440x900 flex-fill & chrome budget check on Acoustic Sim tab
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
  await expect.poll(async () => (await iframeEl.boundingBox())?.height ?? 0).toBeGreaterThan(680);
  const simIframeBox = await iframeEl.boundingBox();
  expect(simIframeBox).not.toBeNull();
  expect(simIframeBox!.y).toBeLessThanOrEqual(195);
  const simScroll = await page.evaluate(() => ({
    docScrollH: document.documentElement.scrollHeight,
    innerH: window.innerHeight,
    docOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  expect(simScroll.docScrollH).toBeLessThanOrEqual(simScroll.innerH);
  expect(simScroll.docOverflowX).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 800 });

  // 2. Open Event Speakers tab -> stream .gll via request-asset -> pick BoxType modal -> place 2x m-la & 1x m-sub
  await frame.locator('[data-testid="tab-event-speakers"]').click();
  await expect(frame.locator('[data-testid="wss-event-speakers-panel"]')).toBeVisible();
  await expect(frame.locator('[data-testid="packed-counter-m-la"]')).toContainText('0 / 2');
  await expect(frame.locator('[data-testid="packed-counter-m-sub"]')).toContainText('0 / 1');

  const gllFetchPromise = page.waitForResponse(
    (res) =>
      res.url().includes(`/api/attachments/${gllAttId}/file`) && res.request().method() === 'GET',
  );
  await frame.locator('[data-testid="btn-place-catalog-speaker-m-la"]').click();
  const gllFetchRes = await gllFetchPromise;
  expect(gllFetchRes.status()).toBe(200);

  await expect(frame.locator('[data-testid="wss-gll-boxtype-modal"]')).toBeVisible();
  await frame.locator('[data-testid="gll-boxtype-option-1"]').click();
  await frame.locator('[data-testid="btn-confirm-gll-boxtype"]').click();
  await expect(frame.locator('[data-testid="wss-gll-boxtype-modal"]')).toBeHidden();
  await expect(frame.locator('[data-testid="packed-counter-m-la"]')).toContainText('1 / 2');

  await frame.locator('[data-testid="btn-place-catalog-speaker-m-la"]').click();
  await expect(frame.locator('[data-testid="wss-gll-boxtype-modal"]')).toBeVisible();
  await frame.locator('[data-testid="gll-boxtype-option-0"]').click();
  await frame.locator('[data-testid="btn-confirm-gll-boxtype"]').click();
  await expect(frame.locator('[data-testid="packed-counter-m-la"]')).toContainText('2 / 2');
  await expect(frame.locator('[data-testid="packed-counter-m-la"]')).toHaveAttribute(
    'data-status',
    'matched',
  );

  await frame.locator('[data-testid="btn-place-catalog-speaker-m-sub"]').click();
  await expect(frame.locator('[data-testid="packed-counter-m-sub"]')).toContainText('1 / 1');

  // 3. Save to StageManifest -> verifies PUT /documents/:docId succeeds
  const savePutPromise = page.waitForResponse(
    (res) =>
      res.url().includes('/api/events/ev-two-origin-ss/documents/') &&
      res.request().method() === 'PUT',
  );
  await frame.locator('[data-testid="wss-embed-save-btn"]').click();
  const savePutRes = await savePutPromise;
  expect(savePutRes.status()).toBe(200);
  await expect(page.locator('[data-testid="embed-dirty-badge"]')).toHaveCount(0);

  // 4. Plan & Readiness -> max(stageplot, speakersim) reconciliation:
  // m-la (pa_speakers): max(1, 2) = 2 -> OK; m-sub (subwoofers): max(3, 1) = 3 -> Short 2
  let wssNavigationsDuringReconcile = 0;
  page.on('framenavigated', (f) => {
    if (f !== page.mainFrame() && f.url().startsWith(wssOrigin)) {
      wssNavigationsDuringReconcile += 1;
    }
  });

  await page.getByRole('tab', { name: 'Plan & Readiness' }).click();
  const demandsBlock = page.locator('[data-testid="embedded-model-demands"]');
  await expect(demandsBlock).toContainText('SoundTools LineArray');
  await expect(demandsBlock).toContainText('Planned 2 / 2 needed · Group: PA Speakers');
  await expect(demandsBlock).toContainText('QSC KS118 Sub');
  await expect(demandsBlock).toContainText('Planned 1 / 3 needed · Group: Subwoofers');
  await expect(demandsBlock).toContainText('Short 2');

  await demandsBlock.getByRole('button', { name: '+ Add 2 to Event' }).click();
  await expect(demandsBlock.getByRole('button', { name: /\+ Add/ })).toHaveCount(0);

  // Switch back to Acoustic Sim -> catalog-updated pushed live without reloading iframe
  await page.getByRole('tab', { name: 'Acoustic Sim' }).click();
  expect(wssNavigationsDuringReconcile).toBe(0);
  await expect(frame.locator('[data-testid="wss-event-speakers-panel"]')).toBeVisible();
  await expect(frame.locator('[data-testid="packed-counter-m-sub"]')).toContainText('1 / 3');

  // 5. Public Share View renders real WebSpeakerSim plotSvgs
  await page.getByRole('button', { name: 'Share Link' }).click();
  await page.getByRole('button', { name: 'Create & Copy Link' }).click();
  const shareUrl = await page.locator('sm-share-link-modal input[readonly]').inputValue();
  expect(shareUrl).toContain('/share/sm_share_');
  await page.locator('sm-share-link-modal').getByRole('button', { name: 'Done' }).click();

  const sharePage = await context.newPage();
  await sharePage.goto(shareUrl);
  const shareSvgImg = sharePage.locator('sm-share-view img.embedded-svg-img').first();
  await expect(shareSvgImg).toBeVisible();
  await expect(shareSvgImg).toHaveAttribute('src', /^blob:/);
  await sharePage.close();

  // 5b. In-embed WebSpeakerSim document switching: create, select, rename, Fullscreen, delete
  await frame.locator('[data-testid="wss-embed-doc-add"]').click();
  await expect(page.getByRole('heading', { name: 'Add Acoustic Sim' })).toBeVisible();
  await page.locator('#ed-new-label').fill('Balcony Delay Sim');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(frame.locator('[data-testid="wss-embed-doc-switcher"]')).toContainText(
    'Balcony Delay Sim',
    { timeout: 15_000 },
  );
  await expect(page.locator('.ed-doc-bar')).toHaveCount(0);

  await frame.locator('[data-testid="wss-embed-doc-more"]').click();
  await frame.locator('[data-testid="wss-embed-doc-rename"]').click();
  await expect(page.getByRole('heading', { name: 'Rename Acoustic Sim' })).toBeVisible();
  await page.locator('#ed-rename-label').fill('Balcony Fill Sim');
  await page.getByRole('button', { name: 'Save Name' }).click();
  await expect(frame.locator('[data-testid="wss-embed-doc-switcher"]')).toContainText(
    'Balcony Fill Sim',
  );

  await frame.locator('[data-testid="wss-embed-fullscreen-btn"]').click();
  await expect(page.locator('sm-embed-app-frame .embed-shell.is-fullscreen')).toBeVisible();
  await frame.locator('[data-testid="wss-embed-doc-switcher"]').click();
  await frame
    .locator('[data-testid^="wss-embed-doc-option-"]', { hasText: 'PA Acoustic Sim' })
    .click();
  await expect(frame.locator('[data-testid="wss-embed-doc-switcher"]')).toContainText(
    'PA Acoustic Sim',
    { timeout: 15_000 },
  );
  await page.keyboard.press('Escape');
  await expect(page.locator('sm-embed-app-frame .embed-shell.is-fullscreen')).toBeHidden();

  await frame.locator('[data-testid="wss-embed-doc-switcher"]').click();
  await frame
    .locator('[data-testid^="wss-embed-doc-option-"]', { hasText: 'Balcony Fill Sim' })
    .click();
  await expect(frame.locator('[data-testid="wss-embed-doc-switcher"]')).toContainText(
    'Balcony Fill Sim',
    { timeout: 15_000 },
  );
  await frame.locator('[data-testid="wss-embed-doc-more"]').click();
  await frame.locator('[data-testid="wss-embed-doc-delete"]').click();
  await expect(page.getByRole('heading', { name: 'Delete Acoustic Sim?' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(frame.locator('[data-testid="wss-embed-doc-switcher"]')).toContainText(
    'PA Acoustic Sim',
    { timeout: 15_000 },
  );

  // 6. Model Detail .gll ?view=speaker-card + admin Apply Specs to Model -> caches metadata.acousticSummary
  await page.getByRole('button', { name: /Catalog \(Models\)/ }).click();
  await page.getByText('SoundTools LineArray', { exact: true }).click();
  await page.getByRole('tab', { name: /Files & Acoustics/ }).click();

  const liveCard = page.locator('[data-testid="model-acoustics-live"]');
  await expect(liveCard).toBeVisible();
  await expect(liveCard.locator('iframe')).toHaveAttribute('src', /view=speaker-card/);

  const cardFrame = liveCard.frameLocator('iframe');
  const cardView = cardFrame.locator('[data-testid="speaker-card-view"]');
  await expect(cardView).toBeVisible({ timeout: 15_000 });
  await expect(cardFrame.locator('[data-testid="speaker-card-boxtype-select"]')).toBeVisible();
  await expect(cardView).toContainText('80° × 15°');

  await cardFrame.locator('[data-testid="speaker-card-boxtype-select"]').selectOption('1');
  await expect(cardView).toContainText('110° × 20°');

  const attPatchPromise = page.waitForResponse(
    (res) =>
      res.url().includes(`/api/attachments/${gllAttId}`) && res.request().method() === 'PATCH',
  );
  await cardFrame.locator('[data-testid="btn-apply-model-specs"]').click();
  const attPatchRes = await attPatchPromise;
  expect(attPatchRes.status()).toBe(200);
  await expect(cardFrame.locator('[data-testid="speaker-card-apply-status"]')).toContainText(
    'Cached on attachment',
  );

  const modelData = await page.evaluate(async () => {
    const res = await fetch('/api/models/m-la');
    return (await res.json()) as {
      model: { specs: Record<string, unknown> };
      attachments: Array<{
        id: string;
        metadata: {
          acousticSummary?: { nominalDispersionDeg?: { horizontal: number; vertical: number } };
        };
      }>;
    };
  });
  expect(modelData.model.specs.coverageHorizontalDeg).toBe(110);
  expect(modelData.model.specs.coverageVerticalDeg).toBe(20);
  expect(
    modelData.attachments.find((a) => a.id === gllAttId)?.metadata.acousticSummary
      ?.nominalDispersionDeg,
  ).toEqual({ horizontal: 110, vertical: 20 });

  // 7. Pin event offline after caching acousticSummary -> go offline -> verify Model Detail offline card
  await page.getByRole('button', { name: /^Events/ }).click();
  await page.getByText('Cross-Origin Acoustic Fest', { exact: true }).click();
  await page.getByRole('button', { name: 'More event actions' }).click();
  await page.getByRole('button', { name: 'Pin Offline' }).click();
  await page.getByRole('button', { name: 'More event actions' }).click();
  await expect(page.getByRole('button', { name: '✓ Pinned Offline' })).toBeVisible();

  await context.setOffline(true);
  await page.getByRole('button', { name: /Catalog \(Models\)/ }).click();
  await page.getByText('SoundTools LineArray', { exact: true }).click();
  await page.getByRole('tab', { name: /Files & Acoustics/ }).click();

  const offlineCard = page.locator('[data-testid="model-acoustics-offline"]');
  await expect(offlineCard).toBeVisible();
  await expect(offlineCard.locator('sbus-speaker-acoustics-card')).toContainText('110° × 20°');
  await expect(offlineCard.getByRole('button', { name: 'Apply Specs to Model' })).toHaveCount(0);
  await context.setOffline(false);
});
