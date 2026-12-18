// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for Transactional Model Merge & Targeted Bulk Edit:
 * - Transactional Model Merge (`GET /api/models/:id/merge-preview`, `POST /api/models/:id/merge`)
 * - Targeted Bulk Edit (`POST /api/units/bulk-edit`, `POST /api/models/bulk-edit`)
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-merge-bulk-');

describe('Transactional Model Merge & Targeted Bulk Edit', () => {
  it('previews and atomically merges serialized models, repoints all references, fills blank specs, and deletes source', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const micCat = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: {
          name: 'Microphones',
          specSchemaKey: 'microphone',
          defaultTrackingMode: 'serialized',
          defaultPorts: {
            schemaVersion: 1,
            items: [
              {
                direction: 'out',
                connector: 'xlr-3m',
                signal: 'audio-analog-mic-line',
                count: 1,
              },
            ],
          },
        },
      })
    ).json<{ category: { id: string } }>().category;

    const srcRes = await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      json: {
        name: 'Shure SM58 (Dup)',
        categoryId: micCat.id,
        trackingMode: 'serialized',
        weightGrams: 298,
        defaultReplacementCostCents: 9900,
        notes: 'Source note',
        specs: { schemaVersion: 1, micType: 'Dynamic', custom: { impedance: '150 Ohm' } },
      },
    });
    expect(srcRes.status).toBe(201);
    const srcId = srcRes.json<{ model: { id: string } }>().model.id;

    const tgtRes = await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      json: {
        name: 'Shure SM58',
        categoryId: micCat.id,
        trackingMode: 'serialized',
      },
    });
    expect(tgtRes.status).toBe(201);
    const tgtId = tgtRes.json<{ model: { id: string } }>().model.id;

    const bulkModelRes = await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      json: { name: 'XLR 25ft', categoryId: micCat.id, trackingMode: 'bulk' },
    });
    const bulkModelId = bulkModelRes.json<{ model: { id: string } }>().model.id;

    // Create a unit on source model
    const unitRes = await dispatch(handle, 'POST', '/api/units', {
      headers: adminHeaders,
      json: { modelId: srcId, name: 'Vocal 1' },
    });
    expect(unitRes.status).toBe(201);
    const unitId = unitRes.json<{ unit: { id: string } }>().unit.id;

    // Create an event + item + act + input patch + stage plot referencing source model
    const evRes = await dispatch(handle, 'POST', '/api/events', {
      headers: adminHeaders,
      json: {
        name: 'Merge Test Gig',
        startAt: '2026-10-01T18:00:00.000Z',
        endAt: '2026-10-01T23:00:00.000Z',
      },
    });
    const eventId = evRes.json<{ event: { id: string } }>().event.id;
    await dispatch(handle, 'POST', `/api/events/${eventId}/items`, {
      headers: adminHeaders,
      json: { modelId: srcId, quantity: 1 },
    });
    const actRes = await dispatch(handle, 'POST', `/api/events/${eventId}/acts`, {
      headers: adminHeaders,
      json: { name: 'Main Set', actKind: 'act' },
    });
    const actId = actRes.json<{ act: { id: string } }>().act.id;
    await dispatch(handle, 'POST', `/api/events/${eventId}/acts/${actId}/inputs`, {
      headers: adminHeaders,
      json: { channelNumber: 1, sourceName: 'Lead Vox', gearModelId: srcId },
    });
    const plotPut = await dispatch(
      handle,
      'PUT',
      `/api/events/${eventId}/acts/${actId}/stage-plot`,
      {
        headers: adminHeaders,
        json: {
          nodes: [
            {
              id: 'n1',
              kind: 'input',
              label: 'Lead Vox',
              xFt: 10,
              yFt: 8,
              elevationFt: 5,
              modelId: srcId,
            },
          ],
          cableRuns: [],
          powerDrops: [],
        },
      },
    );
    expect(plotPut.status).toBe(200);

    // Crew forbidden
    expect(
      (
        await dispatch(handle, 'GET', `/api/models/${srcId}/merge-preview?targetId=${tgtId}`, {
          headers: crewHeaders,
        })
      ).status,
    ).toBe(403);

    // Incompatible tracking mode blocked
    expect(
      (
        await dispatch(
          handle,
          'GET',
          `/api/models/${srcId}/merge-preview?targetId=${bulkModelId}`,
          { headers: adminHeaders },
        )
      ).status,
    ).toBe(400);

    // Preview impact
    const prevRes = await dispatch(
      handle,
      'GET',
      `/api/models/${srcId}/merge-preview?targetId=${tgtId}`,
      { headers: adminHeaders },
    );
    expect(prevRes.status).toBe(200);
    const preview = prevRes.json<{
      preview: {
        counts: {
          assetUnits: number;
          eventItems: number;
          inputPatches: number;
          stagePlotRefs: number;
        };
        blankFieldsToFill: Array<{ field: string }>;
      };
    }>().preview;
    expect(preview.counts.assetUnits).toBe(1);
    expect(preview.counts.eventItems).toBe(1);
    expect(preview.counts.inputPatches).toBe(1);
    expect(preview.counts.stagePlotRefs).toBe(1);
    expect(preview.blankFieldsToFill.some((f) => f.field === 'weightGrams')).toBe(true);
    expect(preview.blankFieldsToFill.some((f) => f.field === 'specs.micType')).toBe(true);

    // Execute merge with fillBlankSpecs=true
    const mergeRes = await dispatch(handle, 'POST', `/api/models/${srcId}/merge`, {
      headers: adminHeaders,
      json: { targetModelId: tgtId, fillBlankSpecs: true },
    });
    expect(mergeRes.status).toBe(200);
    const mergedTarget = mergeRes.json<{
      targetModel: { weightGrams: number; notes: string; specs: { micType?: string } };
    }>().targetModel;
    expect(mergedTarget.weightGrams).toBe(298);
    expect(mergedTarget.notes).toBe('Source note');
    expect(mergedTarget.specs.micType).toBe('Dynamic');

    // Source model deleted, unit repointed to target
    expect(
      (await dispatch(handle, 'GET', `/api/models/${srcId}`, { headers: adminHeaders })).status,
    ).toBe(404);
    const unitAfter = (
      await dispatch(handle, 'GET', `/api/units/${unitId}`, { headers: adminHeaders })
    ).json<{ unit: { modelId: string } }>().unit;
    expect(unitAfter.modelId).toBe(tgtId);

    // Stage plot node repointed
    const plotsAfter = (
      await dispatch(handle, 'GET', `/api/events/${eventId}/stage-plots`, {
        headers: adminHeaders,
      })
    ).json<{ plots: Array<{ nodes: { items: Array<{ modelId?: string }> } }> }>().plots;
    expect(plotsAfter[0]!.nodes.items[0]!.modelId).toBe(tgtId);
  });

  it('sums co-located bulk pools during bulk model merge and supports /api/units/bulk-edit & /api/models/bulk-edit', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const micCat = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: {
          name: 'Microphones',
          specSchemaKey: 'microphone',
          defaultTrackingMode: 'serialized',
          defaultPorts: {
            schemaVersion: 1,
            items: [
              {
                direction: 'out',
                connector: 'xlr-3m',
                signal: 'audio-analog-mic-line',
                count: 1,
              },
            ],
          },
        },
      })
    ).json<{ category: { id: string } }>().category;
    const cableCat = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Cables', specSchemaKey: 'cable', defaultTrackingMode: 'bulk' },
      })
    ).json<{ category: { id: string } }>().category;
    const locRes = await dispatch(handle, 'POST', '/api/locations', {
      headers: adminHeaders,
      json: { name: 'Main Shop' },
    });
    const locId = locRes.json<{ location: { id: string } }>().location.id;

    const b1 = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'XLR 25ft (Dup)', categoryId: cableCat.id, trackingMode: 'bulk' },
      })
    ).json<{ model: { id: string } }>().model.id;
    const b2 = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'XLR 25ft', categoryId: cableCat.id, trackingMode: 'bulk' },
      })
    ).json<{ model: { id: string } }>().model.id;

    const bs1 = await dispatch(handle, 'PUT', '/api/bulk-stock', {
      headers: adminHeaders,
      json: { modelId: b1, locationId: locId, quantity: 4 },
    });
    expect(bs1.status).toBe(200);
    const bs2 = await dispatch(handle, 'PUT', '/api/bulk-stock', {
      headers: adminHeaders,
      json: { modelId: b2, locationId: locId, quantity: 6 },
    });
    expect(bs2.status).toBe(200);

    const mergeBulk = await dispatch(handle, 'POST', `/api/models/${b1}/merge`, {
      headers: adminHeaders,
      json: { targetModelId: b2 },
    });
    expect(mergeBulk.status).toBe(200);
    expect(
      mergeBulk.json<{ summary: { coLocatedBulkPools: number } }>().summary.coLocatedBulkPools,
    ).toBe(1);
    const pools = (
      await dispatch(handle, 'GET', `/api/bulk-stock?modelId=${b2}`, { headers: adminHeaders })
    ).json<{ bulkStock: Array<{ quantity: number }> }>().bulkStock;
    expect(pools.length).toBe(1);
    expect(pools[0]!.quantity).toBe(10);

    // Bulk edit units
    const mRes = await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      json: { name: 'Shure ULXD4', categoryId: micCat.id, trackingMode: 'serialized' },
    });
    const mId = mRes.json<{ model: { id: string } }>().model.id;
    const u1 = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: mId, name: 'RX 1' },
      })
    ).json<{ unit: { id: string } }>().unit.id;
    const u2 = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: mId, name: 'RX 2' },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    expect(
      (
        await dispatch(handle, 'POST', '/api/units/bulk-edit', {
          headers: crewHeaders,
          json: { unitIds: [u1], status: 'needs_repair' },
        })
      ).status,
    ).toBe(403);

    const bulkUnitRes = await dispatch(handle, 'POST', '/api/units/bulk-edit', {
      headers: adminHeaders,
      json: {
        unitIds: [u1, u2],
        status: 'needs_repair',
        specOverridesPatch: { rfBand: 'G57', custom: { firmware: '2.5.1' } },
        appendNote: 'Bench tested',
      },
    });
    expect(bulkUnitRes.status).toBe(200);
    const updatedUnits = bulkUnitRes.json<{
      updatedCount: number;
      units: Array<{ status: string; notes: string; specOverrides: Record<string, unknown> }>;
    }>();
    expect(updatedUnits.updatedCount).toBe(2);
    expect(updatedUnits.units[0]!.status).toBe('needs_repair');
    expect(updatedUnits.units[0]!.specOverrides.rfBand).toBe('G57');
    expect(updatedUnits.units[0]!.notes).toContain('Bench tested');

    // Bulk edit models + applyCategoryDefaultPorts
    const unported = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'Unported Mic',
          categoryId: cableCat.id,
          trackingMode: 'serialized',
          ports: { schemaVersion: 1, items: [] },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    const bulkModelRes = await dispatch(handle, 'POST', '/api/models/bulk-edit', {
      headers: adminHeaders,
      json: {
        modelIds: [unported],
        categoryId: micCat.id,
        applyCategoryDefaultPorts: true,
      },
    });
    expect(bulkModelRes.status).toBe(200);
    const bulkModelJson = bulkModelRes.json<{
      updatedCount: number;
      portsAppliedCount: number;
      models: Array<{ categoryId: string; ports: { items: unknown[] } }>;
    }>();
    expect(bulkModelJson.updatedCount).toBe(1);
    expect(bulkModelJson.portsAppliedCount).toBe(1);
    expect(bulkModelJson.models[0]!.categoryId).toBe(micCat.id);
    expect(bulkModelJson.models[0]!.ports.items.length).toBeGreaterThan(0);
  });
});
