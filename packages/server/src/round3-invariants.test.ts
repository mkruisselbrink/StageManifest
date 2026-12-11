// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests verifying Round 3 Phase A server invariants:
 * - R3-P0-1: Event `endAt <= startAt` rejected with 400
 * - R3-P0-4: Location Merge & Delete reparents child locations safely (including parent -> child merge)
 * - R3-P0-6: Crew cannot see `receipt` attachments in `GET /api/units/:id` or download them (403)
 * - R3-P0-10: Closed events (`returned` / `cancelled`) reject plan/checkoff edits with 409, while allowing notes-only PATCH
 * - R3-P1-15: `PATCH /api/issues/:id` with `markUnitAvailable: true` restores `needs_repair` -> `available`
 * - Duplicate event_items line scan lookup + `override_pack` activity audit log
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
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-r3-test-'));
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

describe('Round 3 Phase A server invariants', () => {
  it('validates event endAt > startAt and locks closed events while allowing notes-only PATCH', async () => {
    const { handle, admin } = await setup();

    // Invalid date range on POST
    const badCreate = await dispatch(handle, 'POST', '/api/events', {
      headers: admin,
      body: JSON.stringify({
        name: 'Inverted Show',
        startAt: '2026-09-01T18:00:00.000Z',
        endAt: '2026-09-01T10:00:00.000Z',
      }),
    });
    expect(badCreate.status).toBe(400);

    const { category } = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: admin,
        body: JSON.stringify({ name: 'Speakers' }),
      })
    ).json<{ category: { id: string } }>();
    const { model } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: admin,
        body: JSON.stringify({ name: 'Top Box', categoryId: category.id }),
      })
    ).json<{ model: { id: string } }>();

    const { event } = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: admin,
        body: JSON.stringify({
          name: 'Valid Show',
          startAt: '2026-09-01T10:00:00.000Z',
          endAt: '2026-09-01T18:00:00.000Z',
        }),
      })
    ).json<{ event: { id: string } }>();

    // Invalid date range on PATCH
    const badPatch = await dispatch(handle, 'PATCH', `/api/events/${event.id}`, {
      headers: admin,
      body: JSON.stringify({ endAt: '2026-09-01T09:00:00.000Z' }),
    });
    expect(badPatch.status).toBe(400);

    // Cancel event -> closed
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${event.id}/transition`, {
          headers: admin,
          body: JSON.stringify({ targetStatus: 'cancelled' }),
        })
      ).status,
    ).toBe(200);

    // Plan mutation blocked with 409 event_closed
    const addBlocked = await dispatch(handle, 'POST', `/api/events/${event.id}/items`, {
      headers: admin,
      body: JSON.stringify({ modelId: model.id, quantity: 1 }),
    });
    expect(addBlocked.status).toBe(409);
    expect(addBlocked.json<{ error: { code: string } }>().error.code).toBe('event_closed');

    // Waiver mutation blocked with 409 event_closed
    const waiverBlocked = await dispatch(handle, 'PUT', `/api/events/${event.id}/waivers/xlr`, {
      headers: admin,
      body: JSON.stringify({ waivedQuantity: 1, reason: 'house' }),
    });
    expect(waiverBlocked.status).toBe(409);

    // Changing event dates on closed event blocked with 409
    const dateBlocked = await dispatch(handle, 'PATCH', `/api/events/${event.id}`, {
      headers: admin,
      body: JSON.stringify({ name: 'Renamed Closed' }),
    });
    expect(dateBlocked.status).toBe(409);

    // Editing notes / crewNotes on closed event is allowed
    const notesOk = await dispatch(handle, 'PATCH', `/api/events/${event.id}`, {
      headers: admin,
      body: JSON.stringify({ notes: 'Post-show debrief', crewNotes: 'Left mic clip' }),
    });
    expect(notesOk.status).toBe(200);
    expect(notesOk.json<{ event: { notes: string } }>().event.notes).toBe('Post-show debrief');
  });

  it('reparents child locations safely on Merge & Delete, including parent -> descendant merge', async () => {
    const { handle, admin } = await setup();

    const { location: warehouse } = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: admin,
        body: JSON.stringify({ name: 'Main Warehouse' }),
      })
    ).json<{ location: { id: string } }>();
    const { location: binA } = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: admin,
        body: JSON.stringify({ name: 'Cable Bin A', parentLocationId: warehouse.id }),
      })
    ).json<{ location: { id: string } }>();
    const { location: binB } = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: admin,
        body: JSON.stringify({ name: 'Cable Bin B', parentLocationId: warehouse.id }),
      })
    ).json<{ location: { id: string } }>();

    // Delete parent warehouse merging into its child binA -> must NOT throw FK or create cycle!
    const delRes = await dispatch(
      handle,
      'DELETE',
      `/api/locations/${warehouse.id}?mergeBulkIntoLocationId=${encodeURIComponent(binA.id)}`,
      { headers: admin },
    );
    expect(delRes.status).toBe(204);

    const locs = (await dispatch(handle, 'GET', '/api/locations', { headers: admin })).json<{
      locations: Array<{ id: string; parentLocationId: string | null }>;
    }>().locations;
    expect(locs.find((l) => l.id === warehouse.id)).toBeUndefined();
    expect(locs.find((l) => l.id === binA.id)?.parentLocationId).toBeNull();
    expect(locs.find((l) => l.id === binB.id)?.parentLocationId).toBeNull();
  });

  it('hides receipt attachments from crew on GET /api/units/:id and blocks download with 403', async () => {
    const { handle, dataDir, admin, crew } = await setup();

    const { category } = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: admin,
        body: JSON.stringify({ name: 'Mics' }),
      })
    ).json<{ category: { id: string } }>();
    const { model } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: admin,
        body: JSON.stringify({ name: 'SM58', categoryId: category.id }),
      })
    ).json<{ model: { id: string } }>();
    const { unit } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: model.id }),
      })
    ).json<{ unit: { id: string } }>();

    const uploadsDir = path.join(dataDir, 'uploads');
    fs.mkdirSync(uploadsDir, { recursive: true });
    fs.writeFileSync(path.join(uploadsDir, 'receipt.pdf'), '%PDF-1.4 secret invoice');
    fs.writeFileSync(path.join(uploadsDir, 'photo.jpg'), 'fakejpg');
    const now = new Date().toISOString();
    handle.db.run(
      `INSERT INTO attachments (id, entity_type, entity_id, kind, filename, mime_type, byte_size, sha256, storage_path, created_at)
       VALUES
       ('att-rcpt', 'unit', ?, 'receipt', 'invoice.pdf', 'application/pdf', 23, 'aaa', 'receipt.pdf', ?),
       ('att-pic', 'unit', ?, 'photo', 'unit.jpg', 'image/jpeg', 7, 'bbb', 'photo.jpg', ?)`,
      unit.id,
      now,
      unit.id,
      now,
    );

    const adminDetail = (
      await dispatch(handle, 'GET', `/api/units/${unit.id}`, { headers: admin })
    ).json<{ attachments: Array<{ id: string; kind: string }> }>();
    expect(adminDetail.attachments.map((a) => a.kind).sort()).toEqual(['photo', 'receipt']);

    const crewDetail = (
      await dispatch(handle, 'GET', `/api/units/${unit.id}`, { headers: crew })
    ).json<{ attachments: Array<{ id: string; kind: string }> }>();
    expect(crewDetail.attachments.map((a) => a.kind)).toEqual(['photo']);

    expect(
      (await dispatch(handle, 'GET', '/api/attachments/att-rcpt/file', { headers: crew })).status,
    ).toBe(403);
    expect(
      (await dispatch(handle, 'GET', '/api/attachments/att-rcpt/file', { headers: admin })).status,
    ).toBe(200);
    expect(
      (await dispatch(handle, 'GET', '/api/attachments/att-pic/file', { headers: crew })).status,
    ).toBe(200);
  });

  it('restores needs_repair unit on issue resolve with markUnitAvailable and scans duplicate event_items + logs override_pack', async () => {
    const { handle, admin } = await setup();

    const { category } = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: admin,
        body: JSON.stringify({ name: 'Mics' }),
      })
    ).json<{ category: { id: string } }>();
    const { model } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: admin,
        body: JSON.stringify({ name: 'KSM9', categoryId: category.id }),
      })
    ).json<{ model: { id: string } }>();
    const { unit: u1 } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: model.id, status: 'needs_repair' }),
      })
    ).json<{ unit: { id: string } }>();
    const { unit: u2 } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: model.id }),
      })
    ).json<{ unit: { id: string } }>();

    // Open blocking issue on u1, then resolve with markUnitAvailable: true
    const { issue } = (
      await dispatch(handle, 'POST', '/api/issues', {
        headers: admin,
        body: JSON.stringify({ unitId: u1.id, severity: 'blocking', title: 'Loose capsule' }),
      })
    ).json<{ issue: { id: string } }>();

    const resolved = await dispatch(handle, 'PATCH', `/api/issues/${issue.id}`, {
      headers: admin,
      body: JSON.stringify({
        status: 'resolved',
        resolutionNotes: 'Replaced capsule',
        markUnitAvailable: true,
      }),
    });
    expect(resolved.status).toBe(200);
    const u1After = (
      await dispatch(handle, 'GET', `/api/units/${u1.id}`, { headers: admin })
    ).json<{ unit: { status: string } }>();
    expect(u1After.unit.status).toBe('available');

    // Duplicate event_items for same model: scanning u1 then u2 without eventItemId should fill line 1 then line 2
    const { event } = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: admin,
        body: JSON.stringify({
          name: 'Dual Line Show',
          startAt: '2026-10-01T10:00:00.000Z',
          endAt: '2026-10-01T18:00:00.000Z',
        }),
      })
    ).json<{ event: { id: string } }>();
    await dispatch(handle, 'POST', `/api/events/${event.id}/items`, {
      headers: admin,
      body: JSON.stringify({ modelId: model.id, quantity: 1 }),
    });
    await dispatch(handle, 'POST', `/api/events/${event.id}/items`, {
      headers: admin,
      body: JSON.stringify({ modelId: model.id, quantity: 1 }),
    });
    await dispatch(handle, 'POST', `/api/events/${event.id}/transition`, {
      headers: admin,
      body: JSON.stringify({ targetStatus: 'packing' }),
    });

    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${event.id}/assignments`, {
          headers: admin,
          body: JSON.stringify({ unitId: u1.id, packed: true }),
        })
      ).status,
    ).toBe(201);
    // Second scan should pick the 2nd unfilled line without requiring allowAutoGrow
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${event.id}/assignments`, {
          headers: admin,
          body: JSON.stringify({ unitId: u2.id, packed: true }),
        })
      ).status,
    ).toBe(201);

    // Verify override_pack activity log is written when overriding blocking issue
    const { unit: uBroken } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: model.id, status: 'needs_repair' }),
      })
    ).json<{ unit: { id: string } }>();
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${event.id}/assignments`, {
          headers: admin,
          body: JSON.stringify({
            unitId: uBroken.id,
            packed: true,
            allowAutoGrow: true,
            overrideBlockingIssue: true,
          }),
        })
      ).status,
    ).toBe(201);
    const logs = handle.db.all<{ action: string }>(
      'SELECT action FROM activity_logs WHERE entity_id = ?',
      event.id,
    );
    expect(logs.some((a) => a.action === 'override_pack')).toBe(true);
  });
});
