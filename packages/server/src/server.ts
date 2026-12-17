// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Main StageManifest HTTP server built on Hono + `@hono/node-server`, wiring
 * SQLite migrations, all REST routes, structured JSON request logging, strict
 * SPA CSP headers, and static asset serving with `ETag` / `Range` support.
 */

import fs from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import { createAdaptorServer } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createId } from '@stagemanifest/core';
import { Hono } from 'hono';
import { etag } from 'hono/etag';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { buildTrustedProxyMatcher, LoginRateLimiter, resolveClientIp } from './auth/security.js';
import type { ServerConfig } from './config.js';
import { openDatabase, type DatabaseAdapter } from './db/adapter.js';
import { runMigrations } from './db/migrate.js';
import { resolveRequestPrincipal } from './http/auth-context.js';
import { HttpError, listAppRoutes, type AppEnv, type AppHono } from './http/router.js';
import { registerAuthRoutes } from './routes/auth-routes.js';
import { registerCatalogRoutes } from './routes/catalog-routes.js';
import { registerCreationProposalRoutes } from './routes/creation-proposals-routes.js';
import { registerEnrichmentAndDashboardRoutes } from './routes/enrichment-dashboard-routes.js';
import { registerEventAnalysisRoutes } from './routes/event-analysis-routes.js';
import { registerEventPatchRoutes } from './routes/event-patch-routes.js';
import { registerEventStagePlotRoutes } from './routes/event-stage-plot-routes.js';
import { registerEventRoutes } from './routes/event-routes.js';
import { registerInterconnectRoutes } from './routes/interconnect-routes.js';
import { registerModelMergeRoutes } from './routes/model-merge-routes.js';
import { registerShareLinkRoutes } from './routes/share-link-routes.js';
import { registerStockKitIssueRoutes } from './routes/stock-kit-issue-routes.js';
import { registerTaxonomyRoutes } from './routes/taxonomy-routes.js';
import { registerWirelessFamiliesRoutes } from './routes/wireless-families-routes.js';

const SPA_CSP =
  "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'";

/** Running StageManifest server handle with Hono app introspection and clean shutdown. */
export interface AppServerHandle {
  readonly server: http.Server;
  readonly app: AppHono;
  readonly db: DatabaseAdapter;
  readonly config: ServerConfig;
  start(): Promise<{ readonly host: string; readonly port: number; readonly url: string }>;
  close(): Promise<void>;
}

function registerApiRoutes(app: AppHono, rateLimiter: LoginRateLimiter): void {
  registerAuthRoutes(app, rateLimiter);
  registerTaxonomyRoutes(app);
  registerInterconnectRoutes(app);
  registerWirelessFamiliesRoutes(app);
  registerCatalogRoutes(app);
  registerModelMergeRoutes(app);
  registerStockKitIssueRoutes(app);
  registerEventRoutes(app);
  registerEventAnalysisRoutes(app);
  registerEventPatchRoutes(app);
  registerEventStagePlotRoutes(app);
  registerEnrichmentAndDashboardRoutes(app);
  registerCreationProposalRoutes(app);
  registerShareLinkRoutes(app);
}

/** Builds a standalone Hono app with all StageManifest API routes registered. */
export function buildApiApp(rateLimiter: LoginRateLimiter = new LoginRateLimiter()): AppHono {
  const app = new Hono<AppEnv>();
  registerApiRoutes(app, rateLimiter);
  return app;
}

function isContainedPath(rootReal: string, targetPath: string): boolean {
  return targetPath === rootReal || targetPath.startsWith(rootReal + path.sep);
}

function resolveSafeStaticTarget(
  staticDir: string,
  rawPathname: string,
): { readonly rootReal: string; readonly relPath: string } | null {
  if (!fs.existsSync(staticDir)) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return null;

  const rootReal = fs.realpathSync(staticDir);
  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const segments = rel.split('/');
  if (segments.some((seg) => seg === '..')) return null;

  let candidate = path.resolve(rootReal, rel);
  if (!isContainedPath(rootReal, candidate)) return null;

  let existsFile = false;
  if (fs.existsSync(candidate)) {
    const stat = fs.statSync(candidate);
    if (stat.isDirectory()) {
      candidate = path.join(candidate, 'index.html');
      existsFile = fs.existsSync(candidate) && fs.statSync(candidate).isFile();
    } else if (stat.isFile()) {
      existsFile = true;
    }
  }

  if (!existsFile) {
    // SPA fallback to index.html for extensionless client-side routes only
    if (path.extname(rel)) return null;
    candidate = path.join(rootReal, 'index.html');
    if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) return null;
  }

  let candidateReal: string;
  try {
    candidateReal = fs.realpathSync(candidate);
  } catch {
    return null;
  }
  if (!isContainedPath(rootReal, candidateReal)) return null;

  const relPath = path.relative(rootReal, candidateReal).split(path.sep).join('/');
  return { rootReal, relPath };
}

function applyStaticHeaders(headers: Headers, relPath: string): void {
  const ext = path.extname(relPath).toLowerCase();
  const isHtml = ext === '.html';
  const isSw = path.basename(relPath) === 'sw.js';

  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Cache-Control', isHtml || isSw ? 'no-cache' : 'public, max-age=31536000, immutable');
  if (isHtml) {
    headers.set('Content-Security-Policy', SPA_CSP);
    headers.set('Referrer-Policy', 'same-origin');
  }
}

