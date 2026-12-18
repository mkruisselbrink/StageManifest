// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Audit activity log feed route (`/api/activity`) with cost and admin redaction.
 */

import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import { authorize, canViewCosts } from '../auth/permissions.js';
import { activityLogs } from '../db/schema.js';
import { requireAuth } from '../http/auth-context.js';
import { redactActivityLog } from '../http/mappers.js';
import type { AppHono } from '../http/app-env.js';

/** Registers `/api/activity` on `app`. */
export function registerActivityRoutes(app: AppHono): void {
  app.get('/api/activity', (c) => {
    const principal = requireAuth(c, 'catalog:read');
    const db = c.get('db');
    const includeCosts = canViewCosts(principal);
    const canSeeImportDumps = authorize('admin:manage', principal);
    const entityType = c.req.query('entityType') ?? null;
    const entityId = c.req.query('entityId') ?? null;
    const limit = Math.min(200, Math.max(1, Number(c.req.query('limit') ?? 50)));

    const conditions: SQL[] = [];
    if (entityType && entityId) {
      conditions.push(
        eq(activityLogs.entityType, entityType as typeof activityLogs.$inferSelect.entityType),
        eq(activityLogs.entityId, entityId),
      );
    }
    if (!includeCosts) {
      conditions.push(
        sql`NOT (${activityLogs.action} IN ('attachment_uploaded', 'attachment_deleted') AND json_extract(${activityLogs.details}, '$.kind') = 'receipt')`,
      );
    }
    if (!canSeeImportDumps) {
      conditions.push(
        sql`NOT (${activityLogs.action} IN ('attachment_uploaded', 'attachment_deleted') AND json_extract(${activityLogs.details}, '$.kind') = 'import_dump')`,
      );
    }

    const baseQuery = db.orm.select().from(activityLogs);
    const filtered = conditions.length > 0 ? baseQuery.where(and(...conditions)) : baseQuery;
    const rows = filtered.orderBy(desc(activityLogs.createdAt)).limit(limit).all();
    return c.json({ activity: rows.map((r) => redactActivityLog(r, includeCosts)) }, 200);
  });
}
