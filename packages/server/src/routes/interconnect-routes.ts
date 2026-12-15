// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CRUD REST routes for user-extensible Signal Types (`/api/signal-types`)
 * and Connector Types (`/api/connector-types`).
 */

import { asc, eq, sql } from 'drizzle-orm';
import {
  assetUnits,
  connectorTypes,
  eventInputPatches,
  itemModels,
  signalTypes,
  standTypes,
} from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError, type AppHono } from '../http/router.js';
import {
  CreateConnectorTypeSchema,
  CreateSignalTypeSchema,
  CreateStandTypeSchema,
  PatchConnectorTypeSchema,
  PatchSignalTypeSchema,
  PatchStandTypeSchema,
} from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';

function normalizeId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Registers `/api/signal-types` and `/api/connector-types` CRUD endpoints. */
export function registerInterconnectRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('catalog:read');
  const canWrite = requireAuthMiddleware('catalog:write');

  app.get('/api/signal-types', canRead, (c) => {
    const rows = c
      .get('db')
      .orm.select()
      .from(signalTypes)
      .orderBy(asc(signalTypes.sortOrder), asc(signalTypes.label))
      .all();
    return c.json({ signalTypes: rows }, 200);
  });

  app.post('/api/signal-types', canWrite, async (c) => {
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateSignalTypeSchema);
    const id = normalizeId(body.id || body.label);
    if (!id) throw new HttpError(400, 'invalid_input', 'Invalid signal type id.');
    const row = db.orm
      .insert(signalTypes)
      .values({
        id,
        label: body.label,
        groupName: (body.groupName ?? 'Other').trim() || 'Other',
        notes: body.notes,
        sortOrder: body.sortOrder,
        isBuiltin: false,
      })
      .returning()
      .get();
    return c.json({ signalType: row }, 201);
  });

  app.patch('/api/signal-types/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(signalTypes)
      .where(eq(signalTypes.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Signal type not found.');
    const body = await readValidatedJsonBody(c, PatchSignalTypeSchema);
    const updated = db.orm
      .update(signalTypes)
      .set({
        label: body.label ?? existing.label,
        groupName: body.groupName ?? existing.groupName,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        sortOrder: body.sortOrder ?? existing.sortOrder,
      })
      .where(eq(signalTypes.id, existing.id))
      .returning()
      .get();
    return c.json({ signalType: updated }, 200);
  });

  app.delete('/api/signal-types/:id', canWrite, (c) => {
    const res = c
      .get('db')
      .orm.delete(signalTypes)
      .where(eq(signalTypes.id, c.req.param('id')))
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Signal type not found.');
    return c.body(null, 204);
  });

  app.get('/api/connector-types', canRead, (c) => {
    const rows = c
      .get('db')
      .orm.select()
      .from(connectorTypes)
      .orderBy(asc(connectorTypes.sortOrder), asc(connectorTypes.label))
      .all();
    return c.json({ connectorTypes: rows }, 200);
  });

  app.post('/api/connector-types', canWrite, async (c) => {
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateConnectorTypeSchema);
    const rawId = normalizeId(body.id || `${body.label}-${body.gender === 'male' ? 'm' : 'f'}`);
    if (!rawId) throw new HttpError(400, 'invalid_input', 'Invalid connector type id.');
    const row = db.orm
      .insert(connectorTypes)
      .values({
        id: rawId,
        label: body.label,
        family: (body.family ?? 'Other').trim() || 'Other',
        gender: body.gender,
        matesWith: body.matesWith,
        warnMatesWith: body.warnMatesWith,
        sortOrder: body.sortOrder,
        isBuiltin: false,
      })
      .returning()
      .get();
    return c.json({ connectorType: row }, 201);
  });

  app.patch('/api/connector-types/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(connectorTypes)
      .where(eq(connectorTypes.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Connector type not found.');
    const body = await readValidatedJsonBody(c, PatchConnectorTypeSchema);
    const updated = db.orm
      .update(connectorTypes)
      .set({
        label: body.label ?? existing.label,
        family: body.family ?? existing.family,
        gender: body.gender ?? existing.gender,
        matesWith: body.matesWith !== undefined ? body.matesWith : existing.matesWith,
        warnMatesWith:
          body.warnMatesWith !== undefined ? body.warnMatesWith : existing.warnMatesWith,
        sortOrder: body.sortOrder ?? existing.sortOrder,
      })
      .where(eq(connectorTypes.id, existing.id))
      .returning()
      .get();
    return c.json({ connectorType: updated }, 200);
  });

  app.delete('/api/connector-types/:id', canWrite, (c) => {
    const res = c
      .get('db')
      .orm.delete(connectorTypes)
      .where(eq(connectorTypes.id, c.req.param('id')))
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Connector type not found.');
    return c.body(null, 204);
  });

  app.get('/api/stand-types', canRead, (c) => {
    const rows = c
      .get('db')
      .orm.select()
      .from(standTypes)
      .orderBy(asc(standTypes.sortOrder), asc(standTypes.label))
      .all();
    return c.json({ standTypes: rows }, 200);
  });

  app.post('/api/stand-types', canWrite, async (c) => {
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateStandTypeSchema);
    const id = normalizeId(body.id || body.label).replace(/-/g, '_');
    if (!id || id === 'none' || id === 'custom') {
      throw new HttpError(400, 'invalid_input', 'Invalid or reserved stand type id.');
    }
    const existing = db.orm.select().from(standTypes).where(eq(standTypes.id, id)).get();
    if (existing) throw new HttpError(409, 'conflict', `Stand type "${id}" already exists.`);
    const row = db.orm
      .insert(standTypes)
      .values({
        id,
        label: body.label,
        defaultElevationFt: body.defaultElevationFt,
        showInMicPatch: body.showInMicPatch,
        notes: body.notes,
        sortOrder: body.sortOrder,
        isBuiltin: false,
      })
      .returning()
      .get();
    return c.json({ standType: row }, 201);
  });

  app.patch('/api/stand-types/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(standTypes)
      .where(eq(standTypes.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Stand type not found.');
    const body = await readValidatedJsonBody(c, PatchStandTypeSchema);
    const updated = db.orm
      .update(standTypes)
      .set({
        label: body.label ?? existing.label,
        defaultElevationFt: body.defaultElevationFt ?? existing.defaultElevationFt,
        showInMicPatch: body.showInMicPatch ?? existing.showInMicPatch,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        sortOrder: body.sortOrder ?? existing.sortOrder,
      })
      .where(eq(standTypes.id, existing.id))
      .returning()
      .get();
    return c.json({ standType: updated }, 200);
  });

  app.delete('/api/stand-types/:id', canWrite, (c) => {
    const db = c.get('db');
    const id = c.req.param('id');
    if (id === 'none' || id === 'custom') {
      throw new HttpError(409, 'conflict', 'Cannot delete reserved stand type.');
    }
    const modelCount =
      db.orm
        .select({ count: sql<number>`count(*)` })
        .from(itemModels)
        .where(sql`json_extract(${itemModels.specs}, '$.standType') = ${id}`)
        .get()?.count ?? 0;
    const unitCount =
      db.orm
        .select({ count: sql<number>`count(*)` })
        .from(assetUnits)
        .where(sql`json_extract(${assetUnits.specOverrides}, '$.standType') = ${id}`)
        .get()?.count ?? 0;
    const patchCount =
      db.orm
        .select({ count: sql<number>`count(*)` })
        .from(eventInputPatches)
        .where(eq(eventInputPatches.standType, id))
        .get()?.count ?? 0;
    if (modelCount > 0 || unitCount > 0 || patchCount > 0) {
      const parts: string[] = [];
      if (modelCount > 0) parts.push(`${modelCount} catalog model${modelCount === 1 ? '' : 's'}`);
      if (unitCount > 0) parts.push(`${unitCount} unit override${unitCount === 1 ? '' : 's'}`);
      if (patchCount > 0) parts.push(`${patchCount} Event Patch row${patchCount === 1 ? '' : 's'}`);
      throw new HttpError(409, 'in_use', `Stand type is referenced by ${parts.join(', ')}.`);
    }
    const res = db.orm.delete(standTypes).where(eq(standTypes.id, id)).run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Stand type not found.');
    return c.body(null, 204);
  });
}
