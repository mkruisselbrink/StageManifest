// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Lightweight zero-dependency typed HTTP router with path parameters, JSON/binary
 * body readers, structured error envelopes, and route introspection for API docs sync.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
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

/** Per-request context passed to route handlers. */
export interface RequestContext {
  readonly req: IncomingMessage;
  readonly res: ServerResponse;
  readonly url: URL;
  readonly params: Readonly<Record<string, string>>;
  readonly db: DatabaseAdapter;
  readonly config: ServerConfig;
  readonly clientIp: string;
  readonly requestId: string;
  readonly principal: AuthPrincipal | null;
}

/** Route handler signature. */
export type RouteHandler = (ctx: RequestContext) => Promise<void> | void;

/** Introspectable route descriptor used by docs-integrity tests. */
export interface RegisteredRoute {
  readonly method: string;
  readonly pattern: string;
  readonly regex: RegExp;
  readonly paramNames: readonly string[];
  readonly handler: RouteHandler;
}

function compilePattern(pattern: string): {
  readonly regex: RegExp;
  readonly paramNames: string[];
} {
  const paramNames: string[] = [];
  const escaped = pattern.replace(/:([A-Za-z0-9_]+)/g, (_m, name: string) => {
    paramNames.push(name);
    return '([^/]+)';
  });
  return { regex: new RegExp(`^${escaped}$`), paramNames };
}

/** Typed HTTP router registering exact/parameterized API routes. */
export class Router {
  private readonly routes: RegisteredRoute[] = [];

  public add(method: string, pattern: string, handler: RouteHandler): void {
    const { regex, paramNames } = compilePattern(pattern);
    this.routes.push({ method: method.toUpperCase(), pattern, regex, paramNames, handler });
  }

  public get(pattern: string, handler: RouteHandler): void {
    this.add('GET', pattern, handler);
  }
  public post(pattern: string, handler: RouteHandler): void {
    this.add('POST', pattern, handler);
  }
  public put(pattern: string, handler: RouteHandler): void {
    this.add('PUT', pattern, handler);
  }
  public patch(pattern: string, handler: RouteHandler): void {
    this.add('PATCH', pattern, handler);
  }
  public delete(pattern: string, handler: RouteHandler): void {
    this.add('DELETE', pattern, handler);
  }

  public listRoutes(): readonly { readonly method: string; readonly pattern: string }[] {
    return this.routes.map((r) => ({ method: r.method, pattern: r.pattern }));
  }

  public match(
    method: string,
    pathname: string,
  ): { readonly handler: RouteHandler; readonly params: Record<string, string> } | null {
    const upper = method.toUpperCase();
    for (const route of this.routes) {
      if (route.method !== upper) continue;
      const m = route.regex.exec(pathname);
      if (!m) continue;
      const params: Record<string, string> = {};
      for (let i = 0; i < route.paramNames.length; i++) {
        params[route.paramNames[i]] = decodeURIComponent(m[i + 1]);
      }
      return { handler: route.handler, params };
    }
    return null;
  }
}

/** Reads the raw request body into a `Uint8Array`, enforcing `maxBytes`. */
export async function readRawBody(req: IncomingMessage, maxBytes: number): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    total += buf.byteLength;
    if (total > maxBytes) {
      throw new HttpError(
        413,
        'payload_too_large',
        `Request body exceeds limit (${maxBytes} bytes).`,
      );
    }
    chunks.push(buf);
  }
  return new Uint8Array(Buffer.concat(chunks, total));
}

/** Reads and parses a JSON request body (default cap `2 MB`). */
export async function readJsonBody<T = Record<string, unknown>>(
  req: IncomingMessage,
  maxBytes: number = 2 * 1024 * 1024,
): Promise<T> {
  const raw = await readRawBody(req, maxBytes);
  if (raw.byteLength === 0) return {} as T;
  try {
    return JSON.parse(new TextDecoder('utf-8').decode(raw)) as T;
  } catch {
    throw new HttpError(400, 'invalid_json', 'Request body is not valid JSON.');
  }
}

/** Writes a JSON response with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. */
export function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders: Readonly<Record<string, string | string[]>> = {},
): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(payload);
}

/** Writes an empty `204 No Content` response. */
export function sendNoContent(
  res: ServerResponse,
  extraHeaders: Readonly<Record<string, string | string[]>> = {},
): void {
  res.writeHead(204, {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end();
}
