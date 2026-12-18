// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for interconnect registries (`/api/signal-types`, `/api/connector-types`),
 * bulk stock upsert/transfer/atomic merge (`/api/bulk-stock*`), reusable kits CRUD
 * (`/api/kits`, `/api/kits/:id`), and issue deletion (`DELETE /api/issues/:id`).
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-stock-kits-');

describe('Interconnect registries, bulk stock, kits & issue deletion', () => {
  it('supports CRUD and validation on /api/signal-types and /api/connector-types', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    // Signal types: list built-ins, reject crew/empty label, create, patch, delete
    const sigList = await dispatch(handle, 'GET', '/api/signal-types', { headers: crewHeaders });
    expect(sigList.status).toBe(200);
    expect(sigList.json<{ signalTypes: unknown[] }>().signalTypes.length).toBeGreaterThan(5);

    expect(
      (
        await dispatch(handle, 'POST', '/api/signal-types', {
          headers: crewHeaders,
          json: { label: 'Crew Signal' },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await dispatch(handle, 'POST', '/api/signal-types', {
          headers: adminHeaders,
          json: { label: '   ' },
        })
      ).status,
    ).toBe(400);

    const createdSig = await dispatch(handle, 'POST', '/api/signal-types', {
      headers: adminHeaders,
      json: {
        id: 'audio-dante-fiber',
        label: 'Dante Fiber',
        groupName: 'Audio',
        notes: 'OM3 duplex',
      },
    });
    expect(createdSig.status).toBe(201);
    const sigId = createdSig.json<{ signalType: { id: string; isBuiltin: boolean } }>().signalType
      .id;
    expect(sigId).toBe('audio-dante-fiber');

    const patchedSig = await dispatch(handle, 'PATCH', `/api/signal-types/${sigId}`, {
      headers: adminHeaders,
      json: { label: 'Dante OpticalCon', notes: 'Singlemode' },
    });
    expect(patchedSig.status).toBe(200);
    expect(patchedSig.json<{ signalType: { label: string } }>().signalType.label).toBe(
      'Dante OpticalCon',
    );
    expect(
      (
        await dispatch(handle, 'PATCH', '/api/signal-types/nonexistent', {
          headers: adminHeaders,
          json: { label: 'X' },
        })
      ).status,
    ).toBe(404);

    expect(
      (await dispatch(handle, 'DELETE', `/api/signal-types/${sigId}`, { headers: adminHeaders }))
        .status,
    ).toBe(204);
    expect(
      (await dispatch(handle, 'DELETE', `/api/signal-types/${sigId}`, { headers: adminHeaders }))
        .status,
    ).toBe(404);

    // Connector types: list built-ins, validate, create, patch, delete
    const connList = await dispatch(handle, 'GET', '/api/connector-types', {
      headers: crewHeaders,
    });
    expect(connList.status).toBe(200);
    expect(connList.json<{ connectorTypes: unknown[] }>().connectorTypes.length).toBeGreaterThan(
      10,
    );

    expect(
      (
        await dispatch(handle, 'POST', '/api/connector-types', {
          headers: adminHeaders,
          json: { label: '' },
        })
      ).status,
    ).toBe(400);

    const createdConn = await dispatch(handle, 'POST', '/api/connector-types', {
      headers: adminHeaders,
      json: {
        id: 'custom-lemo-5m',
        label: 'LEMO 5-pin Plug',
        family: 'Custom',
        gender: 'male',
        matesWith: ['custom-lemo-5f'],
        warnMatesWith: ['custom-lemo-5-compat'],
      },
    });
    expect(createdConn.status).toBe(201);
    const conn = createdConn.json<{
      connectorType: { id: string; matesWith: string[]; warnMatesWith: string[] };
    }>().connectorType;
    expect(conn.matesWith).toEqual(['custom-lemo-5f']);
    expect(conn.warnMatesWith).toEqual(['custom-lemo-5-compat']);

    const patchedConn = await dispatch(handle, 'PATCH', `/api/connector-types/${conn.id}`, {
      headers: adminHeaders,
      json: { label: 'LEMO 5-pin Female', gender: 'female', matesWith: ['custom-lemo-5m'] },
    });
    expect(patchedConn.status).toBe(200);
    expect(
      patchedConn.json<{ connectorType: { label: string; gender: string } }>().connectorType,
    ).toMatchObject({ label: 'LEMO 5-pin Female', gender: 'female' });
    expect(
      (
        await dispatch(handle, 'PATCH', '/api/connector-types/nonexistent', {
          headers: adminHeaders,
          json: { label: 'X' },
        })
      ).status,
    ).toBe(404);

    expect(
      (
        await dispatch(handle, 'DELETE', `/api/connector-types/${conn.id}`, {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await dispatch(handle, 'DELETE', `/api/connector-types/${conn.id}`, {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(404);

    // Bidirectional matesWith / warnMatesWith sync on POST, PATCH, and DELETE
    const fetchConn = async (id: string) => {
      const list = (
        await dispatch(handle, 'GET', '/api/connector-types', { headers: adminHeaders })
      ).json<{
        connectorTypes: Array<{ id: string; matesWith: string[]; warnMatesWith: string[] }>;
      }>().connectorTypes;
      return list.find((c) => c.id === id);
    };

    const symCreate = await dispatch(handle, 'POST', '/api/connector-types', {
      headers: adminHeaders,
      json: {
        id: 'custom-xlr-adapter-m',
        label: 'Custom XLR Adapter Male',
        family: 'Custom',
        gender: 'male',
        matesWith: ['xlr-3f'],
        warnMatesWith: ['trs-6.35-f'],
      },
    });
    expect(symCreate.status).toBe(201);
    expect((await fetchConn('xlr-3f'))?.matesWith).toContain('custom-xlr-adapter-m');
    expect((await fetchConn('trs-6.35-f'))?.warnMatesWith).toContain('custom-xlr-adapter-m');

    // PATCH removes xlr-3f from matesWith and promotes trs-6.35-f from warn to clean mate
    const symPatch = await dispatch(handle, 'PATCH', '/api/connector-types/custom-xlr-adapter-m', {
      headers: adminHeaders,
      json: { matesWith: ['trs-6.35-f'], warnMatesWith: [] },
    });
    expect(symPatch.status).toBe(200);
    expect((await fetchConn('xlr-3f'))?.matesWith).not.toContain('custom-xlr-adapter-m');
    expect((await fetchConn('trs-6.35-f'))?.matesWith).toContain('custom-xlr-adapter-m');
    expect((await fetchConn('trs-6.35-f'))?.warnMatesWith).not.toContain('custom-xlr-adapter-m');

    // DELETE scrubs dangling reverse references from counterpart connectors
    const symDel = await dispatch(handle, 'DELETE', '/api/connector-types/custom-xlr-adapter-m', {
      headers: adminHeaders,
    });
    expect(symDel.status).toBe(204);
    expect((await fetchConn('trs-6.35-f'))?.matesWith).not.toContain('custom-xlr-adapter-m');
  });

  it('handles bulk stock upsert, transfer, and atomic POST /api/bulk-stock/merge repointing event refs', async () => {
    const { handle, adminHeaders } = await setupServer();

    const locA = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        json: { name: 'Bin A' },
      })
    ).json<{ location: { id: string } }>().location.id;
    const locB = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        json: { name: 'Bin B' },
      })
    ).json<{ location: { id: string } }>().location.id;
    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Cables' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const xlrId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'XLR 25ft', categoryId: catId, trackingMode: 'bulk' },
      })
    ).json<{ model: { id: string } }>().model.id;
    const trsId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'TRS 15ft', categoryId: catId, trackingMode: 'bulk' },
      })
    ).json<{ model: { id: string } }>().model.id;
    const caseModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Trunk', categoryId: catId, isContainer: true },
      })
    ).json<{ model: { id: string } }>().model.id;
    const trunkId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: caseModelId, assetTag: 'T1' },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    // Validation errors on PUT /api/bulk-stock
    expect(
      (
        await dispatch(handle, 'PUT', '/api/bulk-stock', {
          headers: adminHeaders,
          json: { modelId: xlrId, quantity: -1 },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await dispatch(handle, 'PUT', '/api/bulk-stock', {
          headers: adminHeaders,
          json: { modelId: xlrId, locationId: locA, containerUnitId: trunkId, quantity: 2 },
        })
      ).status,
    ).toBe(400);

    // Upsert new + update existing + unassigned pool
    const poolA = (
      await dispatch(handle, 'PUT', '/api/bulk-stock', {
        headers: adminHeaders,
        json: { modelId: xlrId, locationId: locA, quantity: 10 },
      })
    ).json<{ bulkStock: { id: string; quantity: number } }>().bulkStock;
    expect(poolA.quantity).toBe(10);

    const poolAUpdated = (
      await dispatch(handle, 'PUT', '/api/bulk-stock', {
        headers: adminHeaders,
        json: { modelId: xlrId, locationId: locA, quantity: 12, notes: 'Counted' },
      })
    ).json<{ bulkStock: { id: string; quantity: number } }>().bulkStock;
    expect(poolAUpdated.id).toBe(poolA.id);
    expect(poolAUpdated.quantity).toBe(12);

    const unassigned = (
      await dispatch(handle, 'PUT', '/api/bulk-stock', {
        headers: adminHeaders,
        json: { modelId: trsId, quantity: 5 },
      })
    ).json<{ bulkStock: { id: string } }>().bulkStock;

    // Transfer validation & execution (to new locB, existing locB, and container trunkId)
    expect(
      (
        await dispatch(handle, 'POST', '/api/bulk-stock/transfer', {
          headers: adminHeaders,
          json: { sourceBulkStockId: poolA.id, targetLocationId: locB, quantity: 0 },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await dispatch(handle, 'POST', '/api/bulk-stock/transfer', {
          headers: adminHeaders,
          json: {
            sourceBulkStockId: poolA.id,
            targetLocationId: locB,
            targetContainerUnitId: trunkId,
            quantity: 1,
          },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await dispatch(handle, 'POST', '/api/bulk-stock/transfer', {
          headers: adminHeaders,
          json: { sourceBulkStockId: 'missing', targetLocationId: locB, quantity: 1 },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await dispatch(handle, 'POST', '/api/bulk-stock/transfer', {
          headers: adminHeaders,
          json: { sourceBulkStockId: poolA.id, targetLocationId: locB, quantity: 99 },
        })
      ).status,
    ).toBe(409);

    const tx1 = (
      await dispatch(handle, 'POST', '/api/bulk-stock/transfer', {
        headers: adminHeaders,
        json: { sourceBulkStockId: poolA.id, targetLocationId: locB, quantity: 4 },
      })
    ).json<{ source: { quantity: number }; target: { id: string; quantity: number } }>();
    expect(tx1.source.quantity).toBe(8);
    expect(tx1.target.quantity).toBe(4);
    const poolBId = tx1.target.id;

    const tx2 = (
      await dispatch(handle, 'POST', '/api/bulk-stock/transfer', {
        headers: adminHeaders,
        json: { sourceBulkStockId: poolA.id, targetLocationId: locB, quantity: 2 },
      })
    ).json<{ source: { quantity: number }; target: { id: string; quantity: number } }>();
    expect(tx2.source.quantity).toBe(6);
    expect(tx2.target.id).toBe(poolBId);
    expect(tx2.target.quantity).toBe(6);

    const txContainer = await dispatch(handle, 'POST', '/api/bulk-stock/transfer', {
      headers: adminHeaders,
      json: { sourceBulkStockId: poolA.id, targetContainerUnitId: trunkId, quantity: 2 },
    });
    expect(txContainer.status).toBe(200);

    // Bind an event item to poolA, then merge poolA into poolB via POST /api/bulk-stock/merge
    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Merge Test Show',
          startAt: '2026-09-01T10:00:00.000Z',
          endAt: '2026-09-01T18:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    const itemRes = await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      json: { modelId: xlrId, quantity: 2 },
    });
    expect(itemRes.status).toBe(201);
    const itemId = itemRes.json<{ item: { id: string } }>().item.id;
    expect(
      (
        await dispatch(handle, 'PATCH', `/api/events/${evId}/items/${itemId}`, {
          headers: adminHeaders,
          json: { sourceBulkStockId: poolA.id },
        })
      ).status,
    ).toBe(200);

    // Merge error guards
    expect(
      (
        await dispatch(handle, 'POST', '/api/bulk-stock/merge', {
          headers: adminHeaders,
          json: { sourceBulkStockId: poolA.id },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await dispatch(handle, 'POST', '/api/bulk-stock/merge', {
          headers: adminHeaders,
          json: { sourceBulkStockId: poolA.id, targetBulkStockId: poolA.id },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await dispatch(handle, 'POST', '/api/bulk-stock/merge', {
          headers: adminHeaders,
          json: { sourceBulkStockId: poolA.id, targetBulkStockId: unassigned.id },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await dispatch(handle, 'POST', '/api/bulk-stock/merge', {
          headers: adminHeaders,
          json: { sourceBulkStockId: 'missing', targetBulkStockId: poolBId },
        })
      ).status,
    ).toBe(404);

    // Valid merge: poolA (4) + poolB (6) = 10, event_items repointed to poolBId
    const mergeRes = await dispatch(handle, 'POST', '/api/bulk-stock/merge', {
      headers: adminHeaders,
      json: { sourceBulkStockId: poolA.id, targetBulkStockId: poolBId },
    });
    expect(mergeRes.status).toBe(200);
    expect(mergeRes.json<{ bulkStock: { id: string; quantity: number } }>().bulkStock).toEqual(
      expect.objectContaining({ id: poolBId, quantity: 10 }),
    );
    const evDetail = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, { headers: adminHeaders })
    ).json<{ items: Array<{ id: string; sourceBulkStockId: string | null }> }>();
    expect(evDetail.items.find((i) => i.id === itemId)?.sourceBulkStockId).toBe(poolBId);
  });

  it('supports full /api/kits CRUD (including GET /api/kits/:id) and DELETE /api/issues/:id', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Audio' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const micId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'SM58', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const cableId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'XLR 25ft', categoryId: catId, trackingMode: 'bulk' },
      })
    ).json<{ model: { id: string } }>().model.id;
    const unitId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: micId, assetTag: '00001' },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    // Kit create validation + pinned unit quantity normalization
    expect(
      (
        await dispatch(handle, 'POST', '/api/kits', {
          headers: adminHeaders,
          json: { name: '   ' },
        })
      ).status,
    ).toBe(400);

    const createdKit = await dispatch(handle, 'POST', '/api/kits', {
      headers: adminHeaders,
      json: {
        name: 'Vocal Kit',
        description: 'Lead vocal pack',
        items: [
          { modelId: micId, pinnedUnitId: unitId, quantity: 5, notes: 'Lead mic' },
          { modelId: cableId, quantity: 3, notes: 'Runs' },
        ],
      },
    });
    expect(createdKit.status).toBe(201);
    const kitId = createdKit.json<{
      kit: { id: string };
      items: Array<{ modelId: string; quantity: number; pinnedUnitId: string | null }>;
    }>().kit.id;
    expect(
      createdKit
        .json<{ items: Array<{ pinnedUnitId: string | null; quantity: number }> }>()
        .items.find((i) => i.pinnedUnitId === unitId)?.quantity,
    ).toBe(1);

    // GET /api/kits/:id and GET /api/kits
    const singleKit = await dispatch(handle, 'GET', `/api/kits/${kitId}`, {
      headers: crewHeaders,
    });
    expect(singleKit.status).toBe(200);
    expect(singleKit.json<{ kit: { name: string }; items: unknown[] }>()).toMatchObject({
      kit: { name: 'Vocal Kit' },
    });
    expect(singleKit.json<{ items: unknown[] }>().items).toHaveLength(2);
    expect(
      (await dispatch(handle, 'GET', '/api/kits/missing', { headers: crewHeaders })).status,
    ).toBe(404);

    // PATCH /api/kits/:id
    const patchedKit = await dispatch(handle, 'PATCH', `/api/kits/${kitId}`, {
      headers: adminHeaders,
      json: {
        name: 'Lead Vocal Kit',
        description: 'Updated pack',
        items: [{ modelId: cableId, quantity: 4 }],
      },
    });
    expect(patchedKit.status).toBe(200);
    expect(patchedKit.json<{ kit: { name: string }; items: unknown[] }>()).toMatchObject({
      kit: { name: 'Lead Vocal Kit' },
    });
    expect(patchedKit.json<{ items: unknown[] }>().items).toHaveLength(1);
    expect(
      (
        await dispatch(handle, 'PATCH', '/api/kits/missing', {
          headers: adminHeaders,
          json: { name: 'Nope' },
        })
      ).status,
    ).toBe(404);

    // DELETE /api/kits/:id
    expect(
      (await dispatch(handle, 'DELETE', `/api/kits/${kitId}`, { headers: adminHeaders })).status,
    ).toBe(204);
    expect(
      (await dispatch(handle, 'DELETE', `/api/kits/${kitId}`, { headers: adminHeaders })).status,
    ).toBe(404);

    // DELETE /api/issues/:id (crew blocked with 403, admin deletes with 204, second delete -> 404)
    const issueId = (
      await dispatch(handle, 'POST', '/api/issues', {
        headers: crewHeaders,
        json: { unitId, severity: 'info', title: 'Scratched grille' },
      })
    ).json<{ issue: { id: string } }>().issue.id;
    expect(
      (await dispatch(handle, 'DELETE', `/api/issues/${issueId}`, { headers: crewHeaders })).status,
    ).toBe(403);
    expect(
      (await dispatch(handle, 'DELETE', `/api/issues/${issueId}`, { headers: adminHeaders }))
        .status,
    ).toBe(204);
    expect(
      (await dispatch(handle, 'DELETE', `/api/issues/${issueId}`, { headers: adminHeaders }))
        .status,
    ).toBe(404);
  });
});
