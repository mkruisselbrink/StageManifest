// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for authentication, session/token RBAC, cost & purchase-metadata
 * redaction, restricted activity log filtering, and password/token validation guards.
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-auth-rbac-');

describe('Auth, RBAC, cost redaction & activity filtering', () => {
  it('rejects invalid or past API token expiresAt timestamps with 400', async () => {
    const { handle, adminHeaders } = await setupServer();

    const invalidDate = await dispatch(handle, 'POST', '/api/tokens', {
      headers: adminHeaders,
      json: { name: 'Bad Date', scopes: ['catalog:read'], expiresAt: 'not-a-date' },
    });
    expect(invalidDate.status).toBe(400);

    const pastDate = await dispatch(handle, 'POST', '/api/tokens', {
      headers: adminHeaders,
      json: { name: 'Past Date', scopes: ['catalog:read'], expiresAt: '2020-01-01T00:00:00.000Z' },
    });
    expect(pastDate.status).toBe(400);
  });

  it('restricts password changes to sessions, validates payload types, and authenticates routes before DB lookup', async () => {
    const { handle, adminHeaders } = await setupServer();

    const tokRes = await dispatch(handle, 'POST', '/api/tokens', {
      headers: adminHeaders,
      json: { name: 'ReadOnly', scopes: ['catalog:read'] },
    });
    const readToken = tokRes.json<{ token: string }>().token;

    const bearerPw = await dispatch(handle, 'POST', '/api/auth/password', {
      headers: { authorization: `Bearer ${readToken}` },
      json: { currentPassword: 'x', newPassword: 'new-password-123' },
    });
    expect(bearerPw.status).toBe(403);

    const badTypePw = await dispatch(handle, 'POST', '/api/auth/password', {
      headers: adminHeaders,
      json: { currentPassword: 'admin-pass-123', newPassword: [1, 2, 3, 4, 5, 6, 7, 8] },
    });
    expect(badTypePw.status).toBe(400);

    // Unauthenticated PATCH on an unknown event item must return 401 (never 404)
    const unauthPatch = await dispatch(
      handle,
      'PATCH',
      '/api/events/no-such-ev/items/no-such-item',
      { json: { packedQuantity: 1 } },
    );
    expect(unauthPatch.status).toBe(401);
  });

  it('redacts costs, purchase metadata, and restricted attachment activity for crew and non-admin tokens', async () => {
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
          orderNumber: 'SW-8841',
          purchaseDate: '2026-02-14',
          purchaseCostCents: 74900,
        },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    // Crew GET /api/units/:id redacts orderNumber, purchaseDate, and purchaseCostCents
    const crewUnit = (
      await dispatch(handle, 'GET', `/api/units/${unitId}`, {
        headers: { cookie: crewHeaders.cookie! },
      })
    ).json<{
      unit: {
        orderNumber: string | null;
        purchaseDate: string | null;
        purchaseCostCents: number | null;
      };
    }>().unit;
    expect(crewUnit.orderNumber).toBeNull();
    expect(crewUnit.purchaseDate).toBeNull();
    expect(crewUnit.purchaseCostCents).toBeNull();

    // Upload admin-only receipt on unit and import_dump on model
    const receiptRes = await dispatch(
      handle,
      'POST',
      `/api/units/${unitId}/attachments?kind=receipt&filename=secret-receipt.pdf`,
      { headers: uploadHeaders('admin'), body: Buffer.from('%PDF-1.4\nreceipt') },
    );
    expect(receiptRes.status).toBe(201);
    const receiptId = receiptRes.json<{ attachment: { id: string } }>().attachment.id;

    await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=import_dump&filename=snipe-dump.zip`,
      { headers: uploadHeaders('admin'), body: Buffer.from('PK\x03\x04dump') },
    );

    // Crew activity feed omits both receipt and import_dump upload logs
    const crewActivity = (
      await dispatch(handle, 'GET', '/api/activity?limit=50', {
        headers: { cookie: crewHeaders.cookie! },
      })
    ).json<{ activity: Array<{ summary: string }> }>();
    const crewSummaries = crewActivity.activity.map((a) => a.summary);
    expect(crewSummaries.some((s) => s.includes('secret-receipt.pdf'))).toBe(false);
    expect(crewSummaries.some((s) => s.includes('snipe-dump.zip'))).toBe(false);

    // Scoped catalog:enrich Bearer token cannot view costs, purchase metadata, receipt bytes, or restricted activity
    const enrichToken = (
      await dispatch(handle, 'POST', '/api/tokens', {
        headers: adminHeaders,
        json: { name: 'EnrichOnly', scopes: ['catalog:enrich'] },
      })
    ).json<{ token: string }>().token;
    const enrichAuth = { authorization: `Bearer ${enrichToken}` };

    const enrichModels = (
      await dispatch(handle, 'GET', '/api/models', { headers: enrichAuth })
    ).json<{ models: Array<{ defaultReplacementCostCents: number | null }> }>();
    expect(enrichModels.models[0]!.defaultReplacementCostCents).toBeNull();

    const enrichUnit = (
      await dispatch(handle, 'GET', `/api/units/${unitId}`, { headers: enrichAuth })
    ).json<{
      unit: {
        purchaseCostCents: number | null;
        orderNumber: string | null;
        purchaseDate: string | null;
      };
      attachments: unknown[];
    }>();
    expect(enrichUnit.unit.purchaseCostCents).toBeNull();
    expect(enrichUnit.unit.orderNumber).toBeNull();
    expect(enrichUnit.unit.purchaseDate).toBeNull();
    expect(enrichUnit.attachments).toHaveLength(0);

    expect(
      (await dispatch(handle, 'GET', `/api/attachments/${receiptId}/file`, { headers: enrichAuth }))
        .status,
    ).toBe(403);

    const enrichSummaries = (
      await dispatch(handle, 'GET', '/api/activity?limit=50', { headers: enrichAuth })
    )
      .json<{ activity: Array<{ summary: string }> }>()
      .activity.map((a) => a.summary);
    expect(enrichSummaries.some((s) => s.includes('secret-receipt.pdf'))).toBe(false);
    expect(enrichSummaries.some((s) => s.includes('snipe-dump.zip'))).toBe(false);
  });

  it('persists admin companyName in instance settings and rejects crew updates with 403', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const initialMe = (
      await dispatch(handle, 'GET', '/api/auth/me', { headers: adminHeaders })
    ).json<{ companyName: string | null }>();
    expect(initialMe.companyName).toBeNull();

    const crewAttempt = await dispatch(handle, 'PATCH', '/api/settings', {
      headers: crewHeaders,
      json: { companyName: 'Unauthorized Co' },
    });
    expect(crewAttempt.status).toBe(403);

    const saved = await dispatch(handle, 'PATCH', '/api/settings', {
      headers: adminHeaders,
      json: { companyName: '  Pacific Sound & Stage  ' },
    });
    expect(saved.status).toBe(200);
    expect(saved.json<{ companyName: string | null }>().companyName).toBe('Pacific Sound & Stage');

    const updatedMe = (
      await dispatch(handle, 'GET', '/api/auth/me', { headers: crewHeaders })
    ).json<{ companyName: string | null }>();
    expect(updatedMe.companyName).toBe('Pacific Sound & Stage');

    const cleared = await dispatch(handle, 'PATCH', '/api/settings', {
      headers: adminHeaders,
      json: { companyName: '' },
    });
    expect(cleared.status).toBe(200);
    expect(cleared.json<{ companyName: string | null }>().companyName).toBeNull();

    // Auto-tag format defaults to TMP-0001 and persists admin overrides
    const defaultNext = (
      await dispatch(handle, 'GET', '/api/units/next-tag', { headers: adminHeaders })
    ).json<{ nextAssetTag: string }>().nextAssetTag;
    expect(defaultNext).toBe('TMP-0001');

    const customFmt = await dispatch(handle, 'PATCH', '/api/settings', {
      headers: adminHeaders,
      json: { autoTagFormat: { prefix: '', start: 90001, width: 5 } },
    });
    expect(customFmt.status).toBe(200);
    const customNext = (
      await dispatch(handle, 'GET', '/api/units/next-tag', { headers: adminHeaders })
    ).json<{ nextAssetTag: string }>().nextAssetTag;
    expect(customNext).toBe('90001');
  });
});
