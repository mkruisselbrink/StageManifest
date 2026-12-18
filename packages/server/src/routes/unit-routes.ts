// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Serialized asset unit routes: atomic tag allocation, container cycle/depth
 * validation, derived location state, and CRUD operations.
 */

import {
  allocateNextAssetTag,
  createId,
  deriveUnitLocation,
  validateParentAssignment,
  type UnitSpecOverrides,
} from '@stagemanifest/core';
import { and, asc, count, desc, eq, or } from 'drizzle-orm';
import { authorize, canViewCosts } from '../auth/permissions.js';
import {
  assetUnits,
  attachments,
  bulkStock,
  eventContainerOverrides,
  eventPatchDevices,
  events,
  eventUnitAssignments,
  kitItems,
  locations,
  unitIssues,
} from '../db/schema.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import { loadAutoTagFormat } from '../services/settings-queries.js';
import { redactAssetUnit } from '../http/mappers.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { CreateUnitSchema, PatchUnitSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';

function normalizeSpecOverrides(raw: Record<string, unknown> | undefined): UnitSpecOverrides {
  if (!raw) return { schemaVersion: 1, custom: {} };
  const custom =
    raw.custom && typeof raw.custom === 'object' && !Array.isArray(raw.custom)
      ? (raw.custom as Record<string, unknown>)
      : {};
  return { ...raw, schemaVersion: 1, custom } as UnitSpecOverrides;
}

