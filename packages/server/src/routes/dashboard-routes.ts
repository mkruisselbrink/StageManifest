// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * RF/Wireless overview and Insurance & Valuation dashboard routes.
 */

import {
  buildRfOverview,
  computeEventValuation,
  computeInventoryValuation,
  computeRfOverlaps,
} from '@stagemanifest/core';
import { eq } from 'drizzle-orm';
import {
  eventContainerOverrides,
  eventItems,
  events,
  eventUnitAssignments,
  wirelessFamilies,
} from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { loadCatalogGraph } from '../http/mappers.js';
import type { AppHono } from '../http/app-env.js';

/** Registers `/api/rf/overview` and `/api/valuation` dashboard routes on `app`. */
export function registerDashboardRoutes(app: AppHono): void {
  // RF / Wireless Overview
  app.get('/api/rf/overview', requireAuthMiddleware('catalog:read'), (c) => {
    const db = c.get('db');
    const graph = loadCatalogGraph(db, false);
    const wirelessCategoryIds = new Set(
      graph.categories.filter((cat) => cat.specSchemaKey === 'wireless').map((cat) => cat.id),
    );
    const allEvents = db.orm.select().from(events).all();
    const allEventItems = db.orm.select().from(eventItems).all();
    const allAssignments = db.orm.select().from(eventUnitAssignments).all();
    const allOverrides = db.orm.select().from(eventContainerOverrides).all();
    const allFamilies = db.orm.select().from(wirelessFamilies).all();

    const groups = buildRfOverview({
      models: graph.models,
      units: graph.units,
      wirelessCategoryIds,
      events: allEvents,
      eventItems: allEventItems,
      assignments: allAssignments,
      containerOverrides: allOverrides,
      wirelessFamilies: allFamilies,
    });
    const overlaps = computeRfOverlaps(groups);
    return c.json({ groups, overlaps }, 200);
  });

  // Insurance & Valuation Dashboard (admin only)
  app.get('/api/valuation', requireAuthMiddleware('valuation:read'), (c) => {
    const db = c.get('db');
    const graph = loadCatalogGraph(db, true);
    const report = computeInventoryValuation(
      graph.categories,
      graph.models,
      graph.units,
      graph.bulkStock,
    );

    const eventId = c.req.query('eventId') ?? null;
    let eventValuation: {
      readonly totalPurchaseCostCents: number;
      readonly totalReplacementValueCents: number;
      readonly missingCostCount: number;
    } | null = null;
    if (eventId) {
      const items = db.orm.select().from(eventItems).where(eq(eventItems.eventId, eventId)).all();
      const assignments = db.orm
        .select()
        .from(eventUnitAssignments)
        .where(eq(eventUnitAssignments.eventId, eventId))
        .all();
      const modelsById = new Map(graph.models.map((m) => [m.id, m]));
      const unitsById = new Map(graph.units.map((u) => [u.id, u]));
      eventValuation = computeEventValuation(items, assignments, modelsById, unitsById);
    }

    return c.json(
      {
        currency: c.get('config').instanceCurrency,
        valuation: report,
        eventValuation,
      },
      200,
    );
  });
}
