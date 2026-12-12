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
  type MountKind,
  type UnitStatus,
} from '@stagemanifest/core';
import { authorize, canViewCosts } from '../auth/permissions.js';
import { recordActivity, requireAuth } from '../http/auth-context.js';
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
import { HttpError, readJsonBody, sendJson, sendNoContent, type Router } from '../http/router.js';

/** Registers `/api/units*` routes on `router`. */
export function registerUnitRoutes(router: Router): void {
  router.get('/api/units/next-tag', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const tags = ctx.db
      .all<{ asset_tag: string }>('SELECT asset_tag FROM asset_units')
      .map((r) => r.asset_tag);
    sendJson(ctx.res, 200, { nextAssetTag: allocateNextAssetTag(tags) });
  });

  router.get('/api/units', (ctx) => {
    const principal = requireAuth(ctx, 'catalog:read');
    const includeCosts = canViewCosts(principal);
    const params = ctx.url.searchParams;
    const modelId = params.get('modelId');
    const status = params.get('status');
    const parentUnitId = params.get('parentUnitId');
    const locationId = params.get('locationId');
    const q = (params.get('q') ?? '').trim().toLowerCase();

    const allRows = ctx.db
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
    sendJson(ctx.res, 200, { units: rows });
  });

  router.get('/api/units/:id', (ctx) => {
    const principal = requireAuth(ctx, 'catalog:read');
    const includeCosts = canViewCosts(principal);
    const row = ctx.db.get<AssetUnitRow>(
      'SELECT * FROM asset_units WHERE id = ? OR asset_tag = ?',
      ctx.params.id,
      ctx.params.id,
    );
    if (!row) throw new HttpError(404, 'not_found', 'Unit not found.');
    const unit = mapAssetUnitRow(row, includeCosts);

    const allUnits = ctx.db
      .all<AssetUnitRow>('SELECT * FROM asset_units')
      .map((r) => mapAssetUnitRow(r, includeCosts));
    const events = ctx.db.all<EventRow>('SELECT * FROM events').map(mapEventRow);
    const assignments = ctx.db
      .all<EventUnitAssignmentRow>(
        'SELECT * FROM event_unit_assignments WHERE unit_id = ?',
        unit.id,
      )
      .map(mapEventUnitAssignmentRow);
    const issues = ctx.db
      .all<UnitIssueRow>(
        'SELECT * FROM unit_issues WHERE unit_id = ? ORDER BY created_at DESC',
        unit.id,
      )
      .map(mapUnitIssueRow);
    const canViewImportDumps = authorize('admin:manage', principal);
    const attachments = ctx.db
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

    const locations = ctx.db.all<LocationRow>('SELECT * FROM locations').map(mapLocationRow);
    const locationState = deriveUnitLocation(unit, {
      unitsById: new Map(allUnits.map((u) => [u.id, u])),
      locationsById: new Map(locations.map((l) => [l.id, l])),
      eventsById: new Map(events.map((e) => [e.id, e])),
      assignments,
    });

    sendJson(ctx.res, 200, {
      unit,
      locationState,
      children,
      issues,
      attachments,
      assignments,
    });
  });

  router.post('/api/units', async (ctx) => {
    const principal = requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{
      modelId?: string;
      assetTag?: string;
      name?: string | null;
      serial?: string | null;
      orderNumber?: string | null;
      parentUnitId?: string | null;
      mountKind?: MountKind | null;
      homeLocationId?: string | null;
      purchaseCostCents?: number | null;
      purchaseDate?: string | null;
      supplierId?: string | null;
      warrantyMonths?: number | null;
      weightGramsOverride?: number | null;
      specOverrides?: unknown;
      status?: UnitStatus;
      notes?: string;
    }>(ctx.req);

    if (!body.modelId) throw new HttpError(400, 'invalid_input', 'modelId is required.');
    const parentUnitId = body.parentUnitId ?? null;
    const mountKind = parentUnitId ? (body.mountKind ?? 'stored') : null;

    const id = createId();
    const now = new Date().toISOString();

    const created = ctx.db.transaction(() => {
      if (parentUnitId) {
        const allUnits = ctx.db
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

      const existingTags = ctx.db
        .all<{ asset_tag: string }>('SELECT asset_tag FROM asset_units')
        .map((r) => r.asset_tag);
      const assetTag = body.assetTag?.trim() || allocateNextAssetTag(existingTags);

      ctx.db.run(
        `INSERT INTO asset_units (
           id, model_id, asset_tag, name, serial, order_number, parent_unit_id, mount_kind,
           home_location_id, purchase_cost_cents, purchase_date, supplier_id, warranty_months,
           weight_grams_override, spec_overrides_json, status, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        body.modelId!,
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
        body.status ?? 'available',
        body.notes ?? '',
        now,
        now,
      );

      recordActivity(ctx.db, {
        entityType: 'unit',
        entityId: id,
        action: 'created',
        principal,
        summary: `Created unit ${assetTag}`,
      });

      return ctx.db.get<AssetUnitRow>('SELECT * FROM asset_units WHERE id = ?', id)!;
    });

    sendJson(ctx.res, 201, { unit: mapAssetUnitRow(created, canViewCosts(principal)) });
  });

  router.patch('/api/units/:id', async (ctx) => {
    const principal = requireAuth(ctx, 'catalog:write');
    const existing = ctx.db.get<AssetUnitRow>(
      'SELECT * FROM asset_units WHERE id = ?',
      ctx.params.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Unit not found.');

    const body = await readJsonBody<Record<string, unknown>>(ctx.req);
    const nextParentId =
      body.parentUnitId !== undefined
        ? (body.parentUnitId as string | null)
        : existing.parent_unit_id;
    const nextMountKind =
      nextParentId === null
        ? null
        : body.mountKind !== undefined
          ? ((body.mountKind as MountKind | null) ?? 'stored')
          : (existing.mount_kind ?? 'stored');

    if (nextParentId !== null && nextParentId !== existing.parent_unit_id) {
      const allUnits = ctx.db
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
      body.purchaseCostCents !== undefined
        ? (body.purchaseCostCents as number | null)
        : existing.purchase_cost_cents;

    ctx.db.run(
      `UPDATE asset_units SET
         asset_tag = ?, name = ?, serial = ?, order_number = ?,
         parent_unit_id = ?, mount_kind = ?, home_location_id = ?,
         purchase_cost_cents = ?, purchase_date = ?, supplier_id = ?,
         warranty_months = ?, weight_grams_override = ?, spec_overrides_json = ?,
         status = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      typeof body.assetTag === 'string' && body.assetTag.trim()
        ? body.assetTag.trim()
        : existing.asset_tag,
      body.name !== undefined ? (body.name as string | null) : existing.name,
      body.serial !== undefined ? (body.serial as string | null) : existing.serial,
      body.orderNumber !== undefined ? (body.orderNumber as string | null) : existing.order_number,
      nextParentId,
      nextMountKind,
      nextParentId !== null
        ? null
        : body.homeLocationId !== undefined
          ? (body.homeLocationId as string | null)
          : existing.home_location_id,
      nextCost,
      body.purchaseDate !== undefined
        ? (body.purchaseDate as string | null)
        : existing.purchase_date,
      body.supplierId !== undefined ? (body.supplierId as string | null) : existing.supplier_id,
      body.warrantyMonths !== undefined
        ? (body.warrantyMonths as number | null)
        : existing.warranty_months,
      body.weightGramsOverride !== undefined
        ? (body.weightGramsOverride as number | null)
        : existing.weight_grams_override,
      body.specOverrides !== undefined
        ? JSON.stringify(body.specOverrides)
        : existing.spec_overrides_json,
      typeof body.status === 'string' ? body.status : existing.status,
      typeof body.notes === 'string' ? body.notes : existing.notes,
      new Date().toISOString(),
      existing.id,
    );

    recordActivity(ctx.db, {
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

    const updated = ctx.db.get<AssetUnitRow>(
      'SELECT * FROM asset_units WHERE id = ?',
      existing.id,
    )!;
    sendJson(ctx.res, 200, { unit: mapAssetUnitRow(updated, canViewCosts(principal)) });
  });

  router.delete('/api/units/:id', (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const existing = ctx.db.get<AssetUnitRow>(
      'SELECT * FROM asset_units WHERE id = ?',
      ctx.params.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Unit not found.');
    const children = ctx.db.get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM asset_units WHERE parent_unit_id = ?',
      existing.id,
    );
    const assigned = ctx.db.get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM event_unit_assignments WHERE unit_id = ?',
      existing.id,
    );
    const bulkPools = ctx.db.get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM bulk_stock WHERE container_unit_id = ?',
      existing.id,
    );
    const kitPins = ctx.db.get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM kit_items WHERE pinned_unit_id = ?',
      existing.id,
    );
    const overrides = ctx.db.get<{ c: number }>(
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
    ctx.db.transaction(() => {
      ctx.db.run(
        "DELETE FROM attachments WHERE entity_type = 'unit' AND entity_id = ?",
        existing.id,
      );
      ctx.db.run('DELETE FROM asset_units WHERE id = ?', existing.id);
    });
    sendNoContent(ctx.res);
  });
}
