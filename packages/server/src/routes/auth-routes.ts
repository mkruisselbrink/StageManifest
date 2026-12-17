// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Health check, login/logout/password, and scoped Bearer API token routes.
 */

import { createId, normalizeInstant } from '@stagemanifest/core';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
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
import { apiTokens, instanceSettings, sessions, users } from '../db/schema.js';
import { requireAuth } from '../http/auth-context.js';
import { HttpError, type AppHono } from '../http/router.js';
import { ChangePasswordSchema, CreateTokenSchema, LoginSchema } from '../http/schemas-catalog.js';
import { readValidatedJsonBody } from '../http/validation.js';
import { loadAutoTagFormat, saveAutoTagFormat } from './settings-helpers.js';

const UpdateSettingsSchema = z.object({
  companyName: z.string().trim().max(120).nullable().optional(),
  autoTagFormat: z
    .object({
      prefix: z.string().trim().max(24).optional(),
      start: z.number().int().min(1).max(999_999_999).optional(),
      width: z.number().int().min(1).max(10).optional(),
    })
    .optional(),
});

/** Registers `/healthz`, `/api/auth/*`, `/api/settings`, and `/api/tokens*` routes on `app`. */
export function registerAuthRoutes(app: AppHono, rateLimiter: LoginRateLimiter): void {
  app.get('/healthz', (c) => {
    const probe = c.get('db').orm.get<{ ok: number }>(sql`SELECT 1 AS ok`);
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

    const user = db.orm
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`)
      .get();

    const valid =
      user && user.disabledAt === null && (await verifyPassword(password, user.passwordHash));
    if (!valid || !user) {
      rateLimiter.recordFailure(clientIp, email);
      throw new HttpError(401, 'invalid_credentials', 'Invalid email or password.');
    }

    rateLimiter.recordSuccess(clientIp, email);
    const sessionToken = generateOpaqueToken('sms_');
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + SESSION_TTL_MS).toISOString();

    db.orm
      .insert(sessions)
      .values({
        id: createId(),
        userId: user.id,
        tokenHash: hashToken(sessionToken),
        userAgent: String(c.req.header('user-agent') ?? '').slice(0, 255),
        expiresAt,
        lastSeenAt: nowIso,
        createdAt: nowIso,
      })
      .run();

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
      c.get('db')
        .orm.delete(sessions)
        .where(eq(sessions.tokenHash, hashToken(rawSession)))
        .run();
    }
    c.header('Set-Cookie', buildClearSessionCookie(config.isHttpsOrigin));
    return c.body(null, 204);
  });

  app.get('/api/auth/me', (c) => {
    const db = c.get('db');
    const config = c.get('config');
    const principal = c.get('principal');
    const hasUsers = (db.orm.select({ cnt: count() }).from(users).get()?.cnt ?? 0) > 0;
    const companyRow = db.orm
      .select({ value: instanceSettings.value })
      .from(instanceSettings)
      .where(eq(instanceSettings.key, 'company_name'))
      .get();
    const companyName = companyRow?.value.trim() || null;
    const autoTagFormat = loadAutoTagFormat(db.orm);
    if (!principal) {
      return c.json(
        {
          authenticated: false,
          hasUsers,
          instanceCurrency: config.instanceCurrency,
          instanceTimezone: config.instanceTimezone,
          companyName,
          autoTagFormat,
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
        companyName,
        autoTagFormat,
      },
      200,
    );
  });

  app.patch('/api/settings', async (c) => {
    requireAuth(c, 'tokens:manage');
    const body = await readValidatedJsonBody(c, UpdateSettingsSchema);
    const db = c.get('db');
    const nowIso = new Date().toISOString();
    let companyName: string | null;
    if (body.companyName !== undefined) {
      const cleaned = body.companyName?.trim() || '';
      if (cleaned) {
        db.orm
          .insert(instanceSettings)
          .values({ key: 'company_name', value: cleaned, updatedAt: nowIso })
          .onConflictDoUpdate({
            target: instanceSettings.key,
            set: { value: cleaned, updatedAt: nowIso },
          })
          .run();
        companyName = cleaned;
      } else {
        db.orm.delete(instanceSettings).where(eq(instanceSettings.key, 'company_name')).run();
        companyName = null;
      }
    } else {
      const existing = db.orm
        .select({ value: instanceSettings.value })
        .from(instanceSettings)
        .where(eq(instanceSettings.key, 'company_name'))
        .get();
      companyName = existing?.value.trim() || null;
    }
    const autoTagFormat =
      body.autoTagFormat !== undefined
        ? saveAutoTagFormat(db.orm, body.autoTagFormat, nowIso)
        : loadAutoTagFormat(db.orm);
    return c.json({ companyName, autoTagFormat }, 200);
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
    const row = db.orm
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, principal.userId))
      .get();
    if (!row || !(await verifyPassword(body.currentPassword, row.passwordHash))) {
      rateLimiter.recordFailure(clientIp, rateKey);
      throw new HttpError(401, 'invalid_credentials', 'Current password is incorrect.');
    }
    rateLimiter.recordSuccess(clientIp, rateKey);
    const nextHash = await hashPassword(body.newPassword, config.scryptCostN);
    db.orm
      .update(users)
      .set({ passwordHash: nextHash, updatedAt: new Date().toISOString() })
      .where(eq(users.id, principal.userId))
      .run();
    return c.body(null, 204);
  });

  app.get('/api/tokens', (c) => {
    const principal = requireAuth(c, 'tokens:manage');
    const rows = c
      .get('db')
      .orm.select({
        id: apiTokens.id,
        userId: apiTokens.userId,
        name: apiTokens.name,
        tokenPrefix: apiTokens.tokenPrefix,
        scopes: apiTokens.scopes,
        lastUsedAt: apiTokens.lastUsedAt,
        expiresAt: apiTokens.expiresAt,
        revokedAt: apiTokens.revokedAt,
        createdAt: apiTokens.createdAt,
      })
      .from(apiTokens)
      .where(eq(apiTokens.userId, principal.userId))
      .orderBy(desc(apiTokens.createdAt))
      .all();
    return c.json({ tokens: rows }, 200);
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

    c.get('db')
      .orm.insert(apiTokens)
      .values({
        id,
        userId: principal.userId,
        name,
        tokenPrefix: plaintext.slice(0, 12),
        tokenHash: hashToken(plaintext),
        scopes,
        expiresAt,
        createdAt: nowIso,
      })
      .run();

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
      .orm.update(apiTokens)
      .set({ revokedAt: new Date().toISOString() })
      .where(
        and(
          eq(apiTokens.id, c.req.param('id')),
          eq(apiTokens.userId, principal.userId),
          isNull(apiTokens.revokedAt),
        ),
      )
      .run();
    if (res.changes === 0) throw new HttpError(404, 'not_found', 'API token not found.');
    return c.body(null, 204);
  });
}
