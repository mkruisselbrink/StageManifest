// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openDatabase } from '../db/adapter.js';
import { runMigrations } from '../db/migrate.js';
import {
  buildAttachmentResponseHeaders,
  gcOrphanBlobs,
  saveAttachment,
} from '../storage/attachments.js';
import { hashPassword, verifyPassword } from './password.js';
import { authorize, type AuthPrincipal } from './permissions.js';
import {
  buildSessionSetCookie,
  buildTrustedProxyMatcher,
  LoginRateLimiter,
  resolveClientIp,
  validateCsrfForCookieMutation,
} from './security.js';

describe('server auth, permissions & security controls', () => {
  it('hashes and verifies passwords with parameterized scrypt', async () => {
    const hash = await hashPassword('correct-horse-battery', 16384);
    expect(hash.startsWith('scrypt$16384$8$1$')).toBe(true);
    expect(await verifyPassword('correct-horse-battery', hash)).toBe(true);
    expect(await verifyPassword('wrong-password', hash)).toBe(false);
  });

  it('enforces Action x Role matrix and token scopes ∩ owner role (N7, P3)', () => {
    const crewSession: AuthPrincipal = {
      userId: 'u1',
      email: 'crew@example.com',
      name: 'Crew',
      role: 'crew',
      authKind: 'session',
      tokenId: null,
      scopes: null,
    };
    expect(authorize('catalog:read', crewSession)).toBe(true);
    expect(authorize('events:pack_transition', crewSession)).toBe(true);
    expect(authorize('events:pack_checkoff', crewSession)).toBe(true);
    expect(authorize('attachments:write_unit_photo', crewSession)).toBe(true);
    expect(authorize('events:close_with_missing', crewSession)).toBe(false);
    expect(authorize('valuation:read', crewSession)).toBe(false);
    expect(authorize('catalog:write', crewSession)).toBe(false);

    // Even a token with 'admin' scope owned by a 'crew' user cannot exceed crew rights!
    const crewAdminToken: AuthPrincipal = {
      ...crewSession,
      authKind: 'token',
      tokenId: 't1',
      scopes: ['admin'],
    };
    expect(authorize('catalog:write', crewAdminToken)).toBe(false);
    expect(authorize('events:pack_checkoff', crewAdminToken)).toBe(true);

    // Admin enrich-only token can propose enrichment, not overwrite catalog directly
    const enrichToken: AuthPrincipal = {
      userId: 'u2',
      email: 'admin@example.com',
      name: 'Admin',
      role: 'admin',
      authKind: 'token',
      tokenId: 't2',
      scopes: ['catalog:read', 'catalog:enrich'],
    };
    expect(authorize('catalog:enrich_propose', enrichToken)).toBe(true);
    expect(authorize('catalog:write', enrichToken)).toBe(false);
    expect(authorize('catalog:enrich_review', enrichToken)).toBe(false);
  });

  it('trusts CLIENT_IP_HEADER only when peer IP matches TRUSTED_PROXY_CIDRS (P6)', () => {
    const cidrs = ['173.245.48.0/20', '127.0.0.1/32'];
    const matcher = buildTrustedProxyMatcher(cidrs);
    const cfg = { clientIpHeader: 'cf-connecting-ip', trustedProxyCidrs: cidrs };

    // Trusted proxy peer -> reads header
    const trusted = resolveClientIp(
      {
        headers: { 'cf-connecting-ip': '203.0.113.42' },
        socket: { remoteAddress: '173.245.48.5' } as never,
      },
      cfg,
      matcher,
    );
    expect(trusted).toBe('203.0.113.42');

    // Untrusted direct peer attempting to spoof header -> ignored & callback triggered
    let warned = false;
    const spoofed = resolveClientIp(
      {
        headers: { 'cf-connecting-ip': '198.51.100.9' },
        socket: { remoteAddress: '198.51.100.77' } as never,
      },
      cfg,
      matcher,
      () => {
        warned = true;
      },
    );
    expect(spoofed).toBe('198.51.100.77');
    expect(warned).toBe(true);
  });

  it('derives __Host- + Secure cookies from PUBLIC_ORIGIN and validates CSRF', () => {
    expect(buildSessionSetCookie('tok', true)).toContain('__Host-sm_session=tok');
    expect(buildSessionSetCookie('tok', true)).toContain('; Secure');
    expect(buildSessionSetCookie('tok', false)).toContain('sm_session=tok');
    expect(buildSessionSetCookie('tok', false)).not.toContain('; Secure');

    expect(
      validateCsrfForCookieMutation(
        {
          method: 'POST',
          headers: { origin: 'https://assets.example.com', 'x-stagemanifest-request': '1' },
        },
        'https://assets.example.com',
      ).ok,
    ).toBe(true);
    expect(
      validateCsrfForCookieMutation(
        {
          method: 'POST',
          headers: { origin: 'https://evil.example.com', 'x-stagemanifest-request': '1' },
        },
        'https://assets.example.com',
      ).ok,
    ).toBe(false);
  });

  it('applies progressive dual (IP, email) + global per-email login backoff', () => {
    const limiter = new LoginRateLimiter();
    const now = 1_000_000;
    limiter.recordFailure('1.2.3.4', 'admin@example.com', now);
    limiter.recordFailure('1.2.3.4', 'admin@example.com', now);
    expect(limiter.check('1.2.3.4', 'admin@example.com', now)).toBe(0);
    limiter.recordFailure('1.2.3.4', 'admin@example.com', now);
    expect(limiter.check('1.2.3.4', 'admin@example.com', now)).toBeGreaterThan(0);

    // Distributed guessing across many IPs triggers global per-email backoff
    for (let i = 0; i < 6; i++) {
      limiter.recordFailure(`10.0.0.${i}`, 'admin@example.com', now);
    }
    expect(limiter.check('9.9.9.9', 'admin@example.com', now)).toBeGreaterThan(0);
  });

  it('serves PDFs inline without sandbox, forces SVG as attachment, and GC sweeps only old orphans', () => {
    const pdfHeaders = buildAttachmentResponseHeaders({
      filename: 'manual.pdf',
      mimeType: 'application/pdf',
      byteSize: 100,
    });
    expect(pdfHeaders['Content-Disposition']).toContain('inline');
    expect(pdfHeaders['Content-Security-Policy']).not.toContain('sandbox');

    const svgHeaders = buildAttachmentResponseHeaders({
      filename: 'xss.svg',
      mimeType: 'image/svg+xml',
      byteSize: 100,
    });
    expect(svgHeaders['Content-Disposition']).toContain('attachment');
    expect(svgHeaders['Content-Security-Policy']).toContain('sandbox');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-gc-'));
    try {
      const db = openDatabase(':memory:');
      runMigrations(db);
      const att = saveAttachment(db, tmpDir, {
        entityType: 'model',
        entityId: 'm1',
        kind: 'photo',
        filename: 'pic.png',
        data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      });
      // Delete DB row -> blob is now orphaned
      db.run('DELETE FROM attachments WHERE id = ?', att.id);

      // Too fresh -> not deleted yet
      expect(gcOrphanBlobs(db, tmpDir, 15 * 60 * 1000, Date.now()).deleted).toBe(0);
      // Older than minAgeMs -> deleted
      expect(gcOrphanBlobs(db, tmpDir, 15 * 60 * 1000, Date.now() + 20 * 60 * 1000).deleted).toBe(
        1,
      );
      db.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
