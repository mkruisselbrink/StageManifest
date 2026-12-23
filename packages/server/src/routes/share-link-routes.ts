// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Admin CRUD & audit routes for Shareable & Revocable Read-Only Links
 * (`/api/share-links*`).
 */

import { randomBytes } from 'node:crypto';
import {
  createId,
  normalizeInstant,
  type ShareLinkRecord,
  type ShareLinkScope,
  type ShareLinkStatus,
} from '@stagemanifest/core';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  eventActs,
  eventEmbeddedDocuments,
  events,
  shareLinkAccessLogs,
  shareLinks,
} from '../db/schema.js';
import { requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { readValidatedJsonBody } from '../http/validation.js';

const ShareLinkScopeSchema = z
  .object({
    detailLevel: z.enum(['models', 'units']).optional(),
    categoryId: z.string().nullable().optional(),
    manufacturerId: z.string().nullable().optional(),
    locationId: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    trackingMode: z.string().nullable().optional(),
    q: z.string().nullable().optional(),
    includeCosts: z.boolean().optional(),
    includeSerials: z.boolean().optional(),
    includeNotes: z.boolean().optional(),
    includeStagePlot: z.boolean().optional(),
    includeBackbonePlot: z.boolean().optional(),
    includePowerSchedule: z.boolean().optional(),
    includePatchList: z.boolean().optional(),
    includePackList: z.boolean().optional(),
  })
  .default({});

const CreateShareLinkSchema = z
  .object({
    label: z.string().trim().min(1).max(160),
    targetKind: z.enum(['filtered_catalog', 'filtered_assets', 'event_advancing']),
    eventId: z.string().min(1).nullable().optional(),
    actId: z.string().min(1).nullable().optional(),
    scope: ShareLinkScopeSchema.optional(),
    expiresAt: z.string().nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.targetKind === 'event_advancing') {
      const s = val.scope ?? {};
      const anySection =
        (s.includeStagePlot ?? true) ||
        (s.includePowerSchedule ?? true) ||
        (s.includePatchList ?? true) ||
        (s.includePackList ?? false);
      if (!anySection) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Select at least one advancing section to share.',
          path: ['scope'],
        });
      }
    }
  });

const PatchShareLinkSchema = z.object({
  label: z.string().trim().min(1).max(160).optional(),
  scope: ShareLinkScopeSchema.optional(),
  expiresAt: z.string().nullable().optional(),
});

/** Computes live `active | expired | revoked` status for a `share_links` row. */
export function computeShareLinkStatus(
  row: { readonly revokedAt: string | null; readonly expiresAt: string | null },
  nowIso: string = new Date().toISOString(),
): ShareLinkStatus {
  if (row.revokedAt) return 'revoked';
  if (row.expiresAt && row.expiresAt <= nowIso) return 'expired';
  return 'active';
}

function toRecord(
  row: typeof shareLinks.$inferSelect,
  nowIso: string = new Date().toISOString(),
): ShareLinkRecord {
  return {
    ...row,
    scope: (row.scope ?? {}) as ShareLinkScope,
    status: computeShareLinkStatus(row, nowIso),
  };
}

