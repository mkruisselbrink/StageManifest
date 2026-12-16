// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Canonical registry of all domain-grouped CUJ documentation specs, ordered to
 * match execution in `capture-cujs.ts`.
 */

import { CUJ_SUITE_DOC as ADMIN_AND_RBAC_DOC } from './cuj-admin-and-rbac.js';
import { CUJ_SUITE_DOC as CATALOG_HYGIENE_AND_SHARING_DOC } from './cuj-catalog-hygiene-and-sharing.js';
import { CUJ_SUITE_DOC as EVENTS_AND_PACKING_DOC } from './cuj-events-and-packing.js';
import { CUJ_SUITE_DOC as INVENTORY_DOC } from './cuj-inventory.js';
import { CUJ_SUITE_DOC as PATCH_LISTS_DOC } from './cuj-patch-lists.js';
import type { CujDomainSuiteDoc } from './cuj-spec.js';
import { CUJ_SUITE_DOC as STAGE_PLOTS_DOC } from './cuj-stage-plots.js';

/** All domain CUJ suites in canonical execution and documentation order. */
export const ALL_CUJ_SUITES: readonly CujDomainSuiteDoc[] = [
  INVENTORY_DOC,
  EVENTS_AND_PACKING_DOC,
  ADMIN_AND_RBAC_DOC,
  PATCH_LISTS_DOC,
  STAGE_PLOTS_DOC,
  CATALOG_HYGIENE_AND_SHARING_DOC,
];
