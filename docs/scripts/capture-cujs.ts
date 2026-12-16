// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated Critical User Journey (CUJ-1 through CUJ-13) end-to-end mutating
 * verification & Retina screenshot generator (`npm run docs:cujs`), powered by
 * `stagebus/doc-tools` (`createCujRunner`).
 * Outputs PNGs into `docs/cujs/images/`.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer, loadServerConfig } from '@stagemanifest/server';
import { createCujRunner } from 'stagebus/doc-tools';
import { runAdminAndRoleJourneys } from './cuj-journeys-admin-roles.js';
import { runInventoryJourneys } from './cuj-journeys-inventory.js';
import { runMilestone5Journeys } from './cuj-journeys-m5.js';
import { runEventLifecycleJourneys } from './cuj-journeys-ops.js';
import { runPatchListJourneys } from './cuj-journeys-patch.js';
import { runStagePlotJourneys } from './cuj-journeys-stage-plot.js';

const OUT_DIR = path.resolve(process.cwd(), 'docs/cujs/images');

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

  try {
    const runner = createCujRunner({
      outDir: OUT_DIR,
      baseUrl: started.url,
      viewport: 'desktop',
      settleMs: 240,
    });
    const { shotCount } = await runner.run(async (session) => {
      const runnerCtx = {
        page: session.page,
        baseUrl: session.baseUrl,
        db: handle.db,
        snap: async (name: string) => {
          await session.snap(name);
        },
        snapFull: async (name: string) => {
          await session.snapFull(name);
        },
      };
      await runInventoryJourneys(runnerCtx);
      await runEventLifecycleJourneys(runnerCtx, session.context);
      await runAdminAndRoleJourneys(runnerCtx);
      await runPatchListJourneys(runnerCtx, session.context);
      await runStagePlotJourneys(runnerCtx);
      await runMilestone5Journeys(runnerCtx);
    });

    console.log(`Verified all 21 CUJs and generated ${shotCount} Retina screenshots in ${OUT_DIR}`);
  } finally {
    await handle.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

void main();
