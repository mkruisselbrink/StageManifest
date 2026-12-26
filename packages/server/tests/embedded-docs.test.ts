// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for Slice 4 embedded documents backend:
 * - `STAGEPLOT_APP_URL` & `SPEAKERSIM_APP_URL` parsing & dynamic dual-origin `SPA_CSP` `frame-src`
 * - `/api/events/:id/documents*` CRUD, validation, SVG XSS rejection, 409 optimistic concurrency
 * - Summary-only `PATCH .../summary` preserving `documentJson` and `revision`
 * - Strict `removedAssetIds` ownership check & unreferenced blob cleanup
 * - `stage_underlay` magic-byte verification & `embed-context` asset/cost filtering
 * - Readiness aggregation, `share_links` embedded `actId` validation, offline bundle, and event duplication
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  EMBED_PROTOCOL_VERSION,
  validateHostCatalogContext,
  type EmbeddedDerivedExports,
  type EmbeddedDocumentRecord,
  type EventDemandSummary,
  type EventEmbedContextResponse,
  type EventReadinessReport,
} from '@stagemanifest/core';
import { validateEmbedMessage } from 'stagebus/embed/contracts';
import { describe, expect, it } from 'vitest';
import { loadServerConfig } from '../src/config.js';
import { buildSpaCsp, createAppServer } from '../src/server.js';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-emb-docs-');

// Minimal valid 1x1 PNG bytes
const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

function makeSummary(partial: Partial<EventDemandSummary> = {}): EventDemandSummary {
  return {
    schemaVersion: 1,
    appKind: 'stageplot',
    generatorVersion: 1,
    title: 'Main Stage',
    linkedModelDemands: [],
    cableRunDemands: [],
    capabilityDemands: [],
    preflight: { errorCount: 0, warningCount: 0, highlights: [] },
    unlinkedAdvisories: [],
    ...partial,
  };
}

