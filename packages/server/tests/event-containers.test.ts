// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for event container snapshots: child materialization, mid-pack
 * exclude/restore, descendant cleanup on container unassign, and subtree isolation
 * when live container parenting changes mid-pack.
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-ev-cont-');

describe('Event container snapshots, overrides & subtree isolation', () => {
  it('materializes container children, guards direct delete, and supports mid-pack exclude/restore', async () => {
    const { handle, adminHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Gear' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const caseModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Mic Case', categoryId: catId, isContainer: true },
      })
    ).json<{ model: { id: string } }>().model.id;
    const micModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'SM58', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const caseUnitId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: caseModelId },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const childMicId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: micModelId, parentUnitId: caseUnitId },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    const showEvId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Show',
          startAt: '2026-09-01T10:00:00.000Z',
          endAt: '2026-09-01T18:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    await dispatch(handle, 'POST', `/api/events/${showEvId}/items`, {
      headers: adminHeaders,
      json: { modelId: caseModelId, quantity: 1, pinnedUnitId: caseUnitId },
    });
    await dispatch(handle, 'POST', `/api/events/${showEvId}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'packing' },
    });

    const detail1 = (
      await dispatch(handle, 'GET', `/api/events/${showEvId}`, { headers: adminHeaders })
    ).json<{
      items: Array<{ id: string; source: string }>;
      assignments: Array<{ id: string; unitId: string; bindingMode: string }>;
    }>();
    const childAssign = detail1.assignments.find((a) => a.unitId === childMicId)!;
    expect(childAssign.bindingMode).toBe('container_child');

    // Direct DELETE of container_child assignment rejected with 409
    expect(
      (
        await dispatch(handle, 'DELETE', `/api/events/${showEvId}/assignments/${childAssign.id}`, {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(409);

    // Exclude mid-pack removes both assignment and container_child event_item
    const exclRes = await dispatch(handle, 'PUT', `/api/events/${showEvId}/container-overrides`, {
      headers: adminHeaders,
      json: { targetUnitId: childMicId, action: 'exclude', reason: 'Spare' },
    });
    expect(exclRes.status).toBe(200);
    const overrideId = exclRes.json<{ override: { id: string } }>().override.id;

    const afterExcl = (
      await dispatch(handle, 'GET', `/api/events/${showEvId}`, { headers: adminHeaders })
    ).json<{ items: Array<{ source: string }>; assignments: Array<{ unitId: string }> }>();
    expect(afterExcl.assignments.some((a) => a.unitId === childMicId)).toBe(false);
    expect(afterExcl.items.some((i) => i.source === 'container_child')).toBe(false);

    // Restore mid-pack re-materializes childMic immediately
    expect(
      (
        await dispatch(
          handle,
          'DELETE',
          `/api/events/${showEvId}/container-overrides/${overrideId}`,
          { headers: adminHeaders },
        )
      ).status,
    ).toBe(204);
    const afterRestore = (
      await dispatch(handle, 'GET', `/api/events/${showEvId}`, { headers: adminHeaders })
    ).json<{ items: Array<{ source: string }>; assignments: Array<{ unitId: string }> }>();
    expect(afterRestore.assignments.some((a) => a.unitId === childMicId)).toBe(true);
    expect(afterRestore.items.some((i) => i.source === 'container_child')).toBe(true);
  });

  it('cleans up materialized descendants on container unassign even after live reparenting', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Racks' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const rackModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: '4U Rack', categoryId: catId, isContainer: true },
      })
    ).json<{ model: { id: string } }>().model.id;
    const rxModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Wireless RX', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const bulkModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'XLR 25ft', categoryId: catId, trackingMode: 'bulk' },
      })
    ).json<{ model: { id: string } }>().model.id;

    const rackId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rackModelId, assetTag: '00010' },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const rx1Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rxModelId, assetTag: '00011', parentUnitId: rackId, mountKind: 'mounted' },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    await dispatch(handle, 'PUT', '/api/bulk-stock', {
      headers: adminHeaders,
      json: { modelId: bulkModelId, containerUnitId: rackId, quantity: 4 },
    });

    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Show 1',
          startAt: '2026-08-01T10:00:00.000Z',
          endAt: '2026-08-01T20:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      json: { modelId: rackModelId, quantity: 1 },
    });
    await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'packing' },
    });

    // Assign rack -> materializes rx1 + container bulk; unassigning cleans them up
    const rackAssign1 = (
      await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
        headers: crewHeaders,
        json: { unitId: rackId },
      })
    ).json<{ assignment: { id: string } }>().assignment.id;
    const afterAssign = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, { headers: adminHeaders })
    ).json<{ items: Array<{ source: string }>; assignments: Array<{ unitId: string }> }>();
    expect(afterAssign.assignments.some((a) => a.unitId === rx1Id)).toBe(true);
    expect(afterAssign.items.some((i) => i.source === 'container_child')).toBe(true);

    expect(
      (
        await dispatch(handle, 'DELETE', `/api/events/${evId}/assignments/${rackAssign1}`, {
          headers: crewHeaders,
        })
      ).status,
    ).toBe(204);
    const afterUnassign = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, { headers: adminHeaders })
    ).json<{ items: Array<{ source: string }>; assignments: Array<{ unitId: string }> }>();
    expect(afterUnassign.assignments).toHaveLength(0);
    expect(afterUnassign.items.some((i) => i.source === 'container_child')).toBe(false);

    // Re-assign rack, pack rx1, then move rx1 out of rack in live inventory:
    // snapshot link still enforces requireUnpacked (409) and cleans up once unpacked (204)
    const rackAssign2 = (
      await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
        headers: adminHeaders,
        json: { unitId: rackId },
      })
    ).json<{ assignment: { id: string } }>().assignment.id;
    const reDetail = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, { headers: adminHeaders })
    ).json<{
      items: Array<{ id: string; source: string }>;
      assignments: Array<{ id: string; unitId: string }>;
    }>();
    const rx1Assign = reDetail.assignments.find((a) => a.unitId === rx1Id)!;
    await dispatch(handle, 'PATCH', `/api/units/${rx1Id}`, {
      headers: adminHeaders,
      json: { parentUnitId: null },
    });
    await dispatch(handle, 'PATCH', `/api/events/${evId}/assignments/${rx1Assign.id}`, {
      headers: adminHeaders,
      json: { packed: true },
    });
    expect(
      (
        await dispatch(handle, 'DELETE', `/api/events/${evId}/assignments/${rackAssign2}`, {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(409);

    await dispatch(handle, 'PATCH', `/api/events/${evId}/assignments/${rx1Assign.id}`, {
      headers: adminHeaders,
      json: { packed: false },
    });
    expect(
      (
        await dispatch(handle, 'DELETE', `/api/events/${evId}/assignments/${rackAssign2}`, {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(204);
    const afterCleanup = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, { headers: adminHeaders })
    ).json<{ items: Array<{ source: string }>; assignments: Array<{ unitId: string }> }>();
    expect(afterCleanup.assignments.some((a) => a.unitId === rx1Id)).toBe(false);
    expect(afterCleanup.items.some((i) => i.source === 'container_child')).toBe(false);
  });

  it('isolates snapshot container subtrees when a nested sub-container moves into another rack mid-pack', async () => {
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
    const micModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Mic', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const xlrModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'XLR', categoryId: catId, trackingMode: 'bulk' },
      })
    ).json<{ model: { id: string } }>().model.id;

    const r1Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rackModelId, assetTag: 'R1' },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const r2Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rackModelId, assetTag: 'R2' },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const subId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rackModelId, assetTag: 'SUB', parentUnitId: r2Id },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const micId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: micModelId, assetTag: 'MIC1', parentUnitId: subId },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const mic2Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: micModelId, assetTag: 'MIC2', parentUnitId: subId },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    expect(
      (
        await dispatch(handle, 'PUT', '/api/bulk-stock', {
          headers: adminHeaders,
          json: { modelId: xlrModelId, containerUnitId: subId, quantity: 4 },
        })
      ).status,
    ).toBeLessThan(300);

    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Show',
          startAt: '2026-09-10T18:00:00.000Z',
          endAt: '2026-09-10T23:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    const eiR1Id = (
      await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
        headers: adminHeaders,
        json: { modelId: rackModelId, quantity: 1, pinnedUnitId: r1Id },
      })
    ).json<{ item: { id: string } }>().item.id;
    await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      json: { modelId: rackModelId, quantity: 1, pinnedUnitId: r2Id },
    });

    // Exclude MIC2 before packing so we can restore it mid-pack after live-moving Sub into R1
    const exclId = (
      await dispatch(handle, 'PUT', `/api/events/${evId}/container-overrides`, {
        headers: adminHeaders,
        json: { containerUnitId: subId, targetUnitId: mic2Id, action: 'exclude' },
      })
    ).json<{ override: { id: string } }>().override.id;
    await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'packing' },
    });

    const initial = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, { headers: adminHeaders })
    ).json<{ assignments: Array<{ id: string; unitId: string }> }>();
    const micAssign = initial.assignments.find((a) => a.unitId === micId)!;

    // Pack Mic1 (belongs to R2 -> Sub), live-move Sub into R1, then restore excluded Mic2 & pack it
    await dispatch(handle, 'PATCH', `/api/events/${evId}/assignments/${micAssign.id}`, {
      headers: adminHeaders,
      json: { packed: true },
    });
    await dispatch(handle, 'PATCH', `/api/units/${subId}`, {
      headers: adminHeaders,
      json: { parentUnitId: r1Id, mountKind: 'stored' },
    });
    expect(
      (
        await dispatch(handle, 'DELETE', `/api/events/${evId}/container-overrides/${exclId}`, {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(204);

    const afterRestore = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, { headers: adminHeaders })
    ).json<{
      items: Array<{ id: string; modelId: string; source: string; quantity: number }>;
      assignments: Array<{ id: string; unitId: string }>;
    }>();
    const micItems = afterRestore.items.filter(
      (i) => i.modelId === micModelId && i.source === 'container_child',
    );
    expect(micItems).toHaveLength(1);
    expect(micItems[0]!.quantity).toBe(2);
    const mic2Assign = afterRestore.assignments.find((a) => a.unitId === mic2Id)!;
    await dispatch(handle, 'PATCH', `/api/events/${evId}/assignments/${mic2Assign.id}`, {
      headers: adminHeaders,
      json: { packed: true },
    });

    // Deleting empty R1's item (ON DELETE CASCADE on parent_event_item_id) leaves R2's subtree intact
    expect(
      (
        await dispatch(handle, 'DELETE', `/api/events/${evId}/items/${eiR1Id}`, {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(204);

    const after = (
      await dispatch(handle, 'GET', `/api/events/${evId}`, { headers: adminHeaders })
    ).json<{
      items: Array<{ id: string; modelId: string; source: string }>;
      assignments: Array<{ id: string; unitId: string }>;
    }>();
    expect(after.assignments.some((a) => a.unitId === subId)).toBe(true);
    expect(after.assignments.some((a) => a.unitId === micId)).toBe(true);
    expect(after.assignments.some((a) => a.unitId === mic2Id)).toBe(true);
    expect(
      after.items.some((i) => i.modelId === xlrModelId && i.source === 'container_child'),
    ).toBe(true);
  });
});
