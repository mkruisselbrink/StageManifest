// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * End-to-end HTTP integration tests for `@stagemanifest/server` covering auth/CSRF,
 * role & Bearer scope enforcement, cost redaction, P1 bulk merge, P2 packing state
 * machine, enrichment 3-way stale check, CLI commands, and API docs route coverage.
 */

import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Readable, Writable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { hashPassword } from './auth/password.js';
import { runCli } from './cli.js';
import { loadServerConfig } from './config.js';
import { buildAppRouter, createAppServer, type AppServerHandle } from './server.js';

const tempDirs: string[] = [];
const handles: AppServerHandle[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-server-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (handles.length > 0) {
    const h = handles.pop()!;
    await h.close();
  }
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

interface MockResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string | string[]>>;
  readonly body: Buffer;
  json<T = unknown>(): T;
}

/**
 * Dispatches an HTTP request directly through `handle.server`'s request listener
 * without opening a TCP socket, exercising the full routing, auth, CSRF, and body pipeline.
 */
function dispatch(
  handle: AppServerHandle,
  method: string,
  urlPath: string,
  options: {
    readonly headers?: Record<string, string>;
    readonly body?: string | Uint8Array;
  } = {},
): Promise<MockResponse> {
  return new Promise((resolve) => {
    const payload =
      options.body === undefined
        ? Buffer.alloc(0)
        : typeof options.body === 'string'
          ? Buffer.from(options.body, 'utf8')
          : Buffer.from(options.body);

    const req = Readable.from(
      payload.byteLength > 0 ? [payload] : [],
    ) as unknown as IncomingMessage;
    req.method = method;
    req.url = urlPath;
    const normalizedHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(options.headers ?? {})) {
      normalizedHeaders[k.toLowerCase()] = v;
    }
    req.headers = normalizedHeaders;
    (req as unknown as { socket: { remoteAddress: string } }).socket = {
      remoteAddress: '127.0.0.1',
    };

    const chunks: Buffer[] = [];
    const resHeaders: Record<string, string | string[]> = {};
    let statusCode = 200;
    let headersSent = false;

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
    Object.defineProperty(res, 'headersSent', {
      get: () => headersSent,
    });
    res.setHeader = ((name: string, value: string | number | readonly string[]) => {
      resHeaders[name.toLowerCase()] = Array.isArray(value) ? [...value] : String(value);
      return res;
    }) as ServerResponse['setHeader'];
    res.writeHead = ((
      code: number,
      headers?: Record<string, string | number | readonly string[]>,
    ) => {
      statusCode = code;
      headersSent = true;
      if (headers) {
        for (const [k, v] of Object.entries(headers)) {
          resHeaders[k.toLowerCase()] = Array.isArray(v) ? [...v] : String(v);
        }
      }
      return res;
    }) as ServerResponse['writeHead'];

    writable.on('finish', () => {
      const body = Buffer.concat(chunks);
      resolve({
        status: statusCode,
        headers: resHeaders,
        body,
        json<T = unknown>(): T {
          return JSON.parse(body.toString('utf8')) as T;
        },
      });
    });

    handle.server.emit('request', req, res);
  });
}

async function createTestApp() {
  const dataDir = makeTempDir();
  const config = loadServerConfig({
    HOST: '127.0.0.1',
    PORT: '0',
    DATA_DIR: dataDir,
    PUBLIC_ORIGIN: 'http://127.0.0.1',
    SCRYPT_COST_N: '16384',
  });
  const handle = createAppServer(config, { quiet: true });
  handles.push(handle);

  const now = new Date().toISOString();
  const adminHash = await hashPassword('admin-secret-123', 16384);
  const crewHash = await hashPassword('crew-secret-123', 16384);
  handle.db.run(
    `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at)
     VALUES ('u-admin', 'admin@example.com', 'Admin', ?, 'admin', ?, ?)`,
    adminHash,
    now,
    now,
  );
  handle.db.run(
    `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at)
     VALUES ('u-crew', 'crew@example.com', 'Crew', ?, 'crew', ?, ?)`,
    crewHash,
    now,
    now,
  );

  return { handle, dataDir };
}

