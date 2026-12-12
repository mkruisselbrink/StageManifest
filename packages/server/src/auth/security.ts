// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Trusted-proxy IPv4/IPv6 CIDR matching, `PUBLIC_ORIGIN` CSRF protection,
 * `__Host-sm_session` cookie helpers, and dual `(IP, email)` + per-email login backoff.
 */

import { BlockList, isIP } from 'node:net';
import type { ServerConfig } from '../config.js';

/** 30-day sliding session TTL in milliseconds. */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** Builds a Node `net.BlockList` from an array of IPv4/IPv6 addresses or CIDR ranges. */
export function buildTrustedProxyMatcher(cidrs: readonly string[]): BlockList {
  const list = new BlockList();
  for (const entry of cidrs) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const slash = trimmed.indexOf('/');
    if (slash === -1) {
      const family = isIP(trimmed);
      if (family === 4) list.addAddress(trimmed, 'ipv4');
      else if (family === 6) list.addAddress(trimmed, 'ipv6');
    } else {
      const ip = trimmed.slice(0, slash);
      const prefix = Number.parseInt(trimmed.slice(slash + 1), 10);
      const family = isIP(ip);
      if (family === 4 && prefix >= 0 && prefix <= 32) {
        list.addSubnet(ip, prefix, 'ipv4');
      } else if (family === 6 && prefix >= 0 && prefix <= 128) {
        list.addSubnet(ip, prefix, 'ipv6');
      }
    }
  }
  return list;
}

function normalizeRemoteIp(raw: string | undefined): string {
  if (!raw) return '127.0.0.1';
  // Normalize IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 -> 127.0.0.1)
  if (raw.startsWith('::ffff:')) {
    const v4 = raw.slice(7);
    if (isIP(v4) === 4) return v4;
  }
  return raw;
}

/**
 * Resolves the effective client IP. Only reads `config.clientIpHeader` when
 * `req.socket.remoteAddress` matches `trustedProxyMatcher` (defence in depth, `P6`).
 */
export function resolveClientIp(
  req: {
    readonly headers: Readonly<Record<string, string | string[] | undefined>>;
    readonly socket?: { readonly remoteAddress?: string } | null;
  },
  config: Pick<ServerConfig, 'clientIpHeader' | 'trustedProxyCidrs'>,
  trustedProxyMatcher: BlockList,
  onUntrustedHeader?: (remoteIp: string, headerName: string) => void,
): string {
  const remoteIp = normalizeRemoteIp(req.socket?.remoteAddress);
  const headerName = config.clientIpHeader;
  if (!headerName) return remoteIp;

  const rawHeader = req.headers[headerName];
  if (!rawHeader) return remoteIp;

  const family = isIP(remoteIp);
  const isTrusted =
    config.trustedProxyCidrs.length > 0 &&
    ((family === 4 && trustedProxyMatcher.check(remoteIp, 'ipv4')) ||
      (family === 6 && trustedProxyMatcher.check(remoteIp, 'ipv6')));

  if (!isTrusted) {
    onUntrustedHeader?.(remoteIp, headerName);
    return remoteIp;
  }

  const headerStr = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  const candidate = normalizeRemoteIp(headerStr.split(',')[0]?.trim());
  return isIP(candidate) ? candidate : remoteIp;
}

/** Returns the session cookie name (`__Host-sm_session` for HTTPS origins, `sm_session` for local HTTP). */
export function getSessionCookieName(isHttpsOrigin: boolean): string {
  return isHttpsOrigin ? '__Host-sm_session' : 'sm_session';
}

/** Formats a `Set-Cookie` header for a newly issued or refreshed sliding session. */
export function buildSessionSetCookie(token: string, isHttpsOrigin: boolean): string {
  const name = getSessionCookieName(isHttpsOrigin);
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const securePart = isHttpsOrigin ? '; Secure' : '';
  return `${name}=${token}; HttpOnly${securePart}; Path=/; SameSite=Lax; Max-Age=${maxAge}`;
}

/** Formats a `Set-Cookie` header that expires the session cookie immediately. */
export function buildClearSessionCookie(isHttpsOrigin: boolean): string {
  const name = getSessionCookieName(isHttpsOrigin);
  const securePart = isHttpsOrigin ? '; Secure' : '';
  return `${name}=; HttpOnly${securePart}; Path=/; SameSite=Lax; Max-Age=0`;
}

/** Parses an HTTP `Cookie` header into a key/value map. */
export function parseCookies(cookieHeader: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) map.set(key, val);
  }
  return map;
}

/**
 * Validates CSRF protection for cookie-authenticated state-changing requests (`POST/PUT/PATCH/DELETE`):
 * requires `Origin` matching `publicOrigin` AND custom header `X-StageManifest-Request: 1`.
 */
