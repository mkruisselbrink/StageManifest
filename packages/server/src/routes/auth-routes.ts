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
import { HttpError, type AppHono } from '../http/router.js';
import { ChangePasswordSchema, CreateTokenSchema, LoginSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';

/** Registers `/healthz`, `/api/auth/*`, and `/api/tokens*` routes on `app`. */
export function registerAuthRoutes(app: AppHono, rateLimiter: LoginRateLimiter): void {
  app.get('/healthz', (c) => {
    const probe = c.get('db').get<{ ok: number }>('SELECT 1 AS ok');
    const ok = probe?.ok === 1;
    return c.json({ ok, db: ok ? 'ok' : 'error' }, ok ? 200 : 503);
  });

  app.post('/api/auth/login', async (c) => {
    const body = await readValidatedJsonBody(c, LoginSchema);
    const email = body.email.toLowerCase();
    const password = body.password;
    const clientIp = c.get('clientIp');
    const db = c.get('db');
    const config = c.get('config');

    const waitMs = rateLimiter.check(clientIp, email);
    if (waitMs > 0) {
      throw new HttpError(
        429,
        'rate_limited',
        `Too many login attempts. Retry in ${Math.ceil(waitMs / 1000)}s.`,
      );
    }

    const user = db.get<{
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
      rateLimiter.recordFailure(clientIp, email);
      throw new HttpError(401, 'invalid_credentials', 'Invalid email or password.');
    }

    rateLimiter.recordSuccess(clientIp, email);
    const sessionToken = generateOpaqueToken('sms_');
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + SESSION_TTL_MS).toISOString();

    db.run(
      `INSERT INTO sessions (id, user_id, token_hash, user_agent, expires_at, last_seen_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      createId(),
      user.id,
      hashToken(sessionToken),
      String(c.req.header('user-agent') ?? '').slice(0, 255),
      expiresAt,
      nowIso,
      nowIso,
    );

    c.header('Set-Cookie', buildSessionSetCookie(sessionToken, config.isHttpsOrigin));
    return c.json(
      { user: { id: user.id, email: user.email, name: user.name, role: user.role } },
      200,
    );
  });

  app.post('/api/auth/logout', (c) => {
    const config = c.get('config');
    const principal = c.get('principal');
    const csrf = validateCsrfForCookieMutation(
      {
        method: c.req.method,
        headers: {
          origin: c.req.header('origin'),
          'x-stagemanifest-request': c.req.header('x-stagemanifest-request'),
        },
      },
      config.publicOrigin,
    );
    if (principal?.authKind === 'session' && !csrf.ok) {
      throw new HttpError(403, 'csrf_failed', csrf.reason ?? 'CSRF validation failed.');
    }
    const cookieName = getSessionCookieName(config.isHttpsOrigin);
    const rawSession = parseCookies(c.req.header('cookie')).get(cookieName);
    if (rawSession) {
      c.get('db').run('DELETE FROM sessions WHERE token_hash = ?', hashToken(rawSession));
    }
    c.header('Set-Cookie', buildClearSessionCookie(config.isHttpsOrigin));
    return c.body(null, 204);
  });

  app.get('/api/auth/me', (c) => {
    const db = c.get('db');
    const config = c.get('config');
    const principal = c.get('principal');
    const hasUsers = (db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users')?.cnt ?? 0) > 0;
    if (!principal) {
      return c.json(
        {
          authenticated: false,
          hasUsers,
          instanceCurrency: config.instanceCurrency,
          instanceTimezone: config.instanceTimezone,
        },
        200,
      );
    }
    return c.json(
      {
        authenticated: true,
        hasUsers,
        user: {
          id: principal.userId,
          email: principal.email,
          name: principal.name,
          role: principal.role,
        },
        instanceCurrency: config.instanceCurrency,
        instanceTimezone: config.instanceTimezone,
      },
      200,
    );
  });

  app.post('/api/auth/password', async (c) => {
    const principal = requireAuth(c);
    if (principal.authKind !== 'session') {
      throw new HttpError(
        403,
        'session_required',
        'Password changes require an interactive browser session.',
      );
    }
    const body = await readValidatedJsonBody(c, ChangePasswordSchema);
    const clientIp = c.get('clientIp');
    const db = c.get('db');
    const config = c.get('config');
    const rateKey = `password:${principal.userId}`;
    const waitMs = rateLimiter.check(clientIp, rateKey);
    if (waitMs > 0) {
      throw new HttpError(
        429,
        'rate_limited',
        `Too many password attempts. Retry in ${Math.ceil(waitMs / 1000)}s.`,
      );
    }
    const row = db.get<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = ?',
      principal.userId,
    );
    if (!row || !(await verifyPassword(body.currentPassword, row.password_hash))) {
      rateLimiter.recordFailure(clientIp, rateKey);
      throw new HttpError(401, 'invalid_credentials', 'Current password is incorrect.');
    }
    rateLimiter.recordSuccess(clientIp, rateKey);
    const nextHash = await hashPassword(body.newPassword, config.scryptCostN);
    db.run(
      'UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?',
      nextHash,
      new Date().toISOString(),
      principal.userId,
    );
    return c.body(null, 204);
  });

  app.get('/api/tokens', (c) => {
    const principal = requireAuth(c, 'tokens:manage');
    const rows = c.get('db').all<{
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
    return c.json(
      {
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
      },
      200,
    );
  });

  app.post('/api/tokens', async (c) => {
    const principal = requireAuth(c, 'tokens:manage');
    const body = await readValidatedJsonBody(c, CreateTokenSchema);
    const name = body.name;
    const scopes = body.scopes;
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

    c.get('db').run(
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

    return c.json(
      {
        id,
        name,
        tokenPrefix: plaintext.slice(0, 12),
        token: plaintext,
        scopes,
        expiresAt,
        createdAt: nowIso,
      },
      201,
    );
  });

  app.delete('/api/tokens/:id', (c) => {
    const principal = requireAuth(c, 'tokens:manage');
    const res = c
      .get('db')
      .run(
        'UPDATE api_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL',
        new Date().toISOString(),
        c.req.param('id'),
        principal.userId,
      );
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'API token not found.');
    return c.body(null, 204);
  });
}
