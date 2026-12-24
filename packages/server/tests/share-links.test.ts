// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for Shareable & Revocable Read-Only Links:
 * - Admin CRUD & RBAC on `/api/share-links*`
 * - Public unauthenticated `GET /api/share/:token` with `Cache-Control: no-store`
 * - Strict server-side redaction (costs, serials, notes, single-act isolation)
 * - Bot vs human access logging and instant `410 Gone` on revoke or expiry
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-share-links-');

describe('Shareable & Revocable Read-Only Links', () => {
  it('enforces redaction, single-act isolation, Cache-Control: no-store, bot-aware usage tracking, and 410 on revoke', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const cat = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: {
          name: 'Microphones',
          specSchemaKey: 'microphone',
          defaultTrackingMode: 'serialized',
        },
      })
    ).json<{ category: { id: string } }>().category;
    const model = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'Shure SM58',
          categoryId: cat.id,
          trackingMode: 'serialized',
          defaultReplacementCostCents: 9900,
          notes: 'Secret model note',
        },
      })
    ).json<{ model: { id: string } }>().model;
    await dispatch(handle, 'POST', '/api/units', {
      headers: adminHeaders,
      json: {
        modelId: model.id,
        name: 'Mic 1',
        serial: 'SECRET-SN-001',
        purchaseCostCents: 8900,
        notes: 'Secret unit note',
      },
    });

    // Crew cannot create or list share links
    expect(
      (await dispatch(handle, 'GET', '/api/share-links', { headers: crewHeaders })).status,
    ).toBe(403);

    // Create redacted filtered_assets share link (costs/serials/notes OFF by default)
    const createAssets = await dispatch(handle, 'POST', '/api/share-links', {
      headers: adminHeaders,
      json: {
        label: 'Client Mic List',
        targetKind: 'filtered_assets',
        scope: { detailLevel: 'units', categoryId: cat.id, q: 'Mic 1' },
      },
    });
    expect(createAssets.status).toBe(201);
    const assetsLink = createAssets.json<{
      shareLink: { id: string; token: string; status: string };
    }>().shareLink;
    expect(assetsLink.status).toBe('active');
    expect(assetsLink.token.startsWith('sm_share_')).toBe(true);

    // Unauthenticated human fetch -> 200, Cache-Control: no-store, sensitive fields redacted
    const pubHuman = await dispatch(handle, 'GET', `/api/share/${assetsLink.token}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 Chrome/130' },
    });
    expect(pubHuman.status).toBe(200);
    expect(String(pubHuman.headers['cache-control'] ?? '')).toContain('no-store');
    const pubJson = pubHuman.json<{
      inventory: {
        models: unknown[];
        units: Array<{ serial: string | null; purchaseCostCents: number | null; notes: string }>;
      };
    }>();
    expect(pubJson.inventory.models).toHaveLength(0);
    expect(pubJson.inventory.units).toHaveLength(1);
    expect(pubJson.inventory.units[0]!.serial).toBeNull();
    expect(pubJson.inventory.units[0]!.purchaseCostCents).toBeNull();
    expect(pubJson.inventory.units[0]!.notes).toBe('');

    // Unauthenticated bot preview fetch -> 200, does NOT increment human accessCount
    const pubBot = await dispatch(handle, 'GET', `/api/share/${assetsLink.token}`, {
      headers: { 'User-Agent': 'Slackbot-LinkExpanding 1.0' },
    });
    expect(pubBot.status).toBe(200);

    // Check usage count & logs -> accessCount === 1, logs has 2 entries (1 human, 1 bot)
    const listAfter = (
      await dispatch(handle, 'GET', '/api/share-links', { headers: adminHeaders })
    ).json<{ shareLinks: Array<{ id: string; accessCount: number }> }>().shareLinks;
    expect(listAfter.find((l) => l.id === assetsLink.id)?.accessCount).toBe(1);

    const logsRes = await dispatch(handle, 'GET', `/api/share-links/${assetsLink.id}/logs`, {
      headers: adminHeaders,
    });
    expect(logsRes.status).toBe(200);
    const logs = logsRes.json<{ logs: Array<{ isBot: boolean }> }>().logs;
    expect(logs).toHaveLength(2);
    expect(logs.filter((l) => l.isBot)).toHaveLength(1);
    expect(logs.filter((l) => !l.isBot)).toHaveLength(1);

    // Revoke link -> immediate 410 Gone
    const revokeRes = await dispatch(handle, 'POST', `/api/share-links/${assetsLink.id}/revoke`, {
      headers: adminHeaders,
    });
    expect(revokeRes.status).toBe(200);
    expect((await dispatch(handle, 'GET', `/api/share/${assetsLink.token}`)).status).toBe(410);

    // Single-Act Event Advancing isolation check
    const ev = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Festival Day 1',
          startAt: '2026-09-01T17:00:00.000Z',
          endAt: '2026-09-01T23:00:00.000Z',
          notes: 'Internal promoter margin note',
        },
      })
    ).json<{ event: { id: string } }>().event;

    // Reject event_advancing link with zero sections selected
    const emptySectionsRes = await dispatch(handle, 'POST', '/api/share-links', {
      headers: adminHeaders,
      json: {
        label: 'Empty Advancing',
        targetKind: 'event_advancing',
        eventId: ev.id,
        scope: {
          includeStagePlot: false,
          includePowerSchedule: false,
          includePatchList: false,
          includePackList: false,
        },
      },
    });
    expect(emptySectionsRes.status).toBe(400);
    const docCreateRes = await dispatch(handle, 'POST', `/api/events/${ev.id}/documents`, {
      headers: adminHeaders,
      json: {
        appKind: 'stageplot',
        label: 'Main Stage',
        documentJson: '{"acts":[{"id":"act-1"},{"id":"act-2"}]}',
        derivedExports: {
          schemaVersion: 1,
          patchSheet: {
            acts: [
              {
                actId: 'act-1',
                actName: 'Opener Band',
                actKind: 'act',
                inputs: [
                  {
                    ch: 1,
                    source: 'Opener Vox',
                    micType: 'SM58',
                    stand: 'Tall Boom',
                    phantom48v: false,
                    nodeHop: 'SB1-1',
                    owner: 'ours',
                    notes: 'Secret opener stage note',
                  },
                ],
                outputs: [],
                nodes: [],
                powerCircuits: [],
              },
              {
                actId: 'act-2',
                actName: 'Secret Headliner',
                actKind: 'act',
                inputs: [
                  {
                    ch: 1,
                    source: 'Headliner Secret Synth',
                    micType: 'DI',
                    stand: 'None',
                    phantom48v: false,
                    nodeHop: 'SB1-2',
                    owner: 'artist',
                  },
                ],
                outputs: [],
                nodes: [],
                powerCircuits: [],
              },
            ],
          },
          plotSvgs: [
            {
              actId: 'act-1',
              actName: 'Opener Band',
              colorMode: 'print_bw',
              svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><text x="5" y="25">Opener Band</text></svg>',
            },
            {
              actId: 'act-2',
              actName: 'Secret Headliner',
              colorMode: 'print_bw',
              svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><text x="5" y="25">Secret Headliner</text></svg>',
            },
          ],
        },
      },
    });
    expect(docCreateRes.status).toBe(201);

    const actShare = (
      await dispatch(handle, 'POST', '/api/share-links', {
        headers: adminHeaders,
        json: {
          label: 'Opener Advancing Packet',
          targetKind: 'event_advancing',
          eventId: ev.id,
          actId: 'act-1',
          scope: { includeStagePlot: true, includePowerSchedule: true, includePatchList: true },
        },
      })
    ).json<{ shareLink: { token: string } }>().shareLink;

    const actPub = await dispatch(handle, 'GET', `/api/share/${actShare.token}`);
    expect(actPub.status).toBe(200);
    const actBody = JSON.stringify(actPub.json());
    expect(actBody).toContain('Opener Band');
    expect(actBody).toContain('Opener Vox');
    expect(actBody).not.toContain('Secret opener stage note');
    expect(actBody).not.toContain('Secret Headliner');
    expect(actBody).not.toContain('Headliner Secret Synth');
    expect(actBody).not.toContain('Internal promoter margin note');

    // Deterministic server-side sort order (Category -> Name for models, Asset Tag for units)
    await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      json: { name: 'Zeta Mic', categoryId: cat.id, trackingMode: 'serialized' },
    });
    await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      json: { name: 'Alpha Mic', categoryId: cat.id, trackingMode: 'serialized' },
    });
    const catShare = (
      await dispatch(handle, 'POST', '/api/share-links', {
        headers: adminHeaders,
        json: { label: 'Sorted Catalog', targetKind: 'filtered_catalog', scope: {} },
      })
    ).json<{ shareLink: { token: string } }>().shareLink;
    const catPub = (await dispatch(handle, 'GET', `/api/share/${catShare.token}`)).json<{
      inventory: { models: Array<{ name: string }> };
    }>();
    const names = catPub.inventory.models.map((m) => m.name);
    expect(names.indexOf('Alpha Mic')).toBeLessThan(names.indexOf('Zeta Mic'));
  });
});