/** Registers `/api/units*` routes on `app`. */
export function registerUnitRoutes(app: AppHono): void {
  app.get('/api/units/next-tag', requireAuthMiddleware('catalog:read'), (c) => {
    const db = c.get('db');
    const tags = db.orm
      .select({ assetTag: assetUnits.assetTag })
      .from(assetUnits)
      .all()
      .map((r) => r.assetTag);
    const autoTagFormat = loadAutoTagFormat(db.orm);
    return c.json({ nextAssetTag: allocateNextAssetTag(tags, autoTagFormat) }, 200);
  });

  app.get('/api/units', (c) => {
    const principal = requireAuth(c, 'catalog:read');
    const db = c.get('db');
    const includeCosts = canViewCosts(principal);
    const modelId = c.req.query('modelId') ?? null;
    const status = c.req.query('status') ?? null;
    const parentUnitId = c.req.query('parentUnitId') ?? null;
    const locationId = c.req.query('locationId') ?? null;
    const q = (c.req.query('q') ?? '').trim().toLowerCase();

    const allRows = db.orm
      .select()
      .from(assetUnits)
      .orderBy(asc(assetUnits.assetTag))
      .all()
      .map((u) => redactAssetUnit(u, includeCosts));
    const unitsById = new Map(allRows.map((u) => [u.id, u]));
    const resolveEffectiveLocId = (u: (typeof allRows)[number]): string | null => {
      if (!u.parentUnitId) return u.homeLocationId;
      const seen = new Set<string>([u.id]);
      let cur: (typeof allRows)[number] | undefined = u;
      while (cur?.parentUnitId && !seen.has(cur.parentUnitId)) {
        seen.add(cur.parentUnitId);
        cur = unitsById.get(cur.parentUnitId);
      }
      return cur?.homeLocationId ?? null;
    };
    let rows = allRows;
    if (modelId) rows = rows.filter((u) => u.modelId === modelId);
    if (status) rows = rows.filter((u) => u.status === status);
    if (parentUnitId) rows = rows.filter((u) => u.parentUnitId === parentUnitId);
    if (locationId) rows = rows.filter((u) => resolveEffectiveLocId(u) === locationId);
    if (q) {
      rows = rows.filter(
        (u) =>
          u.assetTag.toLowerCase().includes(q) ||
          (u.name?.toLowerCase().includes(q) ?? false) ||
          (u.serial?.toLowerCase().includes(q) ?? false),
      );
    }
    return c.json({ units: rows }, 200);
  });

  app.get('/api/units/:id', (c) => {
    const principal = requireAuth(c, 'catalog:read');
    const db = c.get('db');
    const idParam = c.req.param('id');
    const includeCosts = canViewCosts(principal);
    const row = db.orm
      .select()
      .from(assetUnits)
      .where(or(eq(assetUnits.id, idParam), eq(assetUnits.assetTag, idParam)))
      .get();
    if (!row) throw new HttpError(404, 'not_found', 'Unit not found.');
    const unit = redactAssetUnit(row, includeCosts);

    const allUnits = db.orm
      .select()
      .from(assetUnits)
      .all()
      .map((u) => redactAssetUnit(u, includeCosts));
    const allEvents = db.orm.select().from(events).all();
    const assignments = db.orm
      .select()
      .from(eventUnitAssignments)
      .where(eq(eventUnitAssignments.unitId, unit.id))
      .all();
    const issues = db.orm
      .select()
      .from(unitIssues)
      .where(eq(unitIssues.unitId, unit.id))
      .orderBy(desc(unitIssues.createdAt))
      .all();
    const canViewImportDumps = authorize('admin:manage', principal);
    const unitAttachments = db.orm
      .select()
      .from(attachments)
      .where(and(eq(attachments.entityType, 'unit'), eq(attachments.entityId, unit.id)))
      .orderBy(desc(attachments.createdAt))
      .all()
      .filter(
        (a) =>
          (includeCosts || a.kind !== 'receipt') &&
          (canViewImportDumps || a.kind !== 'import_dump'),
      );
    const children = allUnits.filter((u) => u.parentUnitId === unit.id);

    const allLocations = db.orm.select().from(locations).all();
    const locationState = deriveUnitLocation(unit, {
      unitsById: new Map(allUnits.map((u) => [u.id, u])),
      locationsById: new Map(allLocations.map((l) => [l.id, l])),
      eventsById: new Map(allEvents.map((e) => [e.id, e])),
      assignments,
    });

    return c.json(
      { unit, locationState, children, issues, attachments: unitAttachments, assignments },
      200,
    );
  });

  app.post('/api/units', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateUnitSchema);
    const parentUnitId = body.parentUnitId ?? null;
    const mountKind = parentUnitId ? (body.mountKind ?? 'stored') : null;

    const id = createId();
    const now = new Date().toISOString();

    const created = db.orm.transaction((tx) => {
      if (parentUnitId) {
        const allUnits = tx.select().from(assetUnits).all();
        const unitMap = new Map(allUnits.map((u) => [u.id, u]));
        const check = validateParentAssignment(id, parentUnitId, unitMap);
        if (!check.ok) {
          throw new HttpError(
            400,
            check.reason ?? 'invalid_parent',
            check.message ?? 'Invalid parent unit.',
          );
        }
      }

      const existingTags = tx
        .select({ assetTag: assetUnits.assetTag })
        .from(assetUnits)
        .all()
        .map((r) => r.assetTag);
      const autoTagFormat = loadAutoTagFormat(tx);
      const assetTag = body.assetTag?.trim() || allocateNextAssetTag(existingTags, autoTagFormat);

      const inserted = tx
        .insert(assetUnits)
        .values({
          id,
          modelId: body.modelId,
          assetTag,
          name: body.name ?? null,
          serial: body.serial ?? null,
          orderNumber: body.orderNumber ?? null,
          parentUnitId,
          mountKind,
          homeLocationId: parentUnitId ? null : (body.homeLocationId ?? null),
          purchaseCostCents: body.purchaseCostCents ?? null,
          purchaseDate: body.purchaseDate ?? null,
          supplierId: body.supplierId ?? null,
          warrantyMonths: body.warrantyMonths ?? null,
          weightGramsOverride: body.weightGramsOverride ?? null,
          specOverrides: normalizeSpecOverrides(body.specOverrides),
          status: body.status,
          notes: body.notes,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
        .get();

      recordActivity(db, {
        entityType: 'unit',
        entityId: id,
        action: 'created',
        principal,
        summary: `Created unit ${assetTag}`,
      });

      return inserted!;
    });

    return c.json({ unit: redactAssetUnit(created, canViewCosts(principal)) }, 201);
  });

  app.patch('/api/units/:id', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(assetUnits)
      .where(eq(assetUnits.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Unit not found.');

    const body = await readValidatedJsonBody(c, PatchUnitSchema);
    const nextParentId =
      body.parentUnitId !== undefined ? body.parentUnitId : existing.parentUnitId;
    const nextMountKind =
      nextParentId === null
        ? null
        : body.mountKind !== undefined
          ? (body.mountKind ?? 'stored')
          : (existing.mountKind ?? 'stored');

    if (nextParentId !== null && nextParentId !== existing.parentUnitId) {
      const allUnits = db.orm.select().from(assetUnits).all();
      const unitMap = new Map(allUnits.map((u) => [u.id, u]));
      const check = validateParentAssignment(existing.id, nextParentId, unitMap);
      if (!check.ok) {
        throw new HttpError(
          400,
          check.reason ?? 'invalid_parent',
          check.message ?? 'Invalid parent unit.',
        );
      }
    }

    const nextCost =
      body.purchaseCostCents !== undefined ? body.purchaseCostCents : existing.purchaseCostCents;

    const updated = db.orm
      .update(assetUnits)
      .set({
        assetTag: body.assetTag ?? existing.assetTag,
        name: body.name !== undefined ? body.name : existing.name,
        serial: body.serial !== undefined ? body.serial : existing.serial,
        orderNumber: body.orderNumber !== undefined ? body.orderNumber : existing.orderNumber,
        parentUnitId: nextParentId,
        mountKind: nextMountKind,
        homeLocationId:
          nextParentId !== null
            ? null
            : body.homeLocationId !== undefined
              ? body.homeLocationId
              : existing.homeLocationId,
        purchaseCostCents: nextCost,
        purchaseDate: body.purchaseDate !== undefined ? body.purchaseDate : existing.purchaseDate,
        supplierId: body.supplierId !== undefined ? body.supplierId : existing.supplierId,
        warrantyMonths:
          body.warrantyMonths !== undefined ? body.warrantyMonths : existing.warrantyMonths,
        weightGramsOverride:
          body.weightGramsOverride !== undefined
            ? body.weightGramsOverride
            : existing.weightGramsOverride,
        specOverrides:
          body.specOverrides !== undefined
            ? normalizeSpecOverrides(body.specOverrides)
            : existing.specOverrides,
        status: body.status ?? existing.status,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(assetUnits.id, existing.id))
      .returning()
      .get();

    recordActivity(db, {
      entityType: 'unit',
      entityId: existing.id,
      action: 'updated',
      principal,
      summary: `Updated unit ${existing.assetTag}`,
      sensitiveDetails:
        nextCost !== existing.purchaseCostCents
          ? { previousCostCents: existing.purchaseCostCents, newCostCents: nextCost }
          : null,
    });

    return c.json({ unit: redactAssetUnit(updated!, canViewCosts(principal)) }, 200);
  });

  app.delete('/api/units/:id', requireAuthMiddleware('catalog:write'), (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(assetUnits)
      .where(eq(assetUnits.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Unit not found.');
    const children =
      db.orm
        .select({ c: count() })
        .from(assetUnits)
        .where(eq(assetUnits.parentUnitId, existing.id))
        .get()?.c ?? 0;
    const assigned =
      db.orm
        .select({ c: count() })
        .from(eventUnitAssignments)
        .where(eq(eventUnitAssignments.unitId, existing.id))
        .get()?.c ?? 0;
    const bulkPools =
      db.orm
        .select({ c: count() })
        .from(bulkStock)
        .where(eq(bulkStock.containerUnitId, existing.id))
        .get()?.c ?? 0;
    const kitPins =
      db.orm
        .select({ c: count() })
        .from(kitItems)
        .where(eq(kitItems.pinnedUnitId, existing.id))
        .get()?.c ?? 0;
    const overrides =
      db.orm
        .select({ c: count() })
        .from(eventContainerOverrides)
        .where(
          or(
            eq(eventContainerOverrides.targetUnitId, existing.id),
            eq(eventContainerOverrides.replacementUnitId, existing.id),
          ),
        )
        .get()?.c ?? 0;
    const patchDevs =
      db.orm
        .select({ c: count() })
        .from(eventPatchDevices)
        .where(eq(eventPatchDevices.assignedUnitId, existing.id))
        .get()?.c ?? 0;
    if (
      children > 0 ||
      assigned > 0 ||
      bulkPools > 0 ||
      kitPins > 0 ||
      overrides > 0 ||
      patchDevs > 0
    ) {
      throw new HttpError(
        409,
        'in_use',
        'Unit is referenced by child units, bulk stock, kits, or events; retire it instead.',
      );
    }
    db.orm.transaction((tx) => {
      tx.delete(attachments)
        .where(and(eq(attachments.entityType, 'unit'), eq(attachments.entityId, existing.id)))
        .run();
      tx.delete(assetUnits).where(eq(assetUnits.id, existing.id)).run();
    });
    return c.body(null, 204);
  });
}
