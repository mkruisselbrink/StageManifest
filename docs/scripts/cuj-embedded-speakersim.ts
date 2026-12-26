// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated verification & Retina screenshot steps for Embedded WebSpeakerSim
 * (Event Detail Acoustic Sim tab with live `.gll` streaming, `max()` PA/sub
 * readiness reconciliation, and offline `plotSvgs` fallback; Model Detail
 * multi-box `.gll` `?view=speaker-card`, admin `Apply Specs to Model` summary
 * caching, Mode 2 unconfigured fallback, and Mode 3 offline read-only fallback).
 */

import type { AcousticProfileSummary } from '@stagemanifest/core';
import { expect, type BrowserContext } from '@playwright/test';
import type { CujRunnerContext } from './cuj-inventory.js';
import type { CujDomainSuiteDoc } from './cuj-spec.js';

type GllOp = number | string | Uint8Array | readonly number[];
const u16 = (v: number) => [v & 0xff, (v >> 8) & 0xff];
const numBuf = (sz: number, fn: (dv: DataView) => void): number[] => {
  const b = new ArrayBuffer(sz);
  fn(new DataView(b));
  return Array.from(new Uint8Array(b));
};
const i32 = (v: number) => numBuf(4, (dv) => dv.setInt32(0, v, true));
const f64 = (v: number) => numBuf(8, (dv) => dv.setFloat64(0, v, true));
const gstr = (s: string) => Uint8Array.from([...u16(s.length), ...new TextEncoder().encode(s)]);
const z = (n: number) => new Array<number>(n).fill(0);
const pack = (parts: readonly GllOp[]): Uint8Array => {
  const out: number[] = [];
  for (const p of parts) {
    if (typeof p === 'number') out.push(p & 0xff);
    else if (typeof p === 'string') {
      for (let i = 0; i < p.length; i++) out.push(p.charCodeAt(i) & 0xff);
    } else for (let i = 0; i < p.length; i++) out.push(p[i]! & 0xff);
  }
  return Uint8Array.from(out);
};
const blk = (parts: readonly GllOp[]): Uint8Array => {
  const body = pack(parts);
  return pack([i32(body.byteLength + 4), body]);
};
const objBuf = (items: readonly Uint8Array[]): Uint8Array =>
  items.length === 0 ? pack([i32(0)]) : blk([z(4), i32(items.length), ...items]);
const tfBlock = (levelDb: readonly number[]): Uint8Array => {
  const rec = (vals: Int16Array) => {
    const raw: number[] = [];
    for (let i = 0; i < vals.length; i++) raw.push(vals[i]! & 0xff, (vals[i]! >> 8) & 0xff);
    return blk([z(8), i32(vals.length), raw]);
  };
  const lvl = Int16Array.from(levelDb.map((v) => Math.round(v / 0.01)));
  const seq = blk([z(4), rec(lvl), rec(new Int16Array(levelDb.length))]);
  return blk([z(4), i32(3), f64(50), i32(levelDb.length), seq, z(8)]);
};

/**
 * Builds a valid structured `EASE_GLL` v6 binary buffer with two selectable BoxTypes
 * (`LineArray 80x15` and `LineArray 110x20`) for `.gll` upload & `view=speaker-card` verification.
 */
