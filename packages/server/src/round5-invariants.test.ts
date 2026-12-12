// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests verifying Round 5 Batch 1 server & security invariants:
 * - Redacting `orderNumber` and `purchaseDate` from `crew` API responses
 * - Hiding `import_dump` attachment metadata from `crew` and non-`admin` Bearer tokens
 * - Enforcing strict magic-byte MIME detection and raster image checks on `kind=photo`
 * - Rejecting malformed `wss_speaker` JSON with `400`
 * - Authenticating `PATCH /api/events/:id/items/:itemId` before DB lookup / body parse
 * - Restricting `POST /api/auth/password` to sessions with type checks & rate limiting
 * - Enforcing `bindingMode` validation/RBAC and `pinnedUnitId` guards on event routes
 * - Cleaning up materialized `container_child` descendants when unassigning a container
 * - Clearing `returned_at` on unpack and clamping `returned_quantity <= packed_quantity`
 * - Locking plan mutations & container overrides in `packed` / `on_site`
 * - Clearing `home_location_id` on nested units & resolving inherited location filter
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
  options: { readonly headers?: Record<string, string>; readonly body?: string | Buffer } = {},
): Promise<MockRes> {
  return new Promise((resolve) => {
    const payload =
      options.body === undefined
        ? Buffer.alloc(0)
        : Buffer.isBuffer(options.body)
          ? options.body
          : Buffer.from(options.body, 'utf8');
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
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-r5-test-'));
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

  const loginAs = async (email: string, password: string) => {
    const res = await dispatch(handle, 'POST', '/api/auth/login', {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const setCookie = res.headers['set-cookie'];
    const raw = Array.isArray(setCookie) ? setCookie[0]! : (setCookie ?? '');
    const cookie = raw.split(';')[0]!;
    return {
      cookie,
      origin: 'http://127.0.0.1',
      'x-stagemanifest-request': '1',
      'content-type': 'application/json',
    };
  };

  return {
    handle,
    adminHeaders: await loginAs('admin@test.local', 'admin-pass-123'),
    crewHeaders: await loginAs('crew@test.local', 'crew-pass-123'),
  };
}

describe('Round 5 RBAC, security, upload & password guards', () => {
  it('redacts orderNumber/purchaseDate for crew, hides import_dump metadata, and blocks spoofed uploads', async () => {
    const { handle, adminHeaders, crewHeaders } = await setup();

    const catRes = await dispatch(handle, 'POST', '/api/categories', {
      headers: adminHeaders,
      body: JSON.stringify({ name: 'Speakers' }),
    });
    const catId = catRes.json<{ category: { id: string } }>().category.id;
    const modRes = await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      body: JSON.stringify({ name: 'EV Everse 8', categoryId: catId }),
    });
    const modelId = modRes.json<{ model: { id: string } }>().model.id;
    const unitRes = await dispatch(handle, 'POST', '/api/units', {
      headers: adminHeaders,
      body: JSON.stringify({
        modelId,
        assetTag: '00001',
        orderNumber: 'SW-8841',
        purchaseDate: '2026-02-14',
        purchaseCostCents: 74900,
      }),
    });
    const unitId = unitRes.json<{ unit: { id: string } }>().unit.id;

    // Crew unit GET redacts orderNumber, purchaseDate, and purchaseCostCents
    const crewUnit = await dispatch(handle, 'GET', `/api/units/${unitId}`, {
      headers: { cookie: crewHeaders.cookie },
    });
    const u = crewUnit.json<{
      unit: {
        orderNumber: string | null;
        purchaseDate: string | null;
        purchaseCostCents: number | null;
      };
    }>().unit;
    expect(u.orderNumber).toBeNull();
    expect(u.purchaseDate).toBeNull();
    expect(u.purchaseCostCents).toBeNull();

    // Admin attaches an import_dump to the model; crew and non-admin Bearer token must not see it in listings
    await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=import_dump&filename=dump.zip`,
      {
        headers: {
          cookie: adminHeaders.cookie,
          origin: adminHeaders.origin,
          'x-stagemanifest-request': '1',
        },
        body: Buffer.from('secret-dump'),
      },
    );
    const tokRes = await dispatch(handle, 'POST', '/api/tokens', {
      headers: adminHeaders,
      body: JSON.stringify({ name: 'ReadOnly', scopes: ['catalog:read'] }),
    });
    const readToken = tokRes.json<{ token: string }>().token;

    const crewModel = await dispatch(handle, 'GET', `/api/models/${modelId}`, {
      headers: { cookie: crewHeaders.cookie },
    });
    expect(crewModel.json<{ attachments: unknown[] }>().attachments).toHaveLength(0);

    const tokenModel = await dispatch(handle, 'GET', `/api/models/${modelId}`, {
      headers: { authorization: `Bearer ${readToken}` },
    });
    expect(tokenModel.json<{ attachments: unknown[] }>().attachments).toHaveLength(0);

    // Crew cannot upload HTML disguised as evil.pdf under kind=photo
    const fakePhoto = await dispatch(
      handle,
      'POST',
      `/api/units/${unitId}/attachments?kind=photo&filename=evil.pdf`,
      {
        headers: {
          cookie: crewHeaders.cookie,
          origin: crewHeaders.origin,
          'x-stagemanifest-request': '1',
          'content-type': 'text/html',
        },
        body: '<html><script>alert(1)</script></html>',
      },
    );
    expect(fakePhoto.status).toBe(400);
    expect(fakePhoto.json<{ error: { code: string } }>().error.code).toBe('invalid_image_file');

    // Spoofed extension on kind=other never grants inline PDF MIME
    const fakeOther = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=other&filename=fake.pdf`,
      {
        headers: {
          cookie: adminHeaders.cookie,
          origin: adminHeaders.origin,
          'x-stagemanifest-request': '1',
          'content-type': 'application/pdf',
        },
        body: '<html>not a real pdf</html>',
      },
    );
    expect(fakeOther.status).toBe(201);
    expect(fakeOther.json<{ attachment: { mimeType: string } }>().attachment.mimeType).toBe(
      'application/octet-stream',
    );

    // Malformed wss_speaker JSON returns 400 (not 500)
    const badWss = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=wss_speaker&filename=bad.wss-speaker.json`,
      {
        headers: {
          cookie: adminHeaders.cookie,
          origin: adminHeaders.origin,
          'x-stagemanifest-request': '1',
          'content-type': 'application/json',
        },
        body: '{invalid-json',
      },
    );
    expect(badWss.status).toBe(400);

    // Password change blocks Bearer token (403) and non-string payloads (400)
    const tokPw = await dispatch(handle, 'POST', '/api/auth/password', {
      headers: {
        authorization: `Bearer ${readToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ currentPassword: 'x', newPassword: 'new-password-123' }),
    });
    expect(tokPw.status).toBe(403);

    const badTypePw = await dispatch(handle, 'POST', '/api/auth/password', {
      headers: adminHeaders,
      body: JSON.stringify({
        currentPassword: 'admin-pass-123',
        newPassword: [1, 2, 3, 4, 5, 6, 7, 8],
      }),
    });
    expect(badTypePw.status).toBe(400);

    // Unauthenticated PATCH /api/events/no-such-ev/items/no-such-item returns 401 (never 404)
    const unauthPatch = await dispatch(
      handle,
      'PATCH',
      '/api/events/no-such-ev/items/no-such-item',
      {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ packedQuantity: 1 }),
      },
    );
    expect(unauthPatch.status).toBe(401);
  });
});

