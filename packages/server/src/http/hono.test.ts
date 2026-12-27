// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for Hono HTTP layer behaviors: static serving, SPA fallback,
 * `ETag`/`304`, `HEAD`, `Range`, CSP & cache headers, symlink escape blocking,
 * malformed URI decoding (`400 invalid_uri`), `413 payload_too_large`, and `X-Request-Id`.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../auth/password.js';
import { loadServerConfig } from '../config.js';
import { createAppServer, type AppServerHandle } from '../server.js';
import { cookieFromSetCookie, dispatch } from '../../tests/test-fixtures.js';

const tempDirs: string[] = [];
const handles: AppServerHandle[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (handles.length > 0) await handles.pop()!.close();
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

async function createStaticTestServer(maxUploadBytes?: number) {
  const rootDir = makeTempDir('sm-hono-');
  const dataDir = path.join(rootDir, 'data');
  const staticDir = path.join(rootDir, 'static');
  const outsideFile = path.join(rootDir, 'secret.txt');
  fs.mkdirSync(path.join(staticDir, 'assets'), { recursive: true });
  fs.writeFileSync(outsideFile, 'TOP-SECRET-DATA');
  fs.writeFileSync(
    path.join(staticDir, 'index.html'),
    '<!doctype html><title>StageManifest</title>',
  );
  fs.writeFileSync(path.join(staticDir, 'sw.js'), 'self.addEventListener("fetch", () => {});');
  fs.writeFileSync(path.join(staticDir, 'manifest.webmanifest'), '{"name":"StageManifest"}');
  fs.writeFileSync(path.join(staticDir, 'assets', 'app-abc123.js'), 'console.log("hello world");');
  fs.symlinkSync(outsideFile, path.join(staticDir, 'escape.txt'));

  const origin = 'http://127.0.0.1:3100';
  const baseConfig = loadServerConfig({
    DATA_DIR: dataDir,
    STATIC_DIR: staticDir,
    PORT: '0',
    PUBLIC_ORIGIN: origin,
    SCRYPT_COST_N: '16384',
  });
  const handle = createAppServer(
    { ...baseConfig, ...(maxUploadBytes !== undefined ? { maxUploadBytes } : {}) },
    { quiet: true },
  );
  handles.push(handle);

  const now = new Date().toISOString();
  handle.db.run(
    `INSERT INTO users (id, email, name, role, password_hash, created_at, updated_at)
     VALUES ('u-admin', 'admin@test.local', 'Admin', 'admin', ?, ?, ?)`,
    await hashPassword('admin-pass-123', 16384),
    now,
    now,
  );
  const loginRes = await dispatch(handle, 'POST', '/api/auth/login', {
    headers: { origin },
    json: { email: 'admin@test.local', password: 'admin-pass-123' },
  });
  const adminHeaders = {
    cookie: cookieFromSetCookie(loginRes.headers['set-cookie']),
    origin,
    'x-stagemanifest-request': '1',
    'content-type': 'application/json',
  };

  return { handle, staticDir, adminHeaders };
}

describe('Hono HTTP layer, static serving & error handling', () => {
  it('serves index.html with strict SPA CSP, sw.js with no-cache, and hashed assets with ETag/304/Range', async () => {
    const { handle } = await createStaticTestServer();

    const indexRes = await dispatch(handle, 'GET', '/');
    expect(indexRes.status).toBe(200);
    expect(indexRes.bodyText).toContain('StageManifest');
    expect(indexRes.headers['content-type']).toContain('text/html');
    expect(indexRes.headers['cache-control']).toBe('no-cache');
    expect(indexRes.headers['cdn-cache-control']).toBe('no-store');
    expect(indexRes.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(indexRes.headers['referrer-policy']).toBe('same-origin');
    expect(indexRes.headers['x-content-type-options']).toBe('nosniff');
    expect(indexRes.headers['x-request-id']).toBeTruthy();
    const indexEtag = indexRes.headers['etag'] as string;
    expect(indexEtag).toBeTruthy();

    // Conditional revalidation on index.html retains CSP and cache headers on 304
    const indexNotMod = await dispatch(handle, 'GET', '/', {
      headers: { 'If-None-Match': indexEtag },
    });
    expect(indexNotMod.status).toBe(304);
    expect(indexNotMod.headers['cache-control']).toBe('no-cache');
    expect(indexNotMod.headers['cdn-cache-control']).toBe('no-store');
    expect(indexNotMod.headers['content-security-policy']).toContain("frame-ancestors 'none'");

    // Service worker must never be cached immutably
    const swRes = await dispatch(handle, 'GET', '/sw.js');
    expect(swRes.status).toBe(200);
    expect(swRes.headers['cache-control']).toBe('no-cache');
    expect(swRes.headers['content-type']).toContain('javascript');

    // Web manifest serves application/manifest+json and revalidates (not immutable)
    const manifestRes = await dispatch(handle, 'GET', '/manifest.webmanifest');
    expect(manifestRes.status).toBe(200);
    expect(manifestRes.headers['content-type']).toBe('application/manifest+json');
    expect(manifestRes.headers['cache-control']).toBe('no-cache');

    // Hashed JS asset serves immutable caching, ETag, 304 on If-None-Match, HEAD, and byte Range
    const jsRes = await dispatch(handle, 'GET', '/assets/app-abc123.js');
    expect(jsRes.status).toBe(200);
    expect(jsRes.headers['cache-control']).toContain('immutable');
    expect(jsRes.headers['cdn-cache-control']).toBeUndefined();
    const etag = jsRes.headers['etag'] as string;
    expect(etag).toBeTruthy();

    const notModRes = await dispatch(handle, 'GET', '/assets/app-abc123.js', {
      headers: { 'If-None-Match': etag },
    });
    expect(notModRes.status).toBe(304);
    expect(notModRes.bodyBuffer.byteLength).toBe(0);
    expect(notModRes.headers['cache-control']).toContain('immutable');
    expect(notModRes.headers['x-request-id']).toBeTruthy();

    const headRes = await dispatch(handle, 'HEAD', '/assets/app-abc123.js');
    expect(headRes.status).toBe(200);
    expect(headRes.bodyBuffer.byteLength).toBe(0);
    expect(headRes.headers['content-length']).toBe('27');
    expect(headRes.headers['last-modified']).toBeTruthy();

    const rangeRes = await dispatch(handle, 'GET', '/assets/app-abc123.js', {
      headers: { Range: 'bytes=0-6' },
    });
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.bodyText).toBe('console');

    // Extensionless SPA route falls back to index.html; missing file with extension returns 404
    const spaRes = await dispatch(handle, 'GET', '/events/ev-123/pack');
    expect(spaRes.status).toBe(200);
    expect(spaRes.bodyText).toContain('StageManifest');
    expect(spaRes.headers['content-security-policy']).toContain("default-src 'self'");

    const missingAsset = await dispatch(handle, 'GET', '/assets/does-not-exist.js');
    expect(missingAsset.status).toBe(404);
    expect(missingAsset.json<{ error: { code: string } }>().error.code).toBe('not_found');

    const missingApi = await dispatch(handle, 'GET', '/api/does-not-exist');
    expect(missingApi.status).toBe(404);
    expect(missingApi.headers['cache-control']).toBe('private, no-store');
  });

  it('blocks path traversal, symlink escapes, malformed URI encoding, and oversized payloads', async () => {
    const { handle, adminHeaders } = await createStaticTestServer(64);

    // Symlink pointing outside staticDir is rejected with 404
    const symlinkRes = await dispatch(handle, 'GET', '/escape.txt');
    expect(symlinkRes.status).toBe(404);
    expect(symlinkRes.bodyText).not.toContain('TOP-SECRET-DATA');

    // Encoded dot-dot path traversal is rejected with 404
    const traversalRes = await dispatch(handle, 'GET', '/%2e%2e/secret.txt');
    expect(traversalRes.status).toBe(404);
    expect(traversalRes.bodyText).not.toContain('TOP-SECRET-DATA');

    // Malformed percent-encoding returns 400 invalid_uri (never 500)
    const badUri = await dispatch(handle, 'GET', '/api/models/%E0%A4%A', {
      headers: adminHeaders,
    });
    expect(badUri.status).toBe(400);
    expect(badUri.json<{ error: { code: string } }>().error.code).toBe('invalid_uri');
    expect(badUri.headers['x-request-id']).toBeTruthy();

    // Oversized binary upload returns 413 payload_too_large
    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Mics' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'SM58', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;

    const tooBig = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=other&filename=big.bin`,
      {
        headers: {
          cookie: adminHeaders.cookie,
          origin: adminHeaders.origin,
          'x-stagemanifest-request': '1',
        },
        body: Buffer.alloc(128, 0x41),
      },
    );
    expect(tooBig.status).toBe(413);
    expect(tooBig.json<{ error: { code: string } }>().error.code).toBe('payload_too_large');
  });
});
