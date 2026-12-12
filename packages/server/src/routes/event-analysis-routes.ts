// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Event readiness solver, requirement waivers, sweep-line conflicts,
 * WebSpeakerSim `.wss-project.json` import/export, and cost-free offline bundles.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  buildWssProjectFromEvent,
  createId,
  evaluateEventConflicts,
  parseWssProjectSpeakers,
  parseWssSpeakerJson,
  solveEventReadiness,
  type EventSpeakerExportItem,
  type WssSpeakerJson,
} from '@stagemanifest/core';
import { requireAuthMiddleware } from '../http/auth-context.js';
import {
  loadCatalogGraph,
  mapAttachmentRow,
  mapEventContainerOverrideRow,
  mapEventItemRow,
  mapEventRequirementOverrideRow,
  mapEventRow,
  mapEventUnitAssignmentRow,
  mapLocationRow,
  type AttachmentRow,
  type EventContainerOverrideRow,
  type EventItemRow,
  type EventRequirementOverrideRow,
  type EventRow,
  type EventUnitAssignmentRow,
  type LocationRow,
} from '../http/mappers.js';
import { HttpError, type AppHono } from '../http/router.js';
import { UpsertWaiverSchema, WssImportSchema } from '../http/schemas-events.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { assertEventPlanMutable } from './event-assignment-guards.js';

