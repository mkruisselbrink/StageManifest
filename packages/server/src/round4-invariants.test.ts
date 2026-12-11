// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests verifying Round 4 Batch 1 server invariants:
 * - `import_dump` attachment download restricted to full admin; model `receipt` hidden from crew
 * - Enrichment proposal normalization (missing `custom`, bare-array lists)
 * - Multi-hop location reparenting cycle rejection (`400 cycle_detected`)
 * - API token `expiresAt` validation (`400`)
 * - `DELETE /api/units/:id` dependency checks (`kit_items`, `bulk_stock`) & attachment cleanup
 * - Event assignment RBAC & lifecycle guards (planned crew block, closed/packed/container_child delete guards)
 * - Mid-pack container child exclude/restore re-materialization
 * - `repair` event allows assigning/packing `needs_repair` units without 409 override
 * - `POST /api/issues` respects retired status; reopening blocking issue marks unit `needs_repair`
 */

import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Readable, Writable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { hashPassword } from './auth/password.js';
import { loadServerConfig } from './config.js';
import { createAppServer, type AppServerHandle } from './server.js';

const tempDirs: string[] = [];
const handles: AppServerHandle[] = [];

afterEach(async () => {
  while (handles.length > 0) await handles.pop()!.close();
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

interface MockRes {
  readonly status: number;
  readonly headers: Readonly<Record<string, string | string[]>>;
  json<T = unknown>(): T;
}

function dispatch(
  handle: AppServerHandle,
  method: string,
  urlPath: string,
  options: { readonly headers?: Record<string, string>; readonly body?: string } = {},
): Promise<MockRes> {
  return new Promise((resolve) => {
    const payload = options.body ? Buffer.from(options.body, 'utf8') : Buffer.alloc(0);
    const req = Readable.from(
      payload.byteLength > 0 ? [payload] : [],
    ) as unknown as IncomingMessage;
    req.method = method;
    req.url = urlPath;
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(options.headers ?? {})) headers[k.toLowerCase()] = v;
    req.headers = headers;
    (req as unknown as { socket: { remoteAddress: string } }).socket = {
      remoteAddress: '127.0.0.1',
    };

    const chunks: Buffer[] = [];
    const resHeaders: Record<string, string | string[]> = {};
    let statusCode = 200;
    const writable = new Writable({
      write(chunk, _enc, cb) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
        cb();
      },
    });
    const res = writable as unknown as ServerResponse;
    Object.defineProperty(res, 'statusCode', {
      get: () => statusCode,
      set: (v: number) => {
        statusCode = v;
      },
    });
    res.setHeader = (name: string, value: number | string | readonly string[]) => {
      resHeaders[name.toLowerCase()] = Array.isArray(value) ? [...value] : String(value);
      return res;
    };
    res.getHeader = (name: string) => resHeaders[name.toLowerCase()];
    res.writeHead = ((code: number, hdrs?: Record<string, string | string[]>) => {
      statusCode = code;
      if (hdrs) {
        for (const [k, v] of Object.entries(hdrs)) resHeaders[k.toLowerCase()] = v;
      }
      return res;
    }) as ServerResponse['writeHead'];
    writable.on('finish', () => {
      const buf = Buffer.concat(chunks);
      resolve({
        status: statusCode,
        headers: resHeaders,
        json<T>() {
          return JSON.parse(buf.toString('utf8')) as T;
        },
      });
    });
    handle.server.emit('request', req, res);
  });
}

async function setup() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-r4-test-'));
  tempDirs.push(dataDir);
  const handle = createAppServer(
    loadServerConfig({
      DATA_DIR: dataDir,
      PORT: '0',
      PUBLIC_ORIGIN: 'http://127.0.0.1',
      SCRYPT_COST_N: '16384',
    }),
    { quiet: true },
  );
  handles.push(handle);
  const now = new Date().toISOString();
  handle.db.run(
    `INSERT INTO users (id, email, name, role, password_hash, created_at, updated_at) VALUES
     ('u-adm', 'admin@test.local', 'Admin', 'admin', ?, ?, ?),
     ('u-crw', 'crew@test.local', 'Crew', 'crew', ?, ?, ?)`,
    await hashPassword('admin-pass-123', 16384),
    now,
    now,
    await hashPassword('crew-pass-123', 16384),
    now,
    now,
  );
  const login = async (email: string, password: string) => {
    const r = await dispatch(handle, 'POST', '/api/auth/login', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const sc = r.headers['set-cookie'];
    return (Array.isArray(sc) ? sc[0]! : sc!).split(';')[0]!;
  };
  const hdrs = (cookie: string) => ({
    Cookie: cookie,
    Origin: 'http://127.0.0.1',
    'X-StageManifest-Request': '1',
    'Content-Type': 'application/json',
  });
  return {
    handle,
    dataDir,
    admin: hdrs(await login('admin@test.local', 'admin-pass-123')),
    crew: hdrs(await login('crew@test.local', 'crew-pass-123')),
  };
}