function makeDerivedExports(actId = 'act-1', actName = 'Headliner'): EmbeddedDerivedExports {
  return {
    schemaVersion: 1,
    patchSheet: {
      acts: [
        {
          actId,
          actName,
          actKind: 'act',
          inputs: [
            {
              ch: 1,
              source: 'Lead Vox',
              micType: 'SM58',
              stand: 'Tall Boom',
              phantom48v: false,
              nodeHop: 'SB1-1',
              owner: 'ours',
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
        actId,
        actName,
        colorMode: 'print_bw',
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="10" height="10" fill="#000000"/></svg>',
      },
    ],
  };
}

describe('Embedded Documents Backend & Readiness (Slice 4)', () => {
  it('validates STAGEPLOT_APP_URL & SPEAKERSIM_APP_URL and injects dual-origin frame-src into SPA CSP', async () => {
    const emptyCfg = loadServerConfig({ DATA_DIR: os.tmpdir(), PORT: '0' });
    expect(emptyCfg.stageplotAppUrl).toBe('');
    expect(emptyCfg.stageplotAppOrigin).toBe('');
    expect(emptyCfg.speakersimAppUrl).toBe('');
    expect(emptyCfg.speakersimAppOrigin).toBe('');
    expect(buildSpaCsp('')).not.toContain('frame-src');
    expect(buildSpaCsp('', 'https://sim.example.com')).toContain(
      "frame-src 'self' https://sim.example.com",
    );
    expect(buildSpaCsp('https://plot.example.com', 'https://sim.example.com')).toContain(
      "frame-src 'self' https://plot.example.com https://sim.example.com",
    );
    expect(
      buildSpaCsp('https://same.example.com', 'https://same.example.com').endsWith(
        "frame-src 'self' https://same.example.com",
      ),
    ).toBe(true);

    expect(() =>
      loadServerConfig({ DATA_DIR: os.tmpdir(), PORT: '0', STAGEPLOT_APP_URL: 'not-a-url' }),
    ).toThrow(/Invalid STAGEPLOT_APP_URL/);
    expect(() =>
      loadServerConfig({
        DATA_DIR: os.tmpdir(),
        PORT: '0',
        STAGEPLOT_APP_URL: 'javascript:alert(1)',
      }),
    ).toThrow(/Invalid STAGEPLOT_APP_URL protocol/);
    expect(() =>
      loadServerConfig({ DATA_DIR: os.tmpdir(), PORT: '0', SPEAKERSIM_APP_URL: 'not-a-url' }),
    ).toThrow(/Invalid SPEAKERSIM_APP_URL/);
    expect(() =>
      loadServerConfig({
        DATA_DIR: os.tmpdir(),
        PORT: '0',
        SPEAKERSIM_APP_URL: 'javascript:alert(1)',
      }),
    ).toThrow(/Invalid SPEAKERSIM_APP_URL protocol/);

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-csp-test-'));
    try {
      const staticDir = path.join(tmpRoot, 'dist');
      fs.mkdirSync(staticDir, { recursive: true });
      fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><html></html>');

      // 1. Capture ETag before STAGEPLOT_APP_URL / SPEAKERSIM_APP_URL are configured
      const unconfigured = createAppServer(
        loadServerConfig({
          DATA_DIR: tmpRoot,
          PORT: '0',
          STATIC_DIR: staticDir,
          SCRYPT_COST_N: '16384',
        }),
        { quiet: true },
      );
      let prevEtag: string;
      try {
        const beforeRes = await dispatch(unconfigured, 'GET', '/');
        expect(beforeRes.status).toBe(200);
        expect(beforeRes.headers['content-security-policy']).not.toContain('frame-src');
        expect(beforeRes.headers['cdn-cache-control']).toBe('no-store');
        prevEtag = String(beforeRes.headers['etag'] ?? '');
        expect(prevEtag).toBeTruthy();
      } finally {
        await unconfigured.close();
      }

      // 2. Restart with STAGEPLOT_APP_URL set (same byte-identical index.html):
      //    ETag must change so stale caches sending If-None-Match get 200 OK + fresh CSP.
      const handle = createAppServer(
        loadServerConfig({
          DATA_DIR: tmpRoot,
          PORT: '0',
          STATIC_DIR: staticDir,
          STAGEPLOT_APP_URL: 'https://stageplot.example.com/app/',
          SCRYPT_COST_N: '16384',
        }),
        { quiet: true },
      );
      let stageplotOnlyEtag: string;
      try {
        const res = await dispatch(handle, 'GET', '/', {
          headers: { 'If-None-Match': prevEtag },
        });
        expect(res.status).toBe(200);
        expect(res.headers['etag']).toBeTruthy();
        expect(res.headers['etag']).not.toBe(prevEtag);
        stageplotOnlyEtag = String(res.headers['etag']);
        expect(res.headers['cdn-cache-control']).toBe('no-store');
        expect(res.headers['content-security-policy']).toContain(
          "frame-src 'self' https://stageplot.example.com",
        );

        // Matching the new ETag returns 304 while preserving the updated CSP
        const revalidated = await dispatch(handle, 'GET', '/', {
          headers: { 'If-None-Match': stageplotOnlyEtag },
        });
        expect(revalidated.status).toBe(304);
        expect(revalidated.headers['content-security-policy']).toContain(
          "frame-src 'self' https://stageplot.example.com",
        );
      } finally {
        await handle.close();
      }

      // 3. Restart with both STAGEPLOT_APP_URL and SPEAKERSIM_APP_URL set:
      //    ETag must change again and CSP frame-src must include both origins.
      const dualHandle = createAppServer(
        loadServerConfig({
          DATA_DIR: tmpRoot,
          PORT: '0',
          STATIC_DIR: staticDir,
          STAGEPLOT_APP_URL: 'https://stageplot.example.com/app/',
          SPEAKERSIM_APP_URL: 'https://speakersim.example.com/sim/',
          SCRYPT_COST_N: '16384',
        }),
        { quiet: true },
      );
      try {
        const res = await dispatch(dualHandle, 'GET', '/', {
          headers: { 'If-None-Match': stageplotOnlyEtag },
        });
        expect(res.status).toBe(200);
        expect(res.headers['etag']).toBeTruthy();
        expect(res.headers['etag']).not.toBe(stageplotOnlyEtag);
        expect(res.headers['content-security-policy']).toContain(
          "frame-src 'self' https://stageplot.example.com https://speakersim.example.com",
        );
      } finally {
        await dualHandle.close();
      }
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('enforces CRUD, RBAC, payload validation, 409 concurrency, and summary-only PATCH', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Rock Night',
          startAt: '2026-08-01T18:00:00.000Z',
          endAt: '2026-08-01T23:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;

    // Crew cannot create embedded docs
    const crewCreate = await dispatch(handle, 'POST', `/api/events/${evId}/documents`, {
      headers: crewHeaders,
      json: { appKind: 'stageplot', label: 'Main Stage' },
    });
    expect(crewCreate.status).toBe(403);

    // Invalid SVG in derivedExports (<script>) is rejected
    const badSvgCreate = await dispatch(handle, 'POST', `/api/events/${evId}/documents`, {
      headers: adminHeaders,
      json: {
        appKind: 'stageplot',
        label: 'Main Stage',
        documentJson: '{"version":1}',
        summary: makeSummary(),
        derivedExports: {
          schemaVersion: 1,
          plotSvgs: [
            {
              actId: 'act-1',
              actName: 'Band',
              colorMode: 'print_bw',
              svg: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
            },
          ],
        },
      },
    });
    expect(badSvgCreate.status).toBe(400);

    // Create valid document
    const createdRes = await dispatch(handle, 'POST', `/api/events/${evId}/documents`, {
      headers: adminHeaders,
      json: {
        appKind: 'stageplot',
        label: 'Main Stage',
        documentJson: '{"stage":{"widthFt":32}}',
        summary: makeSummary(),
        derivedExports: makeDerivedExports('act-headliner', 'Headliner'),
      },
    });
    expect(createdRes.status).toBe(201);
    const created = createdRes.json<{ document: EmbeddedDocumentRecord }>().document;
    expect(created.revision).toBe(1);
    expect(created.documentSha256).toHaveLength(64);

    // Crew can list & read documents
    const listRes = await dispatch(handle, 'GET', `/api/events/${evId}/documents`, {
      headers: crewHeaders,
    });
    expect(listRes.status).toBe(200);
    const listed = listRes.json<{ documents: Array<Record<string, unknown>> }>().documents;
    expect(listed).toHaveLength(1);
    expect(listed[0]?.documentJson).toBeUndefined();

    const getRes = await dispatch(handle, 'GET', `/api/events/${evId}/documents/${created.id}`, {
      headers: crewHeaders,
    });
    expect(getRes.status).toBe(200);
    expect(getRes.json<{ document: EmbeddedDocumentRecord }>().document.documentJson).toBe(
      '{"stage":{"widthFt":32}}',
    );

    // PUT save succeeds at baseRevision = 1 -> increments revision to 2
    const saveRes = await dispatch(handle, 'PUT', `/api/events/${evId}/documents/${created.id}`, {
      headers: adminHeaders,
      json: {
        baseRevision: 1,
        documentJson: '{"stage":{"widthFt":40}}',
        summary: makeSummary({ title: 'Main Stage v2' }),
        derivedExports: makeDerivedExports('act-headliner', 'Headliner'),
      },
    });
    expect(saveRes.status).toBe(200);
    const savedBody = saveRes.json<{
      document: EmbeddedDocumentRecord;
      readiness: { isReady: boolean; shortfallCount: number };
    }>();
    expect(savedBody.document.revision).toBe(2);
    expect(savedBody.readiness).toEqual({ isReady: true, shortfallCount: 0 });

    // Stale PUT with baseRevision = 1 -> 409 Conflict
    const staleRes = await dispatch(handle, 'PUT', `/api/events/${evId}/documents/${created.id}`, {
      headers: adminHeaders,
      json: {
        baseRevision: 1,
        documentJson: '{"stage":{"widthFt":99}}',
        summary: makeSummary(),
      },
    });
    expect(staleRes.status).toBe(409);
    expect(staleRes.json<{ error: { code: string } }>().error.code).toBe('revision_conflict');

    // Summary-only PATCH preserves documentJson & revision
    const patchRes = await dispatch(
      handle,
      'PATCH',
      `/api/events/${evId}/documents/${created.id}/summary`,
      {
        headers: adminHeaders,
        json: {
          baseRevision: 2,
          summary: makeSummary({ generatorVersion: 2, title: 'Refreshed Summary' }),
        },
      },
    );
    expect(patchRes.status).toBe(200);
    expect(patchRes.json<{ revision: number }>().revision).toBe(2);

    const afterPatch = (
      await dispatch(handle, 'GET', `/api/events/${evId}/documents/${created.id}`, {
        headers: adminHeaders,
      })
    ).json<{ document: EmbeddedDocumentRecord }>().document;
    expect(afterPatch.revision).toBe(2);
    expect(afterPatch.documentJson).toBe('{"stage":{"widthFt":40}}');
    expect(afterPatch.summary.generatorVersion).toBe(2);
    expect(afterPatch.summary.title).toBe('Refreshed Summary');

    // Stale summary PATCH -> 409
    const stalePatch = await dispatch(
      handle,
      'PATCH',
      `/api/events/${evId}/documents/${created.id}/summary`,
      {
        headers: adminHeaders,
        json: { baseRevision: 1, summary: makeSummary() },
      },
    );
    expect(stalePatch.status).toBe(409);

    // Delete document
    const delRes = await dispatch(handle, 'DELETE', `/api/events/${evId}/documents/${created.id}`, {
      headers: adminHeaders,
    });
    expect(delRes.status).toBe(204);
  });

  it('enforces stage_underlay magic bytes, removedAssetIds ownership, and embed-context isolation', async () => {
    const { handle, dataDir, adminHeaders, uploadHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Speakers' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'K12.2',
          categoryId: catId,
          defaultReplacementCostCents: 89900,
          specs: { schemaVersion: 1, custom: {}, powerDrawWatts: 350, acMaxAmps: 3.1 },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    // Upload a photo and a sensitive receipt to the model
    const modelPhotoAtt = (
      await dispatch(
        handle,
        'POST',
        `/api/models/${modelId}/attachments?kind=photo&filename=k12.png`,
        { headers: uploadHeaders('admin'), body: VALID_PNG },
      )
    ).json<{ attachment: { id: string; sha256: string } }>().attachment;
    const modelPhotoId = modelPhotoAtt.id;

    await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=receipt&filename=invoice.pdf`,
      { headers: uploadHeaders('admin'), body: Buffer.from('%PDF-1.4 secret invoice') },
    );

    const evAId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Event A',
          startAt: '2026-09-01T10:00:00.000Z',
          endAt: '2026-09-01T18:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;
    const evBId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Event B',
          startAt: '2026-09-02T10:00:00.000Z',
          endAt: '2026-09-02T18:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;

    await dispatch(handle, 'POST', `/api/events/${evAId}/items`, {
      headers: adminHeaders,
      json: { modelId, quantity: 2 },
    });

    // Reject non-image bytes for stage_underlay
    const badUnderlay = await dispatch(
      handle,
      'POST',
      `/api/events/${evAId}/attachments?kind=stage_underlay&filename=evil.png`,
      { headers: uploadHeaders('admin'), body: Buffer.from('<svg>not-png</svg>') },
    );
    expect(badUnderlay.status).toBe(400);

    // Reject stage_underlay on a model
    const modelUnderlay = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=stage_underlay&filename=floor.png`,
      { headers: uploadHeaders('admin'), body: VALID_PNG },
    );
    expect(modelUnderlay.status).toBe(400);

    // Valid stage_underlay upload on Event A & Event B
    const underlayA = (
      await dispatch(
        handle,
        'POST',
        `/api/events/${evAId}/attachments?kind=stage_underlay&filename=stage-a.png`,
        { headers: uploadHeaders('admin'), body: VALID_PNG },
      )
    ).json<{ attachment: { id: string; sha256: string; storagePath: string } }>().attachment;

    const underlayBId = (
      await dispatch(
        handle,
        'POST',
        `/api/events/${evBId}/attachments?kind=stage_underlay&filename=stage-b.png`,
        { headers: uploadHeaders('admin'), body: VALID_PNG },
      )
    ).json<{ attachment: { id: string } }>().attachment.id;

    // Also upload a non-underlay wss_project attachment on Event A (must be excluded from embed-context.eventAssets)
    await dispatch(
      handle,
      'POST',
      `/api/events/${evAId}/attachments?kind=wss_project&filename=room.wss-project.json`,
      { headers: uploadHeaders('admin'), body: Buffer.from('{"format":"wss-project-v1"}') },
    );

    // Create a companion speakersim doc + primary stageplot doc on Event A
    await dispatch(handle, 'POST', `/api/events/${evAId}/documents`, {
      headers: adminHeaders,
      json: {
        appKind: 'speakersim',
        label: 'PA Sim',
        documentJson: '{"sim":true}',
        summary: makeSummary({ appKind: 'speakersim', title: 'PA Sim' }),
      },
    });
    const spDocId = (
      await dispatch(handle, 'POST', `/api/events/${evAId}/documents`, {
        headers: adminHeaders,
        json: {
          appKind: 'stageplot',
          label: 'Main Stage',
          documentJson: '{"plot":true}',
          summary: makeSummary(),
        },
      })
    ).json<{ document: EmbeddedDocumentRecord }>().document.id;

    // Verify embed-context
    const ctxRes = await dispatch(
      handle,
      'GET',
      `/api/events/${evAId}/embed-context?appKind=stageplot`,
      { headers: adminHeaders },
    );
    expect(ctxRes.status).toBe(200);
    const ctx = ctxRes.json<EventEmbedContextResponse>();
    expect(ctx.speakersimAppUrl).toBe('');
    expect(ctx.eventAssets.map((a) => a.assetId)).toEqual([underlayA.id]);
    expect(ctx.eventAssets[0]?.sha256).toBe(underlayA.sha256);
    expect(ctx.companionDocuments.map((d) => d.appKind)).toEqual(['speakersim']);
    expect(ctx.catalogContext.packedItems).toHaveLength(1);
    expect(ctx.catalogContext.packedItems[0]?.packedQuantity).toBe(2);
    expect(ctx.catalogContext.packedItems[0]?.powerDrawWatts).toBe(350);
    expect(ctx.catalogContext.packedItems[0]?.attachments?.map((a) => a.assetId)).toEqual([
      modelPhotoId,
    ]);
    expect(ctx.catalogContext.packedItems[0]?.attachments?.[0]?.sha256).toBe(modelPhotoAtt.sha256);
    expect(JSON.stringify(ctx)).not.toContain('89900');

    // Attempt to remove Event B's underlay or Model's photo via Event A's save -> 403
    for (const forbiddenId of [underlayBId, modelPhotoId]) {
      const badRemove = await dispatch(handle, 'PUT', `/api/events/${evAId}/documents/${spDocId}`, {
        headers: adminHeaders,
        json: {
          baseRevision: 1,
          documentJson: '{"plot":true}',
          removedAssetIds: [forbiddenId],
          summary: makeSummary(),
        },
      });
      expect(badRemove.status).toBe(403);
    }

    // Now delete Event B's underlay via Event B or DB so Event A's PNG sha becomes unreferenced when Event A removes it
    await dispatch(handle, 'DELETE', `/api/attachments/${underlayBId}`, { headers: adminHeaders });
    await dispatch(handle, 'DELETE', `/api/attachments/${modelPhotoId}`, { headers: adminHeaders });

    const goodRemove = await dispatch(handle, 'PUT', `/api/events/${evAId}/documents/${spDocId}`, {
      headers: adminHeaders,
      json: {
        baseRevision: 1,
        documentJson: '{"plot":false}',
        removedAssetIds: [underlayA.id],
        summary: makeSummary(),
      },
    });
    expect(goodRemove.status).toBe(200);
    expect(fs.existsSync(path.join(dataDir, 'uploads', underlayA.storagePath))).toBe(false);
  });

  it('integrates embedded summaries into readiness, share links, offline bundles, and event duplication', async () => {
    const { handle, adminHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Microphones' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const micId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'SM58',
          categoryId: catId,
          defaultReplacementCostCents: 9900,
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Summer Fest',
          startAt: '2026-07-15T12:00:00.000Z',
          endAt: '2026-07-15T23:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;

    await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      json: { modelId: micId, quantity: 2 },
    });

    // Embedded stageplot demands 4 SM58s (shortfall of 2) and defines actId 'emb-act-headliner'
    await dispatch(handle, 'POST', `/api/events/${evId}/documents`, {
      headers: adminHeaders,
      json: {
        appKind: 'stageplot',
        label: 'Main Stage',
        documentJson: '{"acts":[{"id":"emb-act-headliner"}]}',
        summary: makeSummary({
          linkedModelDemands: [{ modelId: micId, modelName: 'SM58', quantity: 4 }],
        }),
        derivedExports: makeDerivedExports('emb-act-headliner', 'Headliner'),
      },
    });

    // Readiness reflects embedded model shortfall + stagePlotSummary
    const readinessRes = await dispatch(handle, 'GET', `/api/events/${evId}/readiness`, {
      headers: adminHeaders,
    });
    expect(readinessRes.status).toBe(200);
    const readinessJson = readinessRes.json<{
      readiness: EventReadinessReport;
      stagePlotSummary: { plotCount: number; circuitCount: number } | null;
    }>();
    const readiness = readinessJson.readiness;
    expect(readiness.isReady).toBe(false);
    expect(readinessJson.stagePlotSummary?.plotCount).toBe(1);
    expect(readiness.embeddedModelDemands?.[0]).toMatchObject({
      modelId: micId,
      requiredQuantity: 4,
      packedQuantity: 2,
      shortfall: 2,
    });

    // Canonical GET /api/events/:id/stage-plot omits plotSvgs unless ?includeSvgs=1
    const stagePlotRes = await dispatch(handle, 'GET', `/api/events/${evId}/stage-plot`, {
      headers: adminHeaders,
    });
    expect(stagePlotRes.status).toBe(200);
    const stagePlotPayload = stagePlotRes.json<{
      eventId: string;
      documents: Array<{ label: string; patchSheet: unknown; plotSvgs?: unknown }>;
    }>();
    expect(stagePlotPayload.eventId).toBe(evId);
    expect(stagePlotPayload.documents).toHaveLength(1);
    expect(stagePlotPayload.documents[0]?.label).toBe('Main Stage');
    expect(stagePlotPayload.documents[0]?.patchSheet).toBeTruthy();
    expect(stagePlotPayload.documents[0]?.plotSvgs).toBeUndefined();

    const stagePlotWithSvgsRes = await dispatch(
      handle,
      'GET',
      `/api/events/${evId}/stage-plot?includeSvgs=1`,
      { headers: adminHeaders },
    );
    expect(stagePlotWithSvgsRes.status).toBe(200);
    expect(
      stagePlotWithSvgsRes.json<{ documents: Array<{ plotSvgs?: unknown[] }> }>().documents[0]
        ?.plotSvgs,
    ).toHaveLength(1);

    // Share link accepts embedded actId from derived_exports_json
    const shareRes = await dispatch(handle, 'POST', '/api/share-links', {
      headers: adminHeaders,
      json: {
        label: 'Headliner Advancing',
        targetKind: 'event_advancing',
        eventId: evId,
        actId: 'emb-act-headliner',
      },
    });
    expect(shareRes.status).toBe(201);

    // Offline bundle includes embeddedDocuments and strips all cost fields
    const bundleRes = await dispatch(handle, 'GET', `/api/offline/event-bundle/${evId}`, {
      headers: adminHeaders,
    });
    expect(bundleRes.status).toBe(200);
    const bundle = bundleRes.json<{
      embeddedDocuments: EmbeddedDocumentRecord[];
      models: Array<{ defaultReplacementCostCents: number | null }>;
    }>();
    expect(bundle.embeddedDocuments).toHaveLength(1);
    expect(bundle.embeddedDocuments[0]?.label).toBe('Main Stage');
    expect(bundle.models.every((m) => m.defaultReplacementCostCents === null)).toBe(true);

    // Event duplication clones event_embedded_documents with revision = 1
    const dupRes = await dispatch(handle, 'POST', `/api/events/${evId}/duplicate`, {
      headers: adminHeaders,
      json: { name: 'Summer Fest Day 2' },
    });
    expect(dupRes.status).toBe(201);
    const dupId = dupRes.json<{ event: { id: string } }>().event.id;
    const dupDocsRes = await dispatch(handle, 'GET', `/api/events/${dupId}/documents`, {
      headers: adminHeaders,
    });
    expect(dupDocsRes.status).toBe(200);
    const dupDocs = dupDocsRes.json<{ documents: Array<{ label: string; revision: number }> }>()
      .documents;
    expect(dupDocs).toHaveLength(1);
    expect(dupDocs[0]).toMatchObject({ label: 'Main Stage', revision: 1 });
  });

  it('accepts valid ~3 MiB embedded documents while rejecting >8 MiB documentJson and >20 MiB bodies', async () => {
    const { handle, adminHeaders } = await setupServer();

    const evRes = await dispatch(handle, 'POST', '/api/events', {
      headers: adminHeaders,
      json: {
        name: 'Large Plot Event',
        startAt: '2026-08-01T10:00:00.000Z',
        endAt: '2026-08-01T22:00:00.000Z',
      },
    });
    expect(evRes.status).toBe(201);
    const evId = evRes.json<{ event: { id: string } }>().event.id;

    // Valid ~3 MiB documentJson (> default 2 MiB HTTP cap, <= 8 MiB MAX_DOCUMENT_JSON_BYTES)
    const threeMibDoc = JSON.stringify({ payload: 'x'.repeat(3 * 1024 * 1024) });
    const createRes = await dispatch(handle, 'POST', `/api/events/${evId}/documents`, {
      headers: adminHeaders,
      json: {
        appKind: 'stageplot',
        label: 'Main Stage 3MiB',
        documentJson: threeMibDoc,
        summary: makeSummary(),
      },
    });
    expect(createRes.status).toBe(201);
    const docId = createRes.json<{ document: EmbeddedDocumentRecord }>().document.id;

    const putRes = await dispatch(handle, 'PUT', `/api/events/${evId}/documents/${docId}`, {
      headers: adminHeaders,
      json: {
        baseRevision: 1,
        documentJson: threeMibDoc,
        summary: makeSummary(),
      },
    });
    expect(putRes.status).toBe(200);
    expect(putRes.json<{ document: EmbeddedDocumentRecord }>().document.documentJson.length).toBe(
      threeMibDoc.length,
    );

    // >8 MiB documentJson is rejected by schema validation (400)
    const nineMibDoc = JSON.stringify({ payload: 'y'.repeat(8 * 1024 * 1024 + 1024) });
    const tooLargeDocRes = await dispatch(handle, 'PUT', `/api/events/${evId}/documents/${docId}`, {
      headers: adminHeaders,
      json: {
        baseRevision: 2,
        documentJson: nineMibDoc,
        summary: makeSummary(),
      },
    });
    expect(tooLargeDocRes.status).toBe(400);

    // >20 MiB HTTP envelope is rejected with 413 payload_too_large
    const overEnvelopeRes = await dispatch(
      handle,
      'PUT',
      `/api/events/${evId}/documents/${docId}`,
      {
        headers: adminHeaders,
        json: {
          baseRevision: 2,
          documentJson: JSON.stringify({ payload: 'z'.repeat(21 * 1024 * 1024) }),
          summary: makeSummary(),
        },
      },
    );
    expect(overEnvelopeRes.status).toBe(413);
  });

  it('rejects SVG XSS and external-URI bypass payloads on POST and PUT with HTTP 400', async () => {
    const { handle, adminHeaders } = await setupServer();

    const evRes = await dispatch(handle, 'POST', '/api/events', {
      headers: adminHeaders,
      json: {
        name: 'SVG Security Test Event',
        startAt: '2026-08-05T10:00:00.000Z',
        endAt: '2026-08-05T22:00:00.000Z',
      },
    });
    expect(evRes.status).toBe(201);
    const evId = evRes.json<{ event: { id: string } }>().event.id;

    const validCreate = await dispatch(handle, 'POST', `/api/events/${evId}/documents`, {
      headers: adminHeaders,
      json: {
        appKind: 'stageplot',
        label: 'Main Stage',
        documentJson: '{"version":1}',
        summary: makeSummary(),
      },
    });
    expect(validCreate.status).toBe(201);
    const docId = validCreate.json<{ document: EmbeddedDocumentRecord }>().document.id;

    const maliciousSvgs = [
      {
        name: 'unspaced attribute handler ("onload=)',
        svg: '<svg xmlns="http://www.w3.org/2000/svg"><rect id="x"onload="alert(1)" width="10" height="10"/></svg>',
      },
      {
        name: 'hex-encoded javascript URI (&#x6a;avascript:)',
        svg: '<svg xmlns="http://www.w3.org/2000/svg"><a href="&#x6a;avascript:alert(1)"><rect width="10" height="10"/></a></svg>',
      },
      {
        name: 'tab-injected javascript URI (java&#x09;script:)',
        svg: '<svg xmlns="http://www.w3.org/2000/svg"><a href="java&#x09;script:alert(1)"><rect width="10" height="10"/></a></svg>',
      },
      {
        name: 'external <use> fragment reference',
        svg: '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://evil.com/evil.svg#x"/></svg>',
      },
      {
        name: 'CSS @import external leak inside <style>',
        svg: '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url("https://evil.com/leak.css");</style></svg>',
      },
    ];

    for (const payload of maliciousSvgs) {
      const derivedExports = {
        schemaVersion: 1 as const,
        plotSvgs: [
          {
            actId: 'act-1',
            actName: 'Band',
            colorMode: 'print_bw' as const,
            svg: payload.svg,
          },
        ],
      };

      const postRes = await dispatch(handle, 'POST', `/api/events/${evId}/documents`, {
        headers: adminHeaders,
        json: {
          appKind: 'stageplot',
          label: `Bad ${payload.name}`,
          documentJson: '{"version":1}',
          summary: makeSummary(),
          derivedExports,
        },
      });
      expect(postRes.status, `POST should reject ${payload.name}`).toBe(400);

      const putRes = await dispatch(handle, 'PUT', `/api/events/${evId}/documents/${docId}`, {
        headers: adminHeaders,
        json: {
          baseRevision: 1,
          documentJson: '{"version":2}',
          summary: makeSummary(),
          derivedExports,
        },
      });
      expect(putRes.status, `PUT should reject ${payload.name}`).toBe(400);
    }
  });

  it('normalizes model ports using signals[] fallback and skips incomplete ports in buildEventEmbedContext', async () => {
    const { handle, adminHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'DIs & Instruments' },
      })
    ).json<{ category: { id: string } }>().category.id;

    // Simulate MCP creation proposal or legacy model payload with signals[] and missing/empty signal
    const modelRes = await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      json: {
        name: 'Radial J48',
        categoryId: catId,
        ports: {
          schemaVersion: 1,
          items: [
            {
              direction: 'in',
              connector: ' ts-quarter-f ',
              signals: ['audio-analog-inst'],
              count: 1,
              label: 'Inst In',
            },
            {
              direction: 'out',
              connector: 'xlr-m',
              signal: '   ',
              signals: ['', '  audio-analog-mic-line  '],
              count: 1.8,
              label: 'XLR Out',
            },
            {
              direction: 'out',
              connector: 'ts-quarter-f',
              signal: '',
              count: 1,
              label: 'Missing Signal Port',
            },
            {
              direction: 'in',
              connector: '   ',
              signals: ['audio-analog-inst'],
              count: 1,
              label: 'Missing Connector Port',
            },
            {
              direction: 'in',
              connector: 'xlr-f',
              signal: 'audio-analog-mic-line',
              count: 0,
              label: 'Zero Count Port',
            },
          ],
        },
      },
    });
    expect(modelRes.status).toBe(201);
    const modelId = modelRes.json<{ model: { id: string } }>().model.id;

    const evId = (
      await dispatch(handle, 'POST', '/api/events', {
        headers: adminHeaders,
        json: {
          name: 'Port Normalization Showcase',
          startAt: '2026-09-10T18:00:00.000Z',
          endAt: '2026-09-10T23:00:00.000Z',
        },
      })
    ).json<{ event: { id: string } }>().event.id;

    await dispatch(handle, 'POST', `/api/events/${evId}/items`, {
      headers: adminHeaders,
      json: { modelId, quantity: 1 },
    });

    const ctxRes = await dispatch(
      handle,
      'GET',
      `/api/events/${evId}/embed-context?appKind=stageplot`,
      { headers: adminHeaders },
    );
    expect(ctxRes.status).toBe(200);
    const ctx = ctxRes.json<EventEmbedContextResponse>();

    const catalogModel = ctx.catalogContext.catalogModels.find((m) => m.modelId === modelId);
    expect(catalogModel).toBeDefined();
    expect(catalogModel?.ports).toEqual([
      {
        direction: 'in',
        connector: 'ts-quarter-f',
        signal: 'audio-analog-inst',
        signals: ['audio-analog-inst'],
        count: 1,
        label: 'Inst In',
      },
      {
        direction: 'out',
        connector: 'xlr-m',
        signal: 'audio-analog-mic-line',
        signals: ['', '  audio-analog-mic-line  '],
        count: 1,
        label: 'XLR Out',
      },
    ]);

    const packedItem = ctx.catalogContext.packedItems.find((m) => m.modelId === modelId);
    expect(packedItem?.ports).toEqual(catalogModel?.ports);

    const catalogValidation = validateHostCatalogContext(ctx.catalogContext);
    expect(catalogValidation).toMatchObject({ valid: true, issues: [] });

    const initValidation = validateEmbedMessage({
      type: 'init',
      protocolVersion: EMBED_PROTOCOL_VERSION,
      documentId: 'doc-1',
      revision: 1,
      mode: 'edit',
      theme: 'light',
      documentJson: '{}',
      storedSummaryMeta: null,
      eventContext: ctx.eventContext,
      catalogContext: ctx.catalogContext,
      eventAssets: ctx.eventAssets,
      companionDocuments: ctx.companionDocuments,
    });
    expect(initValidation).toMatchObject({ valid: true, issues: [] });
  });
});
