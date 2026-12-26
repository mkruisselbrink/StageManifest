// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Automated Critical User Journey end-to-end mutating verification, Retina
 * screenshot generator, and 1:1 Markdown guide renderer (`npm run docs:cujs`),
 * powered by `stagebus/doc-tools` (`createCujRunner`).
 * Outputs PNGs into `docs/cujs/images/` and Markdown guides into `docs/cujs/`.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer, loadServerConfig } from '@stagemanifest/server';
import { createCujRunner } from 'stagebus/doc-tools';
import { runAdminAndRoleJourneys } from './cuj-admin-and-rbac.js';
import { runCatalogHygieneAndSharingJourneys } from './cuj-catalog-hygiene-and-sharing.js';
import { runEmbeddedSpeakerSimJourneys } from './cuj-embedded-speakersim.js';
import { runEmbeddedStagePlotJourneys } from './cuj-embedded-stageplot.js';
import { runEventLifecycleJourneys } from './cuj-events-and-packing.js';
import { runInventoryJourneys } from './cuj-inventory.js';
import { ALL_CUJ_SUITES } from './cuj-registry.js';
import { STAGEMANIFEST_CUJ_DOCS_OPTIONS } from './cuj-spec.js';
import { resolveDocsWebSpeakerSim } from './webspeakersim-helper.js';
import { resolveDocsWebStagePlot } from './webstageplot-helper.js';

const CUJS_DIR = path.resolve(process.cwd(), 'docs/cujs');
const OUT_DIR = path.join(CUJS_DIR, 'images');

async function main(): Promise<void> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-cuj-docs-'));
  const [webStagePlot, webSpeakerSim] = await Promise.all([
    resolveDocsWebStagePlot(),
    resolveDocsWebSpeakerSim(),
  ]);
  const config = loadServerConfig({
    HOST: '127.0.0.1',
    PORT: '0',
    DATA_DIR: tmpDir,
    STATIC_DIR: path.resolve(process.cwd(), 'app/dist'),
    PUBLIC_ORIGIN: 'http://127.0.0.1',
    INSTANCE_TIMEZONE: 'America/Los_Angeles',
    STAGEPLOT_APP_URL: webStagePlot?.origin ?? '',
    SPEAKERSIM_APP_URL: webSpeakerSim?.origin ?? '',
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
      suites: ALL_CUJ_SUITES,
      docsDir: CUJS_DIR,
      docsOptions: STAGEMANIFEST_CUJ_DOCS_OPTIONS,
    });
    const { shotCount } = await runner.run(async (session) => {
      const runnerCtx = {
        page: session.page,
        baseUrl: session.baseUrl,
        db: handle.db,
        hasLiveWebStagePlot: Boolean(webStagePlot),
        hasLiveWebSpeakerSim: Boolean(webSpeakerSim),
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
      await runEmbeddedStagePlotJourneys(runnerCtx, session.context);
      await runCatalogHygieneAndSharingJourneys(runnerCtx);
      await runEmbeddedSpeakerSimJourneys(runnerCtx, session.context);
    });

    const totalJourneys = ALL_CUJ_SUITES.reduce((acc, s) => acc + s.journeys.length, 0);
    console.log(
      `Verified all ${totalJourneys} CUJs, generated ${shotCount} Retina screenshots in ${OUT_DIR}, and rendered ${ALL_CUJ_SUITES.length} domain guides`,
    );
  } finally {
    await handle.close();
    await webStagePlot?.close();
    await webSpeakerSim?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

void main();