/** Registers readiness, waivers, conflicts, WSS project import/export, and offline bundle routes. */
export function registerEventAnalysisRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('events:read');
  const canPlanWrite = requireAuthMiddleware('events:plan_write');

  app.get('/api/events/:id/readiness', canRead, (c) => {
    const db = c.get('db');
    const row = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!row) throw new HttpError(404, 'not_found', 'Event not found.');
    const event = mapEventRow(row);
    const graph = loadCatalogGraph(db, false);
    const eventItems = db
      .all<EventItemRow>('SELECT * FROM event_items WHERE event_id = ?', event.id)
      .map(mapEventItemRow);
    const assignments = db
      .all<EventUnitAssignmentRow>(
        'SELECT * FROM event_unit_assignments WHERE event_id = ?',
        event.id,
      )
      .map(mapEventUnitAssignmentRow);
    const containerOverrides = db
      .all<EventContainerOverrideRow>(
        'SELECT * FROM event_container_overrides WHERE event_id = ?',
        event.id,
      )
      .map(mapEventContainerOverrideRow);
    const waivers = db
      .all<EventRequirementOverrideRow>(
        'SELECT * FROM event_requirement_overrides WHERE event_id = ?',
        event.id,
      )
      .map(mapEventRequirementOverrideRow);

    const report = solveEventReadiness({
      event,
      eventItems,
      assignments,
      containerOverrides,
      waivers,
      models: graph.models,
      units: graph.units,
      bulkStock: graph.bulkStock,
    });
    return c.json({ readiness: report }, 200);
  });

  app.put('/api/events/:id/waivers/:kind', canPlanWrite, async (c) => {
    const db = c.get('db');
    const ev = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readValidatedJsonBody(c, UpsertWaiverSchema);
    const qty = body.waivedQuantity;
    const kind = c.req.param('kind');

    const existing = db.get<EventRequirementOverrideRow>(
      'SELECT * FROM event_requirement_overrides WHERE event_id = ? AND requirement_kind = ?',
      ev.id,
      kind,
    );
    const id = existing?.id ?? createId();
    if (existing) {
      db.run(
        'UPDATE event_requirement_overrides SET waived_quantity = ?, reason = ? WHERE id = ?',
        qty,
        body.reason ?? existing.reason,
        existing.id,
      );
    } else {
      db.run(
        `INSERT INTO event_requirement_overrides (id, event_id, requirement_kind, waived_quantity, reason)
         VALUES (?, ?, ?, ?, ?)`,
        id,
        ev.id,
        kind,
        qty,
        body.reason ?? '',
      );
    }
    const updated = db.get<EventRequirementOverrideRow>(
      'SELECT * FROM event_requirement_overrides WHERE id = ?',
      id,
    )!;
    return c.json({ waiver: mapEventRequirementOverrideRow(updated) }, 200);
  });

  app.delete('/api/events/:id/waivers/:kind', canPlanWrite, (c) => {
    const db = c.get('db');
    const ev = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    db.run(
      'DELETE FROM event_requirement_overrides WHERE event_id = ? AND requirement_kind = ?',
      ev.id,
      c.req.param('kind'),
    );
    return c.body(null, 204);
  });

  app.get('/api/events/:id/conflicts', canRead, (c) => {
    const db = c.get('db');
    const target = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!target) throw new HttpError(404, 'not_found', 'Event not found.');
    const graph = loadCatalogGraph(db, false);
    const events = db.all<EventRow>('SELECT * FROM events').map(mapEventRow);
    const eventItems = db.all<EventItemRow>('SELECT * FROM event_items').map(mapEventItemRow);
    const assignments = db
      .all<EventUnitAssignmentRow>('SELECT * FROM event_unit_assignments')
      .map(mapEventUnitAssignmentRow);
    const containerOverrides = db
      .all<EventContainerOverrideRow>('SELECT * FROM event_container_overrides')
      .map(mapEventContainerOverrideRow);

    const conflicts = evaluateEventConflicts({
      targetEventId: target.id,
      nowIso: new Date().toISOString(),
      turnaroundBufferHours: c.get('config').turnaroundBufferHours,
      events,
      eventItems,
      assignments,
      containerOverrides,
      models: graph.models,
      units: graph.units,
      bulkStock: graph.bulkStock,
      issues: graph.openIssues,
    });
    return c.json({ conflicts }, 200);
  });

  app.post('/api/events/:id/wss-import', canPlanWrite, async (c) => {
    const db = c.get('db');
    const ev = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readValidatedJsonBody(c, WssImportSchema);
    const models = loadCatalogGraph(db, false).models;
    const parsed = parseWssProjectSpeakers(body.projectJson, models);

    const added: Array<{ speakerId: string; modelId: string; quantity: number }> = [];
    const unmapped: Array<{ speakerId: string; quantity: number }> = [];
    const now = new Date().toISOString();

    db.transaction(() => {
      for (const tally of parsed.speakers) {
        if (tally.activeCount <= 0) continue;
        const mappedModelId = body.mapping?.[tally.speakerId] ?? tally.suggestedModelId;
        if (!mappedModelId) {
          unmapped.push({ speakerId: tally.speakerId, quantity: tally.activeCount });
          continue;
        }
        db.run(
          `INSERT INTO event_items (id, event_id, model_id, quantity, source, notes, created_at)
           VALUES (?, ?, ?, ?, 'wss_import', ?, ?)`,
          createId(),
          ev.id,
          mappedModelId,
          tally.activeCount,
          `Imported from WebSpeakerSim (${tally.speakerId})`,
          now,
        );
        added.push({
          speakerId: tally.speakerId,
          modelId: mappedModelId,
          quantity: tally.activeCount,
        });
      }
    });

    return c.json({ projectName: parsed.projectName, added, unmapped }, 200);
  });

  app.get('/api/events/:id/wss-export', canRead, (c) => {
    const db = c.get('db');
    const ev = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('id'));
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const items = db
      .all<EventItemRow>('SELECT * FROM event_items WHERE event_id = ?', ev.id)
      .map(mapEventItemRow);
    const graph = loadCatalogGraph(db, false);
    const modelsById = new Map(graph.models.map((m) => [m.id, m]));
    const speakerCatIds = new Set(
      graph.categories.filter((c2) => c2.specSchemaKey === 'speaker').map((c2) => c2.id),
    );

    const includeMonitors = c.req.query('includeMonitors') === 'true';
    const wssAttachments = db.all<AttachmentRow>(
      "SELECT * FROM attachments WHERE entity_type = 'model' AND kind = 'wss_speaker' ORDER BY created_at DESC",
    );
    const attachedByModelId = new Map<string, WssSpeakerJson>();
    const uploadsDir = c.get('config').uploadsDir;
    for (const att of wssAttachments) {
      if (attachedByModelId.has(att.entity_id)) continue;
      const fullPath = path.join(uploadsDir, att.storage_path);
      if (!fs.existsSync(fullPath)) continue;
      try {
        attachedByModelId.set(
          att.entity_id,
          parseWssSpeakerJson(fs.readFileSync(fullPath, 'utf8')),
        );
      } catch {
        // Skip malformed attachment
      }
    }

    const exportItems: EventSpeakerExportItem[] = [];
    for (const item of items) {
      const model = modelsById.get(item.modelId);
      if (!model || !speakerCatIds.has(model.categoryId)) continue;
      exportItems.push({
        model,
        quantity: item.quantity,
        attachedSpeaker: attachedByModelId.get(model.id) ?? null,
      });
    }

    const exported = buildWssProjectFromEvent({ id: ev.id, name: ev.name }, exportItems, {
      includeMonitors,
      exportedAtIso: new Date().toISOString(),
    });
    return c.json(exported, 200);
  });

  // Cost-free read-only offline bundle for venue PWA pinning
  app.get('/api/offline/event-bundle/:eventId', canRead, (c) => {
    const db = c.get('db');
    const ev = db.get<EventRow>('SELECT * FROM events WHERE id = ?', c.req.param('eventId'));
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const event = mapEventRow(ev);

    // Explicitly includeCosts = false so offline IndexedDB NEVER stores financial figures
    const graph = loadCatalogGraph(db, false);
    const items = db
      .all<EventItemRow>('SELECT * FROM event_items WHERE event_id = ?', event.id)
      .map(mapEventItemRow);
    const assignments = db
      .all<EventUnitAssignmentRow>(
        'SELECT * FROM event_unit_assignments WHERE event_id = ?',
        event.id,
      )
      .map(mapEventUnitAssignmentRow);
    const containerOverrides = db
      .all<EventContainerOverrideRow>(
        'SELECT * FROM event_container_overrides WHERE event_id = ?',
        event.id,
      )
      .map(mapEventContainerOverrideRow);
    const waivers = db
      .all<EventRequirementOverrideRow>(
        'SELECT * FROM event_requirement_overrides WHERE event_id = ?',
        event.id,
      )
      .map(mapEventRequirementOverrideRow);

    const modelIds = new Set<string>(items.map((i) => i.modelId));
    const unitIds = new Set<string>(assignments.map((a) => a.unitId));
    const attachments = db
      .all<AttachmentRow>(
        "SELECT * FROM attachments WHERE kind IN ('manual_pdf', 'datasheet_pdf', 'photo')",
      )
      .map(mapAttachmentRow)
      .filter(
        (a) =>
          (a.entityType === 'model' && modelIds.has(a.entityId)) ||
          (a.entityType === 'unit' && unitIds.has(a.entityId)) ||
          (a.entityType === 'event' && a.entityId === event.id),
      );

    const locations = db
      .all<LocationRow>('SELECT * FROM locations ORDER BY name ASC')
      .map(mapLocationRow);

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
        locations,
        bulkStock: graph.bulkStock,
        issues: graph.openIssues,
        attachments,
      },
      200,
    );
  });
}
