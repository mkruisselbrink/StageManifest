// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for event unit assignments: retired/blocking/conflict/unplanned
 * guards, `repair` event exemptions, `override_pack` audit logging, duplicate-line
 * scanning, explicit `eventItemId` validation, line capacity, and bindingMode RBAC.
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-ev-assign-');

describe('Event unit assignment guards, scanning & RBAC', () => {
  it('enforces retired, blocking-issue, overlapping-event, and unplanned-scan guards and allows repair events', async () => {
    const { handle, adminHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Audio' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const spkId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Speaker', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const strayModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Stray Mic', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;

    const u1Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: spkId },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const uBrokenId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: spkId, status: 'needs_repair' },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const uRetiredId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: spkId, status: 'retired' },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const uStrayId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: strayModelId },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    const ev1Id = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Show A',
          startAt: '2026-08-01T10:00:00.000Z',
          endAt: '2026-08-01T20:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    const ev2Id = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Show B',
          startAt: '2026-08-01T14:00:00.000Z',
          endAt: '2026-08-01T22:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;

    // Pinning a retired unit on POST /items is rejected
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/items`, {
          headers: adminHeaders,
          json: { modelId: spkId, quantity: 1, pinnedUnitId: uRetiredId },
        })
      ).status,
    ).toBe(409);

    const spkItemId = (
      await dispatch(handle, 'POST', `/api/events/${ev1Id}/items`, {
        headers: adminHeaders,
        json: { modelId: spkId, quantity: 2 },
      })
    ).json<{ item: { id: string } }>().item.id;
    await dispatch(handle, 'POST', `/api/events/${ev1Id}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'packing' },
    });

    // Retired unit rejected
    const retiredRes = await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
      headers: adminHeaders,
      json: { unitId: uRetiredId, eventItemId: spkItemId, packed: true },
    });
    expect(retiredRes.status).toBe(409);
    expect(retiredRes.json<{ error: { code: string } }>().error.code).toBe('unit_retired');

    // Needs Repair unit requires overrideBlockingIssue on gig events
    const brokenRes = await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
      headers: adminHeaders,
      json: { unitId: uBrokenId, eventItemId: spkItemId, packed: true },
    });
    expect(brokenRes.status).toBe(409);
    expect(brokenRes.json<{ error: { code: string } }>().error.code).toBe(
      'blocking_issue_override_required',
    );

    // Repair event allows assigning needs_repair unit without overrideBlockingIssue
    const repairEvId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Bench Repair',
          eventKind: 'repair',
          startAt: '2026-07-01T10:00:00.000Z',
          endAt: '2026-07-01T18:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    await dispatch(handle, 'POST', `/api/events/${repairEvId}/items`, {
      headers: adminHeaders,
      json: { modelId: spkId, quantity: 1 },
    });
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${repairEvId}/assignments`, {
          headers: adminHeaders,
          json: { unitId: uBrokenId },
        })
      ).status,
    ).toBe(201);

    // Pack u1 cleanly onto Show A, then verify Show B rejects u1 due to time overlap
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          json: { unitId: u1Id, eventItemId: spkItemId, packed: true },
        })
      ).status,
    ).toBe(201);

    await dispatch(handle, 'POST', `/api/events/${ev2Id}/items`, {
      headers: adminHeaders,
      json: { modelId: spkId, quantity: 1 },
    });
    await dispatch(handle, 'POST', `/api/events/${ev2Id}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'packing' },
    });
    const overlapRes = await dispatch(handle, 'POST', `/api/events/${ev2Id}/assignments`, {
      headers: adminHeaders,
      json: { unitId: u1Id, packed: true },
    });
    expect(overlapRes.status).toBe(409);
    expect(overlapRes.json<{ error: { code: string } }>().error.code).toBe(
      'conflict_override_required',
    );

    // Unplanned scan requires allowAutoGrow
    const strayRes = await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
      headers: adminHeaders,
      json: { unitId: uStrayId, packed: true },
    });
    expect(strayRes.status).toBe(409);
    expect(strayRes.json<{ error: { code: string } }>().error.code).toBe('unplanned_unit_scan');
  });

  it('fills duplicate event_items sequentially on scan, logs override_pack, and enforces bindingMode RBAC', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Mics' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const micModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'KSM9', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const u1Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: micModelId },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const u2Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: micModelId },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const uBrokenId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: micModelId, status: 'needs_repair' },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Dual Line Show',
          startAt: '2026-10-01T10:00:00.000Z',
          endAt: '2026-10-01T18:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      json: { modelId: micModelId, quantity: 1 },
    });
    await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      json: { modelId: micModelId, quantity: 1 },
    });

    // Crew cannot assign/pin while planned (403)
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
          headers: crewHeaders,
          json: { unitId: u1Id, allowAutoGrow: true },
        })
      ).status,
    ).toBe(403);

    await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'packing' },
    });

    // Crew cannot set bindingMode: 'pinned'; nobody can set 'container_child' directly
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
          headers: crewHeaders,
          json: { unitId: u1Id, bindingMode: 'pinned' },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
          headers: adminHeaders,
          json: { unitId: u1Id, bindingMode: 'container_child' },
        })
      ).status,
    ).toBe(400);

    // Scanning u1 then u2 without eventItemId fills line 1 then line 2 without allowAutoGrow
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
          headers: adminHeaders,
          json: { unitId: u1Id, packed: true },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
          headers: adminHeaders,
          json: { unitId: u2Id, packed: true },
        })
      ).status,
    ).toBe(201);

    // Overriding blocking issue writes override_pack activity log
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
          headers: adminHeaders,
          json: {
            unitId: uBrokenId,
            packed: true,
            allowAutoGrow: true,
            overrideBlockingIssue: true,
          },
        })
      ).status,
    ).toBe(201);
    const logs = handle.db.all<{ action: string }>(
      'SELECT action FROM activity_logs WHERE entity_id = ?',
      evId,
    );
    expect(logs.some((a) => a.action === 'override_pack')).toBe(true);
  });

  it('validates explicit eventItemId, isolates stray allowAutoGrow scans from container_child items, and enforces line capacity', async () => {
    const { handle, adminHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Gear' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const rackModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Rack', categoryId: catId, isContainer: true },
      })
    ).json<{ model: { id: string } }>().model.id;
    const rxModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'RX', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;

    const rackId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rackModelId, assetTag: 'R1' },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    await dispatch(handle, 'POST', '/api/units', {
      headers: adminHeaders,
      json: { modelId: rxModelId, assetTag: 'RX1', parentUnitId: rackId },
    });
    const rx2Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rxModelId, assetTag: 'RX2' },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const rx3Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rxModelId, assetTag: 'RX3' },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    const ev1Id = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Gig 1',
          startAt: '2026-09-01T18:00:00.000Z',
          endAt: '2026-09-01T23:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    const ev2Id = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Gig 2',
          startAt: '2026-09-05T18:00:00.000Z',
          endAt: '2026-09-05T23:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;

    const ev1RackItemId = (
      await dispatch(handle, 'POST', `/api/events/${ev1Id}/items`, {
        headers: adminHeaders,
        json: { modelId: rackModelId, quantity: 1, pinnedUnitId: rackId },
      })
    ).json<{ item: { id: string } }>().item.id;
    const ev2RxItemId = (
      await dispatch(handle, 'POST', `/api/events/${ev2Id}/items`, {
        headers: adminHeaders,
        json: { modelId: rxModelId, quantity: 1 },
      })
    ).json<{ item: { id: string } }>().item.id;

    await dispatch(handle, 'POST', `/api/events/${ev1Id}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'packing' },
    });
    const ev1Detail = (
      await dispatch(handle, 'GET', `/api/events/${ev1Id}`, { headers: adminHeaders })
    ).json<{ items: Array<{ id: string; modelId: string; source: string; quantity: number }> }>();
    const childItem = ev1Detail.items.find((i) => i.source === 'container_child')!;

    // Explicit eventItemId checks: wrong event -> 404, wrong model -> 400, container_child -> 409
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          json: { unitId: rx2Id, eventItemId: ev2RxItemId },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          json: { unitId: rx2Id, eventItemId: ev1RackItemId },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          json: { unitId: rx2Id, eventItemId: childItem.id },
        })
      ).status,
    ).toBe(409);

    // Stray scan with allowAutoGrow creates a manual item rather than growing container_child
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          json: { unitId: rx2Id, packed: true, allowAutoGrow: true },
        })
      ).status,
    ).toBe(201);
    const afterStray = (
      await dispatch(handle, 'GET', `/api/events/${ev1Id}`, { headers: adminHeaders })
    ).json<{ items: Array<{ id: string; modelId: string; source: string; quantity: number }> }>();
    expect(afterStray.items.find((i) => i.id === childItem.id)?.quantity).toBe(1);
    const manualRxItem = afterStray.items.find(
      (i) => i.modelId === rxModelId && i.source === 'manual',
    )!;
    expect(manualRxItem.quantity).toBe(1);

    // Line capacity check (409), expand to 2, assign rx3, then reject shrinking below 2 (409)
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          json: { unitId: rx3Id, eventItemId: manualRxItem.id },
        })
      ).status,
    ).toBe(409);
    await dispatch(handle, 'PATCH', `/api/events/${ev1Id}/items/${manualRxItem.id}`, {
      headers: adminHeaders,
      json: { quantity: 2 },
    });
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${ev1Id}/assignments`, {
          headers: adminHeaders,
          json: { unitId: rx3Id, eventItemId: manualRxItem.id },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await dispatch(handle, 'PATCH', `/api/events/${ev1Id}/items/${manualRxItem.id}`, {
          headers: adminHeaders,
          json: { quantity: 1 },
        })
      ).status,
    ).toBe(409);
  });
});
