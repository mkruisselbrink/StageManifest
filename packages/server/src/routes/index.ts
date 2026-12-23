// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Flat, ordered route registrar index for the StageManifest REST API.
 * Replaces nested daisy-chained route registrations with a single explicit table.
 */

import type { LoginRateLimiter } from '../auth/security.js';
import type { AppHono } from '../http/app-env.js';
import { registerActivityRoutes } from './activity-routes.js';
import { registerAuthRoutes } from './auth-routes.js';
import { registerBatchEnrichmentRoutes } from './batch-enrichment-routes.js';
import { registerBulkEditRoutes } from './bulk-edit-routes.js';
import { registerCatalogRoutes } from './catalog-routes.js';
import { registerCreationProposalRoutes } from './creation-proposals-routes.js';
import { registerUnitAndBulkCreationRoutes } from './creation-proposals-unit-bulk-routes.js';
import { registerDashboardRoutes } from './dashboard-routes.js';
import { registerEnrichmentAttachmentRoutes } from './enrichment-attachment-routes.js';
import { registerEnrichmentCountRoutes } from './enrichment-count-routes.js';
import { registerEnrichmentProposalRoutes } from './enrichment-proposal-routes.js';
import { registerEventAnalysisRoutes } from './event-analysis-routes.js';
import { registerEventAssignmentRoutes } from './event-assignment-routes.js';
import { registerEventEmbeddedDocsRoutes } from './event-embedded-docs-routes.js';
import { registerEventItemsRoutes } from './event-items-routes.js';
import { registerEventPatchOutputRoutes } from './event-patch-output-routes.js';
import { registerEventPatchRoutes } from './event-patch-routes.js';
import { registerEventPatchRowRoutes } from './event-patch-rows-routes.js';
import { registerEventRoutes } from './event-routes.js';
import { registerEventOverrideRoutes } from './event-snapshot-routes.js';
import { registerEventStagePlotRoutes } from './event-stage-plot-routes.js';
import { registerInterconnectRoutes } from './interconnect-routes.js';
import { registerIssueAndAttachmentRoutes } from './issue-attachment-routes.js';
import { registerKitProposalRoutes } from './kit-proposals-routes.js';
import { registerLegacyRedirectRoutes } from './legacy-redirect-routes.js';
import { registerModelMergeRoutes } from './model-merge-routes.js';
import { registerPublicShareRoutes } from './public-share-routes.js';
import { registerSettingsRoutes } from './settings-routes.js';
import { registerShareLinkRoutes } from './share-link-routes.js';
import { registerStockKitIssueRoutes } from './stock-kit-issue-routes.js';
import { registerTaxonomyRoutes } from './taxonomy-routes.js';
import { registerUnitEnrichmentRoutes } from './unit-enrichment-routes.js';
import { registerUnitRoutes } from './unit-routes.js';
import { registerWirelessFamiliesRoutes } from './wireless-families-routes.js';

type RouteRegistrar = (app: AppHono) => void;

const API_ROUTE_REGISTRARS: readonly RouteRegistrar[] = [
  // Instance Settings
  registerSettingsRoutes,
  // Taxonomy & Vocabularies
  registerTaxonomyRoutes,
  registerInterconnectRoutes,
  registerWirelessFamiliesRoutes,
  // Catalog, Units, Merge & Bulk Edit
  registerCatalogRoutes,
  registerUnitRoutes,
  registerModelMergeRoutes,
  registerBulkEditRoutes,
  // Stock, Kits, Issues, Activity, Attachments & Legacy Redirects
  registerStockKitIssueRoutes,
  registerIssueAndAttachmentRoutes,
  registerActivityRoutes,
  registerLegacyRedirectRoutes,
  // Events, Items, Assignments, Overrides, Analysis, Patch & Stage Plots
  registerEventRoutes,
  registerEventItemsRoutes,
  registerEventAssignmentRoutes,
  registerEventOverrideRoutes,
  registerEventAnalysisRoutes,
  registerEventEmbeddedDocsRoutes,
  registerEventPatchRoutes,
  registerEventPatchRowRoutes,
  registerEventPatchOutputRoutes,
  registerEventStagePlotRoutes,
  // Enrichment, Dashboards (RF & Valuation) & Creation Proposals
  registerEnrichmentProposalRoutes,
  registerEnrichmentAttachmentRoutes,
  registerEnrichmentCountRoutes,
  registerUnitEnrichmentRoutes,
  registerBatchEnrichmentRoutes,
  registerCreationProposalRoutes,
  registerUnitAndBulkCreationRoutes,
  registerKitProposalRoutes,
  registerDashboardRoutes,
  // Shareable Read-Only Links
  registerShareLinkRoutes,
  registerPublicShareRoutes,
];

/** Registers all StageManifest REST API routes on `app` in deterministic order. */
export function registerAllApiRoutes(app: AppHono, rateLimiter: LoginRateLimiter): void {
  registerAuthRoutes(app, rateLimiter);
  for (const register of API_ROUTE_REGISTRARS) {
    register(app);
  }
}
