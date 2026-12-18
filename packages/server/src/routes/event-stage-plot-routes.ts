// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * REST routes for Event Stage Plots (1:1 per `event_acts`), live bi-directional
 * Patch List cable-length auto-sync, AC power & cable run verification, and
 * `.wss-project.json` speaker-position import.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  computeCableRunLengthBreakdown,
  createId,
  emptyVersionedList,
  extractWssSpeakerPositions,
  getRunLinkedInputIds,
  JSON_SCHEMA_VERSION,
  resolveEffectiveStagePlot,
  resolveEndpointPosition,
  type EventStagePlot,
  type StagePlotNode,
  type WssProjectBundle,
} from '@stagemanifest/core';
import { and, desc, eq } from 'drizzle-orm';
import {
  attachments,
  eventActs,
  eventInputPatches,
  eventOutputPatches,
  eventPatchDevices,
  events,
  eventStagePlots,
} from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { loadCatalogGraph } from '../http/mappers.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { ImportWssStagePlotSchema, UpsertStagePlotSchema } from '../http/schemas-stage-plot.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { assertEventPatchMutable } from '../services/event-assignment-guards.js';
import { loadEventStagePlotsWithVerification } from '../services/event-stage-plot-loader.js';

/** Registers `/api/events/:id/stage-plots` and per-act Stage Plot endpoints. */
export function registerEventStagePlotRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('events:read');
  const canPlanWrite = requireAuthMiddleware('events:plan_write');

  app.get('/api/events/:id/stage-plots', canRead, (c) => {
    const db = c.get('db');
    const eventId = c.req.param('id');
    const event = db.orm.select().from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    const payload = loadEventStagePlotsWithVerification(db, eventId);
    return c.json(payload, 200);
  });

  app.get('/api/events/:id/stage-plots/verify', canRead, (c) => {
    const db = c.get('db');
    const eventId = c.req.param('id');
    const event = db.orm.select().from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    const { verification } = loadEventStagePlotsWithVerification(db, eventId);
    return c.json(verification, 200);
  });

  app.put('/api/events/:id/acts/:actId/stage-plot', canPlanWrite, async (c) => {
    const db = c.get('db');
    const eventId = c.req.param('id');
    const actId = c.req.param('actId');
    const event = db.orm.select().from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const act = db.orm
      .select()
      .from(eventActs)
      .where(and(eq(eventActs.id, actId), eq(eventActs.eventId, eventId)))
      .get();
    if (!act) throw new HttpError(404, 'not_found', 'Event act not found.');

    const body = await readValidatedJsonBody(c, UpsertStagePlotSchema);
    const now = new Date().toISOString();

    const savedPlot = db.transaction(() => {
      const existing = db.orm
        .select()
        .from(eventStagePlots)
        .where(and(eq(eventStagePlots.eventId, eventId), eq(eventStagePlots.actId, actId)))
        .get();

      const nodesList = { schemaVersion: JSON_SCHEMA_VERSION, items: body.nodes };
      const dropsList = { schemaVersion: JSON_SCHEMA_VERSION, items: body.powerDrops };
      const runsList = { schemaVersion: JSON_SCHEMA_VERSION, items: body.cableRuns };

      let plotRow: EventStagePlot;
      if (existing) {
        plotRow = db.orm
          .update(eventStagePlots)
          .set({
            widthFt: body.widthFt,
            depthFt: body.depthFt,
            fohDepthFt: body.fohDepthFt,
            leftWingFt: body.leftWingFt,
            rightWingFt: body.rightWingFt,
            backstageDepthFt: body.backstageDepthFt,
            displayUnit: body.displayUnit,
            gridSizeFt: body.gridSizeFt,
            underlayAttachmentId: body.underlayAttachmentId ?? null,
            underlayConfig: body.underlayConfig ?? null,
            nodes: nodesList,
            powerDrops: dropsList,
            cableRuns: runsList,
            suppressedBaseIds: body.suppressedBaseIds,
            notes: body.notes,
            updatedAt: now,
          })
          .where(eq(eventStagePlots.id, existing.id))
          .returning()
          .get()!;
      } else {
        plotRow = db.orm
          .insert(eventStagePlots)
          .values({
            id: createId(),
            eventId,
            actId,
            widthFt: body.widthFt,
            depthFt: body.depthFt,
            fohDepthFt: body.fohDepthFt,
            leftWingFt: body.leftWingFt,
            rightWingFt: body.rightWingFt,
            backstageDepthFt: body.backstageDepthFt,
            displayUnit: body.displayUnit,
            gridSizeFt: body.gridSizeFt,
            underlayAttachmentId: body.underlayAttachmentId ?? null,
            underlayConfig: body.underlayConfig ?? null,
            nodes: nodesList,
            powerDrops: dropsList,
            cableRuns: runsList,
            suppressedBaseIds: body.suppressedBaseIds,
            notes: body.notes,
            createdAt: now,
            updatedAt: now,
          })
          .returning()
          .get()!;
      }

      // Live bi-directional sync: update linked Patch List cable/trunk lengths from effective routed 3D lengths
      const baseAct = db.orm
        .select()
        .from(eventActs)
        .where(and(eq(eventActs.eventId, eventId), eq(eventActs.actKind, 'festival_base')))
        .get();
      const basePlot =
        baseAct && baseAct.id !== actId
          ? (db.orm
              .select()
              .from(eventStagePlots)
              .where(
                and(eq(eventStagePlots.eventId, eventId), eq(eventStagePlots.actId, baseAct.id)),
              )
              .get() ?? null)
          : null;

      const effective = resolveEffectiveStagePlot(act, plotRow, basePlot);
      const nodesById = new Map(effective.nodes.map((n) => [n.id, n]));
      const dropsById = new Map(effective.powerDrops.map((d) => [d.id, d]));

      for (const run of body.cableRuns) {
        if (run.kind !== 'signal') continue;
        const linkedInputIds = getRunLinkedInputIds(run);
        if (linkedInputIds.length === 0 && !run.linkedOutputPatchId && !run.linkedDeviceId)
          continue;
        const startPos = resolveEndpointPosition(run.fromEndpoint, nodesById, dropsById);
        const endPos = resolveEndpointPosition(run.toEndpoint, nodesById, dropsById);
        if (!startPos || !endPos) continue;
        const breakdown = computeCableRunLengthBreakdown({
          startPoint: startPos,
          endPoint: endPos,
          waypoints: run.waypoints,
          startElevationFt: startPos.elevationFt,
          endElevationFt: endPos.elevationFt,
          verticalExtraFt: run.verticalExtraFt,
          slackPercent: run.slackPercent,
          slackFt: run.slackFt,
        });

        for (const inputId of linkedInputIds) {
          db.orm
            .update(eventInputPatches)
            .set({ cableLengthFt: breakdown.roundedUpFt })
            .where(and(eq(eventInputPatches.id, inputId), eq(eventInputPatches.eventId, eventId)))
            .run();
        }
        if (run.linkedOutputPatchId) {
          db.orm
            .update(eventOutputPatches)
            .set({ cableLengthFt: breakdown.roundedUpFt })
            .where(
              and(
                eq(eventOutputPatches.id, run.linkedOutputPatchId),
                eq(eventOutputPatches.eventId, eventId),
              ),
            )
            .run();
        }
        if (run.linkedDeviceId && run.cordOwner !== 'built_in') {
          db.orm
            .update(eventPatchDevices)
            .set({ trunkLengthFt: breakdown.roundedUpFt })
            .where(
              and(
                eq(eventPatchDevices.id, run.linkedDeviceId),
                eq(eventPatchDevices.eventId, eventId),
              ),
            )
            .run();
        }
      }

      return plotRow;
    });

    const payload = loadEventStagePlotsWithVerification(db, eventId);
    return c.json({ plot: savedPlot, ...payload }, 200);
  });

  app.delete('/api/events/:id/acts/:actId/stage-plot', canPlanWrite, (c) => {
    const db = c.get('db');
    const eventId = c.req.param('id');
    const actId = c.req.param('actId');
    const event = db.orm.select().from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    db.orm
      .delete(eventStagePlots)
      .where(and(eq(eventStagePlots.eventId, eventId), eq(eventStagePlots.actId, actId)))
      .run();
    return c.json({ deleted: true }, 200);
  });

  app.post('/api/events/:id/acts/:actId/stage-plot/import-wss', canPlanWrite, async (c) => {
    const db = c.get('db');
    const config = c.get('config');
    const eventId = c.req.param('id');
    const actId = c.req.param('actId');
    const event = db.orm.select().from(events).where(eq(events.id, eventId)).get();
    if (!event) throw new HttpError(404, 'not_found', 'Event not found.');
    assertEventPatchMutable(event);

    const act = db.orm
      .select()
      .from(eventActs)
      .where(and(eq(eventActs.id, actId), eq(eventActs.eventId, eventId)))
      .get();
    if (!act) throw new HttpError(404, 'not_found', 'Event act not found.');

    const body = await readValidatedJsonBody(c, ImportWssStagePlotSchema);
    let rawText = body.projectJson;
    if (!rawText) {
      const latestWss = db.orm
        .select()
        .from(attachments)
        .where(
          and(
            eq(attachments.entityType, 'event'),
            eq(attachments.entityId, eventId),
            eq(attachments.kind, 'wss_project'),
          ),
        )
        .orderBy(desc(attachments.createdAt))
        .get();
      if (!latestWss) {
        throw new HttpError(
          404,
          'not_found',
          'No .wss-project.json attachment found on this event.',
        );
      }
      const absPath = path.join(config.dataDir, latestWss.storagePath);
      if (!fs.existsSync(absPath)) {
        throw new HttpError(404, 'not_found', 'Attached .wss-project.json file is missing.');
      }
      rawText = fs.readFileSync(absPath, 'utf8');
    }

    let bundle: WssProjectBundle;
    try {
      bundle = JSON.parse(rawText) as WssProjectBundle;
      if (bundle?.format !== 'wss-project-v1' || !bundle.scene) {
        throw new Error('Invalid format');
      }
    } catch {
      throw new HttpError(400, 'invalid_input', 'Invalid .wss-project.json bundle.');
    }

    const existing = db.orm
      .select()
      .from(eventStagePlots)
      .where(and(eq(eventStagePlots.eventId, eventId), eq(eventStagePlots.actId, actId)))
      .get();

    const widthFt = existing?.widthFt ?? 32;
    const depthFt = existing?.depthFt ?? 20;
    const extracted = extractWssSpeakerPositions(bundle, widthFt, depthFt);

    const graph = loadCatalogGraph(db, false);
    const modelByWssSpeaker = new Map<string, string>();
    for (const m of graph.models) {
      if (m.wssBuiltinSpeakerId) modelByWssSpeaker.set(m.wssBuiltinSpeakerId, m.id);
    }

    const existingNodes = existing?.nodes.items ?? [];
    const nonWssNodes = existingNodes.filter((n) => !n.id.startsWith('wss-'));
    const importedNodes: StagePlotNode[] = extracted.map((sp) => ({
      id: `wss-${sp.wssId}`,
      kind: 'speaker',
      label: sp.name,
      xFt: Math.max(1, Math.min(widthFt - 1, sp.xFt)),
      yFt: Math.max(1, Math.min(depthFt + (existing?.fohDepthFt ?? 16) - 1, sp.yFt)),
      elevationFt: sp.elevationFt,
      rotationDeg: sp.rotationDeg,
      widthFt: sp.isSub ? 2.5 : 2,
      depthFt: sp.isSub ? 2.5 : 2,
      modelId: modelByWssSpeaker.get(sp.speakerId) ?? null,
      assignedUnitId: null,
      patchDeviceId: null,
      inputPatchIds: [],
      outputPatchIds: [],
      manualPowerWatts: null,
      owner: 'ours',
      notes: 'Imported from .wss-project.json',
    }));

    const now = new Date().toISOString();
    const nextNodes = {
      schemaVersion: JSON_SCHEMA_VERSION,
      items: [...nonWssNodes, ...importedNodes],
    };

    if (existing) {
      db.orm
        .update(eventStagePlots)
        .set({ nodes: nextNodes, updatedAt: now })
        .where(eq(eventStagePlots.id, existing.id))
        .run();
    } else {
      db.orm
        .insert(eventStagePlots)
        .values({
          id: createId(),
          eventId,
          actId,
          widthFt,
          depthFt,
          fohDepthFt: 16,
          displayUnit: 'ft',
          gridSizeFt: 2,
          underlayAttachmentId: null,
          underlayConfig: null,
          nodes: nextNodes,
          powerDrops: emptyVersionedList(),
          cableRuns: emptyVersionedList(),
          suppressedBaseIds: [],
          notes: '',
          createdAt: now,
          updatedAt: now,
        })
        .run();
    }

    const payload = loadEventStagePlotsWithVerification(db, eventId);
    return c.json({ importedCount: importedNodes.length, ...payload }, 200);
  });
}
