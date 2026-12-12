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
} from '@stagemanifest/core';
import { authorize, canViewCosts } from '../auth/permissions.js';
import { recordActivity, requireAuth, requireAuthMiddleware } from '../http/auth-context.js';
import {
  mapAssetUnitRow,
  mapAttachmentRow,
  mapEventRow,
  mapEventUnitAssignmentRow,
  mapLocationRow,
  mapUnitIssueRow,
  type AssetUnitRow,
  type AttachmentRow,
  type EventRow,
  type EventUnitAssignmentRow,
  type LocationRow,
  type UnitIssueRow,
} from '../http/mappers.js';
import { HttpError, type AppHono } from '../http/router.js';
import { CreateUnitSchema, PatchUnitSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';

/** Registers `/api/units*` routes on `app`. */
export function registerUnitRoutes(app: AppHono): void {
  app.get('/api/units/next-tag', requireAuthMiddleware('catalog:read'), (c) => {
    const tags = c
      .get('db')
      .all<{ asset_tag: string }>('SELECT asset_tag FROM asset_units')
      .map((r) => r.asset_tag);
    return c.json({ nextAssetTag: allocateNextAssetTag(tags) }, 200);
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

    const allRows = db
      .all<AssetUnitRow>('SELECT * FROM asset_units ORDER BY asset_tag ASC')
      .map((r) => mapAssetUnitRow(r, includeCosts));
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
    const row = db.get<AssetUnitRow>(
      'SELECT * FROM asset_units WHERE id = ? OR asset_tag = ?',
      idParam,
      idParam,
    );
    if (!row) throw new HttpError(404, 'not_found', 'Unit not found.');
    const unit = mapAssetUnitRow(row, includeCosts);

    const allUnits = db
      .all<AssetUnitRow>('SELECT * FROM asset_units')
      .map((r) => mapAssetUnitRow(r, includeCosts));
    const events = db.all<EventRow>('SELECT * FROM events').map(mapEventRow);
    const assignments = db
      .all<EventUnitAssignmentRow>(
        'SELECT * FROM event_unit_assignments WHERE unit_id = ?',
        unit.id,
      )
      .map(mapEventUnitAssignmentRow);
    const issues = db
      .all<UnitIssueRow>(
        'SELECT * FROM unit_issues WHERE unit_id = ? ORDER BY created_at DESC',
        unit.id,
      )
      .map(mapUnitIssueRow);
    const canViewImportDumps = authorize('admin:manage', principal);
    const attachments = db
      .all<AttachmentRow>(
        "SELECT * FROM attachments WHERE entity_type = 'unit' AND entity_id = ? ORDER BY created_at DESC",
        unit.id,
      )
      .filter(
        (a) =>
          (includeCosts || a.kind !== 'receipt') &&
          (canViewImportDumps || a.kind !== 'import_dump'),
      )
      .map(mapAttachmentRow);
    const children = allUnits.filter((u) => u.parentUnitId === unit.id);

    const locations = db.all<LocationRow>('SELECT * FROM locations').map(mapLocationRow);
    const locationState = deriveUnitLocation(unit, {
      unitsById: new Map(allUnits.map((u) => [u.id, u])),
      locationsById: new Map(locations.map((l) => [l.id, l])),
      eventsById: new Map(events.map((e) => [e.id, e])),
      assignments,
    });

    return c.json({ unit, locationState, children, issues, attachments, assignments }, 200);
  });

  app.post('/api/units', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateUnitSchema);
    const parentUnitId = body.parentUnitId ?? null;
    const mountKind = parentUnitId ? (body.mountKind ?? 'stored') : null;

    const id = createId();
    const now = new Date().toISOString();

    const created = db.transaction(() => {
      if (parentUnitId) {
        const allUnits = db
          .all<AssetUnitRow>('SELECT * FROM asset_units')
          .map((r) => mapAssetUnitRow(r, false));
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

      const existingTags = db
        .all<{ asset_tag: string }>('SELECT asset_tag FROM asset_units')
        .map((r) => r.asset_tag);
      const assetTag = body.assetTag?.trim() || allocateNextAssetTag(existingTags);

      db.run(
        `INSERT INTO asset_units (
           id, model_id, asset_tag, name, serial, order_number, parent_unit_id, mount_kind,
           home_location_id, purchase_cost_cents, purchase_date, supplier_id, warranty_months,
           weight_grams_override, spec_overrides_json, status, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        body.modelId,
        assetTag,
        body.name ?? null,
        body.serial ?? null,
        body.orderNumber ?? null,
        parentUnitId,
        mountKind,
        parentUnitId ? null : (body.homeLocationId ?? null),
        body.purchaseCostCents ?? null,
        body.purchaseDate ?? null,
        body.supplierId ?? null,
        body.warrantyMonths ?? null,
        body.weightGramsOverride ?? null,
        JSON.stringify(body.specOverrides ?? { schemaVersion: 1, custom: {} }),
        body.status,
        body.notes,
        now,
        now,
      );

      recordActivity(db, {
        entityType: 'unit',
        entityId: id,
        action: 'created',
        principal,
        summary: `Created unit ${assetTag}`,
      });

      return db.get<AssetUnitRow>('SELECT * FROM asset_units WHERE id = ?', id)!;
    });

    return c.json({ unit: mapAssetUnitRow(created, canViewCosts(principal)) }, 201);
  });

  app.patch('/api/units/:id', async (c) => {
    const principal = requireAuth(c, 'catalog:write');
    const db = c.get('db');
    const existing = db.get<AssetUnitRow>(
      'SELECT * FROM asset_units WHERE id = ?',
      c.req.param('id'),
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Unit not found.');

    const body = await readValidatedJsonBody(c, PatchUnitSchema);
    const nextParentId =
      body.parentUnitId !== undefined ? body.parentUnitId : existing.parent_unit_id;
    const nextMountKind =
      nextParentId === null
        ? null
        : body.mountKind !== undefined
          ? (body.mountKind ?? 'stored')
          : (existing.mount_kind ?? 'stored');

    if (nextParentId !== null && nextParentId !== existing.parent_unit_id) {
      const allUnits = db
        .all<AssetUnitRow>('SELECT * FROM asset_units')
        .map((r) => mapAssetUnitRow(r, false));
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
      body.purchaseCostCents !== undefined ? body.purchaseCostCents : existing.purchase_cost_cents;

    db.run(
      `UPDATE asset_units SET
         asset_tag = ?, name = ?, serial = ?, order_number = ?,
         parent_unit_id = ?, mount_kind = ?, home_location_id = ?,
         purchase_cost_cents = ?, purchase_date = ?, supplier_id = ?,
         warranty_months = ?, weight_grams_override = ?, spec_overrides_json = ?,
         status = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      body.assetTag ?? existing.asset_tag,
      body.name !== undefined ? body.name : existing.name,
      body.serial !== undefined ? body.serial : existing.serial,
      body.orderNumber !== undefined ? body.orderNumber : existing.order_number,
      nextParentId,
      nextMountKind,
      nextParentId !== null
        ? null
        : body.homeLocationId !== undefined
          ? body.homeLocationId
          : existing.home_location_id,
      nextCost,
      body.purchaseDate !== undefined ? body.purchaseDate : existing.purchase_date,
      body.supplierId !== undefined ? body.supplierId : existing.supplier_id,
      body.warrantyMonths !== undefined ? body.warrantyMonths : existing.warranty_months,
      body.weightGramsOverride !== undefined
        ? body.weightGramsOverride
        : existing.weight_grams_override,
      body.specOverrides !== undefined
        ? JSON.stringify(body.specOverrides)
        : existing.spec_overrides_json,
      body.status ?? existing.status,
      body.notes !== undefined ? body.notes : existing.notes,
      new Date().toISOString(),
      existing.id,
    );

    recordActivity(db, {
      entityType: 'unit',
      entityId: existing.id,
      action: 'updated',
      principal,
      summary: `Updated unit ${existing.asset_tag}`,
      sensitiveDetails:
        nextCost !== existing.purchase_cost_cents
          ? { previousCostCents: existing.purchase_cost_cents, newCostCents: nextCost }
          : null,
    });

    const updated = db.get<AssetUnitRow>('SELECT * FROM asset_units WHERE id = ?', existing.id)!;
    return c.json({ unit: mapAssetUnitRow(updated, canViewCosts(principal)) }, 200);
  });

  app.delete('/api/units/:id', requireAuthMiddleware('catalog:write'), (c) => {
    const db = c.get('db');
    const existing = db.get<AssetUnitRow>(
      'SELECT * FROM asset_units WHERE id = ?',
      c.req.param('id'),
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Unit not found.');
    const children = db.get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM asset_units WHERE parent_unit_id = ?',
      existing.id,
    );
    const assigned = db.get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM event_unit_assignments WHERE unit_id = ?',
      existing.id,
    );
    const bulkPools = db.get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM bulk_stock WHERE container_unit_id = ?',
      existing.id,
    );
    const kitPins = db.get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM kit_items WHERE pinned_unit_id = ?',
      existing.id,
    );
    const overrides = db.get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM event_container_overrides WHERE target_unit_id = ? OR replacement_unit_id = ?',
      existing.id,
      existing.id,
    );
    if (
      (children?.c ?? 0) > 0 ||
      (assigned?.c ?? 0) > 0 ||
      (bulkPools?.c ?? 0) > 0 ||
      (kitPins?.c ?? 0) > 0 ||
      (overrides?.c ?? 0) > 0
    ) {
      throw new HttpError(
        409,
        'in_use',
        'Unit is referenced by child units, bulk stock, kits, or events; retire it instead.',
      );
    }
    db.transaction(() => {
      db.run("DELETE FROM attachments WHERE entity_type = 'unit' AND entity_id = ?", existing.id);
      db.run('DELETE FROM asset_units WHERE id = ?', existing.id);
    });
    return c.body(null, 204);
  });
}
