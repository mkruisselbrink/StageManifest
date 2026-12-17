// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Routes for unit maintenance issues, activity logs, raw-binary attachments,
 * and legacy Snipe-IT `/hardware/:snipeitId` QR code redirects.
 */

import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  createId,
  expandPlannedEventContainers,
  type AttachmentEntityType,
  type AttachmentKind,
} from '@stagemanifest/core';
import { and, asc, count, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { authorize, canViewCosts } from '../auth/permissions.js';
import {
  activityLogs,
  assetUnits,
  attachments,
  eventContainerOverrides,
  eventItems,
  events,
  eventUnitAssignments,
  externalRefs,
  itemModels,
  unitIssues,
} from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { redactActivityLog } from '../http/mappers.js';
import { HttpError, readRawBody, type AppContext, type AppHono } from '../http/router.js';
import {
  CreateIssueSchema,
  PatchAttachmentSchema,
  PatchIssueSchema,
} from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';
import {
  reclassifyAttachmentInTx,
  validateAttachmentPayloadForKind,
} from '../storage/attachment-reclassify.js';
import { buildAttachmentResponseHeaders, saveAttachment } from '../storage/attachments.js';
import {
  buildThumbnailEtag,
  buildThumbnailResponseHeaders,
  getOrGenerateThumbnail,
  isThumbnailableAttachment,
  isThumbnailSize,
} from '../storage/thumbnails.js';

const ALLOWED_ATTACHMENT_KINDS = new Set<AttachmentKind>([
  'photo',
  'frequency_response_chart',
  'polar_pattern_chart',
  'gll_data',
  'manual_pdf',
  'datasheet_pdf',
  'wss_speaker',
  'wss_project',
  'stage_underlay',
  'receipt',
  'import_dump',
  'other',
]);

async function handleAttachmentUpload(
  c: AppContext,
  entityType: AttachmentEntityType,
  entityId: string,
): Promise<Response> {
  const kind = (c.req.query('kind') ?? 'other') as AttachmentKind;
  if (!ALLOWED_ATTACHMENT_KINDS.has(kind)) {
    throw new HttpError(400, 'invalid_input', `Unsupported attachment kind "${kind}".`);
  }
  const action =
    entityType === 'unit' && kind === 'photo'
      ? 'attachments:write_unit_photo'
      : 'attachments:write_any';
  const principal = requireAuth(c, action);
  const db = c.get('db');
  const config = c.get('config');

  const exists =
    entityType === 'model'
      ? db.orm
          .select({ id: itemModels.id })
          .from(itemModels)
          .where(eq(itemModels.id, entityId))
          .get()
      : entityType === 'unit'
        ? db.orm
            .select({ id: assetUnits.id })
            .from(assetUnits)
            .where(eq(assetUnits.id, entityId))
            .get()
        : db.orm.select({ id: events.id }).from(events).where(eq(events.id, entityId)).get();
  if (!exists) throw new HttpError(404, 'not_found', `${entityType} not found.`);

  const filename = c.req.query('filename') ?? 'upload.bin';
  const sourceUrl = c.req.query('sourceUrl') ?? null;
  const data = await readRawBody(c, config.maxUploadBytes);
  if (data.byteLength === 0) {
    throw new HttpError(400, 'empty_upload', 'Upload body is empty.');
  }
  validateAttachmentPayloadForKind(kind, data);

  const attachment = saveAttachment(db, config.uploadsDir, {
    entityType,
    entityId,
    kind,
    filename,
    declaredMimeType: c.req.header('content-type'),
    sourceUrl,
    data,
  });

  if (entityType === 'model' && kind === 'photo') {
    db.orm
      .update(itemModels)
      .set({
        imageAttachmentId: sql`COALESCE(${itemModels.imageAttachmentId}, ${attachment.id})`,
      })
      .where(eq(itemModels.id, entityId))
      .run();
  }

  recordActivity(db, {
    entityType: entityType === 'import' ? 'import' : entityType,
    entityId,
    action: 'attachment_uploaded',
    principal,
    summary: `Uploaded ${kind} attachment ${attachment.filename}`,
    details: { attachmentId: attachment.id, kind, filename: attachment.filename },
  });

  return c.json({ attachment }, 201);
}

/** Registers `/api/issues*`, `/api/activity`, attachment routes, and `/hardware/:snipeitId`. */
export function registerIssueAndAttachmentRoutes(app: AppHono): void {
  app.get('/api/issues', requireAuthMiddleware('catalog:read'), (c) => {
    const db = c.get('db');
    const status = c.req.query('status') ?? null;
    const unitId = c.req.query('unitId') ?? null;
    let rows = db.orm.select().from(unitIssues).orderBy(desc(unitIssues.createdAt)).all();
    if (status) rows = rows.filter((r) => r.status === status);
    if (unitId) rows = rows.filter((r) => r.unitId === unitId);

    const activeEventLinks = db.orm
      .selectDistinct({
        unitId: eventUnitAssignments.unitId,
        eventId: events.id,
        eventName: events.name,
        startAt: events.startAt,
        status: events.status,
      })
      .from(eventUnitAssignments)
      .innerJoin(events, eq(events.id, eventUnitAssignments.eventId))
      .where(inArray(events.status, ['planned', 'packing', 'packed', 'on_site']))
      .orderBy(asc(events.startAt))
      .all();

    const affectedEventsByUnitId: Record<
      string,
      Array<{ id: string; name: string; startAt: string; status: string }>
    > = {};
    const addAffected = (
      uid: string,
      ev: { id: string; name: string; startAt: string; status: string },
    ) => {
      const list = affectedEventsByUnitId[uid] ?? [];
      if (!list.some((x) => x.id === ev.id)) {
        list.push(ev);
        affectedEventsByUnitId[uid] = list;
      }
    };
    for (const row of activeEventLinks) {
      addAffected(row.unitId, {
        id: row.eventId,
        name: row.eventName,
        startAt: row.startAt,
        status: row.status,
      });
    }

    const plannedEvents = db.orm
      .select()
      .from(events)
      .where(eq(events.status, 'planned'))
      .orderBy(asc(events.startAt))
      .all();
    if (plannedEvents.length > 0) {
      const allUnits = db.orm.select().from(assetUnits).all();
      const allItems = db.orm.select().from(eventItems).all();
      const allAssigns = db.orm.select().from(eventUnitAssignments).all();
      const allOverrides = db.orm.select().from(eventContainerOverrides).all();
      for (const ev of plannedEvents) {
        const exp = expandPlannedEventContainers({
          eventId: ev.id,
          eventItems: allItems.filter((i) => i.eventId === ev.id),
          assignments: allAssigns.filter((a) => a.eventId === ev.id),
          overrides: allOverrides.filter((o) => o.eventId === ev.id),
          units: allUnits,
          bulkStock: [],
        });
        for (const cu of exp.childUnits) {
          addAffected(cu.unit.id, {
            id: ev.id,
            name: ev.name,
            startAt: ev.startAt,
            status: ev.status,
          });
        }
      }
    }

    return c.json({ issues: rows, affectedEventsByUnitId }, 200);
  });

  app.post('/api/issues', async (c) => {
    const principal = requireAuth(c, 'issues:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateIssueSchema);
    const id = createId();
    const now = new Date().toISOString();
    const severity = body.severity;

    const issue = db.orm.transaction((tx) => {
      const created = tx
        .insert(unitIssues)
        .values({
          id,
          unitId: body.unitId,
          title: body.title,
          description: body.description,
          severity,
          status: 'open',
          reportedEventId: body.reportedEventId ?? null,
          createdAt: now,
        })
        .returning()
        .get()!;
      if (body.markNeedsRepair || severity === 'blocking') {
        tx.update(assetUnits)
          .set({ status: 'needs_repair', updatedAt: now })
          .where(and(eq(assetUnits.id, body.unitId), eq(assetUnits.status, 'available')))
          .run();
      }
      recordActivity(db, {
        entityType: 'unit',
        entityId: body.unitId,
        action: 'issue_opened',
        principal,
        summary: `Opened ${severity} issue: ${body.title}`,
      });
      return created;
    });

    return c.json({ issue }, 201);
  });

  app.patch('/api/issues/:id', async (c) => {
    const principal = requireAuth(c, 'issues:write');
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(unitIssues)
      .where(eq(unitIssues.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Issue not found.');
    const body = await readValidatedJsonBody(c, PatchIssueSchema);

    const nextStatus = body.status ?? existing.status;
    const nextSeverity = body.severity ?? existing.severity;
    const now = new Date().toISOString();
    const resolvedAt = nextStatus === 'resolved' ? (existing.resolvedAt ?? now) : null;

    const updated = db.orm.transaction((tx) => {
      const next = tx
        .update(unitIssues)
        .set({
          title: body.title?.trim() || existing.title,
          description: body.description !== undefined ? body.description : existing.description,
          severity: nextSeverity,
          status: nextStatus,
          resolvedAt,
          resolutionNotes:
            body.resolutionNotes !== undefined ? body.resolutionNotes : existing.resolutionNotes,
        })
        .where(eq(unitIssues.id, existing.id))
        .returning()
        .get()!;

      recordActivity(db, {
        entityType: 'unit',
        entityId: existing.unitId,
        action: nextStatus === 'resolved' ? 'issue_resolved' : 'issue_updated',
        principal,
        summary: `${nextStatus === 'resolved' ? 'Resolved' : 'Updated'} issue: ${existing.title}`,
      });

      if (nextStatus === 'open' && nextSeverity === 'blocking') {
        tx.update(assetUnits)
          .set({ status: 'needs_repair', updatedAt: now })
          .where(and(eq(assetUnits.id, existing.unitId), eq(assetUnits.status, 'available')))
          .run();
      }

      if (nextStatus === 'resolved' && body.markUnitAvailable) {
        const remainingBlocking =
          tx
            .select({ cnt: count() })
            .from(unitIssues)
            .where(
              and(
                eq(unitIssues.unitId, existing.unitId),
                eq(unitIssues.status, 'open'),
                eq(unitIssues.severity, 'blocking'),
              ),
            )
            .get()?.cnt ?? 0;
        const unitRow = tx
          .select({ status: assetUnits.status, assetTag: assetUnits.assetTag })
          .from(assetUnits)
          .where(eq(assetUnits.id, existing.unitId))
          .get();
        if (remainingBlocking === 0 && unitRow?.status === 'needs_repair') {
          tx.update(assetUnits)
            .set({ status: 'available', updatedAt: now })
            .where(eq(assetUnits.id, existing.unitId))
            .run();
          recordActivity(db, {
            entityType: 'unit',
            entityId: existing.unitId,
            action: 'status_restored',
            principal,
            summary: `Restored unit ${unitRow.assetTag} to Available after resolving issue`,
          });
        }
      }
      return next;
    });

    return c.json({ issue: updated }, 200);
  });

  app.delete('/api/issues/:id', requireAuthMiddleware('catalog:write'), (c) => {
    const res = c
      .get('db')
      .orm.delete(unitIssues)
      .where(eq(unitIssues.id, c.req.param('id')))
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Issue not found.');
    return c.body(null, 204);
  });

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

  app.post('/api/models/:id/attachments', (c) =>
    handleAttachmentUpload(c, 'model', c.req.param('id')),
  );
  app.post('/api/units/:id/attachments', (c) =>
    handleAttachmentUpload(c, 'unit', c.req.param('id')),
  );
  app.post('/api/events/:id/attachments', (c) =>
    handleAttachmentUpload(c, 'event', c.req.param('id')),
  );

  const loadReadableAttachment = (c: AppContext, attachmentId: string) => {
    const principal = requireAuth(c, 'catalog:read');
    const att = c
      .get('db')
      .orm.select()
      .from(attachments)
      .where(eq(attachments.id, attachmentId))
      .get();
    if (!att) throw new HttpError(404, 'not_found', 'Attachment not found.');
    if (att.kind === 'receipt' && !canViewCosts(principal)) {
      throw new HttpError(403, 'forbidden', 'Financial receipts require admin access.');
    }
    if (att.kind === 'import_dump' && !authorize('admin:manage', principal)) {
      throw new HttpError(403, 'forbidden', 'Import dumps require full admin access.');
    }
    const uploadsDir = c.get('config').uploadsDir;
    const fullPath = path.join(uploadsDir, att.storagePath);
    if (!fs.existsSync(fullPath)) {
      throw new HttpError(404, 'blob_missing', 'Attachment file is missing on disk.');
    }
    return { att, uploadsDir, fullPath };
  };

  app.get('/api/attachments/:id/file', (c) => {
    const { att, fullPath } = loadReadableAttachment(c, c.req.param('id'));
    const headers = buildAttachmentResponseHeaders(att);
    return new Response(Readable.toWeb(fs.createReadStream(fullPath)) as ReadableStream, {
      status: 200,
      headers,
    });
  });

  app.get('/api/attachments/:id/thumbnail', async (c) => {
    const sizeParam = c.req.query('size') ?? 'sm';
    if (!isThumbnailSize(sizeParam)) {
      throw new HttpError(400, 'invalid_input', 'Thumbnail size must be sm, md, or lg.');
    }
    const { att, uploadsDir } = loadReadableAttachment(c, c.req.param('id'));
    if (!isThumbnailableAttachment(att)) {
      throw new HttpError(
        400,
        'not_an_image',
        'Thumbnails are only available for image attachments.',
      );
    }
    const etag = buildThumbnailEtag(att.sha256, sizeParam);
    if (c.req.header('if-none-match') === etag) {
      return new Response(null, {
        status: 304,
        headers: { ETag: etag, 'Cache-Control': 'private, max-age=86400' },
      });
    }
    const thumb = await getOrGenerateThumbnail(uploadsDir, att, sizeParam);
    return new Response(Buffer.from(thumb.data), {
      status: 200,
      headers: buildThumbnailResponseHeaders(thumb, att.filename),
    });
  });

  app.patch('/api/attachments/:id', async (c) => {
    const principal = requireAuth(c, 'attachments:write_any');
    const db = c.get('db');
    const config = c.get('config');
    const body = await readValidatedJsonBody(c, PatchAttachmentSchema);
    const res = db.orm.transaction((tx) =>
      reclassifyAttachmentInTx(tx, config.uploadsDir, c.req.param('id'), body.kind),
    );
    if (res.changed) {
      recordActivity(db, {
        entityType: res.attachment.entityType === 'import' ? 'import' : res.attachment.entityType,
        entityId: res.attachment.entityId,
        action: 'attachment_reclassified',
        principal,
        summary: `Reclassified ${res.attachment.filename} from ${res.previousKind} to ${res.attachment.kind}`,
        details: {
          attachmentId: res.attachment.id,
          previousKind: res.previousKind,
          kind: res.attachment.kind,
          filename: res.attachment.filename,
        },
      });
    }
    return c.json({ attachment: res.attachment }, 200);
  });

  app.delete('/api/attachments/:id', requireAuthMiddleware('attachments:write_any'), (c) => {
    const db = c.get('db');
    const row = db.orm
      .select()
      .from(attachments)
      .where(eq(attachments.id, c.req.param('id')))
      .get();
    if (!row) throw new HttpError(404, 'not_found', 'Attachment not found.');
    db.orm.transaction((tx) => {
      tx.update(itemModels)
        .set({ imageAttachmentId: null })
        .where(eq(itemModels.imageAttachmentId, row.id))
        .run();
      tx.delete(attachments).where(eq(attachments.id, row.id)).run();
    });
    return c.body(null, 204);
  });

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
