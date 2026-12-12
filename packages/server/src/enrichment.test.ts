// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for AI enrichment proposal submission, payload normalization,
 * and pending-queue listing.
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-helpers.js';

const setupServer = useTestServer('sm-enrich-');

describe('Enrichment proposals', () => {
  it('normalizes proposals missing custom maps or using bare-array ports and lists pending proposals', async () => {
    const { handle, adminHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Cases' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Rack Case', categoryId: catId, isContainer: true },
      })
    ).json<{ model: { id: string } }>().model.id;

    const propRes = await dispatch(handle, 'POST', `/api/models/${modelId}/proposals`, {
      headers: adminHeaders,
      json: {
        proposedSpecs: { schemaVersion: 1, rackUnits: 4 },
        proposedPorts: [{ label: 'Front', connectorTypeId: 'xlr-3f', direction: 'in', count: 4 }],
        sourceSummary: 'MCP bare test',
      },
    });
    expect(propRes.status).toBe(201);

    const listRes = await dispatch(handle, 'GET', '/api/enrichment/proposals?status=pending', {
      headers: adminHeaders,
    });
    expect(listRes.status).toBe(200);
    const proposals = listRes.json<{
      proposals: Array<{ proposal: { modelId: string }; modelName: string | null }>;
    }>().proposals;
    expect(proposals).toHaveLength(1);
    expect(proposals[0]!.proposal.modelId).toBe(modelId);
  });
});
