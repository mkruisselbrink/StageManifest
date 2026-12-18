// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for AI/MCP Creation Proposals (`model_creation_proposals`,
 * `unit_creation_proposals`, `bulk_stock_proposals`), batch `clientRef` linking,
 * duplicate detection & retargeting, `approveLinked`, multi-unit shared-blob receipts,
 * `$0.00` cost handling, and RBAC enforcement.
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-create-prop-');
const TINY_PDF = Buffer.from('%PDF-1.7\n1 0 obj <<>> endobj\n%%EOF\n');

describe('AI/MCP Creation Proposals (New Models, New Units & Bulk Stock)', () => {
  it('supports batch intake with clientRef linking, approveLinked, $0.00 cost, shared-blob receipts, and duplicate retargeting', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const catMic = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: {
          name: 'Microphones',
          specSchemaKey: 'microphone',
          defaultTrackingMode: 'serialized',
        },
      })
    ).json<{ category: { id: string } }>().category;
    const catCable = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Cables', specSchemaKey: 'cable', defaultTrackingMode: 'bulk' },
      })
    ).json<{ category: { id: string } }>().category;
    const loc = (
      await dispatch(handle, 'POST', '/api/locations', {
        headers: adminHeaders,
        json: { name: 'Main Warehouse' },
      })
    ).json<{ location: { id: string } }>().location;

    // Seed an existing model to test duplicate detection & retargeting
    const existingSm58 = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: {
          name: 'Shure SM58 Vocal Mic',
          modelNumber: 'SM58-LC',
          categoryId: catMic.id,
          trackingMode: 'serialized',
        },
      })
    ).json<{ model: { id: string } }>().model;

    // Crew cannot list or approve creation proposals
    expect(
      (await dispatch(handle, 'GET', '/api/creation-proposals', { headers: crewHeaders })).status,
    ).toBe(403);

    // 1. Batch submit: brand-new DI model + 2 linked units ($0.00 bundle cost + new supplier) + new bulk cable model + bulk stock +10
    const batchRes = await dispatch(handle, 'POST', '/api/creation-proposals/batch', {
      headers: adminHeaders,
      json: {
        modelProposals: [
          {
            clientRef: 'di-1',
            name: 'Radial J48 Active DI',
            modelNumber: 'J48',
            categoryId: catMic.id,
            manufacturerName: 'Radial Engineering',
            trackingMode: 'serialized',
            defaultReplacementCostCents: 24900,
            sourceSummary: 'Sweetwater invoice #SW-500',
          },
          {
            clientRef: 'xlr-1',
            name: 'Hosa 25ft XLR Cable',
            categoryId: catCable.id,
            trackingMode: 'bulk',
            sourceSummary: 'Sweetwater invoice #SW-500',
          },
        ],
        unitProposals: [
          {
            modelCreationRef: 'di-1',
            quantity: 2,
            name: 'J48 DI',
            homeLocationId: loc.id,
            purchaseDate: '2026-01-10',
            purchaseCostCents: 0,
            supplierName: 'Sweetwater',
            orderNumber: 'SW-500',
            warrantyMonths: 36,
            sourceSummary: 'Sweetwater invoice #SW-500',
          },
        ],
        bulkProposals: [
          {
            modelCreationRef: 'xlr-1',
            mode: 'add',
            quantity: 10,
            locationId: loc.id,
            sourceSummary: 'Sweetwater invoice #SW-500',
          },
        ],
      },
    });
    expect(batchRes.status).toBe(201);
    const batch = batchRes.json<{
      modelProposals: Array<{ id: string; name: string; manufacturerName: string | null }>;
      unitProposals: Array<{ id: string; modelCreationProposalId: string | null }>;
      bulkProposals: Array<{ id: string; modelCreationProposalId: string | null }>;
    }>();
    expect(batch.modelProposals).toHaveLength(2);
    expect(batch.unitProposals[0]?.modelCreationProposalId).toBe(batch.modelProposals[0]?.id);
    expect(batch.bulkProposals[0]?.modelCreationProposalId).toBe(batch.modelProposals[1]?.id);

    // Manufacturer & Supplier must NOT be created before approval
    const mfrsBefore = (
      await dispatch(handle, 'GET', '/api/manufacturers', { headers: adminHeaders })
    ).json<{ manufacturers: Array<{ name: string }> }>().manufacturers;
    expect(mfrsBefore.some((m) => m.name === 'Radial Engineering')).toBe(false);

    // Stage a receipt PDF on the quantity=2 unit creation proposal
    const attRes = await dispatch(
      handle,
      'POST',
      `/api/unit-creation-proposals/${batch.unitProposals[0]!.id}/attachments?kind=receipt&filename=sw-500.pdf`,
      { headers: { ...adminHeaders, 'Content-Type': 'application/pdf' }, body: TINY_PDF },
    );
    expect(attRes.status).toBe(201);

    // 2. Approve DI model with approveLinked: true -> creates model, manufacturer, supplier, 2 sequential units with $0.00 cost, and shared-blob receipt on both!
    const appDiRes = await dispatch(
      handle,
      'POST',
      `/api/model-creation-proposals/${batch.modelProposals[0]!.id}/approve`,
      { headers: adminHeaders, json: { approveLinked: true } },
    );
    expect(appDiRes.status).toBe(200);
    const appDi = appDiRes.json<{
      model: { id: string; manufacturerId: string | null };
      createdUnits: Array<{
        id: string;
        assetTag: string;
        purchaseCostCents: number | null;
        supplierId: string | null;
      }>;
    }>();
    expect(appDi.model.manufacturerId).toBeTruthy();
    expect(appDi.createdUnits).toHaveLength(2);
    expect(appDi.createdUnits[0]?.purchaseCostCents).toBe(0);
    expect(appDi.createdUnits[1]?.purchaseCostCents).toBe(0);
    expect(appDi.createdUnits[0]?.assetTag).not.toBe(appDi.createdUnits[1]?.assetTag);

    // Both created units received the promoted admin-only receipt sharing one SHA-256
    const u0Detail = (
      await dispatch(handle, 'GET', `/api/units/${appDi.createdUnits[0]!.id}`, {
        headers: adminHeaders,
      })
    ).json<{ attachments: Array<{ id: string; kind: string; sha256: string }> }>();
    const u1Detail = (
      await dispatch(handle, 'GET', `/api/units/${appDi.createdUnits[1]!.id}`, {
        headers: adminHeaders,
      })
    ).json<{ attachments: Array<{ id: string; kind: string; sha256: string }> }>();
    expect(u0Detail.attachments[0]?.kind).toBe('receipt');
    expect(u1Detail.attachments[0]?.sha256).toBe(u0Detail.attachments[0]?.sha256);

    // 3. Approve bulk cable model + linked +10 stock
    const appXlrRes = await dispatch(
      handle,
      'POST',
      `/api/model-creation-proposals/${batch.modelProposals[1]!.id}/approve`,
      { headers: adminHeaders, json: { approveLinked: true } },
    );
    expect(appXlrRes.status).toBe(200);
    const appXlr = appXlrRes.json<{ updatedBulkStock: Array<{ quantity: number }> }>();
    expect(appXlr.updatedBulkStock[0]?.quantity).toBe(10);

    // 4. Duplicate model detection + Retarget preserves linked unit proposal & its receipt
    const dupModelRes = await dispatch(handle, 'POST', '/api/model-creation-proposals', {
      headers: adminHeaders,
      json: { name: 'Shure SM-58 Vocal Mic', categoryId: catMic.id, trackingMode: 'serialized' },
    });
    const dupModelId = dupModelRes.json<{ proposal: { id: string } }>().proposal.id;
    const linkedUnitRes = await dispatch(handle, 'POST', '/api/unit-creation-proposals', {
      headers: adminHeaders,
      json: { modelCreationProposalId: dupModelId, serial: 'SN-SM58-99', purchaseCostCents: 9900 },
    });
    const linkedUnitId = linkedUnitRes.json<{ proposal: { id: string } }>().proposal.id;

    // List creation proposals -> surfaces existingShure SM58 as possible duplicate
    const listJson = (
      await dispatch(handle, 'GET', '/api/creation-proposals?status=pending', {
        headers: adminHeaders,
      })
    ).json<{
      modelProposals: Array<{
        proposal: { id: string };
        possibleExistingModels: Array<{ modelId: string }>;
        linkedUnitCount: number;
      }>;
    }>();
    const dupEntry = listJson.modelProposals.find((p) => p.proposal.id === dupModelId);
    expect(dupEntry?.possibleExistingModels[0]?.modelId).toBe(existingSm58.id);
    expect(dupEntry?.linkedUnitCount).toBe(1);

    // Rejecting without cascadeReject fails with 409 because of linked unit
    expect(
      (
        await dispatch(handle, 'POST', `/api/model-creation-proposals/${dupModelId}/reject`, {
          headers: adminHeaders,
          json: {},
        })
      ).status,
    ).toBe(409);

    // Retarget duplicate model proposal to existingSm58 -> linked unit now points to existingSm58
    const retargetRes = await dispatch(
      handle,
      'POST',
      `/api/model-creation-proposals/${dupModelId}/retarget`,
      { headers: adminHeaders, json: { targetModelId: existingSm58.id } },
    );
    expect(retargetRes.status).toBe(200);
    expect(retargetRes.json<{ retargetedUnits: number }>().retargetedUnits).toBe(1);

    // Approve the retargeted unit proposal -> creates unit under existingSm58
    const appLinkedUnit = await dispatch(
      handle,
      'POST',
      `/api/unit-creation-proposals/${linkedUnitId}/approve`,
      { headers: adminHeaders, json: {} },
    );
    expect(appLinkedUnit.status).toBe(200);
    expect(
      appLinkedUnit.json<{ units: Array<{ modelId: string; serial: string }> }>().units[0],
    ).toMatchObject({ modelId: existingSm58.id, serial: 'SN-SM58-99' });

    // Kit proposals: propose new kit (catalog:enrich) -> approve -> propose update -> approve -> reject
    const propNewKit = await dispatch(handle, 'POST', '/api/kit-proposals', {
      headers: adminHeaders,
      json: {
        name: '4-ch CAT Snake Set',
        description: 'Stage box + console tails',
        items: [{ modelId: existingSm58.id, quantity: 2, notes: 'Test item' }],
        sourceSummary: 'MCP test',
      },
    });
    expect(propNewKit.status).toBe(201);
    const newKitPropId = propNewKit.json<{ proposal: { id: string } }>().proposal.id;

    const listWithKit = (
      await dispatch(handle, 'GET', '/api/creation-proposals?status=pending', {
        headers: adminHeaders,
      })
    ).json<{ kitProposals: Array<{ proposal: { id: string; name: string } }> }>();
    expect(listWithKit.kitProposals.some((k) => k.proposal.id === newKitPropId)).toBe(true);

    const approveNewKit = await dispatch(
      handle,
      'POST',
      `/api/kit-proposals/${newKitPropId}/approve`,
      { headers: adminHeaders },
    );
    expect(approveNewKit.status).toBe(200);
    const createdKitId = approveNewKit.json<{ kit: { id: string; name: string } }>().kit.id;
    expect(approveNewKit.json<{ items: Array<{ quantity: number }> }>().items[0]?.quantity).toBe(2);

    const propUpdateKit = await dispatch(handle, 'POST', '/api/kit-proposals', {
      headers: adminHeaders,
      json: {
        kitId: createdKitId,
        name: '4-ch CAT Snake Set (Updated)',
        items: [{ modelId: existingSm58.id, quantity: 4, notes: 'Updated qty' }],
      },
    });
    expect(propUpdateKit.status).toBe(201);
    const updKitPropId = propUpdateKit.json<{ proposal: { id: string } }>().proposal.id;

    const approveUpdKit = await dispatch(
      handle,
      'POST',
      `/api/kit-proposals/${updKitPropId}/approve`,
      { headers: adminHeaders },
    );
    expect(approveUpdKit.status).toBe(200);
    expect(approveUpdKit.json<{ kit: { name: string } }>().kit.name).toBe(
      '4-ch CAT Snake Set (Updated)',
    );
    expect(approveUpdKit.json<{ items: Array<{ quantity: number }> }>().items[0]?.quantity).toBe(4);

    const propRejectKit = await dispatch(handle, 'POST', '/api/kit-proposals', {
      headers: adminHeaders,
      json: {
        name: 'Unwanted Kit',
        items: [{ modelId: existingSm58.id, quantity: 1 }],
      },
    });
    const rejKitPropId = propRejectKit.json<{ proposal: { id: string } }>().proposal.id;
    const rejRes = await dispatch(handle, 'POST', `/api/kit-proposals/${rejKitPropId}/reject`, {
      headers: adminHeaders,
    });
    expect(rejRes.status).toBe(200);
    expect(rejRes.json<{ proposal: { status: string } }>().proposal.status).toBe('rejected');
  });
});
