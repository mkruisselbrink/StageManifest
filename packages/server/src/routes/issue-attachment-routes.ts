// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Routes for unit maintenance issues, activity logs, raw-binary attachments,
 * and legacy Snipe-IT `/hardware/:snipeitId` QR code redirects.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  createId,
  expandPlannedEventContainers,
  type AttachmentEntityType,
  type AttachmentKind,
  type IssueSeverity,
  type IssueStatus,
} from '@stagemanifest/core';
import { authorize, canViewCosts } from '../auth/permissions.js';
import { recordActivity, requireAuth } from '../http/auth-context.js';
import {
  mapActivityLogRow,
  mapAssetUnitRow,
  mapAttachmentRow,
  mapEventContainerOverrideRow,
  mapEventItemRow,
  mapEventRow,
  mapEventUnitAssignmentRow,
  mapUnitIssueRow,
  type ActivityLogRow,
  type AssetUnitRow,
  type AttachmentRow,
  type EventContainerOverrideRow,
  type EventItemRow,
  type EventRow,
  type EventUnitAssignmentRow,
  type UnitIssueRow,
} from '../http/mappers.js';
import {
  HttpError,
  readJsonBody,
  readRawBody,
  sendJson,
  sendNoContent,
  type RequestContext,
  type Router,
} from '../http/router.js';
import {
  buildAttachmentResponseHeaders,
  isVerifiedImageBytes,
  saveAttachment,
} from '../storage/attachments.js';

const ALLOWED_ATTACHMENT_KINDS = new Set<AttachmentKind>([
  'photo',
  'manual_pdf',
  'datasheet_pdf',
  'wss_speaker',
  'wss_project',
  'receipt',
  'import_dump',
  'other',
]);

async function handleAttachmentUpload(
  ctx: RequestContext,
  entityType: AttachmentEntityType,
  entityId: string,
): Promise<void> {
  const kind = (ctx.url.searchParams.get('kind') ?? 'other') as AttachmentKind;
  if (!ALLOWED_ATTACHMENT_KINDS.has(kind)) {
    throw new HttpError(400, 'invalid_input', `Unsupported attachment kind "${kind}".`);
  }
  const action =
    entityType === 'unit' && kind === 'photo'
      ? 'attachments:write_unit_photo'
      : 'attachments:write_any';
  const principal = requireAuth(ctx, action);

  const table =
    entityType === 'model' ? 'item_models' : entityType === 'unit' ? 'asset_units' : 'events';
  const exists = ctx.db.get<{ id: string }>(`SELECT id FROM ${table} WHERE id = ?`, entityId);
  if (!exists) throw new HttpError(404, 'not_found', `${entityType} not found.`);

  const filename = ctx.url.searchParams.get('filename') ?? 'upload.bin';
  const sourceUrl = ctx.url.searchParams.get('sourceUrl');
  const data = await readRawBody(ctx.req, ctx.config.maxUploadBytes);
  if (data.byteLength === 0) {
    throw new HttpError(400, 'empty_upload', 'Upload body is empty.');
  }
  if (kind === 'photo' && !isVerifiedImageBytes(data)) {
    throw new HttpError(
      400,
      'invalid_image_file',
      'Photo uploads must be a valid JPEG, PNG, WebP, or GIF image.',
    );
  }

  const uploadsDir = ctx.config.uploadsDir;
  const attachment = saveAttachment(ctx.db, uploadsDir, {
    entityType,
    entityId,
    kind,
    filename,
    declaredMimeType: ctx.req.headers['content-type'],
    sourceUrl,
    data,
  });

  if (entityType === 'model' && kind === 'photo') {
    ctx.db.run(
      'UPDATE item_models SET image_attachment_id = COALESCE(image_attachment_id, ?) WHERE id = ?',
      attachment.id,
      entityId,
    );
  }

  recordActivity(ctx.db, {
    entityType: entityType === 'import' ? 'import' : entityType,
    entityId,
    action: 'attachment_uploaded',
    principal,
    summary: `Uploaded ${kind} attachment ${attachment.filename}`,
    details: { attachmentId: attachment.id, kind, filename: attachment.filename },
  });

  sendJson(ctx.res, 201, { attachment });
}

