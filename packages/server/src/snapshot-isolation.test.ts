// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests verifying snapshot container subtree isolation when
 * nested containers are moved in live inventory mid-pack.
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

interface TestResponse {
  readonly status: number;
  readonly headers: Record<string, string | string[] | undefined>;
  json<T = unknown>(): T;
}

function dispatch(
  handle: AppServerHandle,
  method: string,
  url: string,
  opts: { headers?: Record<string, string>; body?: string | Buffer } = {},
): Promise<TestResponse> {
  return new Promise((resolve) => {
    const rawBody =
      opts.body === undefined
        ? Buffer.alloc(0)
        : Buffer.isBuffer(opts.body)
          ? opts.body
          : Buffer.from(opts.body, 'utf8');
    const req = Readable.from(
      rawBody.byteLength > 0 ? [rawBody] : [],
    ) as unknown as IncomingMessage;
    req.method = method;
    req.url = url;
    const headers: Record<string, string> = { host: '127.0.0.1:3100' };
    for (const [k, v] of Object.entries(opts.headers ?? {})) headers[k.toLowerCase()] = v;
    req.headers = headers;
    (req as unknown as { socket: { remoteAddress: string } }).socket = {
      remoteAddress: '127.0.0.1',
    };

    const chunks: Buffer[] = [];
    const resHeaders: Record<string, string | string[] | undefined> = {};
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
    res.setHeader = (name: string, val: number | string | readonly string[]) => {
      resHeaders[name.toLowerCase()] = Array.isArray(val) ? [...val] : String(val);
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
      const bodyText = Buffer.concat(chunks).toString('utf8');
      resolve({
        status: statusCode,
        headers: resHeaders,
        json<T = unknown>(): T {
          return JSON.parse(bodyText) as T;
        },
      });
    });
    handle.server.emit('request', req, res);
  });
}

function cookieFromSetCookie(hdr: string | string[] | undefined): string {
  const first = Array.isArray(hdr) ? hdr[0] : hdr;
  return (first ?? '').split(';')[0] ?? '';
}

const tempDirs: string[] = [];
const handles: AppServerHandle[] = [];

