// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Lightweight SQL `COUNT(*)` route for admin sidebar pending enrichment badge counts. */

import { count, eq } from 'drizzle-orm';
import {
  bulkStockProposals,
  enrichmentProposals,
  modelCreationProposals,
  unitCreationProposals,
  unitEnrichmentProposals,
} from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import type { AppHono } from '../http/app-env.js';

/** Registers `GET /api/enrichment/pending-count` on `app`. */
export function registerEnrichmentCountRoutes(app: AppHono): void {
  const canReview = requireAuthMiddleware('catalog:enrich_review');

  app.get('/api/enrichment/pending-count', canReview, (c) => {
    const db = c.get('db');
    const modelCount =
      db.orm
        .select({ value: count() })
        .from(enrichmentProposals)
        .where(eq(enrichmentProposals.status, 'pending'))
        .get()?.value ?? 0;
    const unitCount =
      db.orm
        .select({ value: count() })
        .from(unitEnrichmentProposals)
        .where(eq(unitEnrichmentProposals.status, 'pending'))
        .get()?.value ?? 0;
    const creationModelCount =
      db.orm
        .select({ value: count() })
        .from(modelCreationProposals)
        .where(eq(modelCreationProposals.status, 'pending'))
        .get()?.value ?? 0;
    const creationUnitCount =
      db.orm
        .select({ value: count() })
        .from(unitCreationProposals)
        .where(eq(unitCreationProposals.proposalStatus, 'pending'))
        .get()?.value ?? 0;
    const creationBulkCount =
      db.orm
        .select({ value: count() })
        .from(bulkStockProposals)
        .where(eq(bulkStockProposals.status, 'pending'))
        .get()?.value ?? 0;

    return c.json(
      {
        count: modelCount + unitCount + creationModelCount + creationUnitCount + creationBulkCount,
        modelCount,
        unitCount,
        creationModelCount,
        creationUnitCount,
        creationBulkCount,
      },
      200,
    );
  });
}
