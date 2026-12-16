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
import { runEventLifecycleJourneys } from './cuj-events-and-packing.js';
import { runInventoryJourneys } from './cuj-inventory.js';
import { runPatchListJourneys } from './cuj-patch-lists.js';
import { ALL_CUJ_SUITES } from './cuj-registry.js';
import { writeCujDocs } from './cuj-spec.js';
import { runStagePlotJourneys } from './cuj-stage-plots.js';

const CUJS_DIR = path.resolve(process.cwd(), 'docs/cujs');
const OUT_DIR = path.join(CUJS_DIR, 'images');

async function main(): Promise<void> {
  const declaredShots = new Set(
    ALL_CUJ_SUITES.flatMap((s) => s.journeys.flatMap((j) => j.shots.map((sh) => sh.shot))),
  );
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
    const assertDeclared = (name: string): void => {
      if (!declaredShots.has(name)) {
        throw new Error(
          `Undeclared CUJ screenshot "${name}" — add it to the domain runner's CUJ_SUITE_DOC.`,
        );
      }
    };
    const { shotCount } = await runner.run(async (session) => {
      const runnerCtx = {
        page: session.page,
        baseUrl: session.baseUrl,
        db: handle.db,
        snap: async (name: string) => {
          assertDeclared(name);
          await session.snap(name);
        },
        snapFull: async (name: string) => {
          assertDeclared(name);
          await session.snapFull(name);
        },
      };
      await runInventoryJourneys(runnerCtx);
      await runEventLifecycleJourneys(runnerCtx, session.context);
      await runAdminAndRoleJourneys(runnerCtx);
      await runPatchListJourneys(runnerCtx, session.context);
      await runStagePlotJourneys(runnerCtx);
      await runCatalogHygieneAndSharingJourneys(runnerCtx);
    });

    writeCujDocs(ALL_CUJ_SUITES, CUJS_DIR);
    const totalJourneys = ALL_CUJ_SUITES.reduce((acc, s) => acc + s.journeys.length, 0);
    console.log(
      `Verified all ${totalJourneys} CUJs, generated ${shotCount} Retina screenshots in ${OUT_DIR}, and rendered ${ALL_CUJ_SUITES.length} domain guides`,
    );
  } finally {
    await handle.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

void main();