export function buildSampleMultiBoxGllBuffer(
  sys = 'SoundTools LineArray 100',
  mfr = 'SoundTools Pro',
): Buffer {
  const nBands = 26;
  const onAxis = Array.from({ length: nBands }, (_, b) => {
    const f = 50 * Math.pow(2, b / 3);
    const lf = f < 80 ? -3 * ((80 - f) / 30) : 0;
    const hf = f > 10000 ? -2.5 * ((f - 10000) / 6000) : 0;
    return 99.5 + lf + hf;
  });
  const responses = Array.from({ length: 11 }, (_, idx) =>
    tfBlock(
      Array.from({ length: nBands }, (__, b) => {
        const fs = Math.min(1.2, Math.max(0.45, b / 14));
        if (idx === 0) return 0;
        if (idx === 4) return -24 * fs;
        const t = idx <= 3 ? [-11, -21, -26] : idx <= 7 ? [-5.5, -14.5, -22] : [-2, -9.5, -19];
        return t[idx <= 3 ? idx - 1 : idx <= 7 ? idx - 5 : idx - 8]! * fs;
      }),
    ),
  );
  const res = blk([z(4), i32(1), z(4), f64(45), f64(45)]);
  const balloon = blk([u16(1), z(6), res, i32(11), ...responses]);
  const defTail = pack([f64(50), f64(18000), i32(1), balloon, z(4), f64(100), tfBlock(onAxis)]);
  const defBlock = blk([u16(4), z(2), gstr('Driver'), gstr(mfr), gstr('Driver'), defTail]);
  const vtx = (x: number, y: number, c: number) => blk([z(8), f64(x), f64(y), f64(c), gstr(''), 0]);
  const geom = blk([z(16), objBuf([vtx(-150, -250, -150), vtx(150, 250, 150)]), objBuf([])]);
  const place = objBuf([blk([z(4), gstr('sd-main'), z(48), gstr('Driver'), gstr('p1')])]);
  const inConns = blk([blk([z(4), gstr('In'), gstr('ic'), objBuf([])])]);
  const boxes = (
    [
      ['LineArray 80x15', 'bx-a', 80, 15],
      ['LineArray 110x20', 'bx-b', 110, 20],
    ] as const
  ).map(([lbl, key, h, v]) =>
    blk([z(2), u16(1), gstr(lbl), gstr(key), place, inConns, geom, z(72), f64(18), f64(v), f64(h)]),
  );
  const sdList = objBuf([blk([z(4), gstr('sd-main'), defBlock])]);
  const dbBlock = blk([z(2), u16(3), z(12), objBuf(boxes), z(12), sdList, z(4), objBuf([])]);
  const meta = pack([gstr(mfr), gstr(sys), gstr(''), gstr(''), gstr(''), gstr('')]);
  const genSys = blk([
    z(2),
    u16(1),
    gstr(sys),
    f64(2),
    gstr('sys-mb'),
    z(4),
    meta,
    z(4),
    dbBlock,
    z(4),
  ]);
  return Buffer.from(
    pack([
      'EGLL',
      z(4),
      gstr('EASE_GLL'),
      u16(6),
      z(2),
      [1, 2, 3, 4],
      i32(4),
      [1, 2, 3, 4],
      genSys,
    ]),
  );
}

/** Builds a valid `.wss-speaker.json` v1 payload for a catalog subwoofer model. */
export function buildSampleWssSubwooferJson(): string {
  const freqs = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const polars = [0, 30, 60, 90, 120, 150, 180];
  const attenuationDb = freqs.flatMap(() =>
    [0, 90, 180, 270].flatMap(() =>
      polars.map((p) => -Math.min(3, Number(((p / 180) * 2).toFixed(1)))),
    ),
  );
  return JSON.stringify({
    format: 'wss-speaker-v1',
    id: 'qsc-ks118',
    name: 'QSC KS118 Powered Sub',
    manufacturer: 'QSC',
    category: 'subwoofer',
    dimensionsMeters: { width: 0.58, height: 0.64, depth: 0.78 },
    acousticCenterOffset: { x: 0, y: 0, z: 0 },
    nominalDispersionDeg: { horizontal: 360, vertical: 360 },
    passbandHz: { low3dB: 35, high3dB: 110 },
    sensitivity1W1mDbSpl: 99,
    maxContinuousSpl1mDb: 136,
    balloon: {
      frequenciesHz: freqs,
      symmetry: 'quadrant',
      polarAnglesDeg: polars,
      meridianAnglesDeg: [0, 90, 180, 270],
      onAxisMagDb: freqs.map((f) => (f <= 100 ? 0 : -24)),
      onAxisPhaseRad: freqs.map(() => 0),
      attenuationDb,
    },
  });
}

