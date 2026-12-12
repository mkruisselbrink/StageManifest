// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Round 6 API invariant tests covering scoped Bearer token cost redaction,
 * activity log filtering for restricted attachments, unit delete replacement
 * override guards, and explicit / auto-grow event assignment validation.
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
  readonly bodyText: string;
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
        bodyText,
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

async function setupServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-r6-'));
  tempDirs.push(dir);
  const config = loadServerConfig({
    DATA_DIR: dir,
    PUBLIC_ORIGIN: 'http://127.0.0.1:3100',
    SCRYPT_COST_N: '16384',
  });
  const handle = createAppServer(config, { quiet: true });
  handles.push(handle);
  const now = new Date().toISOString();
  const adminHash = await hashPassword('admin-pass-123', 16384);
  const crewHash = await hashPassword('crew-pass-123', 16384);
  handle.db.run(
    `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES
     ('u-admin', 'admin@example.com', 'Admin', ?, 'admin', ?, ?),
     ('u-crew', 'crew@example.com', 'Crew', ?, 'crew', ?, ?)`,
    adminHash,
    now,
    now,
    crewHash,
    now,
    now,
  );
  const adminLogin = await dispatch(handle, 'POST', '/api/auth/login', {
    headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3100' },
    body: JSON.stringify({ email: 'admin@example.com', password: 'admin-pass-123' }),
  });
  const crewLogin = await dispatch(handle, 'POST', '/api/auth/login', {
    headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3100' },
    body: JSON.stringify({ email: 'crew@example.com', password: 'crew-pass-123' }),
  });
  const adminHeaders = {
    cookie: cookieFromSetCookie(adminLogin.headers['set-cookie']),
    origin: 'http://127.0.0.1:3100',
    'x-stagemanifest-request': '1',
    'content-type': 'application/json',
  };
  const crewHeaders = {
    cookie: cookieFromSetCookie(crewLogin.headers['set-cookie']),
    origin: 'http://127.0.0.1:3100',
    'x-stagemanifest-request': '1',
    'content-type': 'application/json',
  };
  return { handle, adminHeaders, crewHeaders };
}

