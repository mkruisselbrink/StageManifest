// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * REST routes for event-scoped opaque embedded documents (`/api/events/:id/documents*`)
 * and host embed initialization context (`/api/events/:id/embed-context`).
 */

import { createHash } from 'node:crypto';
import {
  createId,
  isEmbedAppKind,
  type EmbedAppKind,
  type EmbeddedDocumentRecord,
  type EmbeddedDocumentSummaryResponse,
  type EventDemandSummary,
} from '@stagemanifest/core';
import { and, asc, eq, inArray, max } from 'drizzle-orm';
import { attachments, eventEmbeddedDocuments, events } from '../db/schema.js';
import type { AppHono } from '../http/app-env.js';
import { requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError } from '../http/errors.js';
import {
  CreateEmbeddedDocSchema,
  SaveEmbeddedDocSchema,
  UpdateSummaryOnlySchema,
} from '../http/schemas-embedded-docs.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { assertEventPatchMutable } from '../services/event-assignment-guards.js';
import {
  buildEventEmbedContext,
  computeEventReadinessForServer,
} from '../services/event-readiness-service.js';
import { cleanupUnreferencedBlobs } from '../storage/attachments.js';

/** Maximum HTTP request body size (20 MiB) for embedded doc envelopes (`8 MiB` doc + `8 MiB` exports + `2 MiB` summary + overhead). */
const MAX_EMBEDDED_DOC_BODY_BYTES = 20 * 1024 * 1024;

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function toFullRecord(row: typeof eventEmbeddedDocuments.$inferSelect): EmbeddedDocumentRecord {
  return {
    id: row.id,
    eventId: row.eventId,
    appKind: row.appKind,
    label: row.label,
    sortOrder: row.sortOrder,
    revision: row.revision,
    documentJson: row.documentJson,
    documentSha256: row.documentSha256,
    summary: row.summary,
    summarySha256: row.summarySha256,
    derivedExports: row.derivedExports ?? null,
    updatedAt: row.updatedAt,
    updatedByUserId: row.updatedByUserId,
  };
}

function toSummaryResponse(
  row: typeof eventEmbeddedDocuments.$inferSelect,
): EmbeddedDocumentSummaryResponse {
  return {
    id: row.id,
    eventId: row.eventId,
    appKind: row.appKind,
    label: row.label,
    sortOrder: row.sortOrder,
    revision: row.revision,
    documentSha256: row.documentSha256,
    summary: row.summary,
    summarySha256: row.summarySha256,
    derivedExports: row.derivedExports ?? null,
    updatedAt: row.updatedAt,
    updatedByUserId: row.updatedByUserId,
  };
}

function buildDefaultSummary(appKind: EmbedAppKind, title: string): EventDemandSummary {
  return {
    schemaVersion: 1,
    appKind,
    generatorVersion: 0,
    title,
    linkedModelDemands: [],
    cableRunDemands: [],
    capabilityDemands: [],
    preflight: { errorCount: 0, warningCount: 0, highlights: [] },
    unlinkedAdvisories: [],
  };
}

