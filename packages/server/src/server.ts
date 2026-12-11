// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Main StageManifest HTTP server wiring SQLite migrations, all REST routes,
 * structured JSON request logging, strict SPA CSP headers, and static asset serving.
 */

import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { createId } from '@stagemanifest/core';
import { buildTrustedProxyMatcher, LoginRateLimiter, resolveClientIp } from './auth/security.js';
import type { ServerConfig } from './config.js';
import { openDatabase, type DatabaseAdapter } from './db/adapter.js';
import { runMigrations } from './db/migrate.js';
import { resolveRequestPrincipal } from './http/auth-context.js';
import { HttpError, Router, sendJson } from './http/router.js';
import { registerAuthRoutes } from './routes/auth-routes.js';
import { registerCatalogRoutes } from './routes/catalog-routes.js';
import { registerEnrichmentAndDashboardRoutes } from './routes/enrichment-dashboard-routes.js';
import { registerEventAnalysisRoutes } from './routes/event-analysis-routes.js';
import { registerEventRoutes } from './routes/event-routes.js';
import { registerInterconnectRoutes } from './routes/interconnect-routes.js';
import { registerStockKitIssueRoutes } from './routes/stock-kit-issue-routes.js';
import { registerTaxonomyRoutes } from './routes/taxonomy-routes.js';

const STATIC_MIMES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

const SPA_CSP =
  "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'";

/** Running StageManifest server handle with router introspection and clean shutdown. */
export interface AppServerHandle {
  readonly server: http.Server;
  readonly db: DatabaseAdapter;
  readonly router: Router;
  readonly config: ServerConfig;
  start(): Promise<{ readonly host: string; readonly port: number; readonly url: string }>;
  close(): Promise<void>;
}

/** Builds and registers the complete StageManifest API router. */
export function buildAppRouter(rateLimiter: LoginRateLimiter = new LoginRateLimiter()): Router {
  const router = new Router();
  registerAuthRoutes(router, rateLimiter);
  registerTaxonomyRoutes(router);
  registerInterconnectRoutes(router);
  registerCatalogRoutes(router);
  registerStockKitIssueRoutes(router);
  registerEventRoutes(router);
  registerEventAnalysisRoutes(router);
  registerEnrichmentAndDashboardRoutes(router);
  return router;
}

function tryServeStatic(staticDir: string | null, pathname: string, res: ServerResponse): boolean {
  if (!staticDir || !fs.existsSync(staticDir)) return false;
  if (pathname.startsWith('/api/') || pathname === '/api' || pathname.startsWith('/hardware/')) {
    return false;
  }

  const rootResolved = path.resolve(staticDir);
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let candidate = path.resolve(rootResolved, rel);
  if (!candidate.startsWith(rootResolved)) return false;

  if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
    // SPA fallback to index.html for client-side routes (never for asset extensions)
    if (path.extname(rel)) return false;
    candidate = path.join(rootResolved, 'index.html');
    if (!fs.existsSync(candidate)) return false;
  }

  const ext = path.extname(candidate).toLowerCase();
  const mime = STATIC_MIMES[ext] ?? 'application/octet-stream';
  const isHtml = ext === '.html';
  const isSw = path.basename(candidate) === 'sw.js';

  const headers: Record<string, string> = {
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': isHtml || isSw ? 'no-cache' : 'public, max-age=31536000, immutable',
  };
  if (isHtml) {
    headers['Content-Security-Policy'] = SPA_CSP;
    headers['Referrer-Policy'] = 'same-origin';
  }

  res.writeHead(200, headers);
  fs.createReadStream(candidate).pipe(res);
  return true;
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
  const router = buildAppRouter(rateLimiter);
  const trustedProxyMatcher = buildTrustedProxyMatcher(config.trustedProxyCidrs);

  const server = http.createServer((req: IncomingMessage, res: ServerResponse) => {
    const startMs = Date.now();
    const requestId = createId();
    res.setHeader('X-Request-Id', requestId);

    void (async () => {
      const method = req.method ?? 'GET';
      const url = new URL(req.url ?? '/', config.publicOrigin);
      const clientIp = resolveClientIp(req, config, trustedProxyMatcher);
      const matched = router.match(method, url.pathname);

      if (matched) {
        const principal = resolveRequestPrincipal(req, res, db, config);
        await matched.handler({
          req,
          res,
          url,
          params: matched.params,
          db,
          config,
          clientIp,
          requestId,
          principal,
        });
      } else if (method === 'GET' && tryServeStatic(config.staticDir, url.pathname, res)) {
        // Static file or SPA index.html served
      } else {
        throw new HttpError(404, 'not_found', `Route not found: ${method} ${url.pathname}`);
      }
    })()
      .catch((err: unknown) => {
        if (res.headersSent) return;
        if (err instanceof HttpError) {
          sendJson(res, err.status, {
            error: {
              code: err.code,
              message: err.message,
              ...(err.details !== undefined ? { details: err.details } : {}),
            },
          });
          return;
        }
        const message = err instanceof Error ? err.message : 'Internal server error.';
        if (message.includes('UNIQUE constraint failed')) {
          sendJson(res, 409, { error: { code: 'conflict', message: 'Duplicate unique value.' } });
          return;
        }
        if (message.includes('FOREIGN KEY constraint failed')) {
          sendJson(res, 400, {
            error: { code: 'invalid_reference', message: 'Referenced entity does not exist.' },
          });
          return;
        }
        sendJson(res, 500, {
          error: { code: 'internal_error', message: 'Internal server error.' },
        });
      })
      .finally(() => {
        if (!options.quiet) {
          const logLine = JSON.stringify({
            ts: new Date().toISOString(),
            requestId,
            method: req.method,
            path: req.url,
            status: res.statusCode,
            durationMs: Date.now() - startMs,
          });
          process.stdout.write(`${logLine}\n`);
        }
      });
  });

  return {
    server,
    db,
    router,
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
