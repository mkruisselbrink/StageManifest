// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unauthenticated Public Read-Only Share endpoint (`GET /api/share/:token`)
 * with `Cache-Control: no-store`, bot-aware usage tracking, and strict
 * server-side redaction of costs, serials, notes, and other festival acts.
 */

import { createId, resolveEffectiveActPatches, type ShareLinkScope } from '@stagemanifest/core';
import { asc, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  assetUnits,
  bulkStock,
  categories,
  eventEmbeddedDocuments,
  eventItems,
  events,
  instanceSettings,
  itemModels,
  locations,
  manufacturers,
  shareLinkAccessLogs,
  shareLinks,
} from '../db/schema.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { loadEventPatchSheet } from '../services/event-patch-loader.js';
import { loadEventStagePlotsWithVerification } from '../services/event-stage-plot-loader.js';

const BOT_UA_RE =
  /slackbot|facebookexternalhit|twitterbot|discordbot|whatsapp|linkedinbot|telegrambot|googlebot|bingbot|applebot|preview/i;

function isBotUserAgent(ua: string): boolean {
  return BOT_UA_RE.test(ua);
}

/** Registers unauthenticated `GET /api/share/:token` on `app`. */
export function registerPublicShareRoutes(app: AppHono): void {
  app.get('/api/share/:token', (c) => {
    const db = c.get('db');
    const config = c.get('config');
    c.header('Cache-Control', 'no-store, max-age=0');
    c.header('Pragma', 'no-cache');
    c.header('X-Robots-Tag', 'noindex, nofollow');

    const token = c.req.param('token');
    const link = db.orm.select().from(shareLinks).where(eq(shareLinks.token, token)).get();
    if (!link) throw new HttpError(404, 'not_found', 'Shared link not found.');

    const now = new Date().toISOString();
    if (link.revokedAt) {
      throw new HttpError(410, 'share_revoked', 'This shared link has been revoked.');
    }
    if (link.expiresAt && link.expiresAt <= now) {
      throw new HttpError(410, 'share_expired', 'This shared link has expired.');
    }

    const ua = (c.req.header('user-agent') ?? '').slice(0, 250);
    const isBot = isBotUserAgent(ua);
    const section = (c.req.query('section') ?? '').slice(0, 64);

    db.transaction(() => {
      if (!isBot) {
        db.orm
          .update(shareLinks)
          .set({
            accessCount: sql`${shareLinks.accessCount} + 1`,
            lastAccessedAt: now,
          })
          .where(eq(shareLinks.id, link.id))
          .run();
      }
      db.orm
        .insert(shareLinkAccessLogs)
        .values({
          id: createId(),
          shareLinkId: link.id,
          accessedAt: now,
          userAgent: ua,
          isBot,
          section,
        })
        .run();
      const staleIds = db.orm
        .select({ id: shareLinkAccessLogs.id })
        .from(shareLinkAccessLogs)
        .where(eq(shareLinkAccessLogs.shareLinkId, link.id))
        .orderBy(desc(shareLinkAccessLogs.accessedAt))
        .limit(1000)
        .offset(200)
        .all()
        .map((r) => r.id);
      if (staleIds.length > 0) {
        db.orm.delete(shareLinkAccessLogs).where(inArray(shareLinkAccessLogs.id, staleIds)).run();
      }
    });

    const companyName =
      db.orm
        .select({ value: instanceSettings.value })
        .from(instanceSettings)
        .where(eq(instanceSettings.key, 'company_name'))
        .get()?.value ?? null;

    const scope = (link.scope ?? {}) as ShareLinkScope;
    const meta = {
      label: link.label,
      targetKind: link.targetKind,
      expiresAt: link.expiresAt,
      companyName,
      currency: config.instanceCurrency,
      scope,
    };

    if (link.targetKind === 'filtered_catalog' || link.targetKind === 'filtered_assets') {
      const cats = db.orm.select().from(categories).all();
      const mfrs = db.orm.select().from(manufacturers).all();
      const locs = db.orm.select().from(locations).all();
      const allModels = db.orm
        .select()
        .from(itemModels)
        .all()
        .filter((m) => !m.archivedAt);
      const allUnits = db.orm.select().from(assetUnits).all();
      const allBulk = db.orm.select().from(bulkStock).all();

      const catById = new Map(cats.map((x) => [x.id, x.name]));
      const mfrById = new Map(mfrs.map((x) => [x.id, x.name]));
      const locById = new Map(locs.map((x) => [x.id, x.name]));
      const q = (scope.q ?? '').trim().toLowerCase();

      const structurallyMatchedModels = allModels.filter((m) => {
        if (scope.categoryId && m.categoryId !== scope.categoryId) return false;
        if (scope.manufacturerId && m.manufacturerId !== scope.manufacturerId) return false;
        if (scope.trackingMode && m.trackingMode !== scope.trackingMode) return false;
        return true;
      });
      const structuralModelIds = new Set(structurallyMatchedModels.map((m) => m.id));
      const filteredModels = q
        ? structurallyMatchedModels.filter((m) => {
            const hay =
              `${m.name} ${m.modelNumber ?? ''} ${mfrById.get(m.manufacturerId ?? '') ?? ''}`.toLowerCase();
            return hay.includes(q);
          })
        : structurallyMatchedModels;

      const unitCountByModel = new Map<string, number>();
      for (const u of allUnits) {
        unitCountByModel.set(u.modelId, (unitCountByModel.get(u.modelId) ?? 0) + 1);
      }
      const bulkQtyByModel = new Map<string, number>();
      for (const b of allBulk) {
        bulkQtyByModel.set(b.modelId, (bulkQtyByModel.get(b.modelId) ?? 0) + b.quantity);
      }

      const detailLevel =
        scope.detailLevel ?? (link.targetKind === 'filtered_assets' ? 'units' : 'models');

      const cmpNatural = (a: string, b: string) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

      const modelsOut = filteredModels
        .map((m) => ({
          id: m.id,
          name: m.name,
          modelNumber: m.modelNumber,
          categoryName: catById.get(m.categoryId) ?? 'Uncategorized',
          manufacturerName: m.manufacturerId ? (mfrById.get(m.manufacturerId) ?? null) : null,
          trackingMode: m.trackingMode,
          weightGrams: m.weightGrams,
          quantity:
            m.trackingMode === 'serialized'
              ? (unitCountByModel.get(m.id) ?? 0)
              : (bulkQtyByModel.get(m.id) ?? 0),
          defaultReplacementCostCents: scope.includeCosts ? m.defaultReplacementCostCents : null,
          notes: scope.includeNotes ? m.notes : '',
        }))
        .sort(
          (a, b) =>
            cmpNatural(a.categoryName, b.categoryName) ||
            cmpNatural(a.name, b.name) ||
            a.id.localeCompare(b.id),
        );

      const modelById = new Map(allModels.map((m) => [m.id, m]));
      const unitsOut = allUnits
        .filter((u) => {
          if (!structuralModelIds.has(u.modelId)) return false;
          if (scope.status && u.status !== scope.status) return false;
          if (scope.locationId && u.homeLocationId !== scope.locationId) return false;
          if (q) {
            const m = modelById.get(u.modelId);
            const hay =
              `${u.assetTag} ${u.name ?? ''} ${m?.name ?? ''} ${m?.modelNumber ?? ''} ${mfrById.get(m?.manufacturerId ?? '') ?? ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .map((u) => {
          const m = modelById.get(u.modelId);
          return {
            id: u.id,
            assetTag: u.assetTag,
            name: u.name,
            modelName: m?.name ?? 'Unknown',
            categoryName: m ? (catById.get(m.categoryId) ?? 'Uncategorized') : 'Uncategorized',
            status: u.status,
            locationName: u.homeLocationId
              ? (locById.get(u.homeLocationId) ?? 'Unassigned')
              : 'Unassigned',
            serial: scope.includeSerials ? u.serial : null,
            purchaseCostCents: scope.includeCosts ? u.purchaseCostCents : null,
            notes: scope.includeNotes ? u.notes : '',
          };
        })
        .sort(
          (a, b) =>
            cmpNatural(a.assetTag, b.assetTag) ||
            cmpNatural(a.modelName, b.modelName) ||
            a.id.localeCompare(b.id),
        );

      return c.json(
        {
          meta,
          inventory: {
            detailLevel,
            models: detailLevel === 'models' ? modelsOut : [],
            units: detailLevel === 'units' ? unitsOut : [],
          },
        },
        200,
      );
    }

    // event_advancing
    if (!link.eventId) throw new HttpError(404, 'not_found', 'Event not found.');
    const ev = db.orm.select().from(events).where(eq(events.id, link.eventId)).get();
    if (!ev) throw new HttpError(404, 'not_found', 'Event not found.');

    const includeStagePlot = scope.includeStagePlot ?? true;
    const includePowerSchedule = scope.includePowerSchedule ?? true;
    const includePatchList = scope.includePatchList ?? true;
    const includePackList = scope.includePackList ?? false;

    const patchData = loadEventPatchSheet(db, ev);
    const stagePlotData = loadEventStagePlotsWithVerification(db, ev.id);
    const allResolvedPatches = resolveEffectiveActPatches(
      patchData.acts,
      patchData.devices,
      patchData.inputPatches,
      patchData.outputPatches,
    );

    const visibleActs = link.actId
      ? patchData.acts.filter((a) => a.id === link.actId)
      : patchData.acts;

    const resolvedActs = visibleActs.map((act) => {
      const effectivePatch = allResolvedPatches.find((rp) => rp.act.id === act.id) ?? {
        inputs: [],
        outputs: [],
      };
      const effectivePlot = stagePlotData.effectivePlots.find((ep) => ep.actId === act.id) ?? null;
      const sanitizedPlot =
        includeStagePlot && effectivePlot
          ? scope.includeNotes
            ? effectivePlot
            : {
                ...effectivePlot,
                plot: { ...effectivePlot.plot, notes: '' },
                nodes: effectivePlot.nodes.map((n) => ({ ...n, notes: '' })),
                powerDrops: effectivePlot.powerDrops.map((d) => ({ ...d, notes: '' })),
                cableRuns: effectivePlot.cableRuns.map((r) => ({ ...r, notes: '' })),
              }
          : null;
      const actCircuits = stagePlotData.verification.circuits.filter((cr) => cr.actId === act.id);
      return {
        act: {
          id: act.id,
          name: act.name,
          actKind: act.actKind,
          startAt: act.setStartAt,
          endAt: act.setEndAt,
          notes: scope.includeNotes ? act.notes : '',
        },
        patch: includePatchList
          ? {
              effectiveInputs: effectivePatch.inputs.map((ei) => ({
                ...ei,
                patch: { ...ei.patch, notes: scope.includeNotes ? ei.patch.notes : '' },
              })),
              effectiveOutputs: effectivePatch.outputs.map((eo) => ({
                ...eo,
                patch: { ...eo.patch, notes: scope.includeNotes ? eo.patch.notes : '' },
              })),
            }
          : null,
        stagePlot: sanitizedPlot,
        powerSchedule: includePowerSchedule ? { circuits: actCircuits } : null,
      };
    });

    let packList: Array<{
      readonly modelName: string;
      readonly categoryName: string;
      readonly quantity: number;
      readonly notes: string;
    }> | null = null;
    if (includePackList) {
      const items = db.orm.select().from(eventItems).where(eq(eventItems.eventId, ev.id)).all();
      const modelsById = new Map(
        db.orm
          .select()
          .from(itemModels)
          .all()
          .map((m) => [m.id, m]),
      );
      const catsById = new Map(
        db.orm
          .select()
          .from(categories)
          .all()
          .map((cat) => [cat.id, cat.name]),
      );
      packList = items.map((it) => {
        const m = modelsById.get(it.modelId);
        return {
          modelName: m?.name ?? it.modelId,
          categoryName: m ? (catsById.get(m.categoryId) ?? 'Uncategorized') : 'Uncategorized',
          quantity: it.quantity,
          notes: scope.includeNotes ? it.notes : '',
        };
      });
    }

    const embeddedDocRows = db.orm
      .select()
      .from(eventEmbeddedDocuments)
      .where(eq(eventEmbeddedDocuments.eventId, ev.id))
      .orderBy(asc(eventEmbeddedDocuments.sortOrder), asc(eventEmbeddedDocuments.updatedAt))
      .all();

    const embeddedStages = embeddedDocRows
      .filter((doc) => doc.derivedExports)
      .map((doc) => {
        const exports = doc.derivedExports!;
        const acts = (exports.patchSheet?.acts ?? [])
          .filter((a) => !link.actId || a.actId === link.actId)
          .map((act) => ({
            actId: act.actId,
            actName: act.actName,
            actKind: act.actKind,
            inputs: includePatchList
              ? act.inputs.map((inp) => ({ ...inp, ...(scope.includeNotes ? {} : { notes: '' }) }))
              : [],
            outputs: includePatchList
              ? act.outputs.map((out) => ({
                  ...out,
                  ...(scope.includeNotes ? {} : { notes: '' }),
                }))
              : [],
            nodes: includePatchList ? act.nodes : [],
            powerCircuits: includePowerSchedule ? act.powerCircuits : [],
          }));
        const plotSvgs = includeStagePlot
          ? (exports.plotSvgs ?? []).filter((p) => !link.actId || p.actId === link.actId)
          : [];
        return {
          documentId: doc.id,
          label: doc.label,
          appKind: doc.appKind,
          acts,
          plotSvgs,
        };
      })
      .filter((st) => st.acts.length > 0 || st.plotSvgs.length > 0);

    return c.json(
      {
        meta,
        eventAdvancing: {
          event: {
            id: ev.id,
            name: ev.name,
            venue: ev.venue,
            startAt: ev.startAt,
            endAt: ev.endAt,
            status: ev.status,
            notes: scope.includeNotes ? ev.notes : '',
          },
          singleActOnly: Boolean(link.actId),
          devices: includePatchList
            ? patchData.devices.map((d) => ({ ...d, notes: scope.includeNotes ? d.notes : '' }))
            : [],
          acts: resolvedActs,
          embeddedStages,
          packList,
        },
      },
      200,
    );
  });
}
