// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Request authentication resolver (30-day sliding session cookie + scoped Bearer
 * tokens), authorization guard (`requireAuth` / `requireAuthMiddleware`), and activity log writer.
 */

import {
  createId,
  normalizeInstant,
  type ActivityEntityType,
  type TokenScope,
  type UserRole,
} from '@stagemanifest/core';
import { hashToken } from '../auth/password.js';
import { authorize, type AuthAction, type AuthPrincipal } from '../auth/permissions.js';
import {
  buildSessionSetCookie,
  getSessionCookieName,
  parseCookies,
  SESSION_TTL_MS,
  validateCsrfForCookieMutation,
} from '../auth/security.js';
import type { DatabaseAdapter } from '../db/adapter.js';
import { HttpError, type AppContext, type AppMiddleware } from './router.js';

/**
 * Resolves the authenticated principal from `Authorization: Bearer <token>` or
 * session cookie, refreshing active sliding sessions when older than 1 hour.
 */
export function resolveRequestPrincipal(
  c: AppContext,
  nowMs: number = Date.now(),
): AuthPrincipal | null {
  const db = c.get('db');
  const config = c.get('config');
  const nowIso = new Date(nowMs).toISOString();
  const authHeader = c.req.header('authorization');

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const rawToken = authHeader.slice(7).trim();
    if (!rawToken) return null;
    const tokenHash = hashToken(rawToken);
    const row = db.get<{
      token_id: string;
      scopes_json: string;
      expires_at: string | null;
      revoked_at: string | null;
      user_id: string;
      email: string;
      name: string;
      role: UserRole;
      disabled_at: string | null;
    }>(
      `SELECT t.id AS token_id, t.scopes_json, t.expires_at, t.revoked_at,
              u.id AS user_id, u.email, u.name, u.role, u.disabled_at
       FROM api_tokens t
       JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = ?`,
      tokenHash,
    );
    if (!row || row.revoked_at !== null || row.disabled_at !== null) return null;
    if (row.expires_at !== null && row.expires_at <= nowIso) return null;

    db.run('UPDATE api_tokens SET last_used_at = ? WHERE id = ?', nowIso, row.token_id);
    const scopes = JSON.parse(row.scopes_json) as TokenScope[];
    return {
      userId: row.user_id,
      email: row.email,
      name: row.name,
      role: row.role,
      authKind: 'token',
      tokenId: row.token_id,
      scopes,
    };
  }

  const cookieName = getSessionCookieName(config.isHttpsOrigin);
  const cookies = parseCookies(c.req.header('cookie'));
  const rawSession = cookies.get(cookieName);
  if (!rawSession) return null;

  const sessionHash = hashToken(rawSession);
  const row = db.get<{
    session_id: string;
    expires_at: string;
    last_seen_at: string;
    user_id: string;
    email: string;
    name: string;
    role: UserRole;
    disabled_at: string | null;
  }>(
    `SELECT s.id AS session_id, s.expires_at, s.last_seen_at,
            u.id AS user_id, u.email, u.name, u.role, u.disabled_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    sessionHash,
  );
  if (!row || row.disabled_at !== null || row.expires_at <= nowIso) return null;

  // Slide session TTL forward when last_seen_at is > 1 hour old
  if (nowMs - Date.parse(row.last_seen_at) > 60 * 60 * 1000) {
    const newExpires = new Date(nowMs + SESSION_TTL_MS).toISOString();
    db.run(
      'UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?',
      nowIso,
      newExpires,
      row.session_id,
    );
    c.header('Set-Cookie', buildSessionSetCookie(rawSession, config.isHttpsOrigin), {
      append: true,
    });
  }

  return {
    userId: row.user_id,
    email: row.email,
    name: row.name,
    role: row.role,
    authKind: 'session',
    tokenId: null,
    scopes: null,
  };
}

/**
 * Ensures the request is authenticated, passes CSRF checks (for cookie mutations),
 * and is authorized for `action` via the central `authorize(action, principal)` matrix.
 */
export function requireAuth(c: AppContext, action?: AuthAction): AuthPrincipal {
  const principal = c.get('principal');
  if (!principal) {
    throw new HttpError(401, 'unauthorized', 'Authentication required.');
  }
  if (principal.authKind === 'session') {
    const csrf = validateCsrfForCookieMutation(
      {
        method: c.req.method,
        headers: {
          origin: c.req.header('origin'),
          'x-stagemanifest-request': c.req.header('x-stagemanifest-request'),
        },
      },
      c.get('config').publicOrigin,
    );
    if (!csrf.ok) {
      throw new HttpError(403, 'csrf_failed', csrf.reason ?? 'CSRF validation failed.');
    }
  }
  if (action && !authorize(action, principal)) {
    throw new HttpError(403, 'forbidden', `Insufficient permissions for action "${action}".`);
  }
  return principal;
}

/** Declarative Hono middleware enforcing authentication, CSRF, and RBAC `action`. */
export function requireAuthMiddleware(action?: AuthAction): AppMiddleware {
  return async (c, next) => {
    requireAuth(c, action);
    await next();
  };
}

/** Writes an audit entry to `activity_logs`, keeping cost diffs in `sensitive_details_json`. */
export function recordActivity(
  db: DatabaseAdapter,
  entry: {
    readonly entityType: ActivityEntityType;
    readonly entityId: string;
    readonly action: string;
    readonly principal?: AuthPrincipal | null;
    readonly summary: string;
    readonly details?: Readonly<Record<string, unknown>>;
    readonly sensitiveDetails?: Readonly<Record<string, unknown>> | null;
    readonly nowIso?: string;
  },
): void {
  db.run(
    `INSERT INTO activity_logs
     (id, entity_type, entity_id, action, actor_user_id, actor_token_id, summary, details_json, sensitive_details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    createId(),
    entry.entityType,
    entry.entityId,
    entry.action,
    entry.principal?.userId ?? null,
    entry.principal?.tokenId ?? null,
    entry.summary,
    JSON.stringify(entry.details ?? {}),
    entry.sensitiveDetails ? JSON.stringify(entry.sensitiveDetails) : null,
    normalizeInstant(entry.nowIso ?? new Date()),
  );
}
