// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit and HTTP integration tests for Zod v4 request validation, `loadServerConfig`
 * validation, and `LoginRateLimiter` memory-bounded eviction.
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { LoginRateLimiter } from '../auth/security.js';
import { loadServerConfig } from '../config.js';
import { dispatch, useTestServer } from '../../tests/test-fixtures.js';
import { HttpError } from './errors.js';
import { parseBody, parseQuery } from './validation.js';

const setupServer = useTestServer('sm-zod-val-');

describe('Zod validation helpers, ServerConfig & LoginRateLimiter bounds', () => {
  it('formats Zod failures into HttpError(400, invalid_input) with structured issues', () => {
    const schema = z.object({ name: z.string().min(1), count: z.number().int().min(0) });
    expect(parseBody(schema, { name: 'SM58', count: 2 })).toEqual({ name: 'SM58', count: 2 });

    let caught: unknown;
    try {
      parseBody(schema, { name: '', count: -3 });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(HttpError);
    const httpErr = caught as HttpError;
    expect(httpErr.status).toBe(400);
    expect(httpErr.code).toBe('invalid_input');
    expect((httpErr.details as { issues: unknown[] }).issues).toHaveLength(2);

    const q = parseQuery(
      z.object({
        q: z.string().default(''),
        includeArchived: z.enum(['true', 'false']).optional(),
      }),
      new URLSearchParams('q=xlr&includeArchived=true'),
    );
    expect(q).toEqual({ q: 'xlr', includeArchived: 'true' });
  });

  it('validates PORT in loadServerConfig and rejects non-numeric or out-of-range values', () => {
    expect(loadServerConfig({ PORT: '8080' }).port).toBe(8080);
    expect(() => loadServerConfig({ PORT: 'abc' })).toThrow(/Invalid PORT/);
    expect(() => loadServerConfig({ PORT: '70000' })).toThrow(/Invalid PORT/);
    expect(() => loadServerConfig({ PORT: '3100abc' })).toThrow(/Invalid PORT/);
  });

  it('prunes stale entries and caps map growth in LoginRateLimiter', () => {
    const limiter = new LoginRateLimiter({ maxEntries: 3, staleTtlMs: 1000 });
    const t0 = 1_000_000;
    for (let i = 0; i < 6; i++) {
      limiter.recordFailure(`10.0.0.${i}`, `user${i}@example.com`, t0 + i * 10);
    }
    // Oldest entries evicted when cap exceeded; recent entries retained
    limiter.recordFailure('10.0.0.5', 'user5@example.com', t0 + 100);
    limiter.recordFailure('10.0.0.5', 'user5@example.com', t0 + 110);
    expect(limiter.check('10.0.0.5', 'user5@example.com', t0 + 120)).toBeGreaterThan(0);

    // After staleTtlMs + backoff expires, recording another entry prunes stale ones
    limiter.recordFailure('10.0.0.99', 'fresh@example.com', t0 + 50_000);
    expect(limiter.check('10.0.0.5', 'user5@example.com', t0 + 50_000)).toBe(0);
  });

  it('rejects malformed field types across API routes with 400 invalid_input', async () => {
    const { handle, adminHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Speakers' },
      })
    ).json<{ category: { id: string } }>().category.id;

    // Non-integer weightGrams and invalid trackingMode on model creation
    const badModel = await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      json: { name: 'Bad Box', categoryId: catId, trackingMode: 'bogus', weightGrams: 12.5 },
    });
    expect(badModel.status).toBe(400);
    expect(badModel.json<{ error: { code: string } }>().error.code).toBe('invalid_input');

    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Good Box', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;

    // Invalid UnitStatus enum and negative purchaseCostCents
    const badUnit = await dispatch(handle, 'POST', '/api/units', {
      headers: adminHeaders,
      json: { modelId, status: 'lost', purchaseCostCents: -50 },
    });
    expect(badUnit.status).toBe(400);
    expect(badUnit.json<{ error: { code: string } }>().error.code).toBe('invalid_input');

    // Invalid token scope rejected cleanly with 400
    const badToken = await dispatch(handle, 'POST', '/api/tokens', {
      headers: adminHeaders,
      json: { name: 'Bad Scope', scopes: ['super:root'] },
    });
    expect(badToken.status).toBe(400);
    expect(badToken.json<{ error: { code: string } }>().error.code).toBe('invalid_input');

    // Invalid specs schemaVersion rejected on PATCH /api/models/:id
    const badSpecs = await dispatch(handle, 'PATCH', `/api/models/${modelId}`, {
      headers: adminHeaders,
      json: { specs: { schemaVersion: 99, custom: {} } },
    });
    expect(badSpecs.status).toBe(400);
    expect(badSpecs.json<{ error: { code: string } }>().error.code).toBe('invalid_input');
  });
});
