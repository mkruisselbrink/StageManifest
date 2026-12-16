// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Renders `docs/cujs/README.md` and each `docs/cujs/<slug>.md` guide directly
 * from the co-located `CUJ_SUITE_DOC` specs in `docs/scripts/cuj-*.ts`.
 */

import path from 'node:path';
import { ALL_CUJ_SUITES } from './cuj-registry.js';
import { STAGEMANIFEST_CUJ_DOCS_OPTIONS, writeCujDocs } from './cuj-spec.js';

const CUJS_DIR = path.resolve(process.cwd(), 'docs/cujs');
writeCujDocs(ALL_CUJ_SUITES, CUJS_DIR, STAGEMANIFEST_CUJ_DOCS_OPTIONS);
const totalJourneys = ALL_CUJ_SUITES.reduce((acc, s) => acc + s.journeys.length, 0);
const totalShots = ALL_CUJ_SUITES.reduce(
  (acc, s) => acc + s.journeys.reduce((sum, j) => sum + j.shots.length, 0),
  0,
);
console.log(
  `Rendered ${ALL_CUJ_SUITES.length} domain CUJ guides + README.md (${totalJourneys} journeys, ${totalShots} shots) in ${CUJS_DIR}`,
);
