// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CRUD REST routes for user-extensible Signal Types (`/api/signal-types`)
 * and Connector Types (`/api/connector-types`).
 */

import type { ConnectorGender, ConnectorTypeRecord, SignalTypeRecord } from '@stagemanifest/core';
import { requireAuthMiddleware } from '../http/auth-context.js';
import { HttpError, type AppHono } from '../http/router.js';
import {
  CreateConnectorTypeSchema,
  CreateSignalTypeSchema,
  PatchConnectorTypeSchema,
  PatchSignalTypeSchema,
} from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';

interface SignalTypeRow {
  readonly id: string;
  readonly label: string;
  readonly group_name: string;
  readonly notes: string;
  readonly sort_order: number;
  readonly is_builtin: number;
}

interface ConnectorTypeRow {
  readonly id: string;
  readonly label: string;
  readonly family: string;
  readonly gender: ConnectorGender;
  readonly mates_with_json: string;
  readonly warn_mates_with_json: string;
  readonly sort_order: number;
  readonly is_builtin: number;
}

function mapSignalTypeRow(r: SignalTypeRow): SignalTypeRecord {
  return {
    id: r.id,
    label: r.label,
    groupName: r.group_name,
    notes: r.notes,
    sortOrder: r.sort_order,
    isBuiltin: r.is_builtin === 1,
  };
}

function parseStrArray(raw: string): readonly string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapConnectorTypeRow(r: ConnectorTypeRow): ConnectorTypeRecord {
  return {
    id: r.id,
    label: r.label,
    family: r.family,
    gender: r.gender,
    matesWith: parseStrArray(r.mates_with_json),
    warnMatesWith: parseStrArray(r.warn_mates_with_json),
    sortOrder: r.sort_order,
    isBuiltin: r.is_builtin === 1,
  };
}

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
      .all<SignalTypeRow>('SELECT * FROM signal_types ORDER BY sort_order ASC, label ASC');
    return c.json({ signalTypes: rows.map(mapSignalTypeRow) }, 200);
  });

  app.post('/api/signal-types', canWrite, async (c) => {
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateSignalTypeSchema);
    const label = body.label;
    const id = normalizeId(body.id || label);
    if (!id) throw new HttpError(400, 'invalid_input', 'Invalid signal type id.');
    db.run(
      `INSERT INTO signal_types (id, label, group_name, notes, sort_order, is_builtin)
       VALUES (?, ?, ?, ?, ?, 0)`,
      id,
      label,
      (body.groupName ?? 'Other').trim() || 'Other',
      body.notes,
      body.sortOrder,
    );
    const row = db.get<SignalTypeRow>('SELECT * FROM signal_types WHERE id = ?', id)!;
    return c.json({ signalType: mapSignalTypeRow(row) }, 201);
  });

  app.patch('/api/signal-types/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.get<SignalTypeRow>(
      'SELECT * FROM signal_types WHERE id = ?',
      c.req.param('id'),
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Signal type not found.');
    const body = await readValidatedJsonBody(c, PatchSignalTypeSchema);
    db.run(
      `UPDATE signal_types SET label = ?, group_name = ?, notes = ?, sort_order = ? WHERE id = ?`,
      body.label ?? existing.label,
      body.groupName ?? existing.group_name,
      body.notes !== undefined ? body.notes : existing.notes,
      body.sortOrder ?? existing.sort_order,
      existing.id,
    );
    const updated = db.get<SignalTypeRow>('SELECT * FROM signal_types WHERE id = ?', existing.id)!;
    return c.json({ signalType: mapSignalTypeRow(updated) }, 200);
  });

  app.delete('/api/signal-types/:id', canWrite, (c) => {
    const res = c.get('db').run('DELETE FROM signal_types WHERE id = ?', c.req.param('id'));
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Signal type not found.');
    return c.body(null, 204);
  });

  app.get('/api/connector-types', canRead, (c) => {
    const rows = c
      .get('db')
      .all<ConnectorTypeRow>('SELECT * FROM connector_types ORDER BY sort_order ASC, label ASC');
    return c.json({ connectorTypes: rows.map(mapConnectorTypeRow) }, 200);
  });

  app.post('/api/connector-types', canWrite, async (c) => {
    const db = c.get('db');
    const body = await readValidatedJsonBody(c, CreateConnectorTypeSchema);
    const label = body.label;
    const gender = body.gender;
    const rawId = normalizeId(body.id || `${label}-${gender === 'male' ? 'm' : 'f'}`);
    if (!rawId) throw new HttpError(400, 'invalid_input', 'Invalid connector type id.');
    db.run(
      `INSERT INTO connector_types
       (id, label, family, gender, mates_with_json, warn_mates_with_json, sort_order, is_builtin)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      rawId,
      label,
      (body.family ?? 'Other').trim() || 'Other',
      gender,
      JSON.stringify(body.matesWith),
      JSON.stringify(body.warnMatesWith),
      body.sortOrder,
    );
    const row = db.get<ConnectorTypeRow>('SELECT * FROM connector_types WHERE id = ?', rawId)!;
    return c.json({ connectorType: mapConnectorTypeRow(row) }, 201);
  });

  app.patch('/api/connector-types/:id', canWrite, async (c) => {
    const db = c.get('db');
    const existing = db.get<ConnectorTypeRow>(
      'SELECT * FROM connector_types WHERE id = ?',
      c.req.param('id'),
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Connector type not found.');
    const body = await readValidatedJsonBody(c, PatchConnectorTypeSchema);
    db.run(
      `UPDATE connector_types
       SET label = ?, family = ?, gender = ?, mates_with_json = ?, warn_mates_with_json = ?, sort_order = ?
       WHERE id = ?`,
      body.label ?? existing.label,
      body.family ?? existing.family,
      body.gender ?? existing.gender,
      body.matesWith !== undefined ? JSON.stringify(body.matesWith) : existing.mates_with_json,
      body.warnMatesWith !== undefined
        ? JSON.stringify(body.warnMatesWith)
        : existing.warn_mates_with_json,
      body.sortOrder ?? existing.sort_order,
      existing.id,
    );
    const updated = db.get<ConnectorTypeRow>(
      'SELECT * FROM connector_types WHERE id = ?',
      existing.id,
    )!;
    return c.json({ connectorType: mapConnectorTypeRow(updated) }, 200);
  });

  app.delete('/api/connector-types/:id', canWrite, (c) => {
    const res = c.get('db').run('DELETE FROM connector_types WHERE id = ?', c.req.param('id'));
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Connector type not found.');
    return c.body(null, 204);
  });
}
