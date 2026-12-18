// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for event lifecycle validation: date range invariants,
 * closed-event immutability (with notes-only updates), pack/return completeness
 * checks, bulk write-off on return, plan locking in packed/on_site, and reopen
 * check-off cleanup.
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-ev-life-');

describe('Event lifecycle, status transitions & plan locks', () => {
  it('validates event endAt > startAt and locks closed events while allowing notes-only PATCH', async () => {
    const { handle, adminHeaders } = await setupServer();

    // Invalid date range on POST
    const badCreate = await dispatch(handle, 'POST', '/api/events', {
      headers: adminHeaders,
      json: {
        name: 'Inverted Show',
        startAt: '2026-09-01T18:00:00.000Z',
        endAt: '2026-09-01T10:00:00.000Z',
      },
    });
    expect(badCreate.status).toBe(400);

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Speakers' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Top Box', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const eventId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Valid Show',
          startAt: '2026-09-01T10:00:00.000Z',
          endAt: '2026-09-01T18:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;

    // Invalid date range on PATCH
    expect(
      (
        await dispatch(handle, 'PATCH', `/api/events/${eventId}`, {
          headers: adminHeaders,
          json: { endAt: '2026-09-01T09:00:00.000Z' },
        })
      ).status,
    ).toBe(400);

    // Cancel event -> closed
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${eventId}/transition`, {
          headers: adminHeaders,
          json: { targetStatus: 'cancelled' },
        })
      ).status,
    ).toBe(200);

    // Plan, waiver, and metadata mutations blocked with 409 event_closed
    const addBlocked = await dispatch(handle, 'POST', `/api/events/${eventId}/items`, {
      headers: adminHeaders,
      json: { modelId, quantity: 1 },
    });
    expect(addBlocked.status).toBe(409);
    expect(addBlocked.json<{ error: { code: string } }>().error.code).toBe('event_closed');

    expect(
      (
        await dispatch(handle, 'PUT', `/api/events/${eventId}/waivers/xlr`, {
          headers: adminHeaders,
          json: { waivedQuantity: 1, reason: 'house' },
        })
      ).status,
    ).toBe(409);

    expect(
      (
        await dispatch(handle, 'PATCH', `/api/events/${eventId}`, {
          headers: adminHeaders,
          json: { name: 'Renamed Closed' },
        })
      ).status,
    ).toBe(409);

    // Editing notes / crewNotes on a closed event remains allowed
    const notesOk = await dispatch(handle, 'PATCH', `/api/events/${eventId}`, {
      headers: adminHeaders,
      json: { notes: 'Post-show debrief', crewNotes: 'Left mic clip' },
    });
    expect(notesOk.status).toBe(200);
    expect(notesOk.json<{ event: { notes: string } }>().event.notes).toBe('Post-show debrief');
  });

  it('enforces admin-only revert to planned, incomplete pack checks, and opt-in unreturned bulk write-off', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Audio' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const locId = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        json: { name: 'Shop' },
      })
    ).json<{ location: { id: string } }>().location.id;
    const spkId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Speaker', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const cableId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'XLR 25ft', categoryId: catId, trackingMode: 'bulk' },
      })
    ).json<{ model: { id: string } }>().model.id;
    const u1Id = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: spkId },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    await dispatch(handle, 'PUT', '/api/bulk-stock', {
      headers: adminHeaders,
      json: { modelId: cableId, locationId: locId, quantity: 10 },
    });

    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Show A',
          startAt: '2026-08-01T10:00:00.000Z',
          endAt: '2026-08-01T20:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    const spkItemId = (
      await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
        headers: adminHeaders,
        json: { modelId: spkId, quantity: 2 },
      })
    ).json<{ item: { id: string } }>().item.id;
    const cableItemId = (
      await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
        headers: adminHeaders,
        json: { modelId: cableId, quantity: 4 },
      })
    ).json<{ item: { id: string } }>().item.id;

    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
          headers: adminHeaders,
          json: { targetStatus: 'packing' },
        })
      ).status,
    ).toBe(200);

    // Crew cannot revert Back to Planned
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
          headers: crewHeaders,
          json: { targetStatus: 'planned' },
        })
      ).status,
    ).toBe(403);

    // Pack 1 of 2 speakers and 3 of 4 cables
    const u1AssignId = (
      await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
        headers: adminHeaders,
        json: { unitId: u1Id, eventItemId: spkItemId, packed: true },
      })
    ).json<{ assignment: { id: string } }>().assignment.id;
    await dispatch(handle, 'PATCH', `/api/events/${evId}/items/${cableItemId}`, {
      headers: adminHeaders,
      json: { packedQuantity: 3 },
    });

    // packing -> packed reports both unassigned serialized demand and under-packed bulk
    const incompletePack = await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'packed' },
    });
    expect(incompletePack.status).toBe(409);
    const packInc = incompletePack.json<{
      error: {
        details: { incompleteItems: Array<{ kind: string; unitId?: string; modelId: string }> };
      };
    }>().error.details.incompleteItems;
    expect(packInc.some((i) => i.kind === 'unit' && !i.unitId && i.modelId === spkId)).toBe(true);
    expect(packInc.some((i) => i.kind === 'bulk' && i.modelId === cableId)).toBe(true);

    await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'packed', confirmIncomplete: true },
    });
    await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'on_site' },
    });

    // Return u1 and 1 of 3 packed cables, writing off the 2 unreturned bulk cables
    await dispatch(handle, 'PATCH', `/api/events/${evId}/assignments/${u1AssignId}`, {
      headers: adminHeaders,
      json: { returned: true },
    });
    await dispatch(handle, 'PATCH', `/api/events/${evId}/items/${cableItemId}`, {
      headers: adminHeaders,
      json: { returnedQuantity: 1 },
    });
    const closeRes = await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'returned', confirmIncomplete: true, deductUnreturnedBulk: true },
    });
    expect(closeRes.status).toBe(200);

    // Bulk stock is now 10 - (3 - 1) = 8
    const bulkAfter = (
      await dispatch(handle, 'GET', `/api/bulk-stock?modelId=${cableId}`, {
        headers: adminHeaders,
      })
    ).json<{ bulkStock: Array<{ quantity: number }> }>();
    expect(bulkAfter.bulkStock[0]?.quantity).toBe(8);
  });

  it('locks plan edits in packed state, rejects returnedQuantity > packedQuantity, and clears/clamps returns on reopen', async () => {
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
    const childId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: rxModelId, assetTag: '00011', parentUnitId: rackId, mountKind: 'mounted' },
      })
    ).json<{ unit: { id: string } }>().unit.id;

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
    const looseItemId = (
      await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
        headers: adminHeaders,
        json: { modelId: bulkModelId, quantity: 2 },
      })
    ).json<{ item: { id: string } }>().item.id;
    await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'packing' },
    });

    const rackAssignId = (
      await dispatch(handle, 'POST', `/api/events/${evId}/assignments`, {
        headers: crewHeaders,
        json: { unitId: rackId, packed: true },
      })
    ).json<{ assignment: { id: string } }>().assignment.id;
    await dispatch(handle, 'PATCH', `/api/events/${evId}/items/${looseItemId}`, {
      headers: crewHeaders,
      json: { packedQuantity: 2 },
    });
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
          headers: crewHeaders,
          json: { targetStatus: 'packed', confirmIncomplete: true },
        })
      ).status,
    ).toBe(200);

    // Plan mutations & container overrides are locked in packed state
    const lockedAdd = await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      json: { modelId: rxModelId, quantity: 1 },
    });
    expect(lockedAdd.status).toBe(409);
    expect(lockedAdd.json<{ error: { code: string } }>().error.code).toBe('plan_locked');
    expect(
      (
        await dispatch(handle, 'PUT', `/api/events/${evId}/container-overrides`, {
          headers: adminHeaders,
          json: { targetUnitId: childId, action: 'exclude' },
        })
      ).status,
    ).toBe(409);

    // Mark returned in packed state; returnedQuantity > packedQuantity rejected
    await dispatch(handle, 'PATCH', `/api/events/${evId}/assignments/${rackAssignId}`, {
      headers: crewHeaders,
      json: { returned: true },
    });
    expect(
      (
        await dispatch(handle, 'PATCH', `/api/events/${evId}/items/${looseItemId}`, {
          headers: crewHeaders,
          json: { returnedQuantity: 3 },
        })
      ).status,
    ).toBe(400);
    await dispatch(handle, 'PATCH', `/api/events/${evId}/items/${looseItemId}`, {
      headers: crewHeaders,
      json: { returnedQuantity: 2 },
    });

    // Reopen Packing -> unpacking clears returnedAt; reducing packedQuantity clamps returnedQuantity
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${evId}/transition`, {
          headers: crewHeaders,
          json: { targetStatus: 'packing' },
        })
      ).status,
    ).toBe(200);
    const unpacked = (
      await dispatch(handle, 'PATCH', `/api/events/${evId}/assignments/${rackAssignId}`, {
        headers: crewHeaders,
        json: { packed: false },
      })
    ).json<{ assignment: { packedAt: string | null; returnedAt: string | null } }>().assignment;
    expect(unpacked.packedAt).toBeNull();
    expect(unpacked.returnedAt).toBeNull();

    const reducedBulk = (
      await dispatch(handle, 'PATCH', `/api/events/${evId}/items/${looseItemId}`, {
        headers: crewHeaders,
        json: { packedQuantity: 1 },
      })
    ).json<{ item: { packedQuantity: number; returnedQuantity: number } }>().item;
    expect(reducedBulk.packedQuantity).toBe(1);
    expect(reducedBulk.returnedQuantity).toBe(1);
  });
});
