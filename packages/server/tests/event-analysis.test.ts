// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for event analysis & management routes: readiness solver,
 * requirement waivers, sweep-line conflicts, WebSpeakerSim `.wss-project.json`
 * export/import, cost-free offline venue bundles, event duplication, and event deletion.
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-ev-analysis-');

function makeValidWssSpeaker(id: string): string {
  return JSON.stringify({
    format: 'wss-speaker-v1',
    id,
    name: 'Test Speaker',
    manufacturer: 'EV',
    category: 'point-source',
    dimensionsMeters: { width: 0.36, height: 0.61, depth: 0.35 },
    acousticCenterOffset: { x: 0, y: 0, z: 0 },
    nominalDispersionDeg: { horizontal: 90, vertical: 60 },
    passbandHz: { low3dB: 55, high3dB: 20000 },
    sensitivity1W1mDbSpl: 98,
    maxContinuousSpl1mDb: 126,
    balloon: {
      frequenciesHz: [250, 1000, 4000],
      symmetry: 'axial',
      polarAnglesDeg: [0, 30, 60, 90, 180],
      meridianAnglesDeg: [0],
      onAxisMagDb: [-1, 0, -0.5],
      onAxisPhaseRad: [0, 0, 0],
      attenuationDb: new Array(15).fill(0),
    },
  });
}

