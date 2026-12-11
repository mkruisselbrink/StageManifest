// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * CRUD REST routes for user-extensible Signal Types (`/api/signal-types`)
 * and Connector Types (`/api/connector-types`).
 */

import type { ConnectorGender, ConnectorTypeRecord, SignalTypeRecord } from '@stagemanifest/core';
import { requireAuth } from '../http/auth-context.js';
import { HttpError, readJsonBody, sendJson, sendNoContent, type Router } from '../http/router.js';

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
export function registerInterconnectRoutes(router: Router): void {
  router.get('/api/signal-types', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const rows = ctx.db.all<SignalTypeRow>(
      'SELECT * FROM signal_types ORDER BY sort_order ASC, label ASC',
    );
    sendJson(ctx.res, 200, { signalTypes: rows.map(mapSignalTypeRow) });
  });

  router.post('/api/signal-types', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{
      id?: string;
      label?: string;
      groupName?: string;
      notes?: string;
      sortOrder?: number;
    }>(ctx.req);
    const label = (body.label ?? '').trim();
    if (!label) throw new HttpError(400, 'invalid_input', 'Signal type label is required.');
    const id = normalizeId(body.id || label);
    if (!id) throw new HttpError(400, 'invalid_input', 'Invalid signal type id.');
    ctx.db.run(
      `INSERT INTO signal_types (id, label, group_name, notes, sort_order, is_builtin)
       VALUES (?, ?, ?, ?, ?, 0)`,
      id,
      label,
      (body.groupName ?? 'Other').trim() || 'Other',
      body.notes ?? '',
      body.sortOrder ?? 500,
    );
    const row = ctx.db.get<SignalTypeRow>('SELECT * FROM signal_types WHERE id = ?', id)!;
    sendJson(ctx.res, 201, { signalType: mapSignalTypeRow(row) });
  });

  router.patch('/api/signal-types/:id', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const existing = ctx.db.get<SignalTypeRow>(
      'SELECT * FROM signal_types WHERE id = ?',
      ctx.params.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Signal type not found.');
    const body = await readJsonBody<{
      label?: string;
      groupName?: string;
      notes?: string;
      sortOrder?: number;
    }>(ctx.req);
    ctx.db.run(
      `UPDATE signal_types SET label = ?, group_name = ?, notes = ?, sort_order = ? WHERE id = ?`,
      body.label?.trim() || existing.label,
      body.groupName?.trim() || existing.group_name,
      body.notes !== undefined ? body.notes : existing.notes,
      body.sortOrder ?? existing.sort_order,
      existing.id,
    );
    const updated = ctx.db.get<SignalTypeRow>(
      'SELECT * FROM signal_types WHERE id = ?',
      existing.id,
    )!;
    sendJson(ctx.res, 200, { signalType: mapSignalTypeRow(updated) });
  });

  router.delete('/api/signal-types/:id', (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const res = ctx.db.run('DELETE FROM signal_types WHERE id = ?', ctx.params.id);
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Signal type not found.');
    sendNoContent(ctx.res);
  });

  router.get('/api/connector-types', (ctx) => {
    requireAuth(ctx, 'catalog:read');
    const rows = ctx.db.all<ConnectorTypeRow>(
      'SELECT * FROM connector_types ORDER BY sort_order ASC, label ASC',
    );
    sendJson(ctx.res, 200, { connectorTypes: rows.map(mapConnectorTypeRow) });
  });

  router.post('/api/connector-types', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const body = await readJsonBody<{
      id?: string;
      label?: string;
      family?: string;
      gender?: ConnectorGender;
      matesWith?: readonly string[];
      warnMatesWith?: readonly string[];
      sortOrder?: number;
    }>(ctx.req);
    const label = (body.label ?? '').trim();
    if (!label) throw new HttpError(400, 'invalid_input', 'Connector type label is required.');
    const gender: ConnectorGender = body.gender === 'female' ? 'female' : 'male';
    const rawId = normalizeId(body.id || `${label}-${gender === 'male' ? 'm' : 'f'}`);
    if (!rawId) throw new HttpError(400, 'invalid_input', 'Invalid connector type id.');
    ctx.db.run(
      `INSERT INTO connector_types
       (id, label, family, gender, mates_with_json, warn_mates_with_json, sort_order, is_builtin)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      rawId,
      label,
      (body.family ?? 'Other').trim() || 'Other',
      gender,
      JSON.stringify(body.matesWith ?? []),
      JSON.stringify(body.warnMatesWith ?? []),
      body.sortOrder ?? 600,
    );
    const row = ctx.db.get<ConnectorTypeRow>('SELECT * FROM connector_types WHERE id = ?', rawId)!;
    sendJson(ctx.res, 201, { connectorType: mapConnectorTypeRow(row) });
  });

  router.patch('/api/connector-types/:id', async (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const existing = ctx.db.get<ConnectorTypeRow>(
      'SELECT * FROM connector_types WHERE id = ?',
      ctx.params.id,
    );
    if (!existing) throw new HttpError(404, 'not_found', 'Connector type not found.');
    const body = await readJsonBody<{
      label?: string;
      family?: string;
      gender?: ConnectorGender;
      matesWith?: readonly string[];
      warnMatesWith?: readonly string[];
      sortOrder?: number;
    }>(ctx.req);
    ctx.db.run(
      `UPDATE connector_types
       SET label = ?, family = ?, gender = ?, mates_with_json = ?, warn_mates_with_json = ?, sort_order = ?
       WHERE id = ?`,
      body.label?.trim() || existing.label,
      body.family?.trim() || existing.family,
      body.gender ?? existing.gender,
      body.matesWith !== undefined ? JSON.stringify(body.matesWith) : existing.mates_with_json,
      body.warnMatesWith !== undefined
        ? JSON.stringify(body.warnMatesWith)
        : existing.warn_mates_with_json,
      body.sortOrder ?? existing.sort_order,
      existing.id,
    );
    const updated = ctx.db.get<ConnectorTypeRow>(
      'SELECT * FROM connector_types WHERE id = ?',
      existing.id,
    )!;
    sendJson(ctx.res, 200, { connectorType: mapConnectorTypeRow(updated) });
  });

  router.delete('/api/connector-types/:id', (ctx) => {
    requireAuth(ctx, 'catalog:write');
    const res = ctx.db.run('DELETE FROM connector_types WHERE id = ?', ctx.params.id);
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'Connector type not found.');
    sendNoContent(ctx.res);
  });
}
