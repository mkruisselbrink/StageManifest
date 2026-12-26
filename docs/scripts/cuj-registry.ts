// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Canonical registry of all domain-grouped CUJ documentation specs, ordered to
 * match execution in `capture-cujs.ts`.
 */

import { CUJ_SUITE_DOC as ADMIN_AND_RBAC_DOC } from './cuj-admin-and-rbac.js';
import { CUJ_SUITE_DOC as CATALOG_HYGIENE_AND_SHARING_DOC } from './cuj-catalog-hygiene-and-sharing.js';
import { CUJ_SUITE_DOC as EMBEDDED_SPEAKERSIM_DOC } from './cuj-embedded-speakersim.js';
import { CUJ_SUITE_DOC as EMBEDDED_STAGEPLOT_DOC } from './cuj-embedded-stageplot.js';
import { CUJ_SUITE_DOC as EVENTS_AND_PACKING_DOC } from './cuj-events-and-packing.js';
import { CUJ_SUITE_DOC as INVENTORY_DOC } from './cuj-inventory.js';
import type { CujDomainSuiteDoc } from './cuj-spec.js';

/** All domain CUJ suites in canonical execution and documentation order. */
export const ALL_CUJ_SUITES: readonly CujDomainSuiteDoc[] = [
  INVENTORY_DOC,
  EVENTS_AND_PACKING_DOC,
  ADMIN_AND_RBAC_DOC,
  EMBEDDED_STAGEPLOT_DOC,
  CATALOG_HYGIENE_AND_SHARING_DOC,
  EMBEDDED_SPEAKERSIM_DOC,
];
