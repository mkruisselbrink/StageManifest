// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Legacy Snipe-IT `/hardware/:snipeitId` QR code redirect route.
 */

import { and, eq } from 'drizzle-orm';
import { assetUnits, externalRefs } from '../db/schema.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';

/** Registers `/hardware/:snipeitId` legacy QR redirect route on `app`. */
export function registerLegacyRedirectRoutes(app: AppHono): void {
  app.get('/hardware/:snipeitId', (c) => {
    const db = c.get('db');
    const ref = db.orm
      .select({ internalId: externalRefs.internalId })
      .from(externalRefs)
      .where(
        and(
          eq(externalRefs.source, 'snipeit'),
          eq(externalRefs.externalEntity, 'asset'),
          eq(externalRefs.externalId, c.req.param('snipeitId')),
        ),
      )
      .get();
    if (!ref) {
      throw new HttpError(404, 'not_found', 'Legacy Snipe-IT asset reference not found.');
    }
    const unit = db.orm
      .select({ assetTag: assetUnits.assetTag })
      .from(assetUnits)
      .where(eq(assetUnits.id, ref.internalId))
      .get();
    if (!unit) throw new HttpError(404, 'not_found', 'Mapped asset unit not found.');
    c.header('Cache-Control', 'private, no-store');
    return c.redirect(`/u/${encodeURIComponent(unit.assetTag)}`, 302);
  });
}