/** Registers `/api/issues*`, `/api/activity`, attachment routes, and `/hardware/:snipeitId`. */
export function registerIssueAndAttachmentRoutes(router: Router): void {
  router.get('/api/issues', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const status = ctx.url.searchParams.get('status');
    const unitId = ctx.url.searchParams.get('unitId');
    let rows = ctx.db
      .all<UnitIssueRow>('SELECT * FROM unit_issues ORDER BY created_at DESC')
      .map(mapUnitIssueRow);
    if (status) rows = rows.filter((r) => r.status === status);
    if (unitId) rows = rows.filter((r) => r.unitId === unitId);

    const activeEventLinks = ctx.db.all<{
      unit_id: string;
      event_id: string;
      event_name: string;
      start_at: string;
      status: string;
    }>(
      `SELECT DISTINCT a.unit_id, e.id AS event_id, e.name AS event_name, e.start_at, e.status
       FROM event_unit_assignments a
       JOIN events e ON e.id = a.event_id
       WHERE e.status IN ('planned', 'packing', 'packed', 'on_site')
       ORDER BY e.start_at ASC`,
    );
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
      addAffected(row.unit_id, {
        id: row.event_id,
        name: row.event_name,
        startAt: row.start_at,
        status: row.status,
      });
    }
    const plannedEvents = ctx.db
      .all<EventRow>("SELECT * FROM events WHERE status = 'planned' ORDER BY start_at ASC")
      .map(mapEventRow);
    if (plannedEvents.length > 0) {
      const allUnits = ctx.db
        .all<AssetUnitRow>('SELECT * FROM asset_units')
        .map((u) => mapAssetUnitRow(u, false));
      const allItems = ctx.db.all<EventItemRow>('SELECT * FROM event_items').map(mapEventItemRow);
      const allAssigns = ctx.db
        .all<EventUnitAssignmentRow>('SELECT * FROM event_unit_assignments')
        .map(mapEventUnitAssignmentRow);
      const allOverrides = ctx.db
        .all<EventContainerOverrideRow>('SELECT * FROM event_container_overrides')
        .map(mapEventContainerOverrideRow);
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

    sendJson(ctx.res, 200, { issues: rows, affectedEventsByUnitId });
  });

  router.post('/api/issues', async (ctx) => {
    const principal = requireAuth(ctx, 'issues:write');
    const body = await readJsonBody<{
      unitId?: string;
      title?: string;
      description?: string;
      severity?: IssueSeverity;
      reportedEventId?: string | null;
      markNeedsRepair?: boolean;
    }>(ctx.req);
    if (!body.unitId || !body.title?.trim()) {
      throw new HttpError(400, 'invalid_input', 'unitId and title are required.');
    }
    const id = createId();
    const now = new Date().toISOString();
    const severity: IssueSeverity = body.severity ?? 'warning';

    ctx.db.transaction(() => {
      ctx.db.run(
        `INSERT INTO unit_issues
         (id, unit_id, title, description, severity, status, reported_event_id, created_at)
         VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
        id,
        body.unitId!,
        body.title!.trim(),
        body.description ?? '',
        severity,
        body.reportedEventId ?? null,
        now,
      );
      if (body.markNeedsRepair || severity === 'blocking') {
        ctx.db.run(
          "UPDATE asset_units SET status = 'needs_repair', updated_at = ? WHERE id = ? AND status = 'available'",
          now,
          body.unitId!,
        );
      }
      recordActivity(ctx.db, {
        entityType: 'unit',
        entityId: body.unitId!,
        action: 'issue_opened',
        principal,
        summary: `Opened ${severity} issue: ${body.title!.trim()}`,
      });
    });

    const row = ctx.db.get<UnitIssueRow>('SELECT * FROM unit_issues WHERE id = ?', id)!;
    sendJson(ctx.res, 201, { issue: mapUnitIssueRow(row) });
  });

  router.patch('/api/issues/:id', async (ctx) => {
    const principal = requireAuth(ctx, 'issues:write');
    const existing = ctx.db.get<UnitIssueRow>(
      'SELECT * FROM unit_issues WHERE id = ?',
      ctx.params.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Issue not found.');
    const body = await readJsonBody<{
      title?: string;
      description?: string;
      severity?: IssueSeverity;
      status?: IssueStatus;
      resolutionNotes?: string;
      markUnitAvailable?: boolean;
    }>(ctx.req);

    const nextStatus = body.status ?? existing.status;
    const nextSeverity = body.severity ?? existing.severity;
    const now = new Date().toISOString();
    const resolvedAt = nextStatus === 'resolved' ? (existing.resolved_at ?? now) : null;

    ctx.db.transaction(() => {
      ctx.db.run(
        `UPDATE unit_issues SET title = ?, description = ?, severity = ?, status = ?,
         resolved_at = ?, resolution_notes = ? WHERE id = ?`,
        body.title?.trim() || existing.title,
        body.description !== undefined ? body.description : existing.description,
        nextSeverity,
        nextStatus,
        resolvedAt,
        body.resolutionNotes !== undefined ? body.resolutionNotes : existing.resolution_notes,
        existing.id,
      );

      recordActivity(ctx.db, {
        entityType: 'unit',
        entityId: existing.unit_id,
        action: nextStatus === 'resolved' ? 'issue_resolved' : 'issue_updated',
        principal,
        summary: `${nextStatus === 'resolved' ? 'Resolved' : 'Updated'} issue: ${existing.title}`,
      });

      if (nextStatus === 'open' && nextSeverity === 'blocking') {
        ctx.db.run(
          "UPDATE asset_units SET status = 'needs_repair', updated_at = ? WHERE id = ? AND status = 'available'",
          now,
          existing.unit_id,
        );
      }

      if (nextStatus === 'resolved' && body.markUnitAvailable) {
        const remainingBlocking = ctx.db.get<{ cnt: number }>(
          "SELECT COUNT(*) AS cnt FROM unit_issues WHERE unit_id = ? AND status = 'open' AND severity = 'blocking'",
          existing.unit_id,
        );
        const unitRow = ctx.db.get<{ status: string; asset_tag: string }>(
          'SELECT status, asset_tag FROM asset_units WHERE id = ?',
          existing.unit_id,
        );
        if ((remainingBlocking?.cnt ?? 0) === 0 && unitRow?.status === 'needs_repair') {
          ctx.db.run(
            "UPDATE asset_units SET status = 'available', updated_at = ? WHERE id = ?",
            now,
            existing.unit_id,
          );
          recordActivity(ctx.db, {
            entityType: 'unit',
            entityId: existing.unit_id,
            action: 'status_restored',
            principal,
            summary: `Restored unit ${unitRow.asset_tag} to Available after resolving issue`,
          });
        }
      }
    });

    const updated = ctx.db.get<UnitIssueRow>(
      'SELECT * FROM unit_issues WHERE id = ?',
      existing.id,
    )!;
    sendJson(ctx.res, 200, { issue: mapUnitIssueRow(updated) });
  });

  router.delete('/api/issues/:id', (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const res = ctx.db.run('DELETE FROM unit_issues WHERE id = ?', ctx.params.id);
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Issue not found.');
    sendNoContent(ctx.res);
  });

  router.get('/api/activity', (ctx) => {
    const principal = requireAuth(ctx, 'catalog:read');
    const includeCosts = canViewCosts(principal);
    const canSeeImportDumps = authorize('admin:manage', principal);
    const entityType = ctx.url.searchParams.get('entityType');
    const entityId = ctx.url.searchParams.get('entityId');
    const limit = Math.min(200, Math.max(1, Number(ctx.url.searchParams.get('limit') ?? 50)));

    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (entityType && entityId) {
      clauses.push('entity_type = ? AND entity_id = ?');
      params.push(entityType, entityId);
    }
    if (!includeCosts) {
      clauses.push(
        "NOT (action IN ('attachment_uploaded', 'attachment_deleted') AND json_extract(details_json, '$.kind') = 'receipt')",
      );
    }
    if (!canSeeImportDumps) {
      clauses.push(
        "NOT (action IN ('attachment_uploaded', 'attachment_deleted') AND json_extract(details_json, '$.kind') = 'import_dump')",
      );
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    params.push(limit);

    const rows = ctx.db.all<ActivityLogRow>(
      `SELECT * FROM activity_logs ${whereSql} ORDER BY created_at DESC LIMIT ?`,
      ...params,
    );
    sendJson(ctx.res, 200, { activity: rows.map((r) => mapActivityLogRow(r, includeCosts)) });
  });

  router.post('/api/models/:id/attachments', (ctx) =>
    handleAttachmentUpload(ctx, 'model', ctx.params.id),
  );
  router.post('/api/units/:id/attachments', (ctx) =>
    handleAttachmentUpload(ctx, 'unit', ctx.params.id),
  );
  router.post('/api/events/:id/attachments', (ctx) =>
    handleAttachmentUpload(ctx, 'event', ctx.params.id),
  );

  router.get('/api/attachments/:id/file', (ctx) => {
    const principal = requireAuth(ctx, 'catalog:read');
    const row = ctx.db.get<AttachmentRow>('SELECT * FROM attachments WHERE id = ?', ctx.params.id);
    if (!row) throw new HttpError(404, 'not_found', 'Attachment not found.');
    if (row.kind === 'receipt' && !canViewCosts(principal)) {
      throw new HttpError(403, 'forbidden', 'Financial receipts require admin access.');
    }
    if (row.kind === 'import_dump' && !authorize('admin:manage', principal)) {
      throw new HttpError(403, 'forbidden', 'Import dumps require full admin access.');
    }
    const fullPath = path.join(ctx.config.uploadsDir, row.storage_path);
    if (!fs.existsSync(fullPath)) {
      throw new HttpError(404, 'blob_missing', 'Attachment file is missing on disk.');
    }
    const att = mapAttachmentRow(row);
    const headers = buildAttachmentResponseHeaders(att);
    ctx.res.writeHead(200, headers);
    fs.createReadStream(fullPath).pipe(ctx.res);
  });

  router.delete('/api/attachments/:id', (ctx) => {
    requireAuth(ctx, 'attachments:write_any');
    const row = ctx.db.get<AttachmentRow>('SELECT * FROM attachments WHERE id = ?', ctx.params.id);
    if (!row) throw new HttpError(404, 'not_found', 'Attachment not found.');
    ctx.db.transaction(() => {
      ctx.db.run(
        'UPDATE item_models SET image_attachment_id = NULL WHERE image_attachment_id = ?',
        row.id,
      );
      ctx.db.run('DELETE FROM attachments WHERE id = ?', row.id);
    });
    sendNoContent(ctx.res);
  });

  router.get('/hardware/:snipeitId', (ctx) => {
    const ref = ctx.db.get<{ internal_id: string }>(
      `SELECT internal_id FROM external_refs
       WHERE source = 'snipeit' AND external_entity = 'asset' AND external_id = ?`,
      ctx.params.snipeitId,
    );
    if (!ref) {
      throw new HttpError(404, 'not_found', 'Legacy Snipe-IT asset reference not found.');
    }
    const unit = ctx.db.get<{ asset_tag: string }>(
      'SELECT asset_tag FROM asset_units WHERE id = ?',
      ref.internal_id,
    );
    if (!unit) throw new HttpError(404, 'not_found', 'Mapped asset unit not found.');
    ctx.res.writeHead(302, {
      Location: `/u/${encodeURIComponent(unit.asset_tag)}`,
      'Cache-Control': 'private, no-store',
    });
    ctx.res.end();
  });
}