/** Registers `/api/events/:id/documents*` and `/api/events/:id/embed-context` on `app`. */
export function registerEventEmbeddedDocsRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('events:read');
  const canPlanWrite = requireAuthMiddleware('events:plan_write');

  app.get('/api/events/:id/documents', canRead, (c) => {
    const db = c.get('db');
    const eventId = c.req.param('id');
    const event = db.orm.select({ id: events.id }).from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');

    const appKindParam = c.req.query('appKind')?.trim();
    if (appKindParam !== undefined && !isEmbedAppKind(appKindParam)) {
      throw new HttpError(400, 'invalid_input', `Unsupported appKind "${appKindParam}".`);
    }

    const whereClause = appKindParam
      ? and(
          eq(eventEmbeddedDocuments.eventId, eventId),
          eq(eventEmbeddedDocuments.appKind, appKindParam),
        )
      : eq(eventEmbeddedDocuments.eventId, eventId);

    const rows = db.orm
      .select()
      .from(eventEmbeddedDocuments)
      .where(whereClause)
      .orderBy(asc(eventEmbeddedDocuments.sortOrder), asc(eventEmbeddedDocuments.updatedAt))
      .all();

    return c.json({ documents: rows.map(toSummaryResponse) }, 200);
  });

  app.post('/api/events/:id/documents', async (c) => {
    const principal = requireAuth(c, 'events:plan_write');
    const db = c.get('db');
    const eventId = c.req.param('id');
    const event = db.orm.select().from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const body = await readValidatedJsonBody(
      c,
      CreateEmbeddedDocSchema,
      MAX_EMBEDDED_DOC_BODY_BYTES,
    );
    const documentJson = body.documentJson ?? '{}';
    const summary = body.summary ?? buildDefaultSummary(body.appKind, body.label);
    const now = new Date().toISOString();

    const maxSort =
      db.orm
        .select({ maxSort: max(eventEmbeddedDocuments.sortOrder) })
        .from(eventEmbeddedDocuments)
        .where(eq(eventEmbeddedDocuments.eventId, eventId))
        .get()?.maxSort ?? -1;

    const created = db.orm
      .insert(eventEmbeddedDocuments)
      .values({
        id: createId(),
        eventId,
        appKind: body.appKind,
        label: body.label,
        sortOrder: body.sortOrder ?? maxSort + 1,
        revision: 1,
        documentJson,
        documentSha256: sha256Hex(documentJson),
        summary,
        summarySha256: sha256Hex(JSON.stringify(summary)),
        derivedExports: body.derivedExports ?? null,
        updatedAt: now,
        updatedByUserId: principal.userId,
      })
      .returning()
      .get()!;

    return c.json({ document: toFullRecord(created) }, 201);
  });

  app.get('/api/events/:id/documents/:docId', canRead, (c) => {
    const db = c.get('db');
    const eventId = c.req.param('id');
    const docId = c.req.param('docId');
    const event = db.orm.select({ id: events.id }).from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');

    const row = db.orm
      .select()
      .from(eventEmbeddedDocuments)
      .where(and(eq(eventEmbeddedDocuments.id, docId), eq(eventEmbeddedDocuments.eventId, eventId)))
      .get();
    if (!row) throw new HttpError(404, 'not_found', 'Embedded document not found.');

    return c.json({ document: toFullRecord(row) }, 200);
  });

  app.put('/api/events/:id/documents/:docId', async (c) => {
    const principal = requireAuth(c, 'events:plan_write');
    const db = c.get('db');
    const config = c.get('config');
    const eventId = c.req.param('id');
    const docId = c.req.param('docId');
    const event = db.orm.select().from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const body = await readValidatedJsonBody(c, SaveEmbeddedDocSchema, MAX_EMBEDDED_DOC_BODY_BYTES);
    const now = new Date().toISOString();

    const { updated, removedShas } = db.orm.transaction((tx) => {
      const existing = tx
        .select()
        .from(eventEmbeddedDocuments)
        .where(
          and(eq(eventEmbeddedDocuments.id, docId), eq(eventEmbeddedDocuments.eventId, eventId)),
        )
        .get();
      if (!existing) throw new HttpError(404, 'not_found', 'Embedded document not found.');

      if (body.baseRevision !== existing.revision) {
        throw new HttpError(
          409,
          'revision_conflict',
          `Document revision conflict: expected ${existing.revision}, got ${String(body.baseRevision)}.`,
          { currentRevision: existing.revision },
        );
      }

      if (body.summary.appKind !== existing.appKind) {
        throw new HttpError(
          400,
          'invalid_input',
          `summary.appKind ("${body.summary.appKind}") must match document appKind ("${existing.appKind}").`,
        );
      }

      const uniqueRemovedIds = [...new Set(body.removedAssetIds ?? [])];
      const shasToCleanup: string[] = [];
      if (uniqueRemovedIds.length > 0) {
        const assetRows = tx
          .select()
          .from(attachments)
          .where(inArray(attachments.id, uniqueRemovedIds))
          .all();
        const byId = new Map(assetRows.map((a) => [a.id, a]));
        for (const assetId of uniqueRemovedIds) {
          const att = byId.get(assetId);
          if (!att) {
            throw new HttpError(
              400,
              'invalid_asset_id',
              `Referenced removedAssetId "${assetId}" does not exist.`,
            );
          }
          if (
            att.entityType !== 'event' ||
            att.entityId !== event.id ||
            att.kind !== 'stage_underlay'
          ) {
            throw new HttpError(
              403,
              'forbidden',
              `Asset "${assetId}" does not belong to this event as a stage_underlay.`,
            );
          }
          shasToCleanup.push(att.sha256);
        }
        tx.delete(attachments).where(inArray(attachments.id, uniqueRemovedIds)).run();
      }

      const nextRow = tx
        .update(eventEmbeddedDocuments)
        .set({
          label: body.label ?? existing.label,
          sortOrder: body.sortOrder ?? existing.sortOrder,
          revision: existing.revision + 1,
          documentJson: body.documentJson,
          documentSha256: sha256Hex(body.documentJson),
          summary: body.summary,
          summarySha256: sha256Hex(JSON.stringify(body.summary)),
          derivedExports:
            body.derivedExports === undefined ? existing.derivedExports : body.derivedExports,
          updatedAt: now,
          updatedByUserId: principal.userId,
        })
        .where(eq(eventEmbeddedDocuments.id, existing.id))
        .returning()
        .get()!;

      return { updated: nextRow, removedShas: shasToCleanup };
    });

    if (removedShas.length > 0) {
      cleanupUnreferencedBlobs(db, config.uploadsDir, removedShas);
    }

    const readinessRes = computeEventReadinessForServer(db, event);
    return c.json(
      {
        document: toFullRecord(updated),
        readiness: {
          isReady: readinessRes.readiness.isReady,
          shortfallCount: readinessRes.shortfallCount,
        },
      },
      200,
    );
  });

  app.patch('/api/events/:id/documents/:docId/summary', async (c) => {
    const principal = requireAuth(c, 'events:plan_write');
    const db = c.get('db');
    const eventId = c.req.param('id');
    const docId = c.req.param('docId');
    const event = db.orm.select().from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const existing = db.orm
      .select()
      .from(eventEmbeddedDocuments)
      .where(and(eq(eventEmbeddedDocuments.id, docId), eq(eventEmbeddedDocuments.eventId, eventId)))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Embedded document not found.');

    const body = await readValidatedJsonBody(
      c,
      UpdateSummaryOnlySchema,
      MAX_EMBEDDED_DOC_BODY_BYTES,
    );
    if (body.baseRevision !== existing.revision) {
      throw new HttpError(
        409,
        'revision_conflict',
        `Document revision conflict: expected ${existing.revision}, got ${body.baseRevision}.`,
        { currentRevision: existing.revision },
      );
    }
    if (body.summary.appKind !== existing.appKind) {
      throw new HttpError(
        400,
        'invalid_input',
        `summary.appKind ("${body.summary.appKind}") must match document appKind ("${existing.appKind}").`,
      );
    }

    const now = new Date().toISOString();
    const updated = db.orm
      .update(eventEmbeddedDocuments)
      .set({
        summary: body.summary,
        summarySha256: sha256Hex(JSON.stringify(body.summary)),
        derivedExports:
          body.derivedExports === undefined ? existing.derivedExports : body.derivedExports,
        updatedAt: now,
        updatedByUserId: principal.userId,
      })
      .where(eq(eventEmbeddedDocuments.id, existing.id))
      .returning()
      .get()!;

    const readinessRes = computeEventReadinessForServer(db, event);
    return c.json(
      {
        document: toSummaryResponse(updated),
        revision: updated.revision,
        summarySha256: updated.summarySha256,
        readiness: {
          isReady: readinessRes.readiness.isReady,
          shortfallCount: readinessRes.shortfallCount,
        },
      },
      200,
    );
  });

  app.delete('/api/events/:id/documents/:docId', canPlanWrite, (c) => {
    const db = c.get('db');
    const eventId = c.req.param('id');
    const docId = c.req.param('docId');
    const event = db.orm.select().from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const res = db.orm
      .delete(eventEmbeddedDocuments)
      .where(and(eq(eventEmbeddedDocuments.id, docId), eq(eventEmbeddedDocuments.eventId, eventId)))
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Embedded document not found.');
    return c.body(null, 204);
  });

  app.get('/api/events/:id/embed-context', canRead, (c) => {
    const db = c.get('db');
    const config = c.get('config');
    const eventId = c.req.param('id');
    const event = db.orm.select().from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');

    const appKindParam = c.req.query('appKind')?.trim();
    if (appKindParam !== undefined && !isEmbedAppKind(appKindParam)) {
      throw new HttpError(400, 'invalid_input', `Unsupported appKind "${appKindParam}".`);
    }

    return c.json(buildEventEmbedContext(db, config, event, appKindParam), 200);
  });

  app.get('/api/events/:id/stage-plot', canRead, (c) => {
    const db = c.get('db');
    const eventId = c.req.param('id');
    const event = db.orm.select({ id: events.id }).from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');

    const includeSvgs = c.req.query('includeSvgs') === '1';
    const rows = db.orm
      .select()
      .from(eventEmbeddedDocuments)
      .where(
        and(
          eq(eventEmbeddedDocuments.eventId, eventId),
          eq(eventEmbeddedDocuments.appKind, 'stageplot'),
        ),
      )
      .orderBy(asc(eventEmbeddedDocuments.sortOrder), asc(eventEmbeddedDocuments.updatedAt))
      .all();

    return c.json(
      {
        eventId,
        documents: rows.map((row) => ({
          id: row.id,
          label: row.label,
          sortOrder: row.sortOrder,
          revision: row.revision,
          updatedAt: row.updatedAt,
          summary: row.summary,
          patchSheet: row.derivedExports?.patchSheet ?? null,
          ...(includeSvgs ? { plotSvgs: row.derivedExports?.plotSvgs ?? [] } : {}),
        })),
      },
      200,
    );
  });
}
