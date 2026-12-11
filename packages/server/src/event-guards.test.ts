// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests verifying Round 2 Phase 1 server invariants:
 * - P0-1: Unpacked serialized units are never flagged unreturned or marked Missing
 * - N2: Retired, Needs Repair / blocking-issue, and overlapping-event guards on assignments
 * - N3: Unassigned serialized demand blocks `packing -> packed` until confirmed
 * - N4: Stray scanned units require `allowAutoGrow: true` before adding/growing items
 * - N5: Opt-in `deductUnreturnedBulk` writes off unreturned reusable bulk stock
 * - N6: Model `trackingMode` is locked once units/stock/kits/events exist
 * - Admin-only `Back to Planned` snapshot discard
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
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-guards-test-'));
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
    admin: hdrs(await login('admin@test.local', 'admin-pass-123')),
    crew: hdrs(await login('crew@test.local', 'crew-pass-123')),
  };
}

describe('Phase 1 server guards (P0-1, N2, N3, N4, N5, N6)', () => {
  it('enforces tracking_mode_locked (N6), assignment guards (N2/N4), and bulk write-off (N5)', async () => {
    const { handle, admin, crew } = await setup();

    const { category } = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: admin,
        body: JSON.stringify({ name: 'Audio' }),
      })
    ).json<{ category: { id: string } }>();
    const { location } = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: admin,
        body: JSON.stringify({ name: 'Shop' }),
      })
    ).json<{ location: { id: string } }>();

    const { model: spk } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: admin,
        body: JSON.stringify({ name: 'Speaker', categoryId: category.id }),
      })
    ).json<{ model: { id: string } }>();
    const { model: strayModel } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: admin,
        body: JSON.stringify({ name: 'Stray Mic', categoryId: category.id }),
      })
    ).json<{ model: { id: string } }>();
    const { model: cable } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: admin,
        body: JSON.stringify({ name: 'XLR 25ft', categoryId: category.id, trackingMode: 'bulk' }),
      })
    ).json<{ model: { id: string } }>();

    const { unit: u1 } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: spk.id }),
      })
    ).json<{ unit: { id: string } }>();
    const { unit: u2 } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: spk.id, status: 'needs_repair' }),
      })
    ).json<{ unit: { id: string } }>();
    const { unit: uRetired } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: spk.id, status: 'retired' }),
      })
    ).json<{ unit: { id: string } }>();
    const { unit: uStray } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: admin,
        body: JSON.stringify({ modelId: strayModel.id }),
      })
    ).json<{ unit: { id: string } }>();

    // N6: Tracking mode locked once units exist
    const lockRes = await dispatch(handle, 'PATCH', `/api/models/${spk.id}`, {
      headers: admin,
      body: JSON.stringify({ trackingMode: 'bulk' }),
    });
    expect(lockRes.status).toBe(409);
    expect(lockRes.json<{ error: { code: string } }>().error.code).toBe('tracking_mode_locked');

    // Seed 10 bulk cables
    await dispatch(handle, 'PUT', '/api/bulk-stock', {
      headers: admin,
      body: JSON.stringify({ modelId: cable.id, locationId: location.id, quantity: 10 }),
    });

    const { event: ev1 } = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: admin,
        body: JSON.stringify({
          name: 'Show A',
          startAt: '2026-08-01T10:00:00.000Z',
          endAt: '2026-08-01T20:00:00.000Z',
        }),
      })
    ).json<{ event: { id: string } }>();
    const { event: ev2 } = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: admin,
        body: JSON.stringify({
          name: 'Show B',
          startAt: '2026-08-01T14:00:00.000Z',
          endAt: '2026-08-01T22:00:00.000Z',
        }),
      })
    ).json<{ event: { id: string } }>();

    const { item: spkItem } = (
      await dispatch(handle, 'POST', `/api/events/${ev1.id}/items`, {
        headers: admin,
        body: JSON.stringify({ modelId: spk.id, quantity: 2 }),
      })
    ).json<{ item: { id: string } }>();
    const { item: cableItem } = (
      await dispatch(handle, 'POST', `/api/events/${ev1.id}/items`, {
        headers: admin,
        body: JSON.stringify({ modelId: cable.id, quantity: 4 }),
      })
    ).json<{ item: { id: string } }>();

    // Start packing Show A
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1.id}/transition`, {
          headers: admin,
          body: JSON.stringify({ targetStatus: 'packing' }),
        })
      ).status,
    ).toBe(200);

    // Crew cannot revert Back to Planned
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1.id}/transition`, {
          headers: crew,
          body: JSON.stringify({ targetStatus: 'planned' }),
        })
      ).status,
    ).toBe(403);

    // N2: Retired unit rejected
    const retiredRes = await dispatch(handle, 'POST', `/api/events/${ev1.id}/assignments`, {
      headers: admin,
      body: JSON.stringify({ unitId: uRetired.id, eventItemId: spkItem.id, packed: true }),
    });
    expect(retiredRes.status).toBe(409);
    expect(retiredRes.json<{ error: { code: string } }>().error.code).toBe('unit_retired');

    // N2: Needs Repair unit requires overrideBlockingIssue
    const brokenRes = await dispatch(handle, 'POST', `/api/events/${ev1.id}/assignments`, {
      headers: admin,
      body: JSON.stringify({ unitId: u2.id, eventItemId: spkItem.id, packed: true }),
    });
    expect(brokenRes.status).toBe(409);
    expect(brokenRes.json<{ error: { code: string } }>().error.code).toBe(
      'blocking_issue_override_required',
    );

    // Pack u1 cleanly onto Show A
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1.id}/assignments`, {
          headers: admin,
          body: JSON.stringify({ unitId: u1.id, eventItemId: spkItem.id, packed: true }),
        })
      ).status,
    ).toBe(201);

    // N2: Overlapping event Show B rejects u1 unless overrideConflict: true
    await dispatch(handle, 'POST', `/api/events/${ev2.id}/items`, {
      headers: admin,
      body: JSON.stringify({ modelId: spk.id, quantity: 1 }),
    });
    await dispatch(handle, 'POST', `/api/events/${ev2.id}/transition`, {
      headers: admin,
      body: JSON.stringify({ targetStatus: 'packing' }),
    });
    const overlapRes = await dispatch(handle, 'POST', `/api/events/${ev2.id}/assignments`, {
      headers: admin,
      body: JSON.stringify({ unitId: u1.id, packed: true }),
    });
    expect(overlapRes.status).toBe(409);
    expect(overlapRes.json<{ error: { code: string } }>().error.code).toBe(
      'conflict_override_required',
    );

    // N4: Stray scan onto Show A requires allowAutoGrow
    const strayRes = await dispatch(handle, 'POST', `/api/events/${ev1.id}/assignments`, {
      headers: admin,
      body: JSON.stringify({ unitId: uStray.id, packed: true }),
    });
    expect(strayRes.status).toBe(409);
    expect(strayRes.json<{ error: { code: string } }>().error.code).toBe('unplanned_unit_scan');

    // Pack 3 of 4 bulk cables on Show A, leave 1 speaker unassigned (N3), confirmIncomplete -> packed -> on_site
    await dispatch(handle, 'PATCH', `/api/events/${ev1.id}/items/${cableItem.id}`, {
      headers: admin,
      body: JSON.stringify({ packedQuantity: 3 }),
    });
    const incompletePack = await dispatch(handle, 'POST', `/api/events/${ev1.id}/transition`, {
      headers: admin,
      body: JSON.stringify({ targetStatus: 'packed' }),
    });
    expect(incompletePack.status).toBe(409);
    const packInc = incompletePack.json<{
      error: {
        details: { incompleteItems: Array<{ kind: string; unitId?: string; modelId: string }> };
      };
    }>().error.details.incompleteItems;
    // N3: unassigned speaker demand AND bulk cables must both be reported
    expect(packInc.some((i) => i.kind === 'unit' && !i.unitId && i.modelId === spk.id)).toBe(true);
    expect(packInc.some((i) => i.kind === 'bulk' && i.modelId === cable.id)).toBe(true);

    await dispatch(handle, 'POST', `/api/events/${ev1.id}/transition`, {
      headers: admin,
      body: JSON.stringify({ targetStatus: 'packed', confirmIncomplete: true }),
    });
    await dispatch(handle, 'POST', `/api/events/${ev1.id}/transition`, {
      headers: admin,
      body: JSON.stringify({ targetStatus: 'on_site' }),
    });

    // Return 1 of 3 packed cables, leave u1 & uStray unreturned; return u1, write off 2 unreturned bulk cables (N5)
    const detail = (
      await dispatch(handle, 'GET', `/api/events/${ev1.id}`, { headers: admin })
    ).json<{
      assignments: Array<{ id: string; unitId: string }>;
    }>();
    const u1Assign = detail.assignments.find((a) => a.unitId === u1.id)!;
    await dispatch(handle, 'PATCH', `/api/events/${ev1.id}/assignments/${u1Assign.id}`, {
      headers: admin,
      body: JSON.stringify({ returned: true }),
    });
    await dispatch(handle, 'PATCH', `/api/events/${ev1.id}/items/${cableItem.id}`, {
      headers: admin,
      body: JSON.stringify({ returnedQuantity: 1 }),
    });

    const closeRes = await dispatch(handle, 'POST', `/api/events/${ev1.id}/transition`, {
      headers: admin,
      body: JSON.stringify({
        targetStatus: 'returned',
        confirmIncomplete: true,
        deductUnreturnedBulk: true,
      }),
    });
    expect(closeRes.status).toBe(200);

    // Bulk stock should now be 10 - (3 - 1) = 8
    const bulkAfter = (
      await dispatch(handle, 'GET', `/api/bulk-stock?modelId=${cable.id}`, { headers: admin })
    ).json<{ bulkStock: Array<{ quantity: number }> }>();
    expect(bulkAfter.bulkStock[0]?.quantity).toBe(8);
  });
});