export function validateCsrfForCookieMutation(
  req: {
    readonly method?: string;
    readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  },
  publicOrigin: string,
): { readonly ok: boolean; readonly reason?: string } {
  const method = (req.method ?? 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return { ok: true };
  }
  const rawOrigin = req.headers.origin;
  const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;
  if (!origin || origin.replace(/\/+$/, '') !== publicOrigin) {
    return { ok: false, reason: 'Missing or mismatched Origin header.' };
  }
  if (req.headers['x-stagemanifest-request'] !== '1') {
    return { ok: false, reason: 'Missing X-StageManifest-Request header.' };
  }
  return { ok: true };
}

interface BackoffEntry {
  failures: number;
  blockedUntilMs: number;
  lastFailureMs: number;
}

const RATE_LIMIT_STALE_TTL_MS = 60 * 60 * 1000; // 1 hour idle expiry
const RATE_LIMIT_MAX_ENTRIES = 10_000;

/**
 * Progressive in-memory login rate limiter applying both per-`(clientIp, email)`
 * backoff and a capped global per-`email` backoff with bounded memory eviction.
 */
export class LoginRateLimiter {
  private readonly ipEmailMap = new Map<string, BackoffEntry>();
  private readonly emailMap = new Map<string, BackoffEntry>();
  private readonly maxEntries: number;
  private readonly staleTtlMs: number;

  constructor(options?: { readonly maxEntries?: number; readonly staleTtlMs?: number }) {
    this.maxEntries = options?.maxEntries ?? RATE_LIMIT_MAX_ENTRIES;
    this.staleTtlMs = options?.staleTtlMs ?? RATE_LIMIT_STALE_TTL_MS;
  }

  private pruneMap(map: Map<string, BackoffEntry>, nowMs: number): void {
    for (const [key, entry] of map.entries()) {
      if (entry.blockedUntilMs <= nowMs && nowMs - entry.lastFailureMs > this.staleTtlMs) {
        map.delete(key);
      }
    }
    while (map.size > this.maxEntries) {
      const oldestKey = map.keys().next().value;
      if (oldestKey === undefined) break;
      map.delete(oldestKey);
    }
  }

  public check(clientIp: string, email: string, nowMs: number = Date.now()): number {
    const normEmail = email.trim().toLowerCase();
    const ipKey = `${clientIp}::${normEmail}`;
    const ipEntry = this.ipEmailMap.get(ipKey);
    const emEntry = this.emailMap.get(normEmail);

    const waitIp = ipEntry && ipEntry.blockedUntilMs > nowMs ? ipEntry.blockedUntilMs - nowMs : 0;
    const waitEm = emEntry && emEntry.blockedUntilMs > nowMs ? emEntry.blockedUntilMs - nowMs : 0;
    return Math.max(waitIp, waitEm);
  }

  public recordFailure(clientIp: string, email: string, nowMs: number = Date.now()): void {
    const normEmail = email.trim().toLowerCase();
    const ipKey = `${clientIp}::${normEmail}`;

    const ipPrev = this.ipEmailMap.get(ipKey) ?? {
      failures: 0,
      blockedUntilMs: 0,
      lastFailureMs: nowMs,
    };
    ipPrev.failures++;
    ipPrev.lastFailureMs = nowMs;
    // Progressive backoff after 3 failures: 2s, 4s, 8s, ... capped at 5 minutes
    if (ipPrev.failures >= 3) {
      const delayMs = Math.min(300_000, 1000 * Math.pow(2, ipPrev.failures - 2));
      ipPrev.blockedUntilMs = nowMs + delayMs;
    }
    this.ipEmailMap.delete(ipKey);
    this.ipEmailMap.set(ipKey, ipPrev);

    const emPrev = this.emailMap.get(normEmail) ?? {
      failures: 0,
      blockedUntilMs: 0,
      lastFailureMs: nowMs,
    };
    emPrev.failures++;
    emPrev.lastFailureMs = nowMs;
    // Gentle global per-email backoff after 8 failures, capped at 60s
    if (emPrev.failures >= 8) {
      const delayMs = Math.min(60_000, 1000 * Math.pow(2, emPrev.failures - 7));
      emPrev.blockedUntilMs = nowMs + delayMs;
    }
    this.emailMap.delete(normEmail);
    this.emailMap.set(normEmail, emPrev);

    if (this.ipEmailMap.size > this.maxEntries) this.pruneMap(this.ipEmailMap, nowMs);
    if (this.emailMap.size > this.maxEntries) this.pruneMap(this.emailMap, nowMs);
  }

  public recordSuccess(clientIp: string, email: string): void {
    const normEmail = email.trim().toLowerCase();
    this.ipEmailMap.delete(`${clientIp}::${normEmail}`);
    this.emailMap.delete(normEmail);
  }
}