describe('Round 6 RBAC, activity filtering, unit delete & event assignment invariants', () => {
  it('hides receipt/import_dump activity from unauthorized principals and redacts costs for catalog:enrich-only tokens', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();
    const catRes = await dispatch(handle, 'POST', '/api/categories', {
      headers: adminHeaders,
      body: JSON.stringify({ name: 'Speakers' }),
    });
    const catId = catRes.json<{ category: { id: string } }>().category.id;
    const modRes = await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      body: JSON.stringify({
        name: 'EV Everse 8',
        categoryId: catId,
        defaultReplacementCostCents: 79900,
      }),
    });
    const modelId = modRes.json<{ model: { id: string } }>().model.id;
    const unitRes = await dispatch(handle, 'POST', '/api/units', {
      headers: adminHeaders,
      body: JSON.stringify({
        modelId,
        assetTag: '00001',
        orderNumber: 'ORD-99',
        purchaseDate: '2026-01-15',
        purchaseCostCents: 74900,
      }),
    });
    const unitId = unitRes.json<{ unit: { id: string } }>().unit.id;

    // Upload admin-only receipt on unit and import_dump on model
    const receiptRes = await dispatch(
      handle,
      'POST',
      `/api/units/${unitId}/attachments?kind=receipt&filename=secret-receipt.pdf`,
      {
        headers: {
          cookie: adminHeaders.cookie,
          origin: adminHeaders.origin,
          'x-stagemanifest-request': '1',
        },
        body: Buffer.from('%PDF-1.4\nreceipt'),
      },
    );
    expect(receiptRes.status).toBe(201);
    const receiptId = receiptRes.json<{ attachment: { id: string } }>().attachment.id;

    await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=import_dump&filename=snipe-dump.zip`,
      {
        headers: {
          cookie: adminHeaders.cookie,
          origin: adminHeaders.origin,
          'x-stagemanifest-request': '1',
        },
        body: Buffer.from('PK\x03\x04dump'),
      },
    );

    // Crew activity feed must omit both receipt and import_dump upload logs
    const crewActivity = await dispatch(handle, 'GET', '/api/activity?limit=50', {
      headers: { cookie: crewHeaders.cookie },
    });
    const crewSummaries = crewActivity
      .json<{ activity: Array<{ summary: string }> }>()
      .activity.map((a) => a.summary);
    expect(crewSummaries.some((s) => s.includes('secret-receipt.pdf'))).toBe(false);
    expect(crewSummaries.some((s) => s.includes('snipe-dump.zip'))).toBe(false);

    // Mint catalog:enrich-only Bearer token: cannot view costs, order/purchase metadata, or receipt bytes
    const enrichTokRes = await dispatch(handle, 'POST', '/api/tokens', {
      headers: adminHeaders,
      body: JSON.stringify({ name: 'EnrichOnly', scopes: ['catalog:enrich'] }),
    });
    const enrichToken = enrichTokRes.json<{ token: string }>().token;

    const enrichModels = await dispatch(handle, 'GET', '/api/models', {
      headers: { authorization: `Bearer ${enrichToken}` },
    });
    expect(
      enrichModels.json<{ models: Array<{ defaultReplacementCostCents: number | null }> }>()
        .models[0]!.defaultReplacementCostCents,
    ).toBeNull();

    const enrichUnit = await dispatch(handle, 'GET', `/api/units/${unitId}`, {
      headers: { authorization: `Bearer ${enrichToken}` },
    });
    const eu = enrichUnit.json<{
      unit: {
        purchaseCostCents: number | null;
        orderNumber: string | null;
        purchaseDate: string | null;
      };
      attachments: unknown[];
    }>();
    expect(eu.unit.purchaseCostCents).toBeNull();
    expect(eu.unit.orderNumber).toBeNull();
    expect(eu.unit.purchaseDate).toBeNull();
    expect(eu.attachments).toHaveLength(0);

    const enrichReceiptFile = await dispatch(handle, 'GET', `/api/attachments/${receiptId}/file`, {
      headers: { authorization: `Bearer ${enrichToken}` },
    });
    expect(enrichReceiptFile.status).toBe(403);

    const enrichActivity = await dispatch(handle, 'GET', '/api/activity?limit=50', {
      headers: { authorization: `Bearer ${enrichToken}` },
    });
    const enrichSummaries = enrichActivity
      .json<{ activity: Array<{ summary: string }> }>()
      .activity.map((a) => a.summary);
    expect(enrichSummaries.some((s) => s.includes('secret-receipt.pdf'))).toBe(false);
    expect(enrichSummaries.some((s) => s.includes('snipe-dump.zip'))).toBe(false);
  });

  it('guards replacement_unit_id delete, explicit eventItemId validation, and stray-scan container_child isolation', async () => {
    const { handle, adminHeaders } = await setupServer();
    const catRes = await dispatch(handle, 'POST', '/api/categories', {
      headers: adminHeaders,
      body: JSON.stringify({ name: 'Gear' }),
    });
    const catId = catRes.json<{ category: { id: string } }>().category.id;
    const rackModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Rack', categoryId: catId, isContainer: true }),
      })
    ).json<{ model: { id: string } }>().model.id;
    const rxModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        body: JSON.stringify({ name: 'RX', categoryId: catId }),
      })
    ).json<{ model: { id: string } }>().model.id;

    const rackId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rackModelId, assetTag: 'R1' }),
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const rx1Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rxModelId, assetTag: 'RX1', parentUnitId: rackId }),
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const rx2Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rxModelId, assetTag: 'RX2' }),
      })
    ).json<{ unit: { id: string } }>().unit.id;

    const ev1Id = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        body: JSON.stringify({
          name: 'Gig 1',
          startAt: '2026-09-01T18:00:00.000Z',
          endAt: '2026-09-01T23:00:00.000Z',
        }),
      })
    ).json<{ event: { id: string } }>().event.id;
    const ev2Id = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        body: JSON.stringify({
          name: 'Gig 2',
          startAt: '2026-09-05T18:00:00.000Z',
          endAt: '2026-09-05T23:00:00.000Z',
        }),
      })
    ).json<{ event: { id: string } }>().event.id;

    // Add swap override referencing rx2Id as replacement_unit_id -> DELETE rx2Id returns 409 in_use (not 400)
    const ev1RackItemId = (
      await dispatch(handle, 'POST', `/api/events/${ev1Id}/items`, {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rackModelId, quantity: 1, pinnedUnitId: rackId }),
      })
    ).json<{ item: { id: string } }>().item.id;
    const ev2RxItemId = (
      await dispatch(handle, 'POST', `/api/events/${ev2Id}/items`, {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rxModelId, quantity: 1 }),
      })
    ).json<{ item: { id: string } }>().item.id;

    const swapRes = await dispatch(handle, 'PUT', `/api/events/${ev1Id}/container-overrides`, {
      headers: adminHeaders,
      body: JSON.stringify({
        containerUnitId: rackId,
        targetUnitId: rx1Id,
        action: 'swap',
        replacementUnitId: rx2Id,
      }),
    });
    expect(swapRes.status).toBe(200);
    const swapOverrideId = swapRes.json<{ override: { id: string } }>().override.id;

    const delReplaced = await dispatch(handle, 'DELETE', `/api/units/${rx2Id}`, {
      headers: adminHeaders,
    });
    expect(delReplaced.status).toBe(409);
    expect(delReplaced.json<{ error: { code: string } }>().error.code).toBe('in_use');

    // Remove swap override and start packing ev1 so rx1Id materializes as container_child
    await dispatch(handle, 'DELETE', `/api/events/${ev1Id}/container-overrides/${swapOverrideId}`, {
      headers: adminHeaders,
    });
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/transition`, {
          headers: adminHeaders,
          body: JSON.stringify({ targetStatus: 'packing' }),
        })
      ).status,
    ).toBe(200);

    const ev1Detail = (
      await dispatch(handle, 'GET', `/api/events/${ev1Id}`, { headers: adminHeaders })
    ).json<{ items: Array<{ id: string; modelId: string; source: string; quantity: number }> }>();
    const childItem = ev1Detail.items.find((i) => i.source === 'container_child');
    expect(childItem).toBeDefined();

    // Explicit eventItemId checks: wrong event -> 404, wrong model -> 400, container_child -> 409
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          body: JSON.stringify({ unitId: rx2Id, eventItemId: ev2RxItemId }),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          body: JSON.stringify({ unitId: rx2Id, eventItemId: ev1RackItemId }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          body: JSON.stringify({ unitId: rx2Id, eventItemId: childItem!.id }),
        })
      ).status,
    ).toBe(409);

    // Stray scan of rx2Id with allowAutoGrow creates a new manual item rather than growing container_child
    const strayRes = await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
      headers: adminHeaders,
      body: JSON.stringify({ unitId: rx2Id, packed: true, allowAutoGrow: true }),
    });
    expect(strayRes.status).toBe(201);
    const afterStray = (
      await dispatch(handle, 'GET', `/api/events/${ev1Id}`, { headers: adminHeaders })
    ).json<{
      items: Array<{ id: string; modelId: string; source: string; quantity: number }>;
      assignments: Array<{ id: string; unitId: string; eventItemId: string; bindingMode: string }>;
    }>();
    expect(afterStray.items.find((i) => i.id === childItem!.id)?.quantity).toBe(1);
    const manualRxItem = afterStray.items.find(
      (i) => i.modelId === rxModelId && i.source === 'manual',
    );
    expect(manualRxItem?.quantity).toBe(1);

    // Explicit eventItemId respects line capacity (409 line_capacity_reached), and PATCH quantity rejects dropping below assigned count
    const rx3Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        body: JSON.stringify({ modelId: rxModelId, assetTag: 'RX3' }),
      })
    ).json<{ unit: { id: string } }>().unit.id;
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          body: JSON.stringify({ unitId: rx3Id, eventItemId: manualRxItem!.id }),
        })
      ).status,
    ).toBe(409);
    await dispatch(handle, 'PATCH', `/api/events/${ev1Id}/items/${manualRxItem!.id}`, {
      headers: adminHeaders,
      body: JSON.stringify({ quantity: 2 }),
    });
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          body: JSON.stringify({ unitId: rx3Id, eventItemId: manualRxItem!.id }),
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await dispatch(handle, 'PATCH', `/api/events/${ev1Id}/items/${manualRxItem!.id}`, {
          headers: adminHeaders,
          body: JSON.stringify({ quantity: 1 }),
        })
      ).status,
    ).toBe(409);

    // Move rx1 out of rack in live Assets while ev1 is packing: snapshot link still enforces requireUnpacked & cleans up descendants
    await dispatch(handle, 'PATCH', `/api/units/${rx1Id}`, {
      headers: adminHeaders,
      body: JSON.stringify({ parentUnitId: null }),
    });
    const rackAssign = afterStray.assignments.find((a) => a.unitId === rackId)!;
    const rx1Assign = afterStray.assignments.find((a) => a.unitId === rx1Id)!;
    await dispatch(handle, 'PATCH', `/api/events/${ev1Id}/assignments/${rx1Assign.id}`, {
      headers: adminHeaders,
      body: JSON.stringify({ packed: true }),
    });
    expect(
      (
        await dispatch(handle, 'DELETE', `/api/events/${ev1Id}/assignments/${rackAssign.id}`, {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(409);
    await dispatch(handle, 'PATCH', `/api/events/${ev1Id}/assignments/${rx1Assign.id}`, {
      headers: adminHeaders,
      body: JSON.stringify({ packed: false }),
    });
    expect(
      (
        await dispatch(handle, 'DELETE', `/api/events/${ev1Id}/assignments/${rackAssign.id}`, {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(204);
    const afterUnassignRack = (
      await dispatch(handle, 'GET', `/api/events/${ev1Id}`, { headers: adminHeaders })
    ).json<{
      items: Array<{ id: string; source: string }>;
      assignments: Array<{ unitId: string }>;
    }>();
    expect(afterUnassignRack.assignments.some((a) => a.unitId === rx1Id)).toBe(false);
    expect(afterUnassignRack.items.some((i) => i.id === childItem!.id)).toBe(false);
  });
});
