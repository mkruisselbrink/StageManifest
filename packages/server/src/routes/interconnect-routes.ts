// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CRUD REST routes for user-extensible Signal Types (`/api/signal-types`)
 * and Connector Types (`/api/connector-types`).
 */

import { asc, eq, inArray, sql } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import {
  assetUnits,
  connectorTypes,
  eventInputPatches,
  itemModels,
  signalTypes,
  standTypes,
} from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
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

function dedupeIds(ids: readonly string[]): string[] {
  return [...new Set(ids.map((s) => s.trim()).filter(Boolean))];
}

/**
 * Synchronizes reverse `matesWith` and `warnMatesWith` links on existing
 * counterpart rows whenever connector `sourceId` is created or updated.
 */
function syncReverseConnectorMates(
  tx: Pick<DatabaseAdapter['orm'], 'select' | 'update'>,
  sourceId: string,
  prevMates: readonly string[],
  nextMates: readonly string[],
  prevWarn: readonly string[],
  nextWarn: readonly string[],
): void {
  const nextMateSet = new Set(nextMates);
  const nextWarnSet = new Set(nextWarn);
  const affectedIds = [...new Set([...prevMates, ...nextMates, ...prevWarn, ...nextWarn])].filter(
    (id) => id !== sourceId,
  );
  if (affectedIds.length === 0) return;

  const targets = tx
    .select()
    .from(connectorTypes)
    .where(inArray(connectorTypes.id, affectedIds))
    .all();

  for (const target of targets) {
    const wantMate = nextMateSet.has(target.id);
    const wantWarn = !wantMate && nextWarnSet.has(target.id);
    const nextTargetMates = wantMate
      ? dedupeIds([...target.matesWith, sourceId])
      : target.matesWith.filter((id) => id !== sourceId);
    const nextTargetWarn = wantWarn
      ? dedupeIds([...target.warnMatesWith, sourceId])
      : target.warnMatesWith.filter((id) => id !== sourceId);

    const matesChanged =
      nextTargetMates.length !== target.matesWith.length ||
      nextTargetMates.some((v, i) => v !== target.matesWith[i]);
    const warnChanged =
      nextTargetWarn.length !== target.warnMatesWith.length ||
      nextTargetWarn.some((v, i) => v !== target.warnMatesWith[i]);

    if (matesChanged || warnChanged) {
      tx.update(connectorTypes)
        .set({ matesWith: nextTargetMates, warnMatesWith: nextTargetWarn })
        .where(eq(connectorTypes.id, target.id))
        .run();
    }
  }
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
    const matesWith = dedupeIds(body.matesWith);
    const mateSet = new Set(matesWith);
    const warnMatesWith = dedupeIds(body.warnMatesWith).filter((id) => !mateSet.has(id));
    const row = db.orm.transaction((tx) => {
      const inserted = tx
        .insert(connectorTypes)
        .values({
          id: rawId,
          label: body.label,
          family: (body.family ?? 'Other').trim() || 'Other',
          gender: body.gender,
          matesWith,
          warnMatesWith,
          sortOrder: body.sortOrder,
          isBuiltin: false,
        })
        .returning()
        .get()!;
      syncReverseConnectorMates(tx, rawId, [], matesWith, [], warnMatesWith);
      return inserted;
    });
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
    const nextMates = body.matesWith !== undefined ? dedupeIds(body.matesWith) : existing.matesWith;
    const nextMateSet = new Set(nextMates);
    const nextWarn = (
      body.warnMatesWith !== undefined ? dedupeIds(body.warnMatesWith) : existing.warnMatesWith
    ).filter((id) => !nextMateSet.has(id));
    const updated = db.orm.transaction((tx) => {
      const row = tx
        .update(connectorTypes)
        .set({
          label: body.label ?? existing.label,
          family: body.family ?? existing.family,
          gender: body.gender ?? existing.gender,
          matesWith: nextMates,
          warnMatesWith: nextWarn,
          sortOrder: body.sortOrder ?? existing.sortOrder,
        })
        .where(eq(connectorTypes.id, existing.id))
        .returning()
        .get()!;
      if (body.matesWith !== undefined || body.warnMatesWith !== undefined) {
        syncReverseConnectorMates(
          tx,
          existing.id,
          existing.matesWith,
          nextMates,
          existing.warnMatesWith,
          nextWarn,
        );
      }
      return row;
    });
    return c.json({ connectorType: updated }, 200);
  });

  app.delete('/api/connector-types/:id', canWrite, (c) => {
    const db = c.get('db');
    const targetId = c.req.param('id');
    db.orm.transaction((tx) => {
      const res = tx.delete(connectorTypes).where(eq(connectorTypes.id, targetId)).run();
      if (res.changes === 0) throw new HttpError(404, 'not_found', 'Connector type not found.');
      const others = tx.select().from(connectorTypes).all();
      for (const other of others) {
        const hasMate = other.matesWith.includes(targetId);
        const hasWarn = other.warnMatesWith.includes(targetId);
        if (!hasMate && !hasWarn) continue;
        tx.update(connectorTypes)
          .set({
            matesWith: other.matesWith.filter((id) => id !== targetId),
            warnMatesWith: other.warnMatesWith.filter((id) => id !== targetId),
          })
          .where(eq(connectorTypes.id, other.id))
          .run();
      }
    });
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
