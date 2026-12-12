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
import { authorize, canViewCosts } from '../auth/permissions.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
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
import { HttpError, readRawBody, type AppContext, type AppHono } from '../http/router.js';
import { CreateIssueSchema, PatchIssueSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';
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

  const table =
    entityType === 'model' ? 'item_models' : entityType === 'unit' ? 'asset_units' : 'events';
  const exists = db.get<{ id: string }>(`SELECT id FROM ${table} WHERE id = ?`, entityId);
  if (!exists) throw new HttpError(404, 'not_found', `${entityType} not found.`);

  const filename = c.req.query('filename') ?? 'upload.bin';
  const sourceUrl = c.req.query('sourceUrl') ?? null;
  const data = await readRawBody(c, config.maxUploadBytes);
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
    db.run(
      'UPDATE item_models SET image_attachment_id = COALESCE(image_attachment_id, ?) WHERE id = ?',
      attachment.id,
      entityId,
    );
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
    let rows = db
      .all<UnitIssueRow>('SELECT * FROM unit_issues ORDER BY created_at DESC')
      .map(mapUnitIssueRow);
    if (status) rows = rows.filter((r) => r.status === status);
    if (unitId) rows = rows.filter((r) => r.unitId === unitId);

    const activeEventLinks = db.all<{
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
    const plannedEvents = db
      .all<EventRow>("SELECT * FROM events WHERE status = 'planned' ORDER BY start_at ASC")
      .map(mapEventRow);
    if (plannedEvents.length > 0) {
      const allUnits = db
        .all<AssetUnitRow>('SELECT * FROM asset_units')
        .map((u) => mapAssetUnitRow(u, false));
      const allItems = db.all<EventItemRow>('SELECT * FROM event_items').map(mapEventItemRow);
      const allAssigns = db
        .all<EventUnitAssignmentRow>('SELECT * FROM event_unit_assignments')
        .map(mapEventUnitAssignmentRow);
      const allOverrides = db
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

    return c.json({ issues: rows, affectedEventsByUnitId }, 200);
  });

  app.post('/api/issues', async (c) => {
    const principal = requireAuth(c, 'issues:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateIssueSchema);
    const id = createId();
    const now = new Date().toISOString();
    const severity = body.severity;

    db.transaction(() => {
      db.run(
        `INSERT INTO unit_issues
         (id, unit_id, title, description, severity, status, reported_event_id, created_at)
         VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
        id,
        body.unitId,
        body.title,
        body.description,
        severity,
        body.reportedEventId ?? null,
        now,
      );
      if (body.markNeedsRepair || severity === 'blocking') {
        db.run(
          "UPDATE asset_units SET status = 'needs_repair', updated_at = ? WHERE id = ? AND status = 'available'",
          now,
          body.unitId,
        );
      }
      recordActivity(db, {
        entityType: 'unit',
        entityId: body.unitId,
        action: 'issue_opened',
        principal,
        summary: `Opened ${severity} issue: ${body.title}`,
      });
    });

    const row = db.get<UnitIssueRow>('SELECT * FROM unit_issues WHERE id = ?', id)!;
    return c.json({ issue: mapUnitIssueRow(row) }, 201);
  });

  app.patch('/api/issues/:id', async (c) => {
    const principal = requireAuth(c, 'issues:write');
    const db = c.get('db');
    const existing = db.get<UnitIssueRow>(
      'SELECT * FROM unit_issues WHERE id = ?',
      c.req.param('id'),
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Issue not found.');
    const body = await readValidatedJsonBody(c, PatchIssueSchema);

    const nextStatus = body.status ?? existing.status;
    const nextSeverity = body.severity ?? existing.severity;
    const now = new Date().toISOString();
    const resolvedAt = nextStatus === 'resolved' ? (existing.resolved_at ?? now) : null;

    db.transaction(() => {
      db.run(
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

      recordActivity(db, {
        entityType: 'unit',
        entityId: existing.unit_id,
        action: nextStatus === 'resolved' ? 'issue_resolved' : 'issue_updated',
        principal,
        summary: `${nextStatus === 'resolved' ? 'Resolved' : 'Updated'} issue: ${existing.title}`,
      });

      if (nextStatus === 'open' && nextSeverity === 'blocking') {
        db.run(
          "UPDATE asset_units SET status = 'needs_repair', updated_at = ? WHERE id = ? AND status = 'available'",
          now,
          existing.unit_id,
        );
      }

      if (nextStatus === 'resolved' && body.markUnitAvailable) {
        const remainingBlocking = db.get<{ cnt: number }>(
          "SELECT COUNT(*) AS cnt FROM unit_issues WHERE unit_id = ? AND status = 'open' AND severity = 'blocking'",
          existing.unit_id,
        );
        const unitRow = db.get<{ status: string; asset_tag: string }>(
          'SELECT status, asset_tag FROM asset_units WHERE id = ?',
          existing.unit_id,
        );
        if ((remainingBlocking?.cnt ?? 0) === 0 && unitRow?.status === 'needs_repair') {
          db.run(
            "UPDATE asset_units SET status = 'available', updated_at = ? WHERE id = ?",
            now,
            existing.unit_id,
          );
          recordActivity(db, {
            entityType: 'unit',
            entityId: existing.unit_id,
            action: 'status_restored',
            principal,
            summary: `Restored unit ${unitRow.asset_tag} to Available after resolving issue`,
          });
        }
      }
    });

    const updated = db.get<UnitIssueRow>('SELECT * FROM unit_issues WHERE id = ?', existing.id)!;
    return c.json({ issue: mapUnitIssueRow(updated) }, 200);
  });

  app.delete('/api/issues/:id', requireAuthMiddleware('catalog:write'), (c) => {
    const res = c.get('db').run('DELETE FROM unit_issues WHERE id = ?', c.req.param('id'));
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

    const rows = db.all<ActivityLogRow>(
      `SELECT * FROM activity_logs ${whereSql} ORDER BY created_at DESC LIMIT ?`,
      ...params,
    );
    return c.json({ activity: rows.map((r) => mapActivityLogRow(r, includeCosts)) }, 200);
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

  app.get('/api/attachments/:id/file', (c) => {
    const principal = requireAuth(c, 'catalog:read');
    const db = c.get('db');
    const row = db.get<AttachmentRow>('SELECT * FROM attachments WHERE id = ?', c.req.param('id'));
    if (!row) throw new HttpError(404, 'not_found', 'Attachment not found.');
    if (row.kind === 'receipt' && !canViewCosts(principal)) {
      throw new HttpError(403, 'forbidden', 'Financial receipts require admin access.');
    }
    if (row.kind === 'import_dump' && !authorize('admin:manage', principal)) {
      throw new HttpError(403, 'forbidden', 'Import dumps require full admin access.');
    }
    const fullPath = path.join(c.get('config').uploadsDir, row.storage_path);
    if (!fs.existsSync(fullPath)) {
      throw new HttpError(404, 'blob_missing', 'Attachment file is missing on disk.');
    }
    const att = mapAttachmentRow(row);
    const headers = buildAttachmentResponseHeaders(att);
    return new Response(Readable.toWeb(fs.createReadStream(fullPath)) as ReadableStream, {
      status: 200,
      headers,
    });
  });

  app.delete('/api/attachments/:id', requireAuthMiddleware('attachments:write_any'), (c) => {
    const db = c.get('db');
    const row = db.get<AttachmentRow>('SELECT * FROM attachments WHERE id = ?', c.req.param('id'));
    if (!row) throw new HttpError(404, 'not_found', 'Attachment not found.');
    db.transaction(() => {
      db.run(
        'UPDATE item_models SET image_attachment_id = NULL WHERE image_attachment_id = ?',
        row.id,
      );
      db.run('DELETE FROM attachments WHERE id = ?', row.id);
    });
    return c.body(null, 204);
  });

  app.get('/hardware/:snipeitId', (c) => {
    const db = c.get('db');
    const ref = db.get<{ internal_id: string }>(
      `SELECT internal_id FROM external_refs
       WHERE source = 'snipeit' AND external_entity = 'asset' AND external_id = ?`,
      c.req.param('snipeitId'),
    );
    if (!ref) {
      throw new HttpError(404, 'not_found', 'Legacy Snipe-IT asset reference not found.');
    }
    const unit = db.get<{ asset_tag: string }>(
      'SELECT asset_tag FROM asset_units WHERE id = ?',
      ref.internal_id,
    );
    if (!unit) throw new HttpError(404, 'not_found', 'Mapped asset unit not found.');
    c.header('Cache-Control', 'private, no-store');
    return c.redirect(`/u/${encodeURIComponent(unit.asset_tag)}`, 302);
  });
}