/** Registers admin `/api/share-links*` and public `GET /api/share/:token` routes on `app`. */
export function registerShareLinkRoutes(app: AppHono): void {
  const canManage = requireAuthMiddleware('catalog:write');

  app.get('/api/share-links', canManage, (c) => {
    const db = c.get('db');
    const eventId = c.req.query('eventId')?.trim() || null;
    const rows = eventId
      ? db.orm
          .select()
          .from(shareLinks)
          .where(eq(shareLinks.eventId, eventId))
          .orderBy(desc(shareLinks.createdAt))
          .all()
      : db.orm.select().from(shareLinks).orderBy(desc(shareLinks.createdAt)).all();
    const now = new Date().toISOString();
    return c.json({ shareLinks: rows.map((r) => toRecord(r, now)) }, 200);
  });

  app.post('/api/share-links', canManage, async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateShareLinkSchema);

    let eventId: string | null = body.eventId ?? null;
    let actId: string | null = body.actId ?? null;
    if (body.targetKind === 'event_advancing') {
      if (!eventId) {
        throw new HttpError(400, 'missing_event_id', 'eventId is required for event_advancing.');
      }
      const ev = db.orm.select({ id: events.id }).from(events).where(eq(events.id, eventId)).get();
      if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
      if (actId) {
        const act = db.orm
          .select({ id: eventActs.id, eventId: eventActs.eventId })
          .from(eventActs)
          .where(eq(eventActs.id, actId))
          .get();
        const hasLegacyAct = Boolean(act && act.eventId === eventId);
        if (!hasLegacyAct) {
          const docs = db.orm
            .select({ derivedExports: eventEmbeddedDocuments.derivedExports })
            .from(eventEmbeddedDocuments)
            .where(eq(eventEmbeddedDocuments.eventId, eventId))
            .all();
          const hasEmbeddedAct = docs.some(
            (d) =>
              (d.derivedExports?.patchSheet?.acts.some((a) => a.actId === actId) ?? false) ||
              (d.derivedExports?.plotSvgs?.some((p) => p.actId === actId) ?? false),
          );
          if (!hasEmbeddedAct) {
            throw new HttpError(404, 'not_found', 'Act not found on this event.');
          }
        }
      }
    } else {
      eventId = null;
      actId = null;
    }

    const expiresAt = body.expiresAt ? normalizeInstant(body.expiresAt) : null;
    const now = new Date().toISOString();
    const token = `sm_share_${randomBytes(24).toString('base64url')}`;
    const created = db.orm
      .insert(shareLinks)
      .values({
        id: createId(),
        token,
        label: body.label,
        targetKind: body.targetKind,
        eventId,
        actId,
        scope: (body.scope ?? {}) as ShareLinkScope,
        expiresAt,
        revokedAt: null,
        accessCount: 0,
        lastAccessedAt: null,
        createdByUserId: principal.userId,
        createdAt: now,
      })
      .returning()
      .get();

    return c.json({ shareLink: toRecord(created, now) }, 201);
  });

  app.patch('/api/share-links/:id', canManage, async (c) => {
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, PatchShareLinkSchema);
    const existing = db.orm
      .select()
      .from(shareLinks)
      .where(eq(shareLinks.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Share link not found.');

    const updated = db.orm
      .update(shareLinks)
      .set({
        label: body.label ?? existing.label,
        scope: (body.scope ?? existing.scope) as ShareLinkScope,
        expiresAt:
          body.expiresAt === undefined
            ? existing.expiresAt
            : body.expiresAt
              ? normalizeInstant(body.expiresAt)
              : null,
      })
      .where(eq(shareLinks.id, existing.id))
      .returning()
      .get();
    return c.json({ shareLink: toRecord(updated) }, 200);
  });

  app.post('/api/share-links/:id/revoke', canManage, (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(shareLinks)
      .where(eq(shareLinks.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Share link not found.');
    const now = new Date().toISOString();
    const updated = db.orm
      .update(shareLinks)
      .set({ revokedAt: existing.revokedAt ?? now })
      .where(eq(shareLinks.id, existing.id))
      .returning()
      .get();
    return c.json({ shareLink: toRecord(updated, now) }, 200);
  });

  app.delete('/api/share-links/:id', canManage, (c) => {
    const db = c.get('db');
    const res = db.orm
      .delete(shareLinks)
      .where(eq(shareLinks.id, c.req.param('id')))
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Share link not found.');
    return c.body(null, 204);
  });

  app.get('/api/share-links/:id/logs', canManage, (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select({ id: shareLinks.id })
      .from(shareLinks)
      .where(eq(shareLinks.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Share link not found.');
    const logs = db.orm
      .select()
      .from(shareLinkAccessLogs)
      .where(eq(shareLinkAccessLogs.shareLinkId, existing.id))
      .orderBy(desc(shareLinkAccessLogs.accessedAt))
      .limit(200)
      .all();
    return c.json({ logs }, 200);
  });
}