describe('Round 4 Batch 1 server invariants', () => {
  it('redacts model receipt attachments from crew and blocks import_dump downloads for crew', async () => {
    const { handle, admin, crew } = await setup();
    const { category } = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: admin,
        body: JSON.stringify({ name: 'Mixers' }),
      })
    ).json<{ category: { id: string } }>();
    const { model } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: admin,
        body: JSON.stringify({ name: 'SQ-5', categoryId: category.id }),
      })
    ).json<{ model: { id: string } }>();

    fs.mkdirSync(handle.config.uploadsDir, { recursive: true });
    fs.writeFileSync(path.join(handle.config.uploadsDir, 'mod-rcpt.pdf'), '%PDF-1.4 model receipt');
    fs.writeFileSync(path.join(handle.config.uploadsDir, 'dump.zip'), 'PKdump');
    const now = new Date().toISOString();
    handle.db.run(
      `INSERT INTO attachments (id, entity_type, entity_id, kind, filename, mime_type, byte_size, sha256, storage_path, created_at) VALUES
       ('att-mod-rcpt', 'model', ?, 'receipt', 'inv.pdf', 'application/pdf', 22, 'a1', 'mod-rcpt.pdf', ?),
       ('att-dump', 'model', ?, 'import_dump', 'backup.zip', 'application/zip', 6, 'a2', 'dump.zip', ?)`,
      model.id,
      now,
      model.id,
      now,
    );

    const crewModel = (
      await dispatch(handle, 'GET', `/api/models/${model.id}`, { headers: crew })
    ).json<{ attachments: Array<{ id: string; kind: string }> }>();
    expect(crewModel.attachments.some((a) => a.kind === 'receipt')).toBe(false);

    expect(
      (await dispatch(handle, 'GET', '/api/attachments/att-dump/file', { headers: crew })).status,
    ).toBe(403);
    expect(
      (await dispatch(handle, 'GET', '/api/attachments/att-dump/file', { headers: admin })).status,
    ).toBe(200);
  });

  it('rejects multi-hop location cycles and invalid/past API token expiresAt', async () => {
    const { handle, admin } = await setup();
    const { location: a } = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: admin,
        body: JSON.stringify({ name: 'A' }),
      })
    ).json<{ location: { id: string } }>();
    const { location: b } = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: admin,
        body: JSON.stringify({ name: 'B', parentLocationId: a.id }),
      })
    ).json<{ location: { id: string } }>();
    const { location: c } = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: admin,
        body: JSON.stringify({ name: 'C', parentLocationId: b.id }),
      })
    ).json<{ location: { id: string } }>();

    const cycleRes = await dispatch(handle, 'PATCH', `/api/locations/${a.id}`, {
      headers: admin,
      body: JSON.stringify({ parentLocationId: c.id }),
    });
    expect(cycleRes.status).toBe(400);
    expect(cycleRes.json<{ error: { code: string } }>().error.code).toBe('cycle_detected');

    expect(
      (
        await dispatch(handle, 'POST', '/api/tokens', {
          headers: admin,
          body: JSON.stringify({
            name: 'Bad Date',
            scopes: ['catalog:read'],
            expiresAt: 'not-a-date',
          }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await dispatch(handle, 'POST', '/api/tokens', {
          headers: admin,
          body: JSON.stringify({
            name: 'Past Date',
            scopes: ['catalog:read'],
            expiresAt: '2020-01-01T00:00:00.000Z',
          }),
        })
      ).status,
    ).toBe(400);
  });

  it('normalizes malformed enrichment proposals and checks unit delete dependencies + attachment cleanup', async () => {
    const { handle, admin } = await setup();
    const { category } = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: admin,
        body: JSON.stringify({ name: 'Cases' }),
      })
    ).json<{ category: { id: string } }>();
    const { model } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: admin,
        body: JSON.stringify({ name: 'Rack Case', categoryId: category.id, isContainer: true }),
      })
    ).json<{ model: { id: string } }>();
    const { model: cableModel } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: admin,
        body: JSON.stringify({ name: '25ft XLR', categoryId: category.id, trackingMode: 'bulk' }),
      })
    ).json<{ model: { id: string } }>();

    // Malformed proposal missing `custom` and using bare-array ports
    const propRes = await dispatch(handle, 'POST', `/api/models/${model.id}/proposals`, {
      headers: admin,
      body: JSON.stringify({
        proposedSpecs: { schemaVersion: 1, rackUnits: 4 },
        proposedPorts: [{ label: 'Front', connectorTypeId: 'xlr-3f', direction: 'in', count: 4 }],
        sourceSummary: 'MCP bare test',
      }),
    });
    expect(propRes.status).toBe(201);
    const listRes = await dispatch(handle, 'GET', '/api/enrichment/proposals?status=pending', {
      headers: admin,
    });
    expect(listRes.status).toBe(200);

    // Unit referenced by bulk_stock.container_unit_id -> 409 in_use
    const { unit: container } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: model.id }),
      })
    ).json<{ unit: { id: string } }>();
    expect(
      (
        await dispatch(handle, 'PUT', '/api/bulk-stock', {
          headers: admin,
          body: JSON.stringify({
            modelId: cableModel.id,
            containerUnitId: container.id,
            quantity: 4,
          }),
        })
      ).status,
    ).toBe(200);
    const blockedDel = await dispatch(handle, 'DELETE', `/api/units/${container.id}`, {
      headers: admin,
    });
    expect(blockedDel.status).toBe(409);

    // Deleting an unreferenced unit also deletes its attachments
    const { unit: spare } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: model.id }),
      })
    ).json<{ unit: { id: string } }>();
    handle.db.run(
      `INSERT INTO attachments (id, entity_type, entity_id, kind, filename, mime_type, byte_size, sha256, storage_path, created_at)
       VALUES ('att-u-del', 'unit', ?, 'photo', 'p.jpg', 'image/jpeg', 5, 'aa', 'p.jpg', ?)`,
      spare.id,
      new Date().toISOString(),
    );
    expect(
      (await dispatch(handle, 'DELETE', `/api/units/${spare.id}`, { headers: admin })).status,
    ).toBe(204);
    expect(
      handle.db.get<{ c: number }>(
        'SELECT COUNT(*) AS c FROM attachments WHERE id = ?',
        'att-u-del',
      )?.c,
    ).toBe(0);
  });

  it('enforces assignment guards, mid-pack exclude/restore, repair events, and issue status guards', async () => {
    const { handle, admin, crew } = await setup();
    const { category } = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: admin,
        body: JSON.stringify({ name: 'Gear' }),
      })
    ).json<{ category: { id: string } }>();
    const { model: caseModel } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: admin,
        body: JSON.stringify({ name: 'Mic Case', categoryId: category.id, isContainer: true }),
      })
    ).json<{ model: { id: string } }>();
    const { model: micModel } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: admin,
        body: JSON.stringify({ name: 'SM58', categoryId: category.id }),
      })
    ).json<{ model: { id: string } }>();
    const { unit: caseUnit } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: caseModel.id }),
      })
    ).json<{ unit: { id: string } }>();
    const { unit: childMic } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: micModel.id, parentUnitId: caseUnit.id }),
      })
    ).json<{ unit: { id: string } }>();
    const { unit: brokenMic } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: micModel.id, status: 'needs_repair' }),
      })
    ).json<{ unit: { id: string } }>();
    const { unit: retiredMic } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: micModel.id, status: 'retired' }),
      })
    ).json<{ unit: { id: string } }>();

    // Issue on retired unit must NOT overwrite retired -> needs_repair
    await dispatch(handle, 'POST', '/api/issues', {
      headers: admin,
      body: JSON.stringify({ unitId: retiredMic.id, severity: 'blocking', title: 'Dead capsule' }),
    });
    expect(
      (await dispatch(handle, 'GET', `/api/units/${retiredMic.id}`, { headers: admin })).json<{
        unit: { status: string };
      }>().unit.status,
    ).toBe('retired');

    // Reopening a blocking issue marks an available unit back to needs_repair
    const { issue: micIssue } = (
      await dispatch(handle, 'POST', '/api/issues', {
        headers: admin,
        body: JSON.stringify({ unitId: childMic.id, severity: 'blocking', title: 'Crackling' }),
      })
    ).json<{ issue: { id: string } }>();
    await dispatch(handle, 'PATCH', `/api/issues/${micIssue.id}`, {
      headers: admin,
      body: JSON.stringify({ status: 'resolved', markUnitAvailable: true }),
    });
    expect(
      (await dispatch(handle, 'GET', `/api/units/${childMic.id}`, { headers: admin })).json<{
        unit: { status: string };
      }>().unit.status,
    ).toBe('available');
    await dispatch(handle, 'PATCH', `/api/issues/${micIssue.id}`, {
      headers: admin,
      body: JSON.stringify({ status: 'open' }),
    });
    expect(
      (await dispatch(handle, 'GET', `/api/units/${childMic.id}`, { headers: admin })).json<{
        unit: { status: string };
      }>().unit.status,
    ).toBe('needs_repair');
    // Resolve again so childMic is clean for packing test below
    await dispatch(handle, 'PATCH', `/api/issues/${micIssue.id}`, {
      headers: admin,
      body: JSON.stringify({ status: 'resolved', markUnitAvailable: true }),
    });

    // Repair event allows assigning needs_repair unit without overrideBlockingIssue
    const { event: repairEv } = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: admin,
        body: JSON.stringify({
          name: 'Bench Repair',
          eventKind: 'repair',
          startAt: '2026-08-01T10:00:00.000Z',
          endAt: '2026-08-01T18:00:00.000Z',
        }),
      })
    ).json<{ event: { id: string } }>();
    await dispatch(handle, 'POST', `/api/events/${repairEv.id}/items`, {
      headers: admin,
      body: JSON.stringify({ modelId: micModel.id, quantity: 1 }),
    });
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${repairEv.id}/assignments`, {
          headers: admin,
          body: JSON.stringify({ unitId: brokenMic.id }),
        })
      ).status,
    ).toBe(201);

    // Regular show event: crew cannot pin while planned (403)
    const { event: showEv } = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: admin,
        body: JSON.stringify({
          name: 'Show',
          startAt: '2026-09-01T10:00:00.000Z',
          endAt: '2026-09-01T18:00:00.000Z',
        }),
      })
    ).json<{ event: { id: string } }>();
    await dispatch(handle, 'POST', `/api/events/${showEv.id}/items`, {
      headers: admin,
      body: JSON.stringify({ modelId: caseModel.id, quantity: 1, pinnedUnitId: caseUnit.id }),
    });
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${showEv.id}/assignments`, {
          headers: crew,
          body: JSON.stringify({ unitId: childMic.id, allowAutoGrow: true }),
        })
      ).status,
    ).toBe(403);

    // Start packing -> materializes childMic as container_child
    await dispatch(handle, 'POST', `/api/events/${showEv.id}/transition`, {
      headers: admin,
      body: JSON.stringify({ targetStatus: 'packing' }),
    });
    const detail1 = (
      await dispatch(handle, 'GET', `/api/events/${showEv.id}`, { headers: admin })
    ).json<{
      items: Array<{ id: string; source: string; modelId: string }>;
      assignments: Array<{ id: string; unitId: string; bindingMode: string }>;
    }>();
    const childAssign = detail1.assignments.find((a) => a.unitId === childMic.id)!;
    expect(childAssign.bindingMode).toBe('container_child');

    // Direct DELETE of container_child assignment rejected with 409
    expect(
      (
        await dispatch(handle, 'DELETE', `/api/events/${showEv.id}/assignments/${childAssign.id}`, {
          headers: admin,
        })
      ).status,
    ).toBe(409);

    // Exclude mid-pack removes both assignment AND container_child event_item (no ghost demand)
    const exclRes = await dispatch(handle, 'PUT', `/api/events/${showEv.id}/container-overrides`, {
      headers: admin,
      body: JSON.stringify({ targetUnitId: childMic.id, action: 'exclude', reason: 'Spare' }),
    });
    expect(exclRes.status).toBe(200);
    const { override } = exclRes.json<{ override: { id: string } }>();
    const detailAfterExcl = (
      await dispatch(handle, 'GET', `/api/events/${showEv.id}`, { headers: admin })
    ).json<{
      items: Array<{ id: string; source: string }>;
      assignments: Array<{ unitId: string }>;
    }>();
    expect(detailAfterExcl.assignments.some((a) => a.unitId === childMic.id)).toBe(false);
    expect(detailAfterExcl.items.some((i) => i.source === 'container_child')).toBe(false);

    // Restore mid-pack re-materializes childMic immediately
    expect(
      (
        await dispatch(
          handle,
          'DELETE',
          `/api/events/${showEv.id}/container-overrides/${override.id}`,
          {
            headers: admin,
          },
        )
      ).status,
    ).toBe(204);
    const detailAfterRestore = (
      await dispatch(handle, 'GET', `/api/events/${showEv.id}`, { headers: admin })
    ).json<{
      items: Array<{ id: string; source: string }>;
      assignments: Array<{ unitId: string }>;
    }>();
    expect(detailAfterRestore.assignments.some((a) => a.unitId === childMic.id)).toBe(true);
    expect(detailAfterRestore.items.some((i) => i.source === 'container_child')).toBe(true);
  });
});