const ARENA_SIM_SVG_COLOR =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 380"><rect width="720" height="380" fill="#0f172a"/><rect x="44" y="34" width="632" height="312" rx="8" fill="#1e293b" stroke="#334155"/><rect x="110" y="54" width="500" height="64" rx="4" fill="#334155"/><text x="360" y="90" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#f8fafc">MAIN ARENA STAGE (40 ft x 28 ft)</text><ellipse cx="360" cy="236" rx="230" ry="86" fill="#0284c7" fill-opacity="0.28" stroke="#38bdf8" stroke-width="2"/><ellipse cx="360" cy="212" rx="160" ry="56" fill="#22c55e" fill-opacity="0.24" stroke="#4ade80" stroke-width="1.5"/><circle cx="150" cy="116" r="10" fill="#38bdf8"/><text x="150" y="142" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#e2e8f0">LineArray L (110x20)</text><circle cx="570" cy="116" r="10" fill="#38bdf8"/><text x="570" y="142" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#e2e8f0">LineArray R (110x20)</text><rect x="292" y="110" width="136" height="22" rx="4" fill="#f59e0b"/><text x="360" y="125" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#0f172a">2x KS118 Sub Array</text><text x="360" y="330" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#cbd5e1">Audience SPL Coverage: 102.4 dB Mean</text></svg>';

const mkSummary = (
  appKind: 'stageplot' | 'speakersim',
  title: string,
  linkedModelDemands: Array<{
    modelId: string;
    modelName: string;
    quantity: number;
    domainGroup: string;
  }>,
) =>
  JSON.stringify({
    schemaVersion: 1,
    appKind,
    generatorVersion: 1,
    title,
    linkedModelDemands,
    cableRunDemands: [],
    capabilityDemands: [],
    preflight: { errorCount: 0, warningCount: 0, highlights: [] },
    unlinkedAdvisories: [],
  });

const FALLBACK_LINEARRAY_SUMMARY: AcousticProfileSummary = {
  summaryVersion: 1,
  speakerId: 'sys-mb-box-1',
  name: 'LineArray 110x20',
  manufacturer: 'SoundTools Pro',
  category: 'point-source',
  symmetry: 'quadrant',
  dimensionsMeters: { width: 0.56, height: 0.32, depth: 0.44 },
  nominalDispersionDeg: { horizontal: 110, vertical: 20 },
  passbandHz: { low3dB: 50, high3dB: 16000 },
  sensitivity1W1mDbSpl: 100,
  maxContinuousSpl1mDb: 136,
  onAxis: { frequenciesHz: [50, 100, 250, 1000, 4000, 16000], magDb: [-3, 0, 0, 0, 0, -2.5] },
  horizontalPolar: [
    {
      frequencyHz: 2000,
      anglesDeg: [-180, -90, 0, 90, 180],
      attenuationDb: [-24, -14, 0, -14, -24],
    },
  ],
  verticalPolar: [
    {
      frequencyHz: 2000,
      anglesDeg: [-180, -90, 0, 90, 180],
      attenuationDb: [-24, -21, 0, -21, -24],
    },
  ],
};