describe('Round 5 event lifecycle, container cleanup & nested unit locations', () => {
  it('cleans up container_child descendants on unassign, locks plan in packed/on_site, and protects return state', async () => {
    const { handle, adminHeaders, crewHeaders } = await setup();

    const locA = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Warehouse A' }),
      })
    ).json<{ location: { id: string } }>().location.id;
    const locB = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Warehouse B' }),
      })
    ).json<{ location: { id: string } }>().location.id;

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Racks' }),
      })
    ).json<{ category: { id: string } }>().category.id;
    const rackModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        body: JSON.stringify({ name: '4U Rack', categoryId: catId, isContainer: true }),
      })
    ).json<{ model: { id: string } }>().model.id;
    const rxModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Wireless RX', categoryId: catId }),
      })
    ).json<{ model: { id: string } }>().model.id;
    const bulkModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        body: JSON.stringify({ name: 'XLR 25ft', categoryId: catId, trackingMode: 'bulk' }),
      })
    ).json<{ model: { id: string } }>().model.id;

    const rackId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rackModelId, assetTag: '00010', homeLocationId: locA }),
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const childRes = await dispatch(handle, 'POST', '/api/units', {
      headers: adminHeaders,
      body: JSON.stringify({
        modelId: rxModelId,
        assetTag: '00011',
        parentUnitId: rackId,
        mountKind: 'mounted',
        homeLocationId: locB, // must be cleared to null on nested unit
      }),
    });
    const childUnit = childRes.json<{ unit: { id: string; homeLocationId: string | null } }>().unit;
    expect(childUnit.homeLocationId).toBeNull();

    // GET /api/units?locationId=locA includes nested unit via container inheritance
    const byLocA = await dispatch(handle, 'GET', `/api/units?locationId=${locA}`, {
      headers: { cookie: adminHeaders.cookie },
    });
    expect(byLocA.json<{ units: Array<{ id: string }> }>().units.map((u) => u.id)).toContain(
      childUnit.id,
    );

    // Put bulk inside rack
    await dispatch(handle, 'PUT', '/api/bulk-stock', {
      headers: adminHeaders,
      body: JSON.stringify({ modelId: bulkModelId, containerUnitId: rackId, quantity: 4 }),
    });

    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        body: JSON.stringify({
          name: 'Show 1',
          startAt: '2026-08-01T10:00:00.000Z',
          endAt: '2026-08-01T20:00:00.000Z',
        }),
      })
    ).json<{ event: { id: string } }>().event.id;

    // POST /items with pinnedUnitId of retired unit is rejected (409)
    const retiredId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rxModelId, assetTag: '00099', status: 'retired' }),
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const badPin = await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      body: JSON.stringify({ modelId: rxModelId, quantity: 1, pinnedUnitId: retiredId }),
    });
    expect(badPin.status).toBe(409);

    // Add rack + loose bulk, transition to packing
    await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      body: JSON.stringify({ modelId: rackModelId, quantity: 1 }),
    });
    const looseItemId = (
      await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: bulkModelId, quantity: 2 }),
      })
    ).json<{ item: { id: string } }>().item.id;
    const toPacking = await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: adminHeaders,
      body: JSON.stringify({ targetStatus: 'packing' }),
    });
    expect(toPacking.status).toBe(200);

    // Crew cannot set bindingMode: 'pinned' or 'container_child' during packing
    const crewPin = await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
      headers: crewHeaders,
      body: JSON.stringify({ unitId: rackId, bindingMode: 'pinned' }),
    });
    expect(crewPin.status).toBe(403);
    const fakeChildMode = await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
      headers: adminHeaders,
      body: JSON.stringify({ unitId: rackId, bindingMode: 'container_child' }),
    });
    expect(fakeChildMode.status).toBe(400);

    // Assign rack -> materializes childUnit + rack bulk; unassigning rack cleans them up
    const assignRes = await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
      headers: crewHeaders,
      body: JSON.stringify({ unitId: rackId }),
    });
    const rackAssignId = assignRes.json<{ assignment: { id: string } }>().assignment.id;
    const afterAssign = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, {
        headers: { cookie: adminHeaders.cookie },
      })
    ).json<{
      items: Array<{ source: string }>;
      assignments: Array<{ unitId: string; bindingMode: string }>;
    }>();
    expect(afterAssign.assignments.some((a) => a.unitId === childUnit.id)).toBe(true);
    expect(afterAssign.items.some((i) => i.source === 'container_child')).toBe(true);

    const delAssign = await dispatch(
      handle,
      'DELETE',
      `/api/events/${evId}/assignments/${rackAssignId}`,
      { headers: crewHeaders },
    );
    expect(delAssign.status).toBe(204);
    const afterUnassign = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, {
        headers: { cookie: adminHeaders.cookie },
      })
    ).json<{
      items: Array<{ source: string }>;
      assignments: Array<{ unitId: string }>;
    }>();
    expect(afterUnassign.assignments).toHaveLength(0);
    expect(afterUnassign.items.some((i) => i.source === 'container_child')).toBe(false);

    // Pack rack + loose bulk, transition to packed, mark returned, then Reopen Packing
    const rackAssign2 = (
      await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
        headers: crewHeaders,
        body: JSON.stringify({ unitId: rackId, packed: true }),
      })
    ).json<{ assignment: { id: string } }>().assignment.id;
    await dispatch(handle, 'PATCH', `/api/events/${evId}/items/${looseItemId}`, {
      headers: crewHeaders,
      body: JSON.stringify({ packedQuantity: 2 }),
    });
    const toPacked = await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: crewHeaders,
      body: JSON.stringify({ targetStatus: 'packed', confirmIncomplete: true }),
    });
    expect(toPacked.status).toBe(200);

    // Plan mutations & container overrides are locked in packed state (409 plan_locked)
    const lockedAdd = await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      body: JSON.stringify({ modelId: rxModelId, quantity: 1 }),
    });
    expect(lockedAdd.status).toBe(409);
    expect(lockedAdd.json<{ error: { code: string } }>().error.code).toBe('plan_locked');
    const lockedOverride = await dispatch(
      handle,
      'PUT',
      `/api/events/${evId}/container-overrides`,
      {
        headers: adminHeaders,
        body: JSON.stringify({ targetUnitId: childUnit.id, action: 'exclude' }),
      },
    );
    expect(lockedOverride.status).toBe(409);

    // Mark returned in packed state, verify returnedQuantity > packedQuantity rejected
    await dispatch(handle, 'PATCH', `/api/events/${evId}/assignments/${rackAssign2}`, {
      headers: crewHeaders,
      body: JSON.stringify({ returned: true }),
    });
    const overReturn = await dispatch(handle, 'PATCH', `/api/events/${evId}/items/${looseItemId}`, {
      headers: crewHeaders,
      body: JSON.stringify({ returnedQuantity: 3 }),
    });
    expect(overReturn.status).toBe(400);
    await dispatch(handle, 'PATCH', `/api/events/${evId}/items/${looseItemId}`, {
      headers: crewHeaders,
      body: JSON.stringify({ returnedQuantity: 2 }),
    });

    // Reopen Packing -> unpack rack clears returnedAt; lowering packedQuantity clamps returnedQuantity
    const reopen = await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: crewHeaders,
      body: JSON.stringify({ targetStatus: 'packing' }),
    });
    expect(reopen.status).toBe(200);
    const unpacked = (
      await dispatch(handle, 'PATCH', `/api/events/${evId}/assignments/${rackAssign2}`, {
        headers: crewHeaders,
        body: JSON.stringify({ packed: false }),
      })
    ).json<{ assignment: { packedAt: string | null; returnedAt: string | null } }>().assignment;
    expect(unpacked.packedAt).toBeNull();
    expect(unpacked.returnedAt).toBeNull();

    const reducedBulk = (
      await dispatch(handle, 'PATCH', `/api/events/${evId}/items/${looseItemId}`, {
        headers: crewHeaders,
        body: JSON.stringify({ packedQuantity: 1 }),
      })
    ).json<{ item: { packedQuantity: number; returnedQuantity: number } }>().item;
    expect(reducedBulk.packedQuantity).toBe(1);
    expect(reducedBulk.returnedQuantity).toBe(1);
  });
});
