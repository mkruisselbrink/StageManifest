// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Hono application types, structured `HttpError`, streaming raw/JSON
 * body readers with size caps, and route introspection for API docs verification.
 */

import type { HttpBindings } from '@hono/node-server';
import type { Context, Hono, MiddlewareHandler } from 'hono';
import type { AuthPrincipal } from '../auth/permissions.js';
import type { ServerConfig } from '../config.js';
import type { DatabaseAdapter } from '../db/adapter.js';

/** Structured HTTP error converted into `{ error: { code, message, details? } }`. */
export class HttpError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Per-request Hono context variables injected by server middleware. */
export interface AppVariables {
  db: DatabaseAdapter;
  config: ServerConfig;
  clientIp: string;
  requestId: string;
  principal: AuthPrincipal | null;
}

/** Typed Hono environment shared across all StageManifest routes and middlewares. */
export type AppEnv = {
  Variables: AppVariables;
  Bindings: Partial<HttpBindings>;
};

/** Typed StageManifest Hono application instance. */
export type AppHono = Hono<AppEnv>;

/** Typed StageManifest Hono request context. */
export type AppContext = Context<AppEnv>;

/** Typed StageManifest Hono middleware handler. */
export type AppMiddleware = MiddlewareHandler<AppEnv>;

/** Registered HTTP route descriptor used for API documentation verification. */
export interface RegisteredRouteInfo {
  readonly method: string;
  readonly pattern: string;
}

/**
 * Lists distinct explicit HTTP method routes registered on `app`, excluding
 * `'ALL'` middleware entries.
 */
export function listAppRoutes(app: AppHono): readonly RegisteredRouteInfo[] {
  const seen = new Set<string>();
  const out: RegisteredRouteInfo[] = [];
  for (const route of app.routes) {
    if (route.method === 'ALL') continue;
    const key = `${route.method} ${route.path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ method: route.method, pattern: route.path });
  }
  return out;
}

/** Reads the raw request body into a `Uint8Array`, enforcing `maxBytes`. */
export async function readRawBody(c: AppContext, maxBytes: number): Promise<Uint8Array> {
  const contentLengthHeader = c.req.header('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new HttpError(
        413,
        'payload_too_large',
        `Request body exceeds limit (${maxBytes} bytes).`,
      );
    }
  }

  const stream = c.req.raw.body;
  if (!stream) return new Uint8Array(0);

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new HttpError(
          413,
          'payload_too_large',
          `Request body exceeds limit (${maxBytes} bytes).`,
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** Reads and parses a JSON request body (default cap `2 MB`). */
export async function readJsonBody<T = Record<string, unknown>>(
  c: AppContext,
  maxBytes: number = 2 * 1024 * 1024,
): Promise<T> {
  const raw = await readRawBody(c, maxBytes);
  if (raw.byteLength === 0) return {} as T;
  try {
    return JSON.parse(new TextDecoder('utf-8').decode(raw)) as T;
  } catch {
    throw new HttpError(400, 'invalid_json', 'Request body is not valid JSON.');
  }
}