/** Co-located CUJ documentation spec rendered to `docs/cujs/embedded-speakersim.md`. */
export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'embedded-speakersim',
  title: 'Embedded WebSpeakerSim Studio, Domain-Grouped Readiness & Model Speaker Cards',
  summary:
    'Event Detail Acoustic Sim workspace with live `.gll` binary streaming and BoxType selection, cross-app `max()` PA/subwoofer readiness reconciliation, offline `plotSvgs` preview fallback, Model Detail `?view=speaker-card` multi-box `.gll` inspection with admin `Apply Specs to Model` summary caching, and Mode 2 / Mode 3 `<sbus-speaker-acoustics-card>` fallbacks.',
  scriptPath: 'docs/scripts/cuj-embedded-speakersim.ts',
  journeys: [
    {
      id: 'CUJ-24',
      title:
        'Event Detail Acoustic Sim Tab, `.gll` Streaming, `max()` PA/Sub Reconciliation & Offline Fallback',
      routes: '`/events/:id?tab=speakersim` & `?tab=plan`',
      steps: [
        '**Live Acoustic Sim (`?tab=speakersim`):** Open `Arena Tour Soundcheck` → **Acoustic Sim** (flex-fill `100dvh` desktop workspace with zero outer page scrollbar and hidden outer doc bar while connected), click **`+ Create Acoustic Sim`**, verify the in-embed `[PA Acoustic Sim ▾] [+] [⋯]` switcher and Fullscreen mode, stream `ev-linearray.gll` into **Event Speakers**, select multi-box `LineArray 110x20` (`gll-boxtype-option-1`) twice (`2 / 2`), place `QSC KS118 Powered Sub` twice (`2 / 1`), and click **Save to StageManifest** (or verify the fallback outer doc bar and stored `plotSvgs` when `SPEAKERSIM_APP_URL` is unconfigured).',
        '**Domain-Grouped `max()` PA/Sub Reconciliation:** Switch to **Plan & Readiness** confirming `Stage Plot & Acoustic Sim Model Demands` reconciles `SoundTools LineArray 100` across `stageplot` (2) and `speakersim` (2) via `max(2, 2) = 2` (`OK`, never double-counted to 4) and reconciles `QSC KS118 Powered Sub` via `max(1, 2) = 2` (`Short 1`); click **`+ Add 1 to Event`** to resolve the shortfall.',
        '**Offline Fallback Outer Doc Bar & `plotSvgs` Preview:** Pin the event offline via **⋯ → Pin Offline**, switch offline, return to **Acoustic Sim**, and confirm the compact fallback outer doc bar (`⋯` options with `Rev N` / `Rename Sim` / `Delete Sim`) appears alongside stored `derivedExports.plotSvgs` (`<img src="blob:...">`) with `"Offline preview — connect once to load the interactive Acoustic Sim editor"`.',
      ],
      shots: [
        {
          shot: 'cuj24-embedded-speakersim-studio',
          caption:
            'CUJ-24a Flex-Fill Event Detail Acoustic Sim Tab with In-Embed PA Acoustic Sim ▾ / + / ⋯ Switcher & Placed LineArray .gll',
        },
        {
          shot: 'cuj24-speakersim-readiness-reconciliation',
          caption: 'CUJ-24b Plan & Readiness max() PA & Subwoofer Domain-Grouped Reconciliation',
        },
        {
          shot: 'cuj24-speakersim-offline-fallback',
          caption:
            'CUJ-24c Event Acoustic Sim Offline Fallback Outer Doc Bar & Stored plotSvgs Preview',
        },
      ],
    },
    {
      id: 'CUJ-25',
      title:
        'Model Detail Multi-Box `.gll` Speaker Card, Summary Caching & Mode 2 / Mode 3 Fallbacks',
      routes: '`/models/:id?tab=files`',
      steps: [
        '**Mode 1 Live `?view=speaker-card` & Admin `Apply Specs to Model`:** Open `SoundTools LineArray 100` → **Files & Acoustics**, verify `<sm-model-acoustics-card>` mounts the live `?embed=1&view=speaker-card` iframe, switch **GLL BoxType** from `LineArray 80x15` (`80° × 15°`) to `LineArray 110x20` (`110° × 20°`), click **Apply Specs to Model**, and verify both `specs_json` (`110` × `20`) and `attachments.metadata_json.acousticSummary` persist in SQLite.',
        '**Mode 2 Unconfigured `<sbus-speaker-acoustics-card>` Fallback:** With `SPEAKERSIM_APP_URL` unconfigured on the model response, verify `<sm-model-acoustics-card>` renders `<sbus-speaker-acoustics-card>` directly on the host DOM with the slotted admin **Apply Specs to Model** button.',
        '**Mode 3 Offline Read-Only `<sbus-speaker-acoustics-card>` Fallback:** Refresh the pinned event offline bundle, switch offline, navigate to `SoundTools LineArray 100` → **Files & Acoustics**, and verify `<sbus-speaker-acoustics-card>` renders read-only plots without **Apply Specs to Model**.',
      ],
      shots: [
        {
          shot: 'cuj25-model-speaker-card-live',
          caption: 'CUJ-25a Model Detail Live Multi-Box .gll ?view=speaker-card Preview',
        },
        {
          shot: 'cuj25-model-acoustics-mode2-fallback',
          caption:
            'CUJ-25b Mode 2 Unconfigured <sbus-speaker-acoustics-card> Fallback with Apply Button',
        },
        {
          shot: 'cuj25-model-acoustics-mode3-offline',
          caption:
            'CUJ-25c Mode 3 Offline Read-Only <sbus-speaker-acoustics-card> Fallback (No Apply Button)',
        },
      ],
    },
  ],
};

