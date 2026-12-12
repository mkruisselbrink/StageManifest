// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for Event Patch Lists: multi-hop patch devices, Festival Base
 * uniqueness & inheritance, stereo-pair + shared-stand creation, act cloning,
 * event duplication, cross-act rollup sync, Two-Tier Cable Readiness suppression,
 * offline bundle inclusion, RBAC (`crew` read-only), `on_site` admin editing,
 * `returned` lock, and model soft-archive protection.
 */

import type {
  EventAct,
  EventInputPatch,
  EventOutputPatch,
  EventPatchDevice,
  EventPatchSheetPayload,
  EventReadinessReport,
} from '@stagemanifest/core';
import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-helpers.js';

describe('Event Patch Lists REST API & Integrations', () => {
  const getCtx = useTestServer();

  it('supports multi-hop devices, stereo pair + shared stand, Festival Base, clone act, rollup sync, Two-Tier Readiness, duplication, offline bundle, RBAC, and lifecycle rules', async () => {
    const { handle, adminHeaders, crewHeaders } = await getCtx();

    // 1. Seed categories & catalog models (mixer, stagebox, condenser mic, dynamic mic, stand, cables)
    const catMics = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: {
          name: 'Microphones',
          specSchemaKey: 'microphone',
          defaultTrackingMode: 'serialized',
        },
      })
    ).json<{ category: { id: string } }>().category.id;
    const catMixers = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: {
          name: 'Mixers',
          specSchemaKey: 'mixer_interface',
          defaultTrackingMode: 'serialized',
        },
      })
    ).json<{ category: { id: string } }>().category.id;
    const catStands = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Stands', specSchemaKey: 'stand', defaultTrackingMode: 'bulk' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const catCables = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Cables', specSchemaKey: 'cable', defaultTrackingMode: 'bulk' },
      })
    ).json<{ category: { id: string } }>().category.id;

    const mixerModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'Allen & Heath SQ-5',
          categoryId: catMixers,
          trackingMode: 'serialized',
          specs: { schemaVersion: 1, custom: {}, preampCount: 16, outputCount: 12 },
          ports: {
            schemaVersion: 1,
            items: [
              { direction: 'in', connector: 'xlr-3f', signal: 'audio-analog-mic-line', count: 16 },
              { direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 12 },
              {
                direction: 'bidirectional',
                connector: 'ethercon-f',
                signal: 'audio-digital-slink',
                count: 1,
              },
            ],
          },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    const stageboxModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'Allen & Heath DX168',
          categoryId: catMixers,
          trackingMode: 'serialized',
          specs: { schemaVersion: 1, custom: {}, preampCount: 16, outputCount: 8 },
          ports: {
            schemaVersion: 1,
            items: [
              { direction: 'in', connector: 'xlr-3f', signal: 'audio-analog-mic-line', count: 16 },
              { direction: 'out', connector: 'xlr-3m', signal: 'audio-analog-mic-line', count: 8 },
              {
                direction: 'bidirectional',
                connector: 'ethercon-f',
                signal: 'audio-digital-slink',
                count: 1,
              },
            ],
          },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    const condenserModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'Neumann KM 184',
          categoryId: catMics,
          trackingMode: 'serialized',
          specs: { schemaVersion: 1, custom: {}, micType: 'Condenser', phantomPowerRequired: true },
          requirements: { schemaVersion: 1, items: [{ kind: 'xlr-cable', quantity: 1 }] },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    const standModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'Manfrotto Extra-Tall Stand',
          categoryId: catStands,
          trackingMode: 'bulk',
          specs: { schemaVersion: 1, custom: {}, standType: 'extra_tall' },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    const xlrModelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'XLR 25 ft',
          categoryId: catCables,
          trackingMode: 'bulk',
          specs: {
            schemaVersion: 1,
            custom: {},
            interconnect: {
              lengthFt: 25,
              lengthM: null,
              signalTypes: ['audio-analog-mic-line'],
              endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
              endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
            },
          },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    await dispatch(handle, 'POST', '/api/bulk', {
      headers: adminHeaders,
      json: { modelId: standModelId, quantity: 4 },
    });
    await dispatch(handle, 'POST', '/api/bulk', {
      headers: adminHeaders,
      json: { modelId: xlrModelId, quantity: 8 },
    });

    // 2. Create Event
    const eventId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Civic Festival',
          venue: 'Main Plaza',
          startAt: '2026-08-10T18:00:00.000Z',
          endAt: '2026-08-10T23:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;

    // 3. Create Festival Base + verify duplicate festival_base returns 409
    const baseActRes = await dispatch(handle, 'POST', `/api/events/${eventId}/acts`, {
      headers: adminHeaders,
      json: { name: 'Festival House Base', actKind: 'festival_base' },
    });
    expect(baseActRes.status).toBe(201);
    const baseAct = baseActRes.json<{ act: EventAct }>().act;

    const dupBaseRes = await dispatch(handle, 'POST', `/api/events/${eventId}/acts`, {
      headers: adminHeaders,
      json: { name: 'Second Base', actKind: 'festival_base' },
    });
    expect(dupBaseRes.status).toBe(409);

    // Crew cannot create acts (403)
    const crewCreateAct = await dispatch(handle, 'POST', `/api/events/${eventId}/acts`, {
      headers: crewHeaders,
      json: { name: 'Unauthorized Act' },
    });
    expect(crewCreateAct.status).toBe(403);

    // 4. Add multi-hop Patch Devices: FOH SQ-5 + DX168 -> FOH SQ-5 (100ft trunk)
    const mixerDev = (
      await dispatch(handle, 'POST', `/api/events/${eventId}/patch-devices`, {
        headers: adminHeaders,
        json: { role: 'mixer', label: 'FOH SQ-5', modelId: mixerModelId },
      })
    ).json<{ device: EventPatchDevice }>().device;

    const dxDev = (
      await dispatch(handle, 'POST', `/api/events/${eventId}/patch-devices`, {
        headers: adminHeaders,
        json: {
          role: 'stagebox',
          label: 'DX168 Stagebox',
          modelId: stageboxModelId,
          upstreamDeviceId: mixerDev.id,
          upstreamStartChannel: 1,
          trunkLengthFt: 100,
        },
      })
    ).json<{ device: EventPatchDevice }>().device;

    // 5. Add stereo pair on Festival Base with shared stand + smart 48V auto-default from Neumann KM 184
    const stereoRes = await dispatch(
      handle,
      'POST',
      `/api/events/${eventId}/acts/${baseAct.id}/inputs`,
      {
        headers: adminHeaders,
        json: {
          sourceName: 'Orchestra Main',
          gearModelId: condenserModelId,
          standType: 'extra_tall',
          standNote: 'K&M Stereo Bar',
          entryDeviceId: dxDev.id,
          entryChannel: 1,
          cableLengthFt: 25,
          changeoverMode: 'shared_house',
          stereoPair: true,
          shareStandForStereo: true,
        },
      },
    );
    expect(stereoRes.status).toBe(201);
    const stereoRows = stereoRes.json<{ patches: EventInputPatch[] }>().patches;
    expect(stereoRows).toHaveLength(2);
    expect(stereoRows[0]!.sourceName).toBe('Orchestra Main L');
    expect(stereoRows[0]!.phantom48v).toBe(true); // auto-defaulted from KM 184!
    expect(stereoRows[1]!.sourceName).toBe('Orchestra Main R');
    expect(stereoRows[1]!.sharedStandWithPatchId).toBe(stereoRows[0]!.id);
    expect(stereoRows[1]!.entryChannel).toBe(2);

    // Add stereo output pair
    const outRes = await dispatch(
      handle,
      'POST',
      `/api/events/${eventId}/acts/${baseAct.id}/outputs`,
      {
        headers: adminHeaders,
        json: {
          busName: 'Main PA',
          mixerDeviceId: mixerDev.id,
          cableLengthFt: 25,
          stereoPair: true,
        },
      },
    );
    expect(outRes.status).toBe(201);
    expect(outRes.json<{ patches: EventOutputPatch[] }>().patches).toHaveLength(2);

    // 6. Create Act 1 + Clone into Act 2 (verifying sharedStandWithPatchId remapping)
    const act1 = (
      await dispatch(handle, 'POST', `/api/events/${eventId}/acts`, {
        headers: adminHeaders,
        json: { name: 'Act 1: Opener' },
      })
    ).json<{ act: EventAct }>().act;

    const act1Pair = (
      await dispatch(handle, 'POST', `/api/events/${eventId}/acts/${act1.id}/inputs`, {
        headers: adminHeaders,
        json: {
          sourceName: 'Acoustic',
          gearModelId: condenserModelId,
          standType: 'tall_boom',
          entryDeviceId: dxDev.id,
          entryChannel: 3,
          cableLengthFt: 25,
          stereoPair: true,
          shareStandForStereo: true,
        },
      })
    ).json<{ patches: EventInputPatch[] }>().patches;

    const cloneRes = await dispatch(
      handle,
      'POST',
      `/api/events/${eventId}/acts/${act1.id}/clone`,
      {
        headers: adminHeaders,
        json: { name: 'Act 2: Headliner' },
      },
    );
    expect(cloneRes.status).toBe(201);
    const act2 = cloneRes.json<{ act: EventAct }>().act;

    // 7. Fetch Patch Sheet as crew (read-only allowed!) & verify rollup + remapped sharedStandWithPatchId
    const sheetRes = await dispatch(handle, 'GET', `/api/events/${eventId}/patch-sheet`, {
      headers: crewHeaders,
    });
    expect(sheetRes.status).toBe(200);
    const sheet = sheetRes.json<EventPatchSheetPayload>();
    const act2Inputs = sheet.inputPatches.filter((p) => p.actId === act2.id);
    expect(act2Inputs).toHaveLength(2);
    expect(act2Inputs[1]!.sharedStandWithPatchId).toBe(act2Inputs[0]!.id);
    expect(act2Inputs[1]!.sharedStandWithPatchId).not.toBe(act1Pair[0]!.id);

    // Shared stand counts 1 extra_tall stand (not 2!)
    const extraTallRollup = sheet.rollup.standDemand.find((s) => s.standType === 'extra_tall')!;
    expect(extraTallRollup.peakNeededQty).toBe(1);

    // 8. Sync checked rollup items into Event Pack List
    const syncRes = await dispatch(handle, 'POST', `/api/events/${eventId}/patch-rollup/sync`, {
      headers: adminHeaders,
      json: {
        items: [
          { modelId: condenserModelId, quantityToAdd: 4 },
          { modelId: standModelId, quantityToAdd: 1 },
          { modelId: xlrModelId, quantityToAdd: 6 },
        ],
      },
    });
    expect(syncRes.status).toBe(200);
    expect(syncRes.json<{ syncedCount: number }>().syncedCount).toBe(3);

    // 9. Two-Tier Cable Readiness: xlr-cable count demand is superseded by Patch List runs!
    const readinessRes = await dispatch(handle, 'GET', `/api/events/${eventId}/readiness`, {
      headers: adminHeaders,
    });
    expect(readinessRes.status).toBe(200);
    const readinessBody = readinessRes.json<{
      readiness: EventReadinessReport;
      patchSummary: { supersededCableKinds: string[]; actCount: number };
    }>();
    expect(readinessBody.readiness.items.find((i) => i.kind === 'xlr-cable')).toBeUndefined();
    expect(readinessBody.patchSummary.supersededCableKinds).toContain('xlr-cable');
    expect(readinessBody.patchSummary.actCount).toBe(3);

    // 10. Offline venue bundle includes patch acts, devices, inputs, and outputs for crew
    const bundleRes = await dispatch(handle, 'GET', `/api/offline/event-bundle/${eventId}`, {
      headers: crewHeaders,
    });
    expect(bundleRes.status).toBe(200);
    const bundle = bundleRes.json<{
      acts: EventAct[];
      patchDevices: EventPatchDevice[];
      inputPatches: EventInputPatch[];
      outputPatches: EventOutputPatch[];
    }>();
    expect(bundle.acts).toHaveLength(3);
    expect(bundle.patchDevices).toHaveLength(2);
    expect(bundle.inputPatches.length).toBeGreaterThanOrEqual(6);
    expect(bundle.outputPatches).toHaveLength(2);

    // 11. Duplicate Event clones acts, devices (remapping upstream), and patches (remapping shared stand)
    const dupEventRes = await dispatch(handle, 'POST', `/api/events/${eventId}/duplicate`, {
      headers: adminHeaders,
      json: { name: 'Civic Festival Night 2' },
    });
    expect(dupEventRes.status).toBe(201);
    const dupEventId = dupEventRes.json<{ event: { id: string } }>().event.id;
    const dupSheet = (
      await dispatch(handle, 'GET', `/api/events/${dupEventId}/patch-sheet`, {
        headers: adminHeaders,
      })
    ).json<EventPatchSheetPayload>();
    expect(dupSheet.acts).toHaveLength(3);
    expect(dupSheet.devices).toHaveLength(2);
    const dupDx = dupSheet.devices.find((d) => d.role === 'stagebox')!;
    const dupMix = dupSheet.devices.find((d) => d.role === 'mixer')!;
    expect(dupDx.upstreamDeviceId).toBe(dupMix.id);
    expect(dupDx.upstreamDeviceId).not.toBe(mixerDev.id);

    // 12. Lifecycle mutability: transition to on_site -> admin CAN edit patch rows, CANNOT sync pack list
    for (const nextStatus of ['packing', 'packed', 'on_site'] as const) {
      const tr = await dispatch(handle, 'POST', `/api/events/${eventId}/transition`, {
        headers: adminHeaders,
        json: { targetStatus: nextStatus, confirmIncomplete: true },
      });
      expect(tr.status).toBe(200);
    }
    const onSiteEdit = await dispatch(
      handle,
      'PATCH',
      `/api/events/${eventId}/acts/${baseAct.id}/inputs/${stereoRows[0]!.id}`,
      { headers: adminHeaders, json: { notes: 'Moved 2 ft USR during soundcheck' } },
    );
    expect(onSiteEdit.status).toBe(200);

    const onSiteSync = await dispatch(handle, 'POST', `/api/events/${eventId}/patch-rollup/sync`, {
      headers: adminHeaders,
      json: { items: [{ modelId: standModelId, quantityToAdd: 1 }] },
    });
    expect(onSiteSync.status).toBe(409);

    // Transition to returned -> patch edits now return 409 event_closed
    const toReturned = await dispatch(handle, 'POST', `/api/events/${eventId}/transition`, {
      headers: adminHeaders,
      json: { targetStatus: 'returned', confirmIncomplete: true },
    });
    expect(toReturned.status).toBe(200);
    const returnedEdit = await dispatch(
      handle,
      'PATCH',
      `/api/events/${eventId}/acts/${baseAct.id}/inputs/${stereoRows[0]!.id}`,
      { headers: adminHeaders, json: { notes: 'Too late' } },
    );
    expect(returnedEdit.status).toBe(409);

    // 13. DELETE /api/models/:id archives (instead of failing/hard-deleting) a model used in a patch device
    const delModelRes = await dispatch(handle, 'DELETE', `/api/models/${stageboxModelId}`, {
      headers: adminHeaders,
    });
    expect(delModelRes.status).toBe(200);
    expect(delModelRes.json<{ archived: boolean }>().archived).toBe(true);
  });
});
