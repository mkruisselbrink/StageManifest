// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Main StageManifest HTTP server built on Hono + `@hono/node-server`, wiring
 * SQLite migrations, all REST routes, structured JSON request logging, strict
 * SPA CSP headers, and static asset serving with `ETag` / `Range` support.
 */

import crypto from 'node:crypto';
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
import { listAppRoutes, type AppEnv, type AppHono } from './http/app-env.js';
import { HttpError } from './http/errors.js';
import { registerAllApiRoutes } from './routes/index.js';

const BASE_SPA_CSP =
  "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'";

/** Builds the SPA Content-Security-Policy header, adding `frame-src 'self' <origins>` when configured. */
export function buildSpaCsp(stageplotAppOrigin: string, speakersimAppOrigin = ''): string {
  const origins = [...new Set([stageplotAppOrigin, speakersimAppOrigin].filter(Boolean))];
  return origins.length > 0
    ? `${BASE_SPA_CSP}; frame-src 'self' ${origins.join(' ')}`
    : BASE_SPA_CSP;
}

/** Running StageManifest server handle with Hono app introspection and clean shutdown. */
export interface AppServerHandle {
  readonly server: http.Server;
  readonly app: AppHono;
  readonly db: DatabaseAdapter;
  readonly config: ServerConfig;
  start(): Promise<{ readonly host: string; readonly port: number; readonly url: string }>;
  close(): Promise<void>;
}

/** Builds a standalone Hono app with all StageManifest API routes registered. */
export function buildApiApp(rateLimiter: LoginRateLimiter = new LoginRateLimiter()): AppHono {
  const app = new Hono<AppEnv>();
  registerAllApiRoutes(app, rateLimiter);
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

function applyStaticHeaders(
  headers: Headers,
  relPath: string,
  stageplotAppOrigin: string,
  speakersimAppOrigin: string,
): void {
  const ext = path.extname(relPath).toLowerCase();
  const isHtml = ext === '.html';
  const isHashedAsset = relPath.startsWith('assets/');

  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Cache-Control', isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache');
  if (isHtml) {
    // Keep the tiny SPA HTML shell out of CDN edge caches (e.g. Cloudflare) because its
    // Content-Security-Policy depends on runtime server env, while browsers revalidate via ETag.
    headers.set('CDN-Cache-Control', 'no-store');
    headers.set('Content-Security-Policy', buildSpaCsp(stageplotAppOrigin, speakersimAppOrigin));
    headers.set('Referrer-Policy', 'same-origin');
  }
}

function buildHeaderBoundDigest(
  headerSalt: string,
): (body: Uint8Array<ArrayBuffer>) => ArrayBuffer {
  const saltBytes = Buffer.from(`\0${headerSalt}`, 'utf8');
  return (body: Uint8Array<ArrayBuffer>): ArrayBuffer => {
    const digest = crypto.createHash('sha256').update(body).update(saltBytes).digest();
    return new Uint8Array(digest).buffer;
  };
}

function registerStaticServing(
  app: AppHono,
  staticDir: string,
  stageplotAppOrigin: string,
  speakersimAppOrigin: string,
): void {
  const spaCsp = buildSpaCsp(stageplotAppOrigin, speakersimAppOrigin);
  const assetEtagMiddleware = etag();
  const htmlEtagMiddleware = etag({
    generateDigest: buildHeaderBoundDigest(spaCsp),
  });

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
    const isHtml = path.extname(target.relPath).toLowerCase() === '.html';
    const isShareRoute = c.req.path.startsWith('/share/');

    const applyResponseHeaders = () => {
      applyStaticHeaders(c.res.headers, target.relPath, stageplotAppOrigin, speakersimAppOrigin);
      if (isShareRoute) {
        c.res.headers.set('Cache-Control', 'no-store, max-age=0');
        c.res.headers.set('X-Robots-Tag', 'noindex, nofollow');
      }
    };

    const serveTarget = async () => {
      const res = await staticHandler(c, async () => {});
      if (res) {
        c.res = res;
      }
      if (c.res.status >= 200 && c.res.status < 300) {
        applyResponseHeaders();
      }
    };

    if (isShareRoute) {
      await serveTarget();
      return;
    }

    const activeEtag = isHtml ? htmlEtagMiddleware : assetEtagMiddleware;
    await activeEtag(c, serveTarget);
    if (c.res.status === 304) {
      // Hono's etag() builds a bare 304 response containing only ETag; re-attach cache & security headers.
      applyResponseHeaders();
    }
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

  registerAllApiRoutes(app, rateLimiter);

  if (config.staticDir) {
    registerStaticServing(
      app,
      config.staticDir,
      config.stageplotAppOrigin,
      config.speakersimAppOrigin,
    );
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
