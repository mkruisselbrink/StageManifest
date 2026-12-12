// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CRUD REST routes for user-extensible Signal Types (`/api/signal-types`)
 * and Connector Types (`/api/connector-types`).
 */

import { asc, eq } from 'drizzle-orm';
import { connectorTypes, signalTypes } from '../db/schema.js';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError, type AppHono } from '../http/router.js';
import {
  CreateConnectorTypeSchema,
  CreateSignalTypeSchema,
  PatchConnectorTypeSchema,
  PatchSignalTypeSchema,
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
}
