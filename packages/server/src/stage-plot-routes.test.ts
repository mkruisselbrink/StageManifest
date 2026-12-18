// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Integration tests for Stage Plot CRUD, live Patch List length auto-sync, AC power verification, WSS import, and crew RBAC. */

import { createGoldenWssProjectTemplate } from '@stagemanifest/core';
import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

describe('stage-plot REST routes & bi-directional Patch List sync', () => {
  const getCtx = useTestServer();

  it('saves stage plots, auto-syncs 3D routed lengths to linked Patch List rows, verifies AC power, imports WSS speakers, and enforces crew RBAC', async () => {
    const { handle, adminHeaders, crewHeaders } = await getCtx();

    const evRes = await dispatch(handle, 'POST', '/api/events', {
      headers: adminHeaders,
      json: {
        name: 'Symphony Gala',
        startAt: '2026-10-01T18:00:00.000Z',
        endAt: '2026-10-01T23:00:00.000Z',
      },
    });
    expect(evRes.status).toBe(201);
    const eventId = evRes.json<{ event: { id: string } }>().event.id;

    const actRes = await dispatch(handle, 'POST', `/api/events/${eventId}/acts`, {
      headers: adminHeaders,
      json: { name: 'Main Set', actKind: 'act' },
    });
    expect(actRes.status).toBe(201);
    const actId = actRes.json<{ act: { id: string } }>().act.id;

    const inpRes = await dispatch(handle, 'POST', `/api/events/${eventId}/acts/${actId}/inputs`, {
      headers: adminHeaders,
      json: {
        channelNumber: 1,
        sourceName: 'Mains L',
        standType: 'extra_tall',
        cableLengthFt: 10,
      },
    });
    expect(inpRes.status).toBe(201);
    const inputPatchId = inpRes.json<{ patches: { id: string }[] }>().patches[0]!.id;

    const plotPayload = {
      widthFt: 36,
      depthFt: 24,
      fohDepthFt: 20,
      displayUnit: 'ft',
      gridSizeFt: 2,
      nodes: [
        {
          id: 'n-mains',
          kind: 'station',
          label: 'Mains Tree',
          xFt: 18,
          yFt: 16,
          elevationFt: 10,
          inputPatchIds: [inputPatchId],
        },
        {
          id: 'n-foh',
          kind: 'device',
          label: 'FOH Mixer',
          xFt: 18,
          yFt: 36,
          elevationFt: 3,
          manualPowerWatts: 1800,
        },
      ],
      powerDrops: [
        {
          id: 'drop-foh',
          label: 'FOH 20A',
          xFt: 14,
          yFt: 36,
          voltage: 120,
          breakerAmps: 20,
          connectorType: 'nema-5-15-f',
          outletCount: 2,
        },
      ],
      cableRuns: [
        {
          id: 'run-mains-l',
          kind: 'signal',
          label: 'Mains L',
          fromEndpoint: { kind: 'node', id: 'n-mains' },
          toEndpoint: { kind: 'node', id: 'n-foh' },
          waypoints: [],
          verticalExtraFt: 0,
          slackPercent: 10,
          slackFt: 2,
          signalType: 'audio-analog-mic-line',
          linkedInputPatchId: inputPatchId,
          cordOwner: 'ours',
        },
        {
          id: 'run-foh-pwr',
          kind: 'power',
          label: 'FOH Power',
          fromEndpoint: { kind: 'power_drop', id: 'drop-foh' },
          toEndpoint: { kind: 'node', id: 'n-foh' },
          waypoints: [],
          verticalExtraFt: 0,
          slackPercent: 0,
          slackFt: 2,
          signalType: 'power-ac',
          cordOwner: 'venue',
        },
      ],
    };

    // Crew cannot mutate Stage Plots
    const crewPut = await dispatch(
      handle,
      'PUT',
      `/api/events/${eventId}/acts/${actId}/stage-plot`,
      { headers: crewHeaders, json: plotPayload },
    );
    expect(crewPut.status).toBe(403);

    // Admin saves Stage Plot
    const putRes = await dispatch(
      handle,
      'PUT',
      `/api/events/${eventId}/acts/${actId}/stage-plot`,
      { headers: adminHeaders, json: plotPayload },
    );
    expect(putRes.status).toBe(200);
    const putBody = putRes.json<{
      verification: { circuits: { totalWatts: number; status: string }[] };
    }>();
    expect(putBody.verification.circuits).toHaveLength(1);
    expect(putBody.verification.circuits[0]!.totalWatts).toBe(1800);
    expect(putBody.verification.circuits[0]!.status).toBe('ok');

    // Crew can read Stage Plots
    const crewGet = await dispatch(handle, 'GET', `/api/events/${eventId}/stage-plots`, {
      headers: crewHeaders,
    });
    expect(crewGet.status).toBe(200);

    // Verify bi-directional sync updated Patch List row cableLengthFt
    // Horiz = 20ft + Vert = (10+3=13ft) = 33ft raw; slack = 3.3 + 2 = 5.3ft; total = 38.3ft -> ceil 39ft
    const patchRes = await dispatch(handle, 'GET', `/api/events/${eventId}/patch-sheet`, {
      headers: adminHeaders,
    });
    expect(patchRes.status).toBe(200);
    const sheet = patchRes.json<{
      inputPatches: { id: string; cableLengthFt: number | null }[];
    }>();
    expect(sheet.inputPatches.find((p) => p.id === inputPatchId)?.cableLengthFt).toBe(39);

    // Import speaker positions from .wss-project.json
    const wssBase = createGoldenWssProjectTemplate('sc-1', 'Symphony', '2026-10-01T00:00:00.000Z');
    const wssBundle = {
      ...wssBase,
      scene: {
        ...wssBase.scene,
        pointSources: [
          {
            id: 'ps-main',
            name: 'Main Top',
            speakerId: 'builtin-top-12-90x60',
            dspGroupId: 'dsp-1',
            position: { x: 4, y: 0.5, z: 2.2 },
            orientation: { azimuthDeg: -10, tiltDeg: 0, rollDeg: 0 },
            mirrorLeftRight: true,
            trimGainDb: 0,
            trimDelayMs: 0,
            invertPolarity: false,
            muted: false,
          },
        ],
      },
    };
    const wssRes = await dispatch(
      handle,
      'POST',
      `/api/events/${eventId}/acts/${actId}/stage-plot/import-wss`,
      { headers: adminHeaders, json: { projectJson: JSON.stringify(wssBundle) } },
    );
    expect(wssRes.status).toBe(200);
    expect(wssRes.json<{ importedCount: number }>().importedCount).toBe(2);

    // Readiness & Offline Bundle include stage plot data
    const readyRes = await dispatch(handle, 'GET', `/api/events/${eventId}/readiness`, {
      headers: adminHeaders,
    });
    expect(readyRes.status).toBe(200);
    expect(
      readyRes.json<{ stagePlotSummary: { plotCount: number } }>().stagePlotSummary.plotCount,
    ).toBe(1);

    const offlineRes = await dispatch(handle, 'GET', `/api/offline/event-bundle/${eventId}`, {
      headers: adminHeaders,
    });
    expect(offlineRes.status).toBe(200);
    expect(offlineRes.json<{ stagePlots: unknown[] }>().stagePlots).toHaveLength(1);
  });

  it('does not overwrite device trunkLengthFt when saving a built_in cordOwner run', async () => {
    const { handle, adminHeaders } = await getCtx();

    const evRes = await dispatch(handle, 'POST', '/api/events', {
      headers: adminHeaders,
      json: {
        name: 'Cat Box Built-In Test',
        startAt: '2026-10-02T18:00:00.000Z',
        endAt: '2026-10-02T23:00:00.000Z',
      },
    });
    const eventId = evRes.json<{ event: { id: string } }>().event.id;
    const actRes = await dispatch(handle, 'POST', `/api/events/${eventId}/acts`, {
      headers: adminHeaders,
      json: { name: 'Main Set', actKind: 'act' },
    });
    const actId = actRes.json<{ act: { id: string } }>().act.id;

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Snakes', specSchemaKey: 'cable' },
      })
    ).json<{ category: { id: string } }>().category.id;

    const modelRes = await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      json: {
        categoryId: catId,
        manufacturer: 'SoundTools',
        name: 'CAT Tails',
        trackingMode: 'serialized',
      },
    });
    expect(modelRes.status).toBe(201);
    const modelId = modelRes.json<{ model: { id: string } }>().model.id;

    const devRes = await dispatch(handle, 'POST', `/api/events/${eventId}/patch-devices`, {
      headers: adminHeaders,
      json: { label: 'CAT Tails 1', role: 'subsnake', modelId, trunkLengthFt: 3 },
    });
    expect(devRes.status).toBe(201);
    const deviceId = devRes.json<{ device: { id: string } }>().device.id;

    const putRes = await dispatch(
      handle,
      'PUT',
      `/api/events/${eventId}/acts/${actId}/stage-plot`,
      {
        headers: adminHeaders,
        json: {
          widthFt: 30,
          depthFt: 20,
          fohDepthFt: 20,
          displayUnit: 'ft',
          gridSizeFt: 2,
          nodes: [
            {
              id: 'n-box',
              kind: 'device',
              label: 'CAT Box',
              xFt: 10,
              yFt: 8,
              patchDeviceId: deviceId,
            },
            { id: 'n-mix', kind: 'device', label: 'Mixer', xFt: 15, yFt: 34 },
          ],
          powerDrops: [],
          cableRuns: [
            {
              id: 'run-built-in',
              kind: 'signal',
              label: 'Built-in Fanout',
              fromEndpoint: { kind: 'node', id: 'n-box' },
              toEndpoint: { kind: 'node', id: 'n-mix' },
              waypoints: [],
              verticalExtraFt: 0,
              slackPercent: 10,
              slackFt: 2,
              signalType: 'audio-analog-mic-line',
              linkedDeviceId: deviceId,
              cordOwner: 'built_in',
            },
          ],
        },
      },
    );
    expect(putRes.status).toBe(200);

    const sheetRes = await dispatch(handle, 'GET', `/api/events/${eventId}/patch-sheet`, {
      headers: adminHeaders,
    });
    expect(sheetRes.status).toBe(200);
    const dev = sheetRes
      .json<{ devices: { id: string; trunkLengthFt: number | null }[] }>()
      .devices.find((d) => d.id === deviceId);
    expect(dev?.trunkLengthFt).toBe(3);
  });
});
