// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event readiness solver, requirement waivers, sweep-line conflicts,
 * and cost-free offline bundles.
 */

import { createId, evaluateEventConflicts, type EmbeddedDocumentRecord } from '@stagemanifest/core';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  attachments,
  eventContainerOverrides,
  eventEmbeddedDocuments,
  eventItems,
  eventRequirementOverrides,
  events,
  eventUnitAssignments,
  locations,
} from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { loadCatalogGraph } from '../http/mappers.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { UpsertWaiverSchema } from '../http/schemas-events.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { assertEventPlanMutable } from '../services/event-assignment-guards.js';
import { computeEventReadinessForServer } from '../services/event-readiness-service.js';

/** Registers readiness, waivers, conflicts, and offline bundle routes. */
export function registerEventAnalysisRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('events:read');
  const canPlanWrite = requireAuthMiddleware('events:plan_write');

  app.get('/api/events/:id/readiness', canRead, (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    const { readiness, stagePlotSummary } = computeEventReadinessForServer(db, event);
    return c.json({ readiness, stagePlotSummary }, 200);
  });

  app.put('/api/events/:id/waivers/:kind', canPlanWrite, async (c) => {
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readValidatedJsonBody(c, UpsertWaiverSchema);
    const qty = body.waivedQuantity;
    const kind = c.req.param('kind');

    const existing = db.orm
      .select()
      .from(eventRequirementOverrides)
      .where(
        and(
          eq(eventRequirementOverrides.eventId, ev.id),
          eq(eventRequirementOverrides.requirementKind, kind),
        ),
      )
      .get();
    const waiver = existing
      ? db.orm
          .update(eventRequirementOverrides)
          .set({ waivedQuantity: qty, reason: body.reason ?? existing.reason })
          .where(eq(eventRequirementOverrides.id, existing.id))
          .returning()
          .get()!
      : db.orm
          .insert(eventRequirementOverrides)
          .values({
            id: createId(),
            eventId: ev.id,
            requirementKind: kind,
            waivedQuantity: qty,
            reason: body.reason ?? '',
          })
          .returning()
          .get()!;
    return c.json({ waiver }, 200);
  });

  app.delete('/api/events/:id/waivers/:kind', canPlanWrite, (c) => {
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    db.orm
      .delete(eventRequirementOverrides)
      .where(
        and(
          eq(eventRequirementOverrides.eventId, ev.id),
          eq(eventRequirementOverrides.requirementKind, c.req.param('kind')),
        ),
      )
      .run();
    return c.body(null, 204);
  });

  app.get('/api/events/:id/conflicts', canRead, (c) => {
    const db = c.get('db');
    const target = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!target) throw new HttpError(404, 'not_found', 'Event not found.');
    const graph = loadCatalogGraph(db, false);
    const allEvents = db.orm.select().from(events).all();
    const allEventItems = db.orm.select().from(eventItems).all();
    const allAssignments = db.orm.select().from(eventUnitAssignments).all();
    const allOverrides = db.orm.select().from(eventContainerOverrides).all();

    const conflicts = evaluateEventConflicts({
      targetEventId: target.id,
      nowIso: new Date().toISOString(),
      turnaroundBufferHours: c.get('config').turnaroundBufferHours,
      events: allEvents,
      eventItems: allEventItems,
      assignments: allAssignments,
      containerOverrides: allOverrides,
      models: graph.models,
      units: graph.units,
      bulkStock: graph.bulkStock,
      issues: graph.openIssues,
    });
    return c.json({ conflicts }, 200);
  });

  // Cost-free read-only offline bundle for venue PWA pinning
  app.get('/api/offline/event-bundle/:eventId', canRead, (c) => {
    const db = c.get('db');
    const event = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('eventId')))
      .get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');

    // Explicitly includeCosts = false so offline IndexedDB NEVER stores financial figures
    const graph = loadCatalogGraph(db, false);
    const items = db.orm.select().from(eventItems).where(eq(eventItems.eventId, event.id)).all();
    const assignments = db.orm
      .select()
      .from(eventUnitAssignments)
      .where(eq(eventUnitAssignments.eventId, event.id))
      .all();
    const containerOverrides = db.orm
      .select()
      .from(eventContainerOverrides)
      .where(eq(eventContainerOverrides.eventId, event.id))
      .all();
    const waivers = db.orm
      .select()
      .from(eventRequirementOverrides)
      .where(eq(eventRequirementOverrides.eventId, event.id))
      .all();

    const modelIds = new Set<string>(items.map((i) => i.modelId));
    const unitIds = new Set<string>(assignments.map((a) => a.unitId));
    const embeddedDocs: EmbeddedDocumentRecord[] = db.orm
      .select()
      .from(eventEmbeddedDocuments)
      .where(eq(eventEmbeddedDocuments.eventId, event.id))
      .orderBy(asc(eventEmbeddedDocuments.sortOrder), asc(eventEmbeddedDocuments.updatedAt))
      .all()
      .map((row) => ({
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
      }));
    for (const doc of embeddedDocs) {
      for (const demand of doc.summary.linkedModelDemands) {
        modelIds.add(demand.modelId);
      }
    }
    const bundleAttachments = db.orm
      .select()
      .from(attachments)
      .where(
        inArray(attachments.kind, [
          'manual_pdf',
          'datasheet_pdf',
          'photo',
          'frequency_response_chart',
          'polar_pattern_chart',
          'gll_data',
          'wss_speaker',
          'stage_underlay',
          'other',
        ]),
      )
      .all()
      .filter(
        (a) =>
          (a.entityType === 'model' && modelIds.has(a.entityId)) ||
          (a.entityType === 'unit' && unitIds.has(a.entityId)) ||
          (a.entityType === 'event' && a.entityId === event.id),
      );

    const allLocations = db.orm.select().from(locations).orderBy(asc(locations.name)).all();

    return c.json(
      {
        syncedAt: new Date().toISOString(),
        instanceTimezone: c.get('config').instanceTimezone,
        event,
        items,
        assignments,
        containerOverrides,
        waivers,
        models: graph.models,
        units: graph.units,
        categories: graph.categories,
        locations: allLocations,
        bulkStock: graph.bulkStock,
        issues: graph.openIssues,
        attachments: bundleAttachments,
        embeddedDocuments: embeddedDocs,
      },
      200,
    );
  });
}
