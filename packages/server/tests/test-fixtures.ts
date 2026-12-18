// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared in-process HTTP dispatch and temporary server fixture helpers for
 * `@stagemanifest/server` integration tests.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach } from 'vitest';
import { hashPassword } from '../src/auth/password.js';
import { loadServerConfig } from '../src/config.js';
import { createAppServer, type AppServerHandle } from '../src/server.js';

/** Result returned by in-process `dispatch()` calls against an `AppServerHandle`. */
export interface TestResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly bodyBuffer: Buffer;
  readonly bodyText: string;
  json<T = unknown>(): T;
}

/** Options accepted by `dispatch()`. */
export interface DispatchOptions {
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string | Buffer | Uint8Array;
  readonly json?: unknown;
}

/** Authenticated server test context with pre-logged-in admin and crew header maps. */
export interface TestServerContext {
  readonly handle: AppServerHandle;
  readonly dataDir: string;
  readonly origin: string;
  readonly adminHeaders: Readonly<Record<string, string>>;
  readonly crewHeaders: Readonly<Record<string, string>>;
  /** Returns cookie + Origin + CSRF headers without `content-type` (for binary uploads). */
  uploadHeaders(role: 'admin' | 'crew', contentType?: string): Record<string, string>;
}

/** Extracts the `name=value` cookie pair from a `Set-Cookie` header value. */
export function cookieFromSetCookie(hdr: string | string[] | undefined): string {
  const first = Array.isArray(hdr) ? hdr[0] : hdr;
  return (first ?? '').split(';')[0] ?? '';
}

/** Dispatches an HTTP request directly through `handle.app.request()` without binding a socket. */
export async function dispatch(
  handle: AppServerHandle,
  method: string,
  urlPath: string,
  options: DispatchOptions = {},
): Promise<TestResponse> {
  const reqHeaders = new Headers();
  for (const [k, v] of Object.entries(options.headers ?? {})) {
    reqHeaders.set(k, v);
  }

  let body: RequestInit['body'];
  if (options.json !== undefined) {
    if (!reqHeaders.has('content-type')) {
      reqHeaders.set('content-type', 'application/json');
    }
    body = JSON.stringify(options.json);
  } else if (options.body !== undefined) {
    body =
      typeof options.body === 'string'
        ? options.body
        : new Uint8Array(options.body.buffer, options.body.byteOffset, options.body.byteLength);
  }

  const upper = method.toUpperCase();
  const init: RequestInit = { method: upper, headers: reqHeaders };
  if (body !== undefined && upper !== 'GET' && upper !== 'HEAD') {
    init.body = body;
  }

  const url =
    urlPath.startsWith('http://') || urlPath.startsWith('https://')
      ? urlPath
      : `http://127.0.0.1:3100${urlPath.startsWith('/') ? urlPath : `/${urlPath}`}`;

  const res = await handle.app.request(url, init);
  const resHeaders: Record<string, string | string[] | undefined> = {};
  res.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower !== 'set-cookie') {
      resHeaders[lower] = value;
    }
  });
  const setCookies = res.headers.getSetCookie();
  if (setCookies.length === 1) {
    resHeaders['set-cookie'] = setCookies[0];
  } else if (setCookies.length > 1) {
    resHeaders['set-cookie'] = setCookies;
  }

  const bodyBuffer = Buffer.from(await res.arrayBuffer());
  const bodyText = bodyBuffer.toString('utf8');
  return {
    status: res.status,
    headers: resHeaders,
    bodyBuffer,
    bodyText,
    json<T = unknown>() {
      return JSON.parse(bodyText) as T;
    },
  };
}

/**
 * Creates a Vitest lifecycle-managed server factory that automatically closes
 * servers and deletes temp directories in `afterEach`.
 */
export function useTestServer(prefix: string = 'sm-test-') {
  const tempDirs: string[] = [];
  const handles: AppServerHandle[] = [];

  afterEach(async () => {
    while (handles.length > 0) await handles.pop()!.close();
    while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  });

  return async function setupServer(): Promise<TestServerContext> {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dataDir);
    const origin = 'http://127.0.0.1:3100';
    const handle = createAppServer(
      loadServerConfig({
        DATA_DIR: dataDir,
        PORT: '0',
        PUBLIC_ORIGIN: origin,
        SCRYPT_COST_N: '16384',
      }),
      { quiet: true },
    );
    handles.push(handle);

    const now = new Date().toISOString();
    handle.db.run(
      `INSERT INTO users (id, email, name, role, password_hash, created_at, updated_at) VALUES
       ('u-admin', 'admin@test.local', 'Admin', 'admin', ?, ?, ?),
       ('u-crew', 'crew@test.local', 'Crew', 'crew', ?, ?, ?)`,
      await hashPassword('admin-pass-123', 16384),
      now,
      now,
      await hashPassword('crew-pass-123', 16384),
      now,
      now,
    );

    const loginAs = async (email: string, password: string): Promise<Record<string, string>> => {
      const res = await dispatch(handle, 'POST', '/api/auth/login', {
        headers: { origin },
        json: { email, password },
      });
      return {
        cookie: cookieFromSetCookie(res.headers['set-cookie']),
        origin,
        'x-stagemanifest-request': '1',
        'content-type': 'application/json',
      };
    };

    const adminHeaders = await loginAs('admin@test.local', 'admin-pass-123');
    const crewHeaders = await loginAs('crew@test.local', 'crew-pass-123');

    return {
      handle,
      dataDir,
      origin,
      adminHeaders,
      crewHeaders,
      uploadHeaders(role, contentType) {
        const base = role === 'admin' ? adminHeaders : crewHeaders;
        return {
          cookie: base.cookie!,
          origin,
          'x-stagemanifest-request': '1',
          ...(contentType ? { 'content-type': contentType } : {}),
        };
      },
    };
  };
}
