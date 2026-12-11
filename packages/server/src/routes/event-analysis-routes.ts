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
import { requireAuth } from '../http/auth-context.js';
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
import { HttpError, readJsonBody, sendJson, sendNoContent, type Router } from '../http/router.js';
import { assertEventPlanMutable } from './event-assignment-guards.js';

/** Registers readiness, waivers, conflicts, WSS project import/export, and offline bundle routes. */
export function registerEventAnalysisRoutes(router: Router): void {
  router.get('/api/events/:id/readiness', (ctx) => {
    requireAuth(ctx, 'events:read');
    const row = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!row) throw new HttpError(404, 'not_found', 'Event not found.');
    const event = mapEventRow(row);
    const graph = loadCatalogGraph(ctx.db, false);
    const eventItems = ctx.db
      .all<EventItemRow>('SELECT * FROM event_items WHERE event_id = ?', event.id)
      .map(mapEventItemRow);
    const assignments = ctx.db
      .all<EventUnitAssignmentRow>(
        'SELECT * FROM event_unit_assignments WHERE event_id = ?',
        event.id,
      )
      .map(mapEventUnitAssignmentRow);
    const containerOverrides = ctx.db
      .all<EventContainerOverrideRow>(
        'SELECT * FROM event_container_overrides WHERE event_id = ?',
        event.id,
      )
      .map(mapEventContainerOverrideRow);
    const waivers = ctx.db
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
    sendJson(ctx.res, 200, { readiness: report });
  });

  router.put('/api/events/:id/waivers/:kind', async (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readJsonBody<{ waivedQuantity?: number; reason?: string }>(ctx.req);
    const qty = Math.max(0, Math.trunc(body.waivedQuantity ?? 0));
    const kind = ctx.params.kind;

    const existing = ctx.db.get<EventRequirementOverrideRow>(
      'SELECT * FROM event_requirement_overrides WHERE event_id = ? AND requirement_kind = ?',
      ev.id,
      kind,
    );
    const id = existing?.id ?? createId();
    if (existing) {
      ctx.db.run(
        'UPDATE event_requirement_overrides SET waived_quantity = ?, reason = ? WHERE id = ?',
        qty,
        body.reason ?? existing.reason,
        existing.id,
      );
    } else {
      ctx.db.run(
        `INSERT INTO event_requirement_overrides (id, event_id, requirement_kind, waived_quantity, reason)
         VALUES (?, ?, ?, ?, ?)`,
        id,
        ev.id,
        kind,
        qty,
        body.reason ?? '',
      );
    }
    const updated = ctx.db.get<EventRequirementOverrideRow>(
      'SELECT * FROM event_requirement_overrides WHERE id = ?',
      id,
    )!;
    sendJson(ctx.res, 200, { waiver: mapEventRequirementOverrideRow(updated) });
  });

  router.delete('/api/events/:id/waivers/:kind', (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    ctx.db.run(
      'DELETE FROM event_requirement_overrides WHERE event_id = ? AND requirement_kind = ?',
      ctx.params.id,
      ctx.params.kind,
    );
    sendNoContent(ctx.res);
  });

  router.get('/api/events/:id/conflicts', (ctx) => {
    requireAuth(ctx, 'events:read');
    const target = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!target) throw new HttpError(404, 'not_found', 'Event not found.');
    const graph = loadCatalogGraph(ctx.db, false);
    const events = ctx.db.all<EventRow>('SELECT * FROM events').map(mapEventRow);
    const eventItems = ctx.db.all<EventItemRow>('SELECT * FROM event_items').map(mapEventItemRow);
    const assignments = ctx.db
      .all<EventUnitAssignmentRow>('SELECT * FROM event_unit_assignments')
      .map(mapEventUnitAssignmentRow);
    const containerOverrides = ctx.db
      .all<EventContainerOverrideRow>('SELECT * FROM event_container_overrides')
      .map(mapEventContainerOverrideRow);

    const conflicts = evaluateEventConflicts({
      targetEventId: target.id,
      nowIso: new Date().toISOString(),
      turnaroundBufferHours: ctx.config.turnaroundBufferHours,
      events,
      eventItems,
      assignments,
      containerOverrides,
      models: graph.models,
      units: graph.units,
      bulkStock: graph.bulkStock,
      issues: graph.openIssues,
    });
    sendJson(ctx.res, 200, { conflicts });
  });

  router.post('/api/events/:id/wss-import', async (ctx) => {
    requireAuth(ctx, 'events:plan_write');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readJsonBody<{
      projectJson?: string;
      mapping?: Record<string, string>;
    }>(ctx.req);
    if (!body.projectJson) {
      throw new HttpError(400, 'invalid_input', 'projectJson string is required.');
    }

    const models = loadCatalogGraph(ctx.db, false).models;
    const parsed = parseWssProjectSpeakers(body.projectJson, models);

    const added: Array<{ speakerId: string; modelId: string; quantity: number }> = [];
    const unmapped: Array<{ speakerId: string; quantity: number }> = [];
    const now = new Date().toISOString();

    ctx.db.transaction(() => {
      for (const tally of parsed.speakers) {
        if (tally.activeCount <= 0) continue;
        const mappedModelId = body.mapping?.[tally.speakerId] ?? tally.suggestedModelId;
        if (!mappedModelId) {
          unmapped.push({ speakerId: tally.speakerId, quantity: tally.activeCount });
          continue;
        }
        ctx.db.run(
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

    sendJson(ctx.res, 200, {
      projectName: parsed.projectName,
      added,
      unmapped,
    });
  });

  router.get('/api/events/:id/wss-export', (ctx) => {
    requireAuth(ctx, 'events:read');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.id);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const items = ctx.db
      .all<EventItemRow>('SELECT * FROM event_items WHERE event_id = ?', ev.id)
      .map(mapEventItemRow);
    const graph = loadCatalogGraph(ctx.db, false);
    const modelsById = new Map(graph.models.map((m) => [m.id, m]));
    const speakerCatIds = new Set(
      graph.categories.filter((c) => c.specSchemaKey === 'speaker').map((c) => c.id),
    );

    const includeMonitors = ctx.url.searchParams.get('includeMonitors') === 'true';
    const wssAttachments = ctx.db.all<AttachmentRow>(
      "SELECT * FROM attachments WHERE entity_type = 'model' AND kind = 'wss_speaker' ORDER BY created_at DESC",
    );
    const attachedByModelId = new Map<string, WssSpeakerJson>();
    for (const att of wssAttachments) {
      if (attachedByModelId.has(att.entity_id)) continue;
      const fullPath = path.join(ctx.config.uploadsDir, att.storage_path);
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
    sendJson(ctx.res, 200, exported);
  });

  // Cost-free read-only offline bundle for venue PWA pinning (SEC5)
  router.get('/api/offline/event-bundle/:eventId', (ctx) => {
    requireAuth(ctx, 'events:read');
    const ev = ctx.db.get<EventRow>('SELECT * FROM events WHERE id = ?', ctx.params.eventId);
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const event = mapEventRow(ev);

    // Explicitly includeCosts = false so offline IndexedDB NEVER stores financial figures
    const graph = loadCatalogGraph(ctx.db, false);
    const items = ctx.db
      .all<EventItemRow>('SELECT * FROM event_items WHERE event_id = ?', event.id)
      .map(mapEventItemRow);
    const assignments = ctx.db
      .all<EventUnitAssignmentRow>(
        'SELECT * FROM event_unit_assignments WHERE event_id = ?',
        event.id,
      )
      .map(mapEventUnitAssignmentRow);
    const containerOverrides = ctx.db
      .all<EventContainerOverrideRow>(
        'SELECT * FROM event_container_overrides WHERE event_id = ?',
        event.id,
      )
      .map(mapEventContainerOverrideRow);
    const waivers = ctx.db
      .all<EventRequirementOverrideRow>(
        'SELECT * FROM event_requirement_overrides WHERE event_id = ?',
        event.id,
      )
      .map(mapEventRequirementOverrideRow);

    const modelIds = new Set<string>(items.map((i) => i.modelId));
    const unitIds = new Set<string>(assignments.map((a) => a.unitId));
    const attachments = ctx.db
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

    const locations = ctx.db
      .all<LocationRow>('SELECT * FROM locations ORDER BY name ASC')
      .map(mapLocationRow);

    sendJson(ctx.res, 200, {
      syncedAt: new Date().toISOString(),
      instanceTimezone: ctx.config.instanceTimezone,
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
    });
  });
}