afterEach(async () => {
  while (handles.length > 0) await handles.pop()!.close();
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

describe('Snapshot container subtree isolation', () => {
  it('does not touch another container snapshot subtree when a nested container moves live mid-pack', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-snap-iso-'));
    tempDirs.push(dir);
    const handle = createAppServer(
      loadServerConfig({
        DATA_DIR: dir,
        PUBLIC_ORIGIN: 'http://127.0.0.1:3100',
        SCRYPT_COST_N: '16384',
      }),
      { quiet: true },
    );
    handles.push(handle);
    const now = new Date().toISOString();
    const adminHash = await hashPassword('admin-pass-123', 16384);
    handle.db.run(
      `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at)
       VALUES ('u-admin', 'admin@example.com', 'Admin', ?, 'admin', ?, ?)`,
      adminHash,
      now,
      now,
    );
    const login = await dispatch(handle, 'POST', '/api/auth/login', {
      headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3100' },
      body: JSON.stringify({ email: 'admin@example.com', password: 'admin-pass-123' }),
    });
    const adminHeaders = {
      cookie: cookieFromSetCookie(login.headers['set-cookie']),
      origin: 'http://127.0.0.1:3100',
      'x-stagemanifest-request': '1',
      'content-type': 'application/json',
    };

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Gear' }),
      })
    ).json<{ category: { id: string } }>().category.id;
    const rackModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Rack', categoryId: catId, isContainer: true }),
      })
    ).json<{ model: { id: string } }>().model.id;
    const micModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Mic', categoryId: catId }),
      })
    ).json<{ model: { id: string } }>().model.id;
    const xlrModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        body: JSON.stringify({ name: 'XLR', categoryId: catId, trackingMode: 'bulk' }),
      })
    ).json<{ model: { id: string } }>().model.id;

    const r1Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rackModelId, assetTag: 'R1' }),
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const r2Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rackModelId, assetTag: 'R2' }),
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const subId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rackModelId, assetTag: 'SUB', parentUnitId: r2Id }),
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const micId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: micModelId, assetTag: 'MIC1', parentUnitId: subId }),
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const mic2Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: micModelId, assetTag: 'MIC2', parentUnitId: subId }),
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const bulkRes = await dispatch(handle, 'PUT', '/api/bulk-stock', {
      headers: adminHeaders,
      body: JSON.stringify({ modelId: xlrModelId, containerUnitId: subId, quantity: 4 }),
    });
    expect(bulkRes.status).toBeLessThan(300);

    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        body: JSON.stringify({
          name: 'Show',
          startAt: '2026-09-10T18:00:00.000Z',
          endAt: '2026-09-10T23:00:00.000Z',
        }),
      })
    ).json<{ event: { id: string } }>().event.id;
    const eiR1Id = (
      await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rackModelId, quantity: 1, pinnedUnitId: r1Id }),
      })
    ).json<{ item: { id: string } }>().item.id;
    await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      body: JSON.stringify({ modelId: rackModelId, quantity: 1, pinnedUnitId: r2Id }),
    });
    // Exclude MIC2 before packing so we can restore it mid-pack after live-moving Sub into R1
    const exclRes = await dispatch(handle, 'PUT', `/api/events/${evId}/container-overrides`, {
      headers: adminHeaders,
      body: JSON.stringify({ containerUnitId: subId, targetUnitId: mic2Id, action: 'exclude' }),
    });
    const exclId = exclRes.json<{ override: { id: string } }>().override.id;
    await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: adminHeaders,
      body: JSON.stringify({ targetStatus: 'packing' }),
    });

    const initial = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, { headers: adminHeaders })
    ).json<{
      items: Array<{ id: string; modelId: string; source: string; quantity: number }>;
      assignments: Array<{ id: string; unitId: string }>;
    }>();
    const micAssign = initial.assignments.find((a) => a.unitId === micId)!;

    // Pack Mic1 (belongs to R2 -> Sub), live-move Sub into R1, then restore excluded Mic2 & pack it!
    await dispatch(handle, 'PATCH', `/api/events/${evId}/assignments/${micAssign.id}`, {
      headers: adminHeaders,
      body: JSON.stringify({ packed: true }),
    });
    await dispatch(handle, 'PATCH', `/api/units/${subId}`, {
      headers: adminHeaders,
      body: JSON.stringify({ parentUnitId: r1Id, mountKind: 'stored' }),
    });
    expect(
      (
        await dispatch(handle, 'DELETE', `/api/events/${evId}/container-overrides/${exclId}`, {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(204);

    const afterRestore = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, { headers: adminHeaders })
    ).json<{
      items: Array<{ id: string; modelId: string; source: string; quantity: number }>;
      assignments: Array<{ id: string; unitId: string }>;
    }>();
    // Mic2 must merge into R2's existing mic container_child item (quantity 2, no duplicate item!)
    const micItems = afterRestore.items.filter(
      (i) => i.modelId === micModelId && i.source === 'container_child',
    );
    expect(micItems).toHaveLength(1);
    expect(micItems[0]!.quantity).toBe(2);
    const mic2Assign = afterRestore.assignments.find((a) => a.unitId === mic2Id)!;
    await dispatch(handle, 'PATCH', `/api/events/${evId}/assignments/${mic2Assign.id}`, {
      headers: adminHeaders,
      body: JSON.stringify({ packed: true }),
    });

    // Deleting empty R1's item (ON DELETE CASCADE on parent_event_item_id) must NOT delete Sub, Mic1, Mic2, or bulk!
    const deleteR1Item = await dispatch(handle, 'DELETE', `/api/events/${evId}/items/${eiR1Id}`, {
      headers: adminHeaders,
    });
    expect(deleteR1Item.status).toBe(204);

    const after = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, { headers: adminHeaders })
    ).json<{
      items: Array<{ id: string; modelId: string; source: string }>;
      assignments: Array<{ id: string; unitId: string }>;
    }>();
    expect(after.assignments.some((a) => a.unitId === subId)).toBe(true);
    expect(after.assignments.some((a) => a.unitId === micId)).toBe(true);
    expect(after.assignments.some((a) => a.unitId === mic2Id)).toBe(true);
    expect(
      after.items.some((i) => i.modelId === xlrModelId && i.source === 'container_child'),
    ).toBe(true);
  });
});
