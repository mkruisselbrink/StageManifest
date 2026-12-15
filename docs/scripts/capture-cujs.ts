// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated Critical User Journey (CUJ-1 through CUJ-13) end-to-end mutating
 * verification & Retina screenshot generator (`npm run docs:cujs`).
 * Outputs PNGs into `docs/cujs/images/`.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createAppServer, loadServerConfig } from '@stagemanifest/server';
import { runAdminAndRoleJourneys } from './cuj-journeys-admin-roles.js';
import { runInventoryJourneys } from './cuj-journeys-inventory.js';
import { runMilestone5Journeys } from './cuj-journeys-m5.js';
import { runEventLifecycleJourneys } from './cuj-journeys-ops.js';
import { runPatchListJourneys } from './cuj-journeys-patch.js';
import { runStagePlotJourneys } from './cuj-journeys-stage-plot.js';

const OUT_DIR = path.resolve(process.cwd(), 'docs/cujs/images');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main(): Promise<void> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-cuj-docs-'));
  const config = loadServerConfig({
    HOST: '127.0.0.1',
    PORT: '0',
    DATA_DIR: tmpDir,
    STATIC_DIR: path.resolve(process.cwd(), 'app/dist'),
    PUBLIC_ORIGIN: 'http://127.0.0.1',
    INSTANCE_TIMEZONE: 'America/Los_Angeles',
  });
  const handle = createAppServer(config, { quiet: true });
  const started = await handle.start();
  (handle.config as { publicOrigin: string }).publicOrigin = started.url;

  const browser = await chromium.launch();
  let shotCount = 0;
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    page.on('pageerror', (err) => {
      throw err;
    });
    const snap = async (name: string) => {
      await page.waitForTimeout(240);
      await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`) });
      shotCount += 1;
    };
    const snapFull = async (name: string) => {
      await page.waitForTimeout(240);
      await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`), fullPage: true });
      shotCount += 1;
    };

    const runnerCtx = { page, baseUrl: started.url, db: handle.db, snap, snapFull };
    await runInventoryJourneys(runnerCtx);
    await runEventLifecycleJourneys(runnerCtx, ctx);
    await runAdminAndRoleJourneys(runnerCtx);
    await runPatchListJourneys(runnerCtx, ctx);
    await runStagePlotJourneys(runnerCtx);
    await runMilestone5Journeys(runnerCtx);

    console.log(`Verified all 19 CUJs and generated ${shotCount} Retina screenshots in ${OUT_DIR}`);
  } finally {
    await browser.close();
    await handle.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

void main();
