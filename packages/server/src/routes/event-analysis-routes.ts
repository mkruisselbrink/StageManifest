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
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import {
  attachments,
  connectorTypes,
  eventContainerOverrides,
  eventItems,
  eventRequirementOverrides,
  events,
  eventUnitAssignments,
  locations,
  signalTypes,
  wirelessFamilies,
} from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { loadCatalogGraph } from '../http/mappers.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { UpsertWaiverSchema, WssImportSchema } from '../http/schemas-events.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { assertEventPlanMutable } from '../services/event-assignment-guards.js';
import {
  computeEventPatchSheetFromData,
  loadEventPatchRows,
} from '../services/event-patch-loader.js';
import { loadEventStagePlotsWithVerification } from '../services/event-stage-plot-loader.js';

/** Registers readiness, waivers, conflicts, WSS project import/export, and offline bundle routes. */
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

    const patchRows = loadEventPatchRows(db, event.id);
    const hasPatchData =
      patchRows.acts.length > 0 ||
      patchRows.devices.length > 0 ||
      patchRows.inputPatches.length > 0 ||
      patchRows.outputPatches.length > 0;
    const patchSheet = hasPatchData
      ? computeEventPatchSheetFromData({
          event,
          acts: patchRows.acts,
          devices: patchRows.devices,
          inputPatches: patchRows.inputPatches,
          outputPatches: patchRows.outputPatches,
          eventItems: items,
          assignments,
          containerOverrides,
          categories: graph.categories,
          models: graph.models,
          units: graph.units,
          bulkStock: graph.bulkStock,
          connectorTypes: db.orm.select().from(connectorTypes).all(),
          signalTypes: db.orm.select().from(signalTypes).all(),
        })
      : null;

    const stagePlotData = loadEventStagePlotsWithVerification(db, event.id);
    const supersededKinds = new Set<string>([
      ...(patchSheet?.rollup.supersededCableRequirementKinds ?? []),
      ...stagePlotData.verification.supersededRequirementKinds,
    ]);
    const supersededShortfalls = new Set<string>([
      ...(patchSheet?.rollup.supersededCableShortfallKinds ?? []),
      ...stagePlotData.verification.supersededShortfalls,
    ]);

    const allFamilies = db.orm.select().from(wirelessFamilies).all();
    const report = solveEventReadiness({
      event,
      eventItems: items,
      assignments,
      containerOverrides,
      waivers,
      models: graph.models,
      units: graph.units,
      bulkStock: graph.bulkStock,
      supersededRequirementKinds: supersededKinds.size > 0 ? supersededKinds : undefined,
      supersededShortfalls: supersededShortfalls.size > 0 ? supersededShortfalls : undefined,
      wirelessFamilies: allFamilies,
    });
    const patchSummary = patchSheet
      ? {
          actCount: patchSheet.acts.length,
          deviceCount: patchSheet.devices.length,
          totalCableRuns: patchSheet.rollup.cableRuns.length,
          errorCount: patchSheet.validation.filter((v) => v.severity === 'error').length,
          warningCount: patchSheet.validation.filter((v) => v.severity === 'warning').length,
          supersededCableKinds: patchSheet.rollup.supersededCableRequirementKinds,
        }
      : null;
    const stagePlotSummary =
      stagePlotData.plots.length > 0
        ? {
            plotCount: stagePlotData.plots.length,
            circuitCount: stagePlotData.verification.circuits.length,
            runCount: stagePlotData.verification.runs.length,
            errorCount: stagePlotData.verification.issues.filter((i) => i.severity === 'error')
              .length,
            warningCount: stagePlotData.verification.issues.filter((i) => i.severity === 'warning')
              .length,
          }
        : null;
    return c.json({ readiness: report, patchSummary, stagePlotSummary }, 200);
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

  app.post('/api/events/:id/wss-import', canPlanWrite, async (c) => {
    const db = c.get('db');
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPlanMutable(ev);
    const body = await readValidatedJsonBody(c, WssImportSchema);
    const models = loadCatalogGraph(db, false).models;
    const parsed = parseWssProjectSpeakers(body.projectJson, models);

    const added: Array<{ speakerId: string; modelId: string; quantity: number }> = [];
    const unmapped: Array<{ speakerId: string; quantity: number }> = [];
    const now = new Date().toISOString();

    db.orm.transaction((tx) => {
      for (const tally of parsed.speakers) {
        if (tally.activeCount <= 0) continue;
        const mappedModelId = body.mapping?.[tally.speakerId] ?? tally.suggestedModelId;
        if (!mappedModelId) {
          unmapped.push({ speakerId: tally.speakerId, quantity: tally.activeCount });
          continue;
        }
        tx.insert(eventItems)
          .values({
            id: createId(),
            eventId: ev.id,
            modelId: mappedModelId,
            quantity: tally.activeCount,
            source: 'wss_import',
            notes: `Imported from WebSpeakerSim (${tally.speakerId})`,
            createdAt: now,
          })
          .run();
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
    const ev = db.orm
      .select()
      .from(events)
      .where(eq(events.id, c.req.param('id')))
      .get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');
    const items = db.orm.select().from(eventItems).where(eq(eventItems.eventId, ev.id)).all();
    const graph = loadCatalogGraph(db, false);
    const modelsById = new Map(graph.models.map((m) => [m.id, m]));
    const speakerCatIds = new Set(
      graph.categories.filter((cat) => cat.specSchemaKey === 'speaker').map((cat) => cat.id),
    );

    const includeMonitors = c.req.query('includeMonitors') === 'true';
    const wssAttachments = db.orm
      .select()
      .from(attachments)
      .where(and(eq(attachments.entityType, 'model'), eq(attachments.kind, 'wss_speaker')))
      .orderBy(desc(attachments.createdAt))
      .all();
    const attachedByModelId = new Map<string, WssSpeakerJson>();
    const uploadsDir = c.get('config').uploadsDir;
    for (const att of wssAttachments) {
      if (attachedByModelId.has(att.entityId)) continue;
      const fullPath = path.join(uploadsDir, att.storagePath);
      if (!fs.existsSync(fullPath)) continue;
      try {
        attachedByModelId.set(att.entityId, parseWssSpeakerJson(fs.readFileSync(fullPath, 'utf8')));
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

    const patchRows = loadEventPatchRows(db, event.id);
    const modelIds = new Set<string>(items.map((i) => i.modelId));
    const unitIds = new Set<string>(assignments.map((a) => a.unitId));
    for (const d of patchRows.devices) {
      modelIds.add(d.modelId);
      if (d.assignedUnitId) unitIds.add(d.assignedUnitId);
    }
    for (const inp of patchRows.inputPatches) {
      if (inp.gearModelId) modelIds.add(inp.gearModelId);
      if (inp.cableModelId) modelIds.add(inp.cableModelId);
    }
    for (const out of patchRows.outputPatches) {
      if (out.destinationModelId) modelIds.add(out.destinationModelId);
      if (out.cableModelId) modelIds.add(out.cableModelId);
    }
    const stagePlotData = loadEventStagePlotsWithVerification(db, event.id);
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
        acts: patchRows.acts,
        patchDevices: patchRows.devices,
        inputPatches: patchRows.inputPatches,
        outputPatches: patchRows.outputPatches,
        stagePlots: stagePlotData.plots,
      },
      200,
    );
  });
}
