// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for catalog schema hardening, bulk stock/model deletion,
 * spec write validation, metadata cleanup enrichment, and RF MHz overlaps:
 * - Bulk stock pool deletion (`DELETE /api/bulk-stock/:id`) and permanent bulk model deletion
 * - Strict write spec validation + non-blocking hygiene warnings
 * - Enriched `GET /api/models` (`attachmentKinds` + audit filters)
 * - Enrichment metadata cleanup (`proposedName`, `proposedModelNumber`, `proposedManufacturerId`, `proposedCategoryId`) + `null` spec key deletion
 * - Numeric RF MHz overlap detection in `GET /api/rf/overview`
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-hardening-');

describe('Catalog schema hardening, bulk delete, metadata enrichment & RF overlaps', () => {
  it('supports DELETE /api/bulk-stock/:id and permanent deletion of bulk models with only 0-qty pools', async () => {
    const { handle, adminHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Consumables', defaultTrackingMode: 'bulk' },
      })
    ).json<{ category: { id: string } }>().category.id;

    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Gaffer Tape 2"', categoryId: catId, trackingMode: 'bulk' },
      })
    ).json<{ model: { id: string } }>().model.id;

    // Create a bulk pool with qty 5 -> deleting model archives it instead of hard-deleting
    const pool = (
      await dispatch(handle, 'PUT', '/api/bulk-stock', {
        headers: adminHeaders,
        json: { modelId, quantity: 5 },
      })
    ).json<{ bulkStock: { id: string } }>().bulkStock;

    // Zero out the pool -> model can now be permanently deleted (204)
    await dispatch(handle, 'PUT', '/api/bulk-stock', {
      headers: adminHeaders,
      json: { modelId, quantity: 0 },
    });

    // Direct pool deletion works when unreferenced
    const delPoolRes = await dispatch(handle, 'DELETE', `/api/bulk-stock/${pool.id}`, {
      headers: adminHeaders,
    });
    expect(delPoolRes.status).toBe(204);

    // Re-create a 0-qty pool and verify DELETE /api/models/:id cleans it up and hard-deletes
    await dispatch(handle, 'PUT', '/api/bulk-stock', {
      headers: adminHeaders,
      json: { modelId, quantity: 0 },
    });
    const delModelRes = await dispatch(handle, 'DELETE', `/api/models/${modelId}`, {
      headers: adminHeaders,
    });
    expect(delModelRes.status).toBe(204);
  });

  it('enforces strict spec write validation, returns attachmentKinds & audit filters, and applies metadata cleanup + null spec deletions', async () => {
    const { handle, adminHeaders } = await setupServer();

    const micCatId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Microphones', specSchemaKey: 'microphone' },
      })
    ).json<{ category: { id: string } }>().category.id;

    const diCatId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'DIs & Processors', specSchemaKey: 'di_signal_processor' },
      })
    ).json<{ category: { id: string } }>().category.id;

    const mfrId = (
      await dispatch(handle, 'POST', '/api/manufacturers', {
        headers: adminHeaders,
        json: { name: 'Radial Engineering' },
      })
    ).json<{ manufacturer: { id: string } }>().manufacturer.id;

    // Invalid spec key on write is rejected with 400
    const badRes = await dispatch(handle, 'POST', '/api/models', {
      headers: adminHeaders,
      json: {
        name: 'Bad Mic',
        categoryId: micCatId,
        trackingMode: 'serialized',
        specs: { schemaVersion: 1, custom: {}, monoInputs: 4 },
      },
    });
    expect(badRes.status).toBe(400);

    // Valid lavalier mic with default xlr-3m port triggers non-blocking port_form_factor_mismatch warning
    const lavId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'Legacy DI Box',
          categoryId: micCatId,
          trackingMode: 'serialized',
          specs: {
            schemaVersion: 1,
            custom: { legacyTag: 'remove-me' },
            formFactor: 'Lavalier',
            powerDrawWatts: 5,
          },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    const detail = (
      await dispatch(handle, 'GET', `/api/models/${lavId}`, { headers: adminHeaders })
    ).json<{ hygieneWarnings: Array<{ code: string }> }>();
    expect(detail.hygieneWarnings.some((w) => w.code === 'port_form_factor_mismatch')).toBe(true);

    // Audit filter hasNonSchemaSpecs=true & missingWeight=true & attachmentKinds
    const audited = (
      await dispatch(handle, 'GET', '/api/models?hasNonSchemaSpecs=true&missingWeight=true', {
        headers: adminHeaders,
      })
    ).json<{ models: Array<{ id: string; attachmentKinds: string[] }> }>();
    expect(audited.models.some((m) => m.id === lavId && Array.isArray(m.attachmentKinds))).toBe(
      true,
    );

    // Propose metadata cleanup (rename + modelNumber + manufacturer + recategorize to di_signal_processor) + null spec deletion
    const propRes = await dispatch(handle, 'POST', `/api/models/${lavId}/proposals`, {
      headers: adminHeaders,
      json: {
        proposedName: 'Radial J48 Active DI',
        proposedModelNumber: 'J48',
        proposedManufacturerId: mfrId,
        proposedCategoryId: diCatId,
        proposedSpecs: {
          schemaVersion: 1,
          formFactor: null,
          channels: 1,
          active: true,
          phantomPowerRequired: true,
          custom: { legacyTag: null },
        },
        sourceSummary: 'Catalog hygiene cleanup',
      },
    });
    expect(propRes.status).toBe(201);
    const propId = propRes.json<{ proposal: { id: string } }>().proposal.id;

    const approveRes = await dispatch(
      handle,
      'POST',
      `/api/enrichment/proposals/${propId}/approve`,
      {
        headers: adminHeaders,
        json: {},
      },
    );
    expect(approveRes.status).toBe(200);
    const updatedModel = approveRes.json<{
      model: {
        name: string;
        modelNumber: string;
        manufacturerId: string;
        categoryId: string;
        specs: Record<string, unknown> & { custom: Record<string, unknown> };
      };
    }>().model;
    expect(updatedModel.name).toBe('Radial J48 Active DI');
    expect(updatedModel.modelNumber).toBe('J48');
    expect(updatedModel.manufacturerId).toBe(mfrId);
    expect(updatedModel.categoryId).toBe(diCatId);
    expect(updatedModel.specs.formFactor).toBeUndefined();
    expect(updatedModel.specs.channels).toBe(1);
    expect(updatedModel.specs.custom.legacyTag).toBeUndefined();
  });

  it('returns numeric MHz overlap clusters from GET /api/rf/overview', async () => {
    const { handle, adminHeaders } = await setupServer();

    const rfCatId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Wireless', specSchemaKey: 'wireless' },
      })
    ).json<{ category: { id: string } }>().category.id;

    const m1 = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'EW-D EM Q1-6',
          categoryId: rfCatId,
          trackingMode: 'serialized',
          specs: {
            schemaVersion: 1,
            custom: {},
            wirelessType: 'mic-rx',
            systemFamily: 'Sennheiser EW-D',
            band: 'Q1-6',
            rfMinMhz: 470,
            rfMaxMhz: 526,
            rfChannelCount: 1,
          },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    const m2 = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'EW-D EM R1-6',
          categoryId: rfCatId,
          trackingMode: 'serialized',
          specs: {
            schemaVersion: 1,
            custom: {},
            wirelessType: 'mic-rx',
            systemFamily: 'Sennheiser EW-D',
            band: 'R1-6',
            rfMinMhz: 520,
            rfMaxMhz: 576,
            rfChannelCount: 1,
          },
        },
      })
    ).json<{ model: { id: string } }>().model.id;

    await dispatch(handle, 'POST', '/api/units', {
      headers: adminHeaders,
      json: { modelId: m1, assetTag: 'RF-001' },
    });
    await dispatch(handle, 'POST', '/api/units', {
      headers: adminHeaders,
      json: { modelId: m2, assetTag: 'RF-002' },
    });

    const rfRes = await dispatch(handle, 'GET', '/api/rf/overview', { headers: adminHeaders });
    expect(rfRes.status).toBe(200);
    const rf = rfRes.json<{
      overlaps: Array<{ overlapMinMhz: number; overlapMaxMhz: number }>;
    }>();
    expect(rf.overlaps).toHaveLength(1);
    expect(rf.overlaps[0]).toMatchObject({ overlapMinMhz: 520, overlapMaxMhz: 526 });
  });
});
