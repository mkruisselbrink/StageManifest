// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CRUD REST routes for user-extensible Wireless System Families (`/api/wireless-families`)
 * with automatic bidirectional `compatibleWith` synchronization.
 */

import { normalizeSystemFamily } from '@stagemanifest/core';
import { asc, eq, inArray } from 'drizzle-orm';
import type { DatabaseAdapter } from '../db/adapter.js';
import { itemModels, wirelessFamilies } from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError } from '../http/errors.js';
import type { AppHono } from '../http/app-env.js';
import { CreateWirelessFamilySchema, PatchWirelessFamilySchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';

function normalizeFamilyId(raw: string): string {
  const norm = normalizeSystemFamily(raw);
  return norm === 'any' ? '' : norm;
}

function dedupeIds(ids: readonly string[], excludeId?: string): string[] {
  return [
    ...new Set(ids.map((s) => normalizeFamilyId(s)).filter((id) => id && id !== excludeId)),
  ].sort((a, b) => a.localeCompare(b));
}

/**
 * Synchronizes reverse `compatibleWith` links on existing counterpart wireless family
 * rows whenever `sourceId` is created, updated, or deleted.
 */
function syncReverseWirelessCompatibility(
  tx: Pick<DatabaseAdapter['orm'], 'select' | 'update'>,
  sourceId: string,
  prevCompat: readonly string[],
  nextCompat: readonly string[],
): void {
  const nextSet = new Set(nextCompat);
  const affectedIds = [...new Set([...prevCompat, ...nextCompat])].filter((id) => id !== sourceId);
  if (affectedIds.length === 0) return;

  const targets = tx
    .select()
    .from(wirelessFamilies)
    .where(inArray(wirelessFamilies.id, affectedIds))
    .all();

  for (const target of targets) {
    const want = nextSet.has(target.id);
    const nextTarget = want
      ? dedupeIds([...target.compatibleWith, sourceId], target.id)
      : target.compatibleWith.filter((id) => id !== sourceId);
    const changed =
      nextTarget.length !== target.compatibleWith.length ||
      nextTarget.some((v, i) => v !== target.compatibleWith[i]);
    if (changed) {
      tx.update(wirelessFamilies)
        .set({ compatibleWith: nextTarget })
        .where(eq(wirelessFamilies.id, target.id))
        .run();
    }
  }
}

/** Registers `/api/wireless-families` CRUD endpoints. */
export function registerWirelessFamiliesRoutes(app: AppHono): void {
  const canRead = requireAuthMiddleware('catalog:read');
  const canWrite = requireAuthMiddleware('catalog:write');

  app.get('/api/wireless-families', canRead, (c) => {
    const rows = c
      .get('db')
      .orm.select()
      .from(wirelessFamilies)
      .orderBy(asc(wirelessFamilies.sortOrder), asc(wirelessFamilies.label))
      .all();
    return c.json({ wirelessFamilies: rows }, 200);
  });

  app.post('/api/wireless-families', canWrite, async (c) => {
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateWirelessFamilySchema);
    const id = normalizeFamilyId(body.id || body.label);
    if (!id) throw new HttpError(400, 'invalid_input', 'Invalid wireless family id.');
    const existing = db.orm
      .select()
      .from(wirelessFamilies)
      .where(eq(wirelessFamilies.id, id))
      .get();
    if (existing) {
      throw new HttpError(409, 'duplicate', `Wireless family "${id}" already exists.`);
    }
    const compat = dedupeIds(body.compatibleWith, id);
    const row = db.orm.transaction((tx) => {
      const inserted = tx
        .insert(wirelessFamilies)
        .values({
          id,
          label: body.label.trim(),
          compatibleWith: compat,
          notes: body.notes,
          sortOrder: body.sortOrder,
          isBuiltin: false,
        })
        .returning()
        .get();
      syncReverseWirelessCompatibility(tx, id, [], compat);
      return inserted;
    });
    return c.json({ wirelessFamily: row }, 201);
  });

  app.patch('/api/wireless-families/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.orm
      .select()
      .from(wirelessFamilies)
      .where(eq(wirelessFamilies.id, c.req.param('id')))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Wireless family not found.');
    const body = await readValidatedJsonBody(c, PatchWirelessFamilySchema);
    const nextCompat =
      body.compatibleWith !== undefined
        ? dedupeIds(body.compatibleWith, existing.id)
        : existing.compatibleWith;
    const updated = db.orm.transaction((tx) => {
      const row = tx
        .update(wirelessFamilies)
        .set({
          label: body.label !== undefined ? body.label.trim() : existing.label,
          compatibleWith: nextCompat,
          notes: body.notes !== undefined ? body.notes : existing.notes,
          sortOrder: body.sortOrder ?? existing.sortOrder,
        })
        .where(eq(wirelessFamilies.id, existing.id))
        .returning()
        .get();
      if (body.compatibleWith !== undefined) {
        syncReverseWirelessCompatibility(tx, existing.id, existing.compatibleWith, nextCompat);
      }
      return row;
    });
    return c.json({ wirelessFamily: updated }, 200);
  });

  app.delete('/api/wireless-families/:id', canWrite, (c) => {
    const db = c.get('db');
    const id = c.req.param('id');
    const existing = db.orm
      .select()
      .from(wirelessFamilies)
      .where(eq(wirelessFamilies.id, id))
      .get();
    if (!existing) throw new HttpError(404, 'not_found', 'Wireless family not found.');

    const allModels = db.orm.select({ specs: itemModels.specs }).from(itemModels).all();
    const refCount = allModels.filter(
      (m) => normalizeSystemFamily(m.specs.systemFamily) === id,
    ).length;
    if (refCount > 0) {
      throw new HttpError(
        409,
        'in_use',
        `Cannot delete wireless family "${existing.label}": referenced by ${refCount} catalog model${refCount === 1 ? '' : 's'}.`,
      );
    }

    db.orm.transaction((tx) => {
      syncReverseWirelessCompatibility(tx, existing.id, existing.compatibleWith, []);
      tx.delete(wirelessFamilies).where(eq(wirelessFamilies.id, existing.id)).run();
    });
    return c.body(null, 204);
  });
}
