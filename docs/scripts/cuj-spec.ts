// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * StageManifest CUJ documentation options and re-exports from `stagebus/doc-tools`.
 */

import type { RenderCujDocsOptions } from 'stagebus/doc-tools';

export {
  collectDeclaredCujShots,
  renderCujIndexMarkdown,
  renderCujSuiteMarkdown,
  verifyCujDocsInSync,
  writeCujDocs,
  type CujDomainSuiteDoc,
  type CujJourneyDoc,
  type CujShotDoc,
  type RenderCujDocsOptions,
} from 'stagebus/doc-tools';

/** Shared rendering options for `docs/cujs/README.md` and `docs/cujs/<slug>.md`. */
export const STAGEMANIFEST_CUJ_DOCS_OPTIONS: RenderCujDocsOptions = {
  appName: 'StageManifest',
  runCommand: 'npm run build:app && npm run docs:cujs',
  renderCommand: 'npm run docs:cujs:render',
  nonVisualCoverageNote:
    'Offline `401` cache preservation, cold-offline launch hydration, and offline embedded Stage Plot & patch-sheet hydration are verified in `@stagemanifest/state` unit tests; embedded model-demand aggregation, `domainGroup` max-pooling, length-aware cable run expansion, capability superseding, spec migration/hygiene auditing, and RF overlap math are verified in `@stagemanifest/core` unit tests; and server-side RBAC, attachment security, taxonomy/catalog, bulk deletion, enrichment, share links, event lifecycle, and embedded stage document / `stage-plot` API invariants are verified in `@stagemanifest/server` integration tests.',
};