/** Executes CUJ-24 and CUJ-25 with live WebSpeakerSim integration and Mode 2/3 fallbacks. */
export async function runEmbeddedSpeakerSimJourneys(
  c: CujRunnerContext,
  ctx: BrowserContext,
): Promise<void> {
  const { page, baseUrl, db, hasLiveWebSpeakerSim, snap, snapFull } = c;
  const now = new Date().toISOString();
  const dismissToasts = async () => {
    const closeBtn = page.getByRole('button', { name: 'Close notification' });
    while ((await closeBtn.count()) > 0 && (await closeBtn.first().isVisible()))
      await closeBtn.first().click();
    await page.mouse.move(0, 0);
  };
  const upload = async (m: string, k: string, name: string, mimeType: string, buffer: Buffer) => {
    await page.goto(`${baseUrl}/models/${m}?tab=files`);
    await page.getByLabel('Attachment kind').selectOption(k);
    await page.locator('input[type="file"]').setInputFiles({ name, mimeType, buffer });
    await page.getByText(name, { exact: true }).waitFor();
  };

  db.run(
    `INSERT OR IGNORE INTO item_models (id, slug, name, model_number, manufacturer_id, category_id, tracking_mode, is_container, default_replacement_cost_cents, weight_grams, specs_json, ports_json, requirements_json, provides_json, created_at, updated_at) VALUES
      ('mod-line-array', 'soundtools-linearray-100', 'SoundTools LineArray 100', 'LA-100', 'mfr-ev', 'cat-spk', 'serialized', 0, 249900, 18000, '{"schemaVersion":1,"role":"main","powered":true,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}'),
      ('mod-sub-ks118', 'qsc-ks118-sub', 'QSC KS118 Powered Sub', 'KS118', 'mfr-ev', 'cat-spk', 'serialized', 0, 169900, 47000, '{"schemaVersion":1,"role":"sub","powered":true,"custom":{}}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '{"schemaVersion":1,"items":[]}', '${now}', '${now}')`,
  );
  db.run(
    `INSERT OR IGNORE INTO asset_units (id, model_id, asset_tag, name, home_location_id, status, spec_overrides_json, created_at, updated_at) VALUES
      ('u-la-1', 'mod-line-array', 'LA-001', 'LineArray #1', 'loc-shop', 'available', '{"schemaVersion":1,"custom":{}}', '${now}', '${now}'),
      ('u-la-2', 'mod-line-array', 'LA-002', 'LineArray #2', 'loc-shop', 'available', '{"schemaVersion":1,"custom":{}}', '${now}', '${now}'),
      ('u-sub-1', 'mod-sub-ks118', 'SUB-001', 'KS118 #1', 'loc-shop', 'available', '{"schemaVersion":1,"custom":{}}', '${now}', '${now}'),
      ('u-sub-2', 'mod-sub-ks118', 'SUB-002', 'KS118 #2', 'loc-shop', 'available', '{"schemaVersion":1,"custom":{}}', '${now}', '${now}')`,
  );
  db.run(
    `INSERT OR IGNORE INTO events (id, name, event_kind, venue, address, client, contact_name, contact_phone, crew_notes, start_at, end_at, status, created_at, updated_at)
     VALUES ('evt-arena-sim', 'Arena Tour Soundcheck', 'gig', 'Metro Arena', '100 Arena Way', 'Live Sound Group', 'Dana Park', '555-0244', 'Dual LineArray mains + sub array.', '2026-09-10T17:00:00.000Z', '2026-09-11T04:00:00.000Z', 'planned', '${now}', '${now}')`,
  );
  db.run(
    `INSERT OR IGNORE INTO event_items (id, event_id, model_id, quantity, source, created_at) VALUES ('ei-arena-la', 'evt-arena-sim', 'mod-line-array', 2, 'manual', '${now}'), ('ei-arena-sub', 'evt-arena-sim', 'mod-sub-ks118', 1, 'manual', '${now}')`,
  );
  const companionPlotSummary = mkSummary('stageplot', 'Main Arena Stage Plot', [
    {
      modelId: 'mod-line-array',
      modelName: 'SoundTools LineArray 100',
      quantity: 2,
      domainGroup: 'pa_speakers',
    },
    {
      modelId: 'mod-sub-ks118',
      modelName: 'QSC KS118 Powered Sub',
      quantity: 1,
      domainGroup: 'subwoofers',
    },
  ]);
  db.run(
    `INSERT OR IGNORE INTO event_embedded_documents (id, event_id, app_kind, label, sort_order, revision, document_json, document_sha256, summary_json, summary_sha256, derived_exports_json, updated_by_user_id, updated_at)
     VALUES ('doc-arena-plot', 'evt-arena-sim', 'stageplot', 'Main Arena Plot', 0, 1, '{"format":"stage-plot-v1","schemaVersion":1,"stage":{"widthFt":40,"depthFt":28}}', 'sha-arena-plot', ?, 'sha-arena-plot-sum', NULL, NULL, '${now}')`,
    companionPlotSummary,
  );

  await upload(
    'mod-line-array',
    'gll_data',
    'ev-linearray.gll',
    'application/octet-stream',
    buildSampleMultiBoxGllBuffer(),
  );
  await upload(
    'mod-sub-ks118',
    'wss_speaker',
    'ks118.wss-speaker.json',
    'application/json',
    Buffer.from(buildSampleWssSubwooferJson(), 'utf-8'),
  );

  await page.goto(`${baseUrl}/events/evt-arena-sim?tab=speakersim`);
  await page.getByRole('button', { name: '+ Create Acoustic Sim' }).click();
  if (hasLiveWebSpeakerSim) {
    const frame = page.frameLocator('sm-embed-app-frame iframe');
    const tid = (id: string) => frame.locator(`[data-testid="${id}"]`);
    await tid('wss-embed-save-btn').waitFor({ timeout: 15_000 });
    await tid('tab-event-speakers').click();
    await expect(tid('packed-counter-mod-line-array')).toContainText('0 / 2');
    for (const cnt of ['1 / 2', '2 / 2']) {
      await tid('btn-place-catalog-speaker-mod-line-array').click();
      await expect(tid('wss-gll-boxtype-modal')).toBeVisible();
      await tid('gll-boxtype-option-1').click();
      await tid('btn-confirm-gll-boxtype').click();
      await expect(tid('packed-counter-mod-line-array')).toContainText(cnt);
    }
    await tid('btn-place-catalog-speaker-mod-sub-ks118').click();
    await expect(tid('packed-counter-mod-sub-ks118')).toContainText('1 / 1');
    await tid('btn-place-catalog-speaker-mod-sub-ks118').click();
    await expect(tid('packed-counter-mod-sub-ks118')).toContainText('2 / 1');
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/api/events/evt-arena-sim/documents/') &&
          r.request().method() === 'PUT',
      ),
      tid('wss-embed-save-btn').click(),
    ]);

    // Verify flex-fill (zero outer page scrollbar), hidden outer doc bar, and in-embed switcher + Fullscreen
    await expect(page.locator('sm-event-embedded-doc-host .ed-doc-bar')).toHaveCount(0);
    const hasOuterScroll = await page.evaluate(
      () => document.documentElement.scrollHeight > window.innerHeight + 2,
    );
    expect(hasOuterScroll).toBe(false);
    await expect(tid('wss-embed-doc-switcher')).toContainText('PA Acoustic Sim');
    await expect(tid('wss-embed-doc-add')).toBeVisible();
    await expect(tid('wss-embed-doc-more')).toBeVisible();

    await tid('wss-embed-doc-add').click();
    await page.locator('#ed-new-label').fill('Delay Tower Sim');
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(tid('wss-embed-doc-switcher')).toContainText('Delay Tower Sim', {
      timeout: 15_000,
    });
    await tid('wss-embed-doc-switcher').click();
    await frame
      .locator('[data-testid^="wss-embed-doc-option-"]')
      .filter({ hasText: 'PA Acoustic Sim' })
      .click();
    await expect(tid('wss-embed-doc-switcher')).toContainText('PA Acoustic Sim', {
      timeout: 15_000,
    });
    await tid('wss-embed-fullscreen-btn').click();
    await expect(
      page.locator('sm-event-embedded-doc-host sm-embed-app-frame .embed-shell.is-fullscreen'),
    ).toBeVisible();
    await expect(tid('wss-embed-doc-switcher')).toContainText('PA Acoustic Sim');
    await tid('wss-embed-fullscreen-btn').click();
    await expect(
      page.locator('sm-event-embedded-doc-host sm-embed-app-frame .embed-shell.is-fullscreen'),
    ).toHaveCount(0);
  } else {
    await expect(page.locator('[data-testid="embed-unconfigured"]')).toBeVisible();
    const simSummary = mkSummary('speakersim', 'PA Acoustic Sim', [
      {
        modelId: 'mod-line-array',
        modelName: 'SoundTools LineArray 100',
        quantity: 2,
        domainGroup: 'pa_speakers',
      },
      {
        modelId: 'mod-sub-ks118',
        modelName: 'QSC KS118 Powered Sub',
        quantity: 2,
        domainGroup: 'subwoofers',
      },
    ]);
    const simDerived = JSON.stringify({
      schemaVersion: 1,
      plotSvgs: [
        {
          actId: 'sim-main',
          actName: 'PA Acoustic Sim',
          colorMode: 'print_color',
          svg: ARENA_SIM_SVG_COLOR,
        },
      ],
    });
    db.run(
      `UPDATE event_embedded_documents SET summary_json = ?, derived_exports_json = ? WHERE event_id = 'evt-arena-sim' AND app_kind = 'speakersim'`,
      simSummary,
      simDerived,
    );
    await page.goto(`${baseUrl}/events/evt-arena-sim?tab=speakersim`);
    await page.locator('sm-embed-app-frame img.embedded-svg-img').first().waitFor();
  }
  await dismissToasts();
  await snap('cuj24-embedded-speakersim-studio');

  await page.getByRole('tab', { name: 'Plan & Readiness' }).click();
  const demands = page.locator('[data-testid="embedded-model-demands"]');
  await expect(demands).toContainText('SoundTools LineArray 100');
  await expect(demands).toContainText('Planned 2 / 2 needed');
  await expect(demands).toContainText('QSC KS118 Powered Sub');
  await expect(demands).toContainText('Planned 1 / 2 needed');
  await expect(demands).toContainText('Short 1');
  await dismissToasts();
  await snapFull('cuj24-speakersim-readiness-reconciliation');
  await demands.getByRole('button', { name: '+ Add 1 to Event' }).click();
  await expect(demands.locator('.item-row', { hasText: 'QSC KS118 Powered Sub' })).toContainText(
    'OK',
  );

  await page.getByRole('button', { name: 'More event actions' }).click();
  await page.getByRole('button', { name: 'Pin Offline', exact: true }).click();
  await page
    .getByRole('region', { name: 'Notifications' })
    .getByText('Pinned read-only venue bundle offline')
    .waitFor();
  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.getByRole('tab', { name: 'Acoustic Sim' }).click();
  await expect(page.getByText(/Offline — Read-Only Venue Mode/)).toBeVisible();
  await expect(page.locator('sm-event-embedded-doc-host .ed-doc-bar')).toBeVisible();
  await expect(
    page.locator('sm-event-embedded-doc-host .ed-doc-bar').getByRole('button', {
      name: 'Acoustic Sim options',
    }),
  ).toBeVisible();
  await expect(
    page.getByText('Offline preview — connect once to load the interactive Acoustic Sim editor'),
  ).toBeVisible();
  await expect(page.locator('sm-embed-app-frame img.embedded-svg-img').first()).toBeVisible();
  await dismissToasts();
  await snap('cuj24-speakersim-offline-fallback');
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(200);

  // CUJ-25: Model Detail .gll Multi-Box view=speaker-card & Mode 2 / Mode 3 Fallbacks
  const card = page.locator('sm-model-acoustics-card');
  await page.goto(`${baseUrl}/models/mod-line-array?tab=files`);
  if (hasLiveWebSpeakerSim) {
    const cf = page.frameLocator('sm-model-acoustics-card iframe');
    const cardView = cf.locator('[data-testid="speaker-card-view"]');
    await expect(cardView).toBeVisible({ timeout: 15_000 });
    const boxSelect = cf.locator('[data-testid="speaker-card-boxtype-select"]');
    await expect(boxSelect).toBeVisible();
    await expect(cardView).toContainText('80° × 15°');
    await boxSelect.selectOption('1');
    await expect(cardView).toContainText('110° × 20°');
    await dismissToasts();
    await snap('cuj25-model-speaker-card-live');
    await cf.locator('[data-testid="btn-apply-model-specs"]').click();
    await expect(cf.locator('[data-testid="speaker-card-apply-status"]')).toContainText(
      'Cached on attachment',
    );
    const specs = JSON.parse(
      db.get<{ specs_json: string }>(
        `SELECT specs_json FROM item_models WHERE id = 'mod-line-array'`,
      )!.specs_json,
    ) as { coverageHorizontalDeg?: number; coverageVerticalDeg?: number };
    expect(specs.coverageHorizontalDeg).toBe(110);
    expect(specs.coverageVerticalDeg).toBe(20);
    const meta = JSON.parse(
      db.get<{ metadata_json: string }>(
        `SELECT metadata_json FROM attachments WHERE entity_id = 'mod-line-array' AND kind = 'gll_data' LIMIT 1`,
      )!.metadata_json,
    ) as { acousticSummary?: { nominalDispersionDeg?: { horizontal: number; vertical: number } } };
    expect(meta.acousticSummary?.nominalDispersionDeg).toEqual({ horizontal: 110, vertical: 20 });
  } else {
    await expect(page.locator('[data-testid="model-acoustics-notice"]')).toContainText(
      'SPEAKERSIM_APP_URL',
    );
    await snap('cuj25-model-speaker-card-live');
    db.run(
      `UPDATE attachments SET metadata_json = ? WHERE entity_id = 'mod-line-array' AND kind = 'gll_data'`,
      JSON.stringify({ acousticSummary: FALLBACK_LINEARRAY_SUMMARY }),
    );
  }

  await page.route('**/api/models/mod-line-array', async (route) => {
    const resp = await route.fetch();
    const body = (await resp.json()) as Record<string, unknown>;
    await route.fulfill({ response: resp, json: { ...body, speakersimAppUrl: '' } });
  });
  await page.goto(`${baseUrl}/models/mod-line-array?tab=files`);
  await expect(page.locator('[data-testid="model-acoustics-fallback"]')).toBeVisible();
  await expect(card.locator('iframe')).toHaveCount(0);
  await expect(card.locator('sbus-speaker-acoustics-card')).toBeVisible();
  const mode2ApplyBtn = card
    .locator('button[slot="actions"]')
    .filter({ hasText: 'Apply Specs to Model' });
  await expect(mode2ApplyBtn).toBeVisible();
  await dismissToasts();
  await snap('cuj25-model-acoustics-mode2-fallback');
  await mode2ApplyBtn.click();
  await page
    .getByRole('region', { name: 'Notifications' })
    .getByText('Applied acoustic specs to model')
    .waitFor();
  await page.unroute('**/api/models/mod-line-array');

  await page.goto(`${baseUrl}/events/evt-arena-sim`);
  await page.getByRole('button', { name: 'More event actions' }).click();
  await page.getByRole('button', { name: 'Refresh Offline', exact: true }).click();
  await page
    .getByRole('region', { name: 'Notifications' })
    .getByText('Refreshed offline venue bundle')
    .waitFor();
  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page
    .locator('sm-event-gear-list')
    .getByRole('button', { name: 'SoundTools LineArray 100', exact: true })
    .click();
  await page.getByRole('tab', { name: /Files & Acoustics/ }).click();
  await expect(page.locator('[data-testid="model-acoustics-offline"]')).toBeVisible();
  await expect(card.locator('iframe')).toHaveCount(0);
  await expect(card.locator('sbus-speaker-acoustics-card')).toBeVisible();
  await expect(card.locator('button[slot="actions"]')).toHaveCount(0);
  await dismissToasts();
  await snap('cuj25-model-acoustics-mode3-offline');
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(200);
}
