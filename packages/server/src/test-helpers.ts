// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared in-process HTTP dispatch and temporary server fixture helpers for
 * `@stagemanifest/server` integration tests.
 */

import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Readable, Writable } from 'node:stream';
import { afterEach } from 'vitest';
import { hashPassword } from './auth/password.js';
import { loadServerConfig } from './config.js';
import { createAppServer, type AppServerHandle } from './server.js';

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
  readonly body?: string | Buffer;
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

/** Dispatches a synthetic HTTP request directly into `handle.server` without binding a socket. */
export function dispatch(
  handle: AppServerHandle,
  method: string,
  urlPath: string,
  options: DispatchOptions = {},
): Promise<TestResponse> {
  return new Promise((resolve) => {
    const rawBody =
      options.json !== undefined
        ? Buffer.from(JSON.stringify(options.json), 'utf8')
        : options.body === undefined
          ? Buffer.alloc(0)
          : Buffer.isBuffer(options.body)
            ? options.body
            : Buffer.from(options.body, 'utf8');

    const req = Readable.from(
      rawBody.byteLength > 0 ? [rawBody] : [],
    ) as unknown as IncomingMessage;
    req.method = method;
    req.url = urlPath;

    const headers: Record<string, string> = { host: '127.0.0.1:3100' };
    for (const [k, v] of Object.entries(options.headers ?? {})) {
      headers[k.toLowerCase()] = v;
    }
    if (options.json !== undefined && !headers['content-type']) {
      headers['content-type'] = 'application/json';
    }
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
      const bodyBuffer = Buffer.concat(chunks);
      const bodyText = bodyBuffer.toString('utf8');
      resolve({
        status: statusCode,
        headers: resHeaders,
        bodyBuffer,
        bodyText,
        json<T = unknown>() {
          return JSON.parse(bodyText) as T;
        },
      });
    });

    handle.server.emit('request', req, res);
  });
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
