// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Integration tests for user-editable `/api/stand-types` taxonomy and `409 in_use` protection. */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-stand-types-');

describe('/api/stand-types taxonomy CRUD & referential protection', () => {
  it('supports seeded list, admin CRUD, crew RBAC, and blocks deleting referenced stand types', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const listRes = await dispatch(handle, 'GET', '/api/stand-types', { headers: crewHeaders });
    expect(listRes.status).toBe(200);
    const initial = listRes.json<{
      standTypes: Array<{ id: string; defaultElevationFt: number }>;
    }>().standTypes;
    expect(initial.some((s) => s.id === 'extra_tall' && s.defaultElevationFt === 10)).toBe(true);

    // Crew cannot create
    expect(
      (
        await dispatch(handle, 'POST', '/api/stand-types', {
          headers: crewHeaders,
          json: { label: 'Crew Stand' },
        })
      ).status,
    ).toBe(403);

    // Reserved IDs rejected
    expect(
      (
        await dispatch(handle, 'POST', '/api/stand-types', {
          headers: adminHeaders,
          json: { id: 'none', label: 'None' },
        })
      ).status,
    ).toBe(400);

    // Admin creates custom stand type
    const createRes = await dispatch(handle, 'POST', '/api/stand-types', {
      headers: adminHeaders,
      json: {
        label: 'Overhead Choir Boom',
        defaultElevationFt: 12,
        showInMicPatch: true,
        notes: 'Counterweighted 12ft boom',
      },
    });
    expect(createRes.status).toBe(201);
    const created = createRes.json<{
      standType: { id: string; label: string; defaultElevationFt: number; isBuiltin: boolean };
    }>().standType;
    expect(created.id).toBe('overhead_choir_boom');
    expect(created.defaultElevationFt).toBe(12);
    expect(created.isBuiltin).toBe(false);

    // Duplicate ID rejected
    expect(
      (
        await dispatch(handle, 'POST', '/api/stand-types', {
          headers: adminHeaders,
          json: { id: 'overhead_choir_boom', label: 'Duplicate' },
        })
      ).status,
    ).toBe(409);

    // Admin updates stand type
    const patchRes = await dispatch(handle, 'PATCH', `/api/stand-types/${created.id}`, {
      headers: adminHeaders,
      json: { label: 'Choir Overhead Boom', defaultElevationFt: 12.5 },
    });
    expect(patchRes.status).toBe(200);
    expect(
      patchRes.json<{ standType: { defaultElevationFt: number } }>().standType.defaultElevationFt,
    ).toBe(12.5);

    // Reference custom stand type from a Stands catalog model -> DELETE must return 409 in_use
    const catRes = await dispatch(handle, 'POST', '/api/categories', {
      headers: adminHeaders,
      json: { name: 'Stands', specSchemaKey: 'stand', defaultTrackingMode: 'bulk' },
    });
    const catId = catRes.json<{ category: { id: string } }>().category.id;
    const modRes = await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      json: {
        categoryId: catId,
        name: 'Triad-Orbit Choir Boom',
        trackingMode: 'bulk',
        specs: { schemaVersion: 1, custom: {}, standType: created.id },
      },
    });
    expect(modRes.status).toBe(201);
    const modId = modRes.json<{ model: { id: string } }>().model.id;

    const blockedDel = await dispatch(handle, 'DELETE', `/api/stand-types/${created.id}`, {
      headers: adminHeaders,
    });
    expect(blockedDel.status).toBe(409);

    // Clear model reference -> DELETE now succeeds
    await dispatch(handle, 'PATCH', `/api/models/${modId}`, {
      headers: adminHeaders,
      json: { specs: { schemaVersion: 1, custom: {}, standType: 'tall_boom' } },
    });
    const okDel = await dispatch(handle, 'DELETE', `/api/stand-types/${created.id}`, {
      headers: adminHeaders,
    });
    expect(okDel.status).toBe(204);
  });
});