describe('Event readiness, waivers, conflicts, WSS round-trip, offline bundles & delete', () => {
  it('computes readiness shortfalls and satisfies/restores them via requirement waivers', async () => {
    const { handle, adminHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Speakers', specSchemaKey: 'speaker' },
      })
    ).json<{ category: { id: string } }>().category.id;

    const spkModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'EV Everse 8',
          categoryId: catId,
          requirements: {
            schemaVersion: 1,
            items: [{ kind: 'speaker-stand', label: 'Speaker Stand', quantity: 1 }],
          },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Park Gig',
          startAt: '2026-09-01T10:00:00.000Z',
          endAt: '2026-09-01T18:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;

    await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      json: { modelId: spkModelId, quantity: 2 },
    });

    // Unmet requirement reported by readiness solver
    const r1 = await dispatch(handle, 'GET', `/api/events/${evId}/readiness`, {
      headers: adminHeaders,
    });
    expect(r1.status).toBe(200);
    const items1 = r1.json<{
      readiness: { items: Array<{ kind: string; rawNeeded: number; shortfall: number }> };
    }>().readiness.items;
    expect(items1.find((l) => l.kind === 'speaker-stand')).toMatchObject({
      rawNeeded: 2,
      shortfall: 2,
    });

    // Create waiver for 1, then update to 2 (house provides stands)
    const w1 = await dispatch(handle, 'PUT', `/api/events/${evId}/waivers/speaker-stand`, {
      headers: adminHeaders,
      json: { waivedQuantity: 1, reason: '1 house stand' },
    });
    expect(w1.status).toBe(200);
    expect(w1.json<{ waiver: { waivedQuantity: number } }>().waiver.waivedQuantity).toBe(1);

    const w2 = await dispatch(handle, 'PUT', `/api/events/${evId}/waivers/speaker-stand`, {
      headers: adminHeaders,
      json: { waivedQuantity: 2, reason: 'House provides both stands' },
    });
    expect(w2.status).toBe(200);
    expect(w2.json<{ waiver: { waivedQuantity: number; reason: string } }>().waiver).toMatchObject({
      waivedQuantity: 2,
      reason: 'House provides both stands',
    });

    const r2 = (
      await dispatch(handle, 'GET', `/api/events/${evId}/readiness`, { headers: adminHeaders })
    ).json<{ readiness: { items: Array<{ kind: string; shortfall: number }> } }>().readiness.items;
    expect(r2.find((l) => l.kind === 'speaker-stand')?.shortfall).toBe(0);

    // Deleting waiver restores shortfall
    expect(
      (
        await dispatch(handle, 'DELETE', `/api/events/${evId}/waivers/speaker-stand`, {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(204);
    const r3 = (
      await dispatch(handle, 'GET', `/api/events/${evId}/readiness`, { headers: adminHeaders })
    ).json<{ readiness: { items: Array<{ kind: string; shortfall: number }> } }>().readiness.items;
    expect(r3.find((l) => l.kind === 'speaker-stand')?.shortfall).toBe(2);

    // 404 on unknown event
    expect(
      (await dispatch(handle, 'GET', '/api/events/no-such-ev/readiness', { headers: adminHeaders }))
        .status,
    ).toBe(404);
    expect(
      (
        await dispatch(handle, 'PUT', '/api/events/no-such-ev/waivers/xlr', {
          headers: adminHeaders,
          json: { waivedQuantity: 1 },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await dispatch(handle, 'DELETE', '/api/events/no-such-ev/waivers/xlr', {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(404);
  });

  it('evaluates overlapping event conflicts via GET /api/events/:id/conflicts', async () => {
    const { handle, adminHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Mixers' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const mixerId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'SQ-5', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const unitId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: mixerId, assetTag: '00001' },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    const ev1Id = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Show 1',
          startAt: '2026-09-01T14:00:00.000Z',
          endAt: '2026-09-01T20:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    const ev2Id = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Show 2',
          startAt: '2026-09-01T16:00:00.000Z',
          endAt: '2026-09-01T22:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;

    await dispatch(handle, 'POST', `/api/events/${ev1Id}/items`, {
      headers: adminHeaders,
      json: { modelId: mixerId, quantity: 1, pinnedUnitId: unitId },
    });
    await dispatch(handle, 'POST', `/api/events/${ev2Id}/items`, {
      headers: adminHeaders,
      json: { modelId: mixerId, quantity: 1, pinnedUnitId: unitId, overrideConflict: true },
    });

    const confRes = await dispatch(handle, 'GET', `/api/events/${ev1Id}/conflicts`, {
      headers: adminHeaders,
    });
    expect(confRes.status).toBe(200);
    const conflicts = confRes.json<{ conflicts: Array<{ kind: string }> }>().conflicts;
    expect(conflicts.some((c) => c.kind === 'unit_double_booked')).toBe(true);
    expect(conflicts.some((c) => c.kind === 'model_stock_shortfall')).toBe(true);

    expect(
      (await dispatch(handle, 'GET', '/api/events/missing/conflicts', { headers: adminHeaders }))
        .status,
    ).toBe(404);
  });

  it('exports and imports WebSpeakerSim projects including attached speaker profiles and mapping overrides', async () => {
    const { handle, adminHeaders, uploadHeaders } = await setupServer();

    const spkCatId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Speakers', specSchemaKey: 'speaker' },
      })
    ).json<{ category: { id: string } }>().category.id;

    const mainModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'EV Everse 8',
          categoryId: spkCatId,
          wssBuiltinSpeakerId: 'ev-everse-8',
          specs: { schemaVersion: 1, role: 'main', custom: {} },
        },
      })
    ).json<{ model: { id: string } }>().model.id;
    const monModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'Floor Wedge',
          categoryId: spkCatId,
          specs: { schemaVersion: 1, role: 'monitor', custom: {} },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    // Upload valid wss_speaker JSON attachment on mainModelId
    const attRes = await dispatch(
      handle,
      'POST',
      `/api/models/${mainModelId}/attachments?kind=wss_speaker&filename=ev8.wss-speaker.json`,
      {
        headers: uploadHeaders('admin', 'application/json'),
        body: makeValidWssSpeaker('ev-everse-8'),
      },
    );
    expect(attRes.status).toBe(201);

    const srcEvId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Export Show',
          startAt: '2026-09-10T18:00:00.000Z',
          endAt: '2026-09-10T22:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    await dispatch(handle, 'POST', `/api/events/${srcEvId}/items`, {
      headers: adminHeaders,
      json: { modelId: mainModelId, quantity: 2 },
    });
    await dispatch(handle, 'POST', `/api/events/${srcEvId}/items`, {
      headers: adminHeaders,
      json: { modelId: monModelId, quantity: 1 },
    });

    const expDefault = await dispatch(handle, 'GET', `/api/events/${srcEvId}/wss-export`, {
      headers: adminHeaders,
    });
    expect(expDefault.status).toBe(200);
    const projDefault = expDefault.json<{
      bundle: { scene: { pointSources: Array<{ speakerId: string; mirrorLeftRight?: boolean }> } };
      json: string;
      skippedSpeakers: Array<{ modelId: string; reason: string }>;
    }>();
    expect(projDefault.bundle.scene.pointSources).toHaveLength(1);
    expect(projDefault.bundle.scene.pointSources[0]).toMatchObject({
      speakerId: 'ev-everse-8',
      mirrorLeftRight: true,
    });
    expect(projDefault.skippedSpeakers.some((s) => s.reason === 'monitor_excluded')).toBe(true);

    const expWithMonitors = await dispatch(
      handle,
      'GET',
      `/api/events/${srcEvId}/wss-export?includeMonitors=true`,
      { headers: adminHeaders },
    );
    expect(expWithMonitors.status).toBe(200);

    // Import into a second event with both auto-mapped (from exported WSS JSON) and explicit/unmapped speakers
    const dstEvId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Import Show',
          startAt: '2026-09-12T18:00:00.000Z',
          endAt: '2026-09-12T22:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;

    // Missing projectJson -> 400
    expect(
      (
        await dispatch(handle, 'POST', `/api/events/${dstEvId}/wss-import`, {
          headers: adminHeaders,
          json: {},
        })
      ).status,
    ).toBe(400);

    const exportedParsed = JSON.parse(projDefault.json) as {
      scene: { name: string; pointSources: Array<Record<string, unknown>> };
    };
    exportedParsed.scene.name = 'Hall Plot';
    exportedParsed.scene.pointSources.push(
      {
        id: 'ps-wedge',
        name: 'Wedge',
        speakerId: 'custom-wedge',
        dspGroupId: 'grp-fills',
        position: { x: 0, y: 0, z: 0 },
        orientation: { azimuthDeg: 0, tiltDeg: 0, rollDeg: 0 },
        mirrorLeftRight: false,
        trimGainDb: 0,
        trimDelayMs: 0,
        invertPolarity: false,
        muted: false,
      },
      {
        id: 'ps-unk',
        name: 'Sub',
        speakerId: 'unknown-sub',
        dspGroupId: 'grp-subs',
        position: { x: 0, y: 0, z: 0 },
        orientation: { azimuthDeg: 0, tiltDeg: 0, rollDeg: 0 },
        mirrorLeftRight: false,
        trimGainDb: 0,
        trimDelayMs: 0,
        invertPolarity: false,
        muted: false,
      },
    );
    const impRes = await dispatch(handle, 'POST', `/api/events/${dstEvId}/wss-import`, {
      headers: adminHeaders,
      json: {
        projectJson: JSON.stringify(exportedParsed),
        mapping: { 'custom-wedge': monModelId },
      },
    });
    expect(impRes.status).toBe(200);
    const impBody = impRes.json<{
      projectName: string;
      added: Array<{ speakerId: string; modelId: string; quantity: number }>;
      unmapped: Array<{ speakerId: string; quantity: number }>;
    }>();
    expect(impBody.projectName).toBe('Hall Plot');
    expect(impBody.added).toEqual(
      expect.arrayContaining([
        { speakerId: 'ev-everse-8', modelId: mainModelId, quantity: 2 },
        { speakerId: 'custom-wedge', modelId: monModelId, quantity: 1 },
      ]),
    );
    expect(impBody.unmapped).toEqual([{ speakerId: 'unknown-sub', quantity: 1 }]);
  });

  it('serves cost-free offline venue bundles excluding receipts, duplicates events, and supports DELETE /api/events/:id', async () => {
    const { handle, adminHeaders, crewHeaders, uploadHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Speakers' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'EV Everse 8', categoryId: catId, defaultReplacementCostCents: 79900 },
      })
    ).json<{ model: { id: string } }>().model.id;
    const unitId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: {
          modelId,
          assetTag: '00001',
          purchaseCostCents: 74900,
          orderNumber: 'ORD-100',
          purchaseDate: '2026-01-10',
        },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    // Upload a manual PDF and an admin-only receipt on the model/unit
    await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=manual_pdf&filename=manual.pdf`,
      { headers: uploadHeaders('admin'), body: Buffer.from('%PDF-1.4\nmanual') },
    );
    await dispatch(
      handle,
      'POST',
      `/api/units/${unitId}/attachments?kind=receipt&filename=invoice.pdf`,
      { headers: uploadHeaders('admin'), body: Buffer.from('%PDF-1.4\nsecret') },
    );

    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Venue Show',
          startAt: '2026-09-20T18:00:00.000Z',
          endAt: '2026-09-20T22:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      json: { modelId, quantity: 1, pinnedUnitId: unitId },
    });

    // Offline event bundle must strip all costs/order metadata even for admin, and omit receipts
    const bundleRes = await dispatch(handle, 'GET', `/api/offline/event-bundle/${evId}`, {
      headers: adminHeaders,
    });
    expect(bundleRes.status).toBe(200);
    const bundle = bundleRes.json<{
      event: { id: string };
      models: Array<{ id: string; defaultReplacementCostCents: number | null }>;
      units: Array<{
        id: string;
        purchaseCostCents: number | null;
        orderNumber: string | null;
        purchaseDate: string | null;
      }>;
      attachments: Array<{ kind: string; filename: string }>;
    }>();
    expect(bundle.event.id).toBe(evId);
    expect(bundle.models[0]!.defaultReplacementCostCents).toBeNull();
    expect(bundle.units[0]!.purchaseCostCents).toBeNull();
    expect(bundle.units[0]!.orderNumber).toBeNull();
    expect(bundle.units[0]!.purchaseDate).toBeNull();
    expect(bundle.attachments.map((a) => a.kind)).toEqual(['manual_pdf']);

    expect(
      (
        await dispatch(handle, 'GET', '/api/offline/event-bundle/no-such-ev', {
          headers: adminHeaders,
        })
      ).status,
    ).toBe(404);

    // Duplicate event copies items into a fresh planned event
    const dupRes = await dispatch(handle, 'POST', `/api/events/${evId}/duplicate`, {
      headers: adminHeaders,
      json: { name: 'Venue Show Night 2' },
    });
    expect(dupRes.status).toBe(201);
    const dupId = dupRes.json<{ event: { id: string; name: string; status: string } }>().event.id;

    // DELETE /api/events/:id requires events:plan_write (crew -> 403, admin -> 204, repeat -> 404)
    expect(
      (await dispatch(handle, 'DELETE', `/api/events/${dupId}`, { headers: crewHeaders })).status,
    ).toBe(403);
    expect(
      (await dispatch(handle, 'DELETE', `/api/events/${dupId}`, { headers: adminHeaders })).status,
    ).toBe(204);
    expect(
      (await dispatch(handle, 'GET', `/api/events/${dupId}`, { headers: adminHeaders })).status,
    ).toBe(404);
    expect(
      (await dispatch(handle, 'DELETE', `/api/events/${dupId}`, { headers: adminHeaders })).status,
    ).toBe(404);
  });
});
