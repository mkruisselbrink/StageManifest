// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for `/api/wireless-families` CRUD, automatic bidirectional
 * `compatibleWith` synchronization, referential delete guards, and combined
 * cross-family RF Overview grouping.
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-wf-');

describe('Wireless Families Taxonomy & Cross-Family RF Overview', () => {
  it('seeds builtins, syncs bidirectional compatibleWith, guards referenced deletes, and combines EW-D + EW-DX in RF Overview', async () => {
    const { handle, adminHeaders } = await setupServer();

    // 1. Seeded builtins include EW-D <-> EW-DX
    const listRes = await dispatch(handle, 'GET', '/api/wireless-families', {
      headers: adminHeaders,
    });
    expect(listRes.status).toBe(200);
    const initial = listRes.json<{
      wirelessFamilies: Array<{ id: string; label: string; compatibleWith: string[] }>;
    }>().wirelessFamilies;
    const ewd = initial.find((f) => f.id === 'sennheiser-ew-d');
    const ewdx = initial.find((f) => f.id === 'sennheiser-ew-dx');
    expect(ewd?.compatibleWith).toContain('sennheiser-ew-dx');
    expect(ewdx?.compatibleWith).toContain('sennheiser-ew-d');

    // 2. Create custom family linked to Shure ULX-D -> ULX-D gets reverse link automatically
    const createRes = await dispatch(handle, 'POST', '/api/wireless-families', {
      headers: adminHeaders,
      json: {
        label: 'Shure ULX-D Pro',
        compatibleWith: ['shure-ulx-d'],
        notes: 'Custom test link',
      },
    });
    expect(createRes.status).toBe(201);
    const created = createRes.json<{
      wirelessFamily: { id: string; compatibleWith: string[] };
    }>().wirelessFamily;
    expect(created.id).toBe('shure-ulx-d-pro');

    const afterCreate = (
      await dispatch(handle, 'GET', '/api/wireless-families', { headers: adminHeaders })
    ).json<{ wirelessFamilies: Array<{ id: string; compatibleWith: string[] }> }>()
      .wirelessFamilies;
    expect(afterCreate.find((f) => f.id === 'shure-ulx-d')?.compatibleWith).toContain(
      'shure-ulx-d-pro',
    );

    // 3. Patch custom family to unlink ULX-D -> reverse link is removed
    const patchRes = await dispatch(handle, 'PATCH', `/api/wireless-families/${created.id}`, {
      headers: adminHeaders,
      json: { compatibleWith: [] },
    });
    expect(patchRes.status).toBe(200);
    const afterPatch = (
      await dispatch(handle, 'GET', '/api/wireless-families', { headers: adminHeaders })
    ).json<{ wirelessFamilies: Array<{ id: string; compatibleWith: string[] }> }>()
      .wirelessFamilies;
    expect(afterPatch.find((f) => f.id === 'shure-ulx-d')?.compatibleWith).not.toContain(
      'shure-ulx-d-pro',
    );

    // 4. Create wireless models & units for EW-D RX and EW-DX TX in Q1-6
    const cat = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Wireless', specSchemaKey: 'wireless', defaultTrackingMode: 'serialized' },
      })
    ).json<{ category: { id: string } }>().category;
    const rxModel = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'EW-D EM',
          categoryId: cat.id,
          trackingMode: 'serialized',
          specs: {
            schemaVersion: 1,
            systemFamily: 'Sennheiser EW-D',
            wirelessType: 'mic-rx',
            band: 'Q1-6',
            rfMinMhz: 470,
            rfMaxMhz: 526,
            rfChannelCount: 1,
            custom: {},
          },
        },
      })
    ).json<{ model: { id: string } }>().model;
    const txModel = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'EW-DX SK',
          categoryId: cat.id,
          trackingMode: 'serialized',
          specs: {
            schemaVersion: 1,
            systemFamily: 'Sennheiser EW-DX',
            wirelessType: 'mic-tx',
            band: 'Q1-6',
            rfMinMhz: 470,
            rfMaxMhz: 526,
            custom: {},
          },
        },
      })
    ).json<{ model: { id: string } }>().model;
    await dispatch(handle, 'POST', '/api/units', {
      headers: adminHeaders,
      json: { modelId: rxModel.id, assetTag: '01001' },
    });
    await dispatch(handle, 'POST', '/api/units', {
      headers: adminHeaders,
      json: { modelId: txModel.id, assetTag: '01002' },
    });

    // Referenced family cannot be deleted (409 in_use)
    const delInUse = await dispatch(handle, 'DELETE', '/api/wireless-families/sennheiser-ew-d', {
      headers: adminHeaders,
    });
    expect(delInUse.status).toBe(409);

    // Unreferenced custom family can be deleted
    const delCustom = await dispatch(handle, 'DELETE', `/api/wireless-families/${created.id}`, {
      headers: adminHeaders,
    });
    expect(delCustom.status).toBe(204);

    // 5. GET /api/rf/overview merges EW-D RX and EW-DX TX into one Q1-6 card
    const rfRes = await dispatch(handle, 'GET', '/api/rf/overview', { headers: adminHeaders });
    expect(rfRes.status).toBe(200);
    const rf = rfRes.json<{
      groups: Array<{
        systemFamily: string;
        systemFamilies: string[];
        band: string;
        micRxChannels: number;
        micTxCount: number;
      }>;
    }>();
    expect(rf.groups).toHaveLength(1);
    expect(rf.groups[0]?.systemFamilies).toEqual(['sennheiser-ew-d', 'sennheiser-ew-dx']);
    expect(rf.groups[0]?.micRxChannels).toBe(1);
    expect(rf.groups[0]?.micTxCount).toBe(1);
  });
});
