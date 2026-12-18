// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Stage Plot database loader, cable supply builder, and verification helper
 * used by both Stage Plot REST routes and the Event Readiness / Offline Bundle routes.
 */

import {
  resolveEffectiveStagePlot,
  verifyEventStagePlots,
  type BulkStock,
  type EffectiveStagePlot,
  type EventAct,
  type EventStagePlot,
  type EventStagePlotVerification,
  type InventoryCableSupply,
  type ItemModel,
} from '@stagemanifest/core';
import { asc, eq } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { connectorTypes, eventActs, eventItems, eventStagePlots } from '../db/schema.js';
import { loadCatalogGraph } from '../http/mappers.js';

/** Builds `InventoryCableSupply[]` from an event's planned/packed items (or full warehouse stock when no cables are packed yet). */
export function buildEventCableSupply(
  db: DatabaseAdapter,
  eventId: string,
  models: readonly ItemModel[],
  bulkStock: readonly BulkStock[],
): readonly InventoryCableSupply[] {
  const modelsById = new Map(models.map((m) => [m.id, m]));
  const items = db.orm.select().from(eventItems).where(eq(eventItems.eventId, eventId)).all();
  const packedQtyByModel = new Map<string, number>();
  for (const item of items) {
    packedQtyByModel.set(item.modelId, (packedQtyByModel.get(item.modelId) ?? 0) + item.quantity);
  }

  const supply: InventoryCableSupply[] = [];
  for (const [modelId, qty] of packedQtyByModel.entries()) {
    const model = modelsById.get(modelId);
    if (!model?.specs.interconnect || qty <= 0) continue;
    supply.push({
      modelId: model.id,
      modelName: model.name,
      quantity: qty,
      interconnect: model.specs.interconnect,
    });
  }

  // If the event has zero cables in its pack list yet, still expose available bulk stock for reference matching
  if (supply.length === 0) {
    const stockByModel = new Map<string, number>();
    for (const s of bulkStock) {
      stockByModel.set(s.modelId, (stockByModel.get(s.modelId) ?? 0) + s.quantity);
    }
    for (const [modelId, qty] of stockByModel.entries()) {
      const model = modelsById.get(modelId);
      if (!model?.specs.interconnect || qty <= 0) continue;
      supply.push({
        modelId: model.id,
        modelName: model.name,
        quantity: qty,
        interconnect: model.specs.interconnect,
      });
    }
  }

  return supply;
}

/** Loads all acts, raw stage plots, effective resolved plots, and full verification for an event. */
export function loadEventStagePlotsWithVerification(
  db: DatabaseAdapter,
  eventId: string,
): {
  readonly acts: readonly EventAct[];
  readonly plots: readonly EventStagePlot[];
  readonly effectivePlots: readonly EffectiveStagePlot[];
  readonly verification: EventStagePlotVerification;
} {
  const acts = db.orm
    .select()
    .from(eventActs)
    .where(eq(eventActs.eventId, eventId))
    .orderBy(asc(eventActs.sortOrder), asc(eventActs.createdAt))
    .all();

  const plots = db.orm
    .select()
    .from(eventStagePlots)
    .where(eq(eventStagePlots.eventId, eventId))
    .all();

  const plotByActId = new Map(plots.map((p) => [p.actId, p]));
  const baseAct = acts.find((a) => a.actKind === 'festival_base') ?? null;
  const basePlot = baseAct ? (plotByActId.get(baseAct.id) ?? null) : null;

  const effectivePlots = acts.map((act) =>
    resolveEffectiveStagePlot(act, plotByActId.get(act.id) ?? null, basePlot),
  );

  const graph = loadCatalogGraph(db, false);
  const cableSupply = buildEventCableSupply(db, eventId, graph.models, graph.bulkStock);
  const connectors = db.orm.select().from(connectorTypes).all();

  const verification = verifyEventStagePlots({
    eventId,
    acts,
    plots,
    models: graph.models,
    cableSupply,
    connectors,
  });

  return { acts, plots, effectivePlots, verification };
}