function registerStaticServing(app: AppHono, staticDir: string): void {
  const etagMiddleware = etag();
  app.use('*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      return next();
    }
    const pathname = c.req.path;
    if (pathname === '/api' || pathname.startsWith('/api/') || pathname.startsWith('/hardware/')) {
      return next();
    }
    const target = resolveSafeStaticTarget(staticDir, pathname);
    if (!target) {
      return next();
    }

    const staticHandler = serveStatic({
      root: target.rootReal,
      path: target.relPath,
    });

    await etagMiddleware(c, async () => {
      const res = await staticHandler(c, async () => {});
      if (res) {
        c.res = res;
      }
      if (c.res.status >= 200 && c.res.status < 300) {
        applyStaticHeaders(c.res.headers, target.relPath);
        if (c.req.path.startsWith('/share/')) {
          c.res.headers.set('Cache-Control', 'no-store, max-age=0');
          c.res.headers.set('X-Robots-Tag', 'noindex, nofollow');
        }
      }
    });
  });
}

function buildErrorHeaders(requestId?: string): Record<string, string> {
  return {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(requestId ? { 'X-Request-Id': requestId } : {}),
  };
}

/**
 * Creates a StageManifest HTTP server backed by SQLite in `config.dataDir`.
 * Runs pending schema migrations automatically on startup.
 */
export function createAppServer(
  config: ServerConfig,
  options: { readonly quiet?: boolean; readonly db?: DatabaseAdapter } = {},
): AppServerHandle {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  const db = options.db ?? openDatabase(config.dbPath);
  const ownsDb = !options.db;
  runMigrations(db);

  const rateLimiter = new LoginRateLimiter();
  const trustedProxyMatcher = buildTrustedProxyMatcher(config.trustedProxyCidrs);
  const app = new Hono<AppEnv>();

  // Request ID, structured access logging, and per-request context binding
  app.use('*', async (c, next) => {
    const startMs = Date.now();
    const requestId = createId();
    c.set('requestId', requestId);
    c.set('db', db);
    c.set('config', config);

    const ipHeaders: Record<string, string | undefined> = {};
    if (config.clientIpHeader) {
      ipHeaders[config.clientIpHeader] = c.req.header(config.clientIpHeader);
    }
    const clientIp = resolveClientIp(
      { headers: ipHeaders, socket: c.env?.incoming?.socket },
      config,
      trustedProxyMatcher,
    );
    c.set('clientIp', clientIp);
    c.header('X-Request-Id', requestId);

    try {
      decodeURIComponent(c.req.path);
    } catch {
      throw new HttpError(400, 'invalid_uri', 'Malformed percent-encoding in request URI.');
    }

    const principal = resolveRequestPrincipal(c);
    c.set('principal', principal);

    await next();

    if (c.res && !c.res.headers.has('X-Request-Id')) {
      c.res.headers.set('X-Request-Id', requestId);
    }

    if (!options.quiet) {
      const url = new URL(c.req.url);
      const logLine = JSON.stringify({
        ts: new Date().toISOString(),
        requestId,
        method: c.req.method,
        path: `${url.pathname}${url.search}`,
        status: c.res.status,
        durationMs: Date.now() - startMs,
      });
      process.stdout.write(`${logLine}\n`);
    }
  });

  // Default security headers for API and health responses
  app.use('/api/*', async (c, next) => {
    await next();
    if (!c.res.headers.has('Cache-Control')) {
      c.res.headers.set('Cache-Control', 'private, no-store');
    }
    if (!c.res.headers.has('X-Content-Type-Options')) {
      c.res.headers.set('X-Content-Type-Options', 'nosniff');
    }
  });
  app.use('/healthz', async (c, next) => {
    await next();
    c.res.headers.set('Cache-Control', 'private, no-store');
    c.res.headers.set('X-Content-Type-Options', 'nosniff');
  });

  registerApiRoutes(app, rateLimiter);

  if (config.staticDir) {
    registerStaticServing(app, config.staticDir);
  }

  app.notFound((c) => {
    const requestId = c.get('requestId');
    return c.json(
      {
        error: {
          code: 'not_found',
          message: `Route not found: ${c.req.method} ${c.req.path}`,
        },
      },
      404,
      buildErrorHeaders(requestId),
    );
  });

  app.onError((err, c) => {
    const requestId = c.get('requestId');
    const headers = buildErrorHeaders(requestId);
    if (err instanceof HttpError) {
      return c.json(
        {
          error: {
            code: err.code,
            message: err.message,
            ...(err.details !== undefined ? { details: err.details } : {}),
          },
        },
        err.status as ContentfulStatusCode,
        headers,
      );
    }
    const message = err instanceof Error ? err.message : 'Internal server error.';
    if (message.includes('UNIQUE constraint failed')) {
      return c.json(
        { error: { code: 'conflict', message: 'Duplicate unique value.' } },
        409,
        headers,
      );
    }
    if (message.includes('FOREIGN KEY constraint failed')) {
      return c.json(
        { error: { code: 'invalid_reference', message: 'Referenced entity does not exist.' } },
        400,
        headers,
      );
    }
    return c.json(
      { error: { code: 'internal_error', message: 'Internal server error.' } },
      500,
      headers,
    );
  });

  const server = createAdaptorServer({ fetch: app.fetch }) as http.Server;

  return {
    server,
    app,
    db,
    config,
    start(): Promise<{ readonly host: string; readonly port: number; readonly url: string }> {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.port, config.host, () => {
          server.off('error', reject);
          const addr = server.address();
          const port = typeof addr === 'object' && addr ? addr.port : config.port;
          const host = typeof addr === 'object' && addr ? addr.address : config.host;
          resolve({ host, port, url: `http://${host === '::' ? '127.0.0.1' : host}:${port}` });
        });
      });
    },
    close(): Promise<void> {
      return new Promise((resolve) => {
        server.close(() => {
          if (ownsDb) db.close();
          resolve();
        });
      });
    },
  };
}

export { listAppRoutes };
