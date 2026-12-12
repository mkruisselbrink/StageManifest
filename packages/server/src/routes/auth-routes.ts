// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Health check, login/logout/password, and scoped Bearer API token routes.
 */

import { createId, normalizeInstant, type TokenScope } from '@stagemanifest/core';
import { generateOpaqueToken, hashPassword, hashToken, verifyPassword } from '../auth/password.js';
import {
  buildClearSessionCookie,
  buildSessionSetCookie,
  getSessionCookieName,
  LoginRateLimiter,
  parseCookies,
  SESSION_TTL_MS,
  validateCsrfForCookieMutation,
} from '../auth/security.js';
import { requireAuth } from '../http/auth-context.js';
import { HttpError, readJsonBody, sendJson, sendNoContent, type Router } from '../http/router.js';

const ALLOWED_SCOPES = new Set<TokenScope>([
  'catalog:read',
  'catalog:enrich',
  'catalog:write',
  'attachments:write',
  'events:read',
  'events:write',
  'admin',
]);

/** Registers `/healthz`, `/api/auth/*`, and `/api/tokens*` routes on `router`. */
export function registerAuthRoutes(router: Router, rateLimiter: LoginRateLimiter): void {
  router.get('/healthz', (ctx) => {
    const probe = ctx.db.get<{ ok: number }>('SELECT 1 AS ok');
    sendJson(ctx.res, probe?.ok === 1 ? 200 : 503, {
      ok: probe?.ok === 1,
      db: probe?.ok === 1 ? 'ok' : 'error',
    });
  });

  router.post('/api/auth/login', async (ctx) => {
    const body = await readJsonBody<{ email?: string; password?: string }>(ctx.req);
    const email = (body.email ?? '').trim().toLowerCase();
    const password = body.password ?? '';
    if (!email || !password) {
      throw new HttpError(400, 'invalid_input', 'Email and password are required.');
    }

    const waitMs = rateLimiter.check(ctx.clientIp, email);
    if (waitMs > 0) {
      throw new HttpError(
        429,
        'rate_limited',
        `Too many login attempts. Retry in ${Math.ceil(waitMs / 1000)}s.`,
      );
    }

    const user = ctx.db.get<{
      id: string;
      email: string;
      name: string;
      password_hash: string;
      role: 'admin' | 'crew';
      disabled_at: string | null;
    }>(
      'SELECT id, email, name, password_hash, role, disabled_at FROM users WHERE lower(email) = ?',
      email,
    );

    const valid =
      user && user.disabled_at === null && (await verifyPassword(password, user.password_hash));
    if (!valid || !user) {
      rateLimiter.recordFailure(ctx.clientIp, email);
      throw new HttpError(401, 'invalid_credentials', 'Invalid email or password.');
    }

    rateLimiter.recordSuccess(ctx.clientIp, email);
    const sessionToken = generateOpaqueToken('sms_');
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + SESSION_TTL_MS).toISOString();

    ctx.db.run(
      `INSERT INTO sessions (id, user_id, token_hash, user_agent, expires_at, last_seen_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      createId(),
      user.id,
      hashToken(sessionToken),
      String(ctx.req.headers['user-agent'] ?? '').slice(0, 255),
      expiresAt,
      nowIso,
      nowIso,
    );

    sendJson(
      ctx.res,
      200,
      {
        user: { id: user.id, email: user.email, name: user.name, role: user.role },
      },
      { 'Set-Cookie': buildSessionSetCookie(sessionToken, ctx.config.isHttpsOrigin) },
    );
  });

  router.post('/api/auth/logout', (ctx) => {
    const csrf = validateCsrfForCookieMutation(ctx.req, ctx.config.publicOrigin);
    if (ctx.principal?.authKind === 'session' && !csrf.ok) {
      throw new HttpError(403, 'csrf_failed', csrf.reason ?? 'CSRF validation failed.');
    }
    const cookieName = getSessionCookieName(ctx.config.isHttpsOrigin);
    const rawSession = parseCookies(ctx.req.headers.cookie).get(cookieName);
    if (rawSession) {
      ctx.db.run('DELETE FROM sessions WHERE token_hash = ?', hashToken(rawSession));
    }
    sendNoContent(ctx.res, {
      'Set-Cookie': buildClearSessionCookie(ctx.config.isHttpsOrigin),
    });
  });

  router.get('/api/auth/me', (ctx) => {
    const hasUsers =
      (ctx.db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users')?.cnt ?? 0) > 0;
    if (!ctx.principal) {
      sendJson(ctx.res, 200, {
        authenticated: false,
        hasUsers,
        instanceCurrency: ctx.config.instanceCurrency,
        instanceTimezone: ctx.config.instanceTimezone,
      });
      return;
    }
    sendJson(ctx.res, 200, {
      authenticated: true,
      hasUsers,
      user: {
        id: ctx.principal.userId,
        email: ctx.principal.email,
        name: ctx.principal.name,
        role: ctx.principal.role,
      },
      instanceCurrency: ctx.config.instanceCurrency,
      instanceTimezone: ctx.config.instanceTimezone,
    });
  });

  router.post('/api/auth/password', async (ctx) => {
    const principal = requireAuth(ctx);
    if (principal.authKind !== 'session') {
      throw new HttpError(
        403,
        'session_required',
        'Password changes require an interactive browser session.',
      );
    }
    const body = await readJsonBody<{ currentPassword?: unknown; newPassword?: unknown }>(ctx.req);
    if (
      typeof body.currentPassword !== 'string' ||
      typeof body.newPassword !== 'string' ||
      !body.currentPassword ||
      body.newPassword.length < 8
    ) {
      throw new HttpError(
        400,
        'invalid_input',
        'Current password and new password (min 8 chars) required.',
      );
    }
    const rateKey = `password:${principal.userId}`;
    const waitMs = rateLimiter.check(ctx.clientIp, rateKey);
    if (waitMs > 0) {
      throw new HttpError(
        429,
        'rate_limited',
        `Too many password attempts. Retry in ${Math.ceil(waitMs / 1000)}s.`,
      );
    }
    const row = ctx.db.get<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = ?',
      principal.userId,
    );
    if (!row || !(await verifyPassword(body.currentPassword, row.password_hash))) {
      rateLimiter.recordFailure(ctx.clientIp, rateKey);
      throw new HttpError(401, 'invalid_credentials', 'Current password is incorrect.');
    }
    rateLimiter.recordSuccess(ctx.clientIp, rateKey);
    const nextHash = await hashPassword(body.newPassword, ctx.config.scryptCostN);
    ctx.db.run(
      'UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?',
      nextHash,
      new Date().toISOString(),
      principal.userId,
    );
    sendNoContent(ctx.res);
  });

  router.get('/api/tokens', (ctx) => {
    const principal = requireAuth(ctx, 'tokens:manage');
    const rows = ctx.db.all<{
      id: string;
      user_id: string;
      name: string;
      token_prefix: string;
      scopes_json: string;
      last_used_at: string | null;
      expires_at: string | null;
      revoked_at: string | null;
      created_at: string;
    }>(
      `SELECT id, user_id, name, token_prefix, scopes_json, last_used_at, expires_at, revoked_at, created_at
       FROM api_tokens WHERE user_id = ? ORDER BY created_at DESC`,
      principal.userId,
    );
    sendJson(ctx.res, 200, {
      tokens: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        name: r.name,
        tokenPrefix: r.token_prefix,
        scopes: JSON.parse(r.scopes_json) as TokenScope[],
        lastUsedAt: r.last_used_at,
        expiresAt: r.expires_at,
        revokedAt: r.revoked_at,
        createdAt: r.created_at,
      })),
    });
  });

  router.post('/api/tokens', async (ctx) => {
    const principal = requireAuth(ctx, 'tokens:manage');
    const body = await readJsonBody<{
      name?: string;
      scopes?: string[];
      expiresAt?: string | null;
    }>(ctx.req);
    const name = (body.name ?? '').trim();
    if (!name) throw new HttpError(400, 'invalid_input', 'Token name is required.');
    const scopes = (body.scopes ?? []).filter((s): s is TokenScope =>
      ALLOWED_SCOPES.has(s as TokenScope),
    );
    if (scopes.length === 0) {
      throw new HttpError(400, 'invalid_input', 'At least one valid scope is required.');
    }
    const nowIso = new Date().toISOString();
    let expiresAt: string | null = null;
    if (body.expiresAt) {
      try {
        expiresAt = normalizeInstant(body.expiresAt);
      } catch {
        throw new HttpError(400, 'invalid_input', 'Invalid expiresAt timestamp.');
      }
      if (expiresAt <= nowIso) {
        throw new HttpError(400, 'invalid_input', 'Token expiration must be in the future.');
      }
    }
    const plaintext = generateOpaqueToken('smt_');
    const id = createId();

    ctx.db.run(
      `INSERT INTO api_tokens (id, user_id, name, token_prefix, token_hash, scopes_json, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      principal.userId,
      name,
      plaintext.slice(0, 12),
      hashToken(plaintext),
      JSON.stringify(scopes),
      expiresAt,
      nowIso,
    );

    sendJson(ctx.res, 201, {
      id,
      name,
      tokenPrefix: plaintext.slice(0, 12),
      token: plaintext,
      scopes,
      expiresAt,
      createdAt: nowIso,
    });
  });

  router.delete('/api/tokens/:id', (ctx) => {
    const principal = requireAuth(ctx, 'tokens:manage');
    const res = ctx.db.run(
      'UPDATE api_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL',
      new Date().toISOString(),
      ctx.params.id,
      principal.userId,
    );
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'API token not found.');
    sendNoContent(ctx.res);
  });
}
