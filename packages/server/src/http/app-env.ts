// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Typed Hono environment, request context types, and route introspection helper. */

import type { HttpBindings } from '@hono/node-server';
import type { Context, Hono, MiddlewareHandler } from 'hono';
import type { AuthPrincipal } from '../auth/permissions.js';
import type { ServerConfig } from '../config.js';
import type { DatabaseAdapter } from '../db/adapter.js';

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