async function login(handle: AppServerHandle, email: string, password: string): Promise<string> {
  const res = await dispatch(handle, 'POST', '/api/auth/login', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  expect(res.status).toBe(200);
  const raw = res.headers['set-cookie'];
  const cookieHeader = Array.isArray(raw) ? raw[0] : (raw ?? '');
  return cookieHeader.split(';')[0];
}

function authHeaders(cookie: string, isJson = true): Record<string, string> {
  return {
    Cookie: cookie,
    Origin: 'http://127.0.0.1',
    'X-StageManifest-Request': '1',
    ...(isJson ? { 'Content-Type': 'application/json' } : {}),
  };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

describe('@stagemanifest/server HTTP integration', () => {
  it('documents every registered route in docs/api/rest-api.md', () => {
    const docsPath = path.resolve(import.meta.dirname, '../../../docs/api/rest-api.md');
    const docs = fs.readFileSync(docsPath, 'utf8');
    const routes = buildAppRouter().listRoutes();
    expect(routes.length).toBeGreaterThan(40);
    for (const r of routes) {
      const re = new RegExp(
        `\\|\\s*\`${r.method}\`\\s*\\|\\s*\`${escapeRegExp(r.pattern)}\`\\s*\\|`,
      );
      expect(docs, `Missing route in rest-api.md: ${r.method} ${r.pattern}`).toMatch(re);
    }
  });

  it('enforces CSRF, role permissions, cost redaction, and Bearer token scopes', async () => {
    const { handle } = await createTestApp();
    const health = await dispatch(handle, 'GET', '/healthz');
    expect(health.status).toBe(200);

    const adminCookie = await login(handle, 'admin@example.com', 'admin-secret-123');
    const crewCookie = await login(handle, 'crew@example.com', 'crew-secret-123');

    // Cookie mutation without CSRF headers is rejected with 403
    const noCsrf = await dispatch(handle, 'POST', '/api/categories', {
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Speakers' }),
    });
    expect(noCsrf.status).toBe(403);

    // Admin creates category, model with cost, and unit with purchase cost
    const catRes = await dispatch(handle, 'POST', '/api/categories', {
      headers: authHeaders(adminCookie),
      body: JSON.stringify({ name: 'Speakers', specSchemaKey: 'speaker' }),
    });
    expect(catRes.status).toBe(201);
    const { category } = catRes.json<{ category: { id: string } }>();

    const modelRes = await dispatch(handle, 'POST', '/api/models', {
      headers: authHeaders(adminCookie),
      body: JSON.stringify({
        name: 'EV Everse 8',
        categoryId: category.id,
        defaultReplacementCostCents: 79900,
      }),
    });
    expect(modelRes.status).toBe(201);
    const { model } = modelRes.json<{
      model: { id: string; defaultReplacementCostCents: number | null };
    }>();
    expect(model.defaultReplacementCostCents).toBe(79900);

    const unitRes = await dispatch(handle, 'POST', '/api/units', {
      headers: authHeaders(adminCookie),
      body: JSON.stringify({ modelId: model.id, purchaseCostCents: 74900 }),
    });
    expect(unitRes.status).toBe(201);
    const { unit } = unitRes.json<{ unit: { id: string; assetTag: string } }>();
    expect(unit.assetTag).toBe('00001');

    // Crew sees model & unit with costs redacted to null, and gets 403 on valuation
    const crewModels = (
      await dispatch(handle, 'GET', '/api/models', { headers: { Cookie: crewCookie } })
    ).json<{ models: Array<{ defaultReplacementCostCents: number | null }> }>();
    expect(crewModels.models[0].defaultReplacementCostCents).toBeNull();

    const crewUnit = (
      await dispatch(handle, 'GET', `/api/units/${unit.id}`, { headers: { Cookie: crewCookie } })
    ).json<{ unit: { purchaseCostCents: number | null } }>();
    expect(crewUnit.unit.purchaseCostCents).toBeNull();

    const crewVal = await dispatch(handle, 'GET', '/api/valuation', {
      headers: { Cookie: crewCookie },
    });
    expect(crewVal.status).toBe(403);

    const adminVal = await dispatch(handle, 'GET', '/api/valuation', {
      headers: { Cookie: adminCookie },
    });
    expect(adminVal.status).toBe(200);

    // Crew CAN upload a unit photo, CANNOT upload a model attachment
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const crewUnitPhoto = await dispatch(
      handle,
      'POST',
      `/api/units/${unit.id}/attachments?kind=photo&filename=dmg.png`,
      { headers: authHeaders(crewCookie, false), body: pngBytes },
    );
    expect(crewUnitPhoto.status).toBe(201);

    const crewModelUpload = await dispatch(
      handle,
      'POST',
      `/api/models/${model.id}/attachments?kind=photo&filename=m.png`,
      { headers: authHeaders(crewCookie, false), body: pngBytes },
    );
    expect(crewModelUpload.status).toBe(403);

    // Scoped Bearer token with catalog:read works without CSRF, cannot write
    const tokRes = await dispatch(handle, 'POST', '/api/tokens', {
      headers: authHeaders(adminCookie),
      body: JSON.stringify({ name: 'ReadOnly', scopes: ['catalog:read'] }),
    });
    expect(tokRes.status).toBe(201);
    const { token } = tokRes.json<{ token: string }>();

    const bearerRead = await dispatch(handle, 'GET', '/api/models', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(bearerRead.status).toBe(200);
    const bearerWrite = await dispatch(handle, 'POST', '/api/categories', {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Nope' }),
    });
    expect(bearerWrite.status).toBe(403);
  });

  it('runs full event packing lifecycle, P1 bulk merge, and 3-way enrichment approval', async () => {
    const { handle } = await createTestApp();
    const adminCookie = await login(handle, 'admin@example.com', 'admin-secret-123');
    const crewCookie = await login(handle, 'crew@example.com', 'crew-secret-123');

    const { category } = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: authHeaders(adminCookie),
        body: JSON.stringify({ name: 'Audio' }),
      })
    ).json<{ category: { id: string } }>();

    const { location: locA } = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: authHeaders(adminCookie),
        body: JSON.stringify({ name: 'Shelf A' }),
      })
    ).json<{ location: { id: string } }>();
    const { location: locB } = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: authHeaders(adminCookie),
        body: JSON.stringify({ name: 'Shelf B' }),
      })
    ).json<{ location: { id: string } }>();

    const { model: micModel } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: authHeaders(adminCookie),
        body: JSON.stringify({ name: 'SM58', categoryId: category.id, trackingMode: 'serialized' }),
      })
    ).json<{ model: { id: string } }>();
    const { unit: micUnit } = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: authHeaders(adminCookie),
        body: JSON.stringify({ modelId: micModel.id }),
      })
    ).json<{ unit: { id: string } }>();

    const { model: tapeModel } = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: authHeaders(adminCookie),
        body: JSON.stringify({
          name: 'Gaff Tape',
          categoryId: category.id,
          trackingMode: 'consumable',
        }),
      })
    ).json<{ model: { id: string } }>();

    await dispatch(handle, 'PUT', '/api/bulk-stock', {
      headers: authHeaders(adminCookie),
      body: JSON.stringify({ modelId: tapeModel.id, locationId: locA.id, quantity: 4 }),
    });
    await dispatch(handle, 'PUT', '/api/bulk-stock', {
      headers: authHeaders(adminCookie),
      body: JSON.stringify({ modelId: tapeModel.id, locationId: locB.id, quantity: 6 }),
    });

    // Delete locA merging bulk into locB (P1)
    const delLoc = await dispatch(
      handle,
      'DELETE',
      `/api/locations/${locA.id}?mergeBulkIntoLocationId=${locB.id}`,
      { headers: authHeaders(adminCookie) },
    );
    expect(delLoc.status).toBe(204);
    const stocks = (
      await dispatch(handle, 'GET', `/api/bulk-stock?modelId=${tapeModel.id}`, {
        headers: { Cookie: adminCookie },
      })
    ).json<{ bulkStock: Array<{ quantity: number }> }>();
    expect(stocks.bulkStock).toHaveLength(1);
    expect(stocks.bulkStock[0].quantity).toBe(10);

    // Event lifecycle: planned -> packing -> packed -> on_site -> returned
    const { event } = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: authHeaders(adminCookie),
        body: JSON.stringify({
          name: 'Gala',
          startAt: '2026-07-01T18:00:00.000Z',
          endAt: '2026-07-01T23:00:00.000Z',
        }),
      })
    ).json<{ event: { id: string } }>();

    await dispatch(handle, 'POST', `/api/events/${event.id}/items`, {
      headers: authHeaders(adminCookie),
      body: JSON.stringify({ modelId: micModel.id, quantity: 1, pinnedUnitId: micUnit.id }),
    });
    const { item: tapeItem } = (
      await dispatch(handle, 'POST', `/api/events/${event.id}/items`, {
        headers: authHeaders(adminCookie),
        body: JSON.stringify({ modelId: tapeModel.id, quantity: 3 }),
      })
    ).json<{ item: { id: string } }>();

    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${event.id}/transition`, {
          headers: authHeaders(crewCookie),
          body: JSON.stringify({ targetStatus: 'packing' }),
        })
      ).status,
    ).toBe(200);

    const evDetail = (
      await dispatch(handle, 'GET', `/api/events/${event.id}`, { headers: { Cookie: crewCookie } })
    ).json<{ assignments: Array<{ id: string }> }>();
    const asgId = evDetail.assignments[0].id;

    expect(
      (
        await dispatch(handle, 'PATCH', `/api/events/${event.id}/assignments/${asgId}`, {
          headers: authHeaders(crewCookie),
          body: JSON.stringify({ packed: true }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await dispatch(handle, 'PATCH', `/api/events/${event.id}/items/${tapeItem.id}`, {
          headers: authHeaders(crewCookie),
          body: JSON.stringify({ packedQuantity: 3 }),
        })
      ).status,
    ).toBe(200);

    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${event.id}/transition`, {
          headers: authHeaders(crewCookie),
          body: JSON.stringify({ targetStatus: 'packed' }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${event.id}/transition`, {
          headers: authHeaders(crewCookie),
          body: JSON.stringify({ targetStatus: 'on_site' }),
        })
      ).status,
    ).toBe(200);

    // Crew cannot close event with unreturned mic unit (403 admin_required_for_missing)
    const crewCloseFail = await dispatch(handle, 'POST', `/api/events/${event.id}/transition`, {
      headers: authHeaders(crewCookie),
      body: JSON.stringify({ targetStatus: 'returned', confirmIncomplete: true }),
    });
    expect(crewCloseFail.status).toBe(403);

    // Return mic + 1 roll of tape (2 consumed), then crew can close cleanly
    expect(
      (
        await dispatch(handle, 'PATCH', `/api/events/${event.id}/assignments/${asgId}`, {
          headers: authHeaders(crewCookie),
          body: JSON.stringify({ returned: true }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await dispatch(handle, 'PATCH', `/api/events/${event.id}/items/${tapeItem.id}`, {
          headers: authHeaders(crewCookie),
          body: JSON.stringify({ returnedQuantity: 1 }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${event.id}/transition`, {
          headers: authHeaders(crewCookie),
          body: JSON.stringify({ targetStatus: 'returned' }),
        })
      ).status,
    ).toBe(200);

    // Consumable bulk stock decremented by 2 (10 -> 8)
    const afterStocks = (
      await dispatch(handle, 'GET', `/api/bulk-stock?modelId=${tapeModel.id}`, {
        headers: { Cookie: adminCookie },
      })
    ).json<{ bulkStock: Array<{ quantity: number }> }>();
    expect(afterStocks.bulkStock[0].quantity).toBe(8);

    // Enrichment proposal 3-way stale check
    const { proposal } = (
      await dispatch(handle, 'POST', `/api/models/${micModel.id}/proposals`, {
        headers: authHeaders(adminCookie),
        body: JSON.stringify({
          proposedWeightGrams: 298,
          proposedSpecs: { schemaVersion: 1, custom: { polarPattern: 'cardioid' } },
          sourceSummary: 'Shure datasheet',
        }),
      })
    ).json<{ proposal: { id: string } }>();

    await dispatch(handle, 'PATCH', `/api/models/${micModel.id}`, {
      headers: authHeaders(adminCookie),
      body: JSON.stringify({ notes: 'Edited locally' }),
    });
    const staleRes = await dispatch(
      handle,
      'POST',
      `/api/enrichment/proposals/${proposal.id}/approve`,
      {
        headers: authHeaders(adminCookie),
        body: JSON.stringify({ approvedFields: ['weightGrams', 'specs.custom.polarPattern'] }),
      },
    );
    expect(staleRes.status).toBe(409);

    const forceRes = await dispatch(
      handle,
      'POST',
      `/api/enrichment/proposals/${proposal.id}/approve`,
      {
        headers: authHeaders(adminCookie),
        body: JSON.stringify({
          approvedFields: ['weightGrams', 'specs.custom.polarPattern'],
          forceStale: true,
        }),
      },
    );
    expect(forceRes.status).toBe(200);
    const { model: enriched } = forceRes.json<{
      model: {
        weightGrams: number;
        enrichmentStatus: string;
        specs: { custom: Record<string, unknown> };
      };
    }>();
    expect(enriched.weightGrams).toBe(298);
    expect(enriched.enrichmentStatus).toBe('verified');
    expect(enriched.specs.custom.polarPattern).toBe('cardioid');
  });

  it('supports CLI migrate, user create, and gc-blobs commands', async () => {
    const dir = makeTempDir();
    const prevDataDir = process.env.DATA_DIR;
    const prevCost = process.env.SCRYPT_COST_N;
    process.env.DATA_DIR = dir;
    process.env.SCRYPT_COST_N = '16384';
    try {
      expect(await runCli(['migrate'])).toBe(0);
      expect(
        await runCli([
          'user',
          'create',
          '--email',
          'cli@example.com',
          '--name',
          'CLI Admin',
          '--password',
          'strong-pass-123',
          '--role',
          'admin',
        ]),
      ).toBe(0);
      expect(
        await runCli(['user', 'set-role', '--email', 'cli@example.com', '--role', 'crew']),
      ).toBe(0);
      expect(await runCli(['user', 'delete', '--email', 'cli@example.com'])).toBe(0);
      expect(await runCli(['gc-blobs'])).toBe(0);
    } finally {
      if (prevDataDir === undefined) delete process.env.DATA_DIR;
      else process.env.DATA_DIR = prevDataDir;
      if (prevCost === undefined) delete process.env.SCRYPT_COST_N;
      else process.env.SCRYPT_COST_N = prevCost;
    }
  });
});
