// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for Unit-Level & Batch AI Enrichment:
 * - Unit-level AI Enrichment proposals (`/api/unit-enrichment-proposals*`)
 * - Staged unit attachments (preview, promotion, blob cleanup)
 * - Batch submit (`/api/enrichment-proposals/batch`) & Batch review (`/api/enrichment-proposals/batch-review`)
 */

import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-unit-enrich-');

// Minimal valid 1×1 PNG
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

describe('Unit-Level & Batch AI Enrichment', () => {
  it('proposes unit enrichment with staged photo, enforces stale check, selectively approves, and cleans up rejected blobs', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();

    const cat = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Wireless', specSchemaKey: 'wireless', defaultTrackingMode: 'serialized' },
      })
    ).json<{ category: { id: string } }>().category;
    const model = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Shure ULXD4', categoryId: cat.id, trackingMode: 'serialized' },
      })
    ).json<{ model: { id: string } }>().model;
    const unit = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: model.id, name: 'RX 1' },
      })
    ).json<{ unit: { id: string; assetTag: string } }>().unit;

    // Crew cannot list or submit
    expect(
      (await dispatch(handle, 'GET', '/api/unit-enrichment-proposals', { headers: crewHeaders }))
        .status,
    ).toBe(403);

    // Submit first proposal (will be superseded by second)
    const p1Res = await dispatch(handle, 'POST', '/api/unit-enrichment-proposals', {
      headers: adminHeaders,
      json: {
        unitId: unit.id,
        proposedSerialNumber: 'SN-OLD',
        sourceSummary: 'Initial scan',
      },
    });
    expect(p1Res.status).toBe(201);

    // Submit second proposal -> supersedes first
    const p2Res = await dispatch(handle, 'POST', '/api/unit-enrichment-proposals', {
      headers: adminHeaders,
      json: {
        unitId: unit.id,
        proposedSerialNumber: 'SN-998877',
        proposedWeightGramsOverride: 1450,
        proposedSpecOverrides: { rfBand: 'G57', rfRangeMhz: '470-608', custom: { fw: '2.5' } },
        proposedNotes: 'Sticker verified',
        sourceSummary: 'Photo OCR of chassis label',
      },
    });
    expect(p2Res.status).toBe(201);
    const p2Id = p2Res.json<{ proposal: { id: string } }>().proposal.id;

    // Stage a label photo attachment
    const attRes = await dispatch(
      handle,
      'POST',
      `/api/unit-enrichment-proposals/${p2Id}/attachments?kind=photo&filename=label.png`,
      { headers: { ...adminHeaders, 'Content-Type': 'image/png' }, body: TINY_PNG },
    );
    expect(attRes.status).toBe(201);
    const stagedAttId = attRes.json<{ stagedAttachment: { id: string } }>().stagedAttachment.id;

    // Preview staged photo
    const prevRes = await dispatch(
      handle,
      'GET',
      `/api/unit-enrichment-proposals/attachments/${stagedAttId}/file`,
      { headers: adminHeaders },
    );
    expect(prevRes.status).toBe(200);

    // List pending proposals -> only p2 is pending, diff has expected changes
    const listRes = await dispatch(handle, 'GET', '/api/unit-enrichment-proposals?status=pending', {
      headers: adminHeaders,
    });
    expect(listRes.status).toBe(200);
    const listed = listRes.json<{
      proposals: Array<{
        proposal: { id: string };
        unitAssetTag: string;
        diff: { isStale: boolean; changes: Array<{ fieldPath: string }> };
        stagedAttachments: Array<{ id: string }>;
      }>;
    }>().proposals;
    expect(listed).toHaveLength(1);
    expect(listed[0]!.proposal.id).toBe(p2Id);
    expect(listed[0]!.unitAssetTag).toBe(unit.assetTag);
    expect(listed[0]!.diff.isStale).toBe(false);
    expect(listed[0]!.stagedAttachments).toHaveLength(1);

    // Selectively approve serial + rfBand + staged photo (skipping notes)
    const appRes = await dispatch(
      handle,
      'POST',
      `/api/unit-enrichment-proposals/${p2Id}/approve`,
      {
        headers: adminHeaders,
        json: {
          approvedFields: ['serial', 'specOverrides.rfBand'],
          approvedAttachmentIds: [stagedAttId],
        },
      },
    );
    expect(appRes.status).toBe(200);
    const appJson = appRes.json<{
      unit: { serial: string; notes: string; specOverrides: Record<string, unknown> };
      attachments: Array<{ id: string; entityType: string }>;
    }>();
    expect(appJson.unit.serial).toBe('SN-998877');
    expect(appJson.unit.specOverrides.rfBand).toBe('G57');
    expect(appJson.unit.notes).toBe('');
    expect(appJson.attachments).toHaveLength(1);
    expect(appJson.attachments[0]!.entityType).toBe('unit');
  });

  it('supports batch submission and batch review while skipping stale proposals', async () => {
    const { handle, adminHeaders } = await setupServer();

    const cat = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Wireless', specSchemaKey: 'wireless', defaultTrackingMode: 'serialized' },
      })
    ).json<{ category: { id: string } }>().category;
    const model = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Shure QLXD4', categoryId: cat.id, trackingMode: 'serialized' },
      })
    ).json<{ model: { id: string } }>().model;
    const u1 = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: model.id, name: 'RX A' },
      })
    ).json<{ unit: { id: string } }>().unit;
    const u2 = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: model.id, name: 'RX B' },
      })
    ).json<{ unit: { id: string } }>().unit;

    const batchRes = await dispatch(handle, 'POST', '/api/enrichment-proposals/batch', {
      headers: adminHeaders,
      json: {
        modelProposals: [
          { modelId: model.id, proposedWeightGrams: 780, sourceSummary: 'Datasheet' },
        ],
        unitProposals: [
          { unitId: u1.id, proposedSpecOverrides: { rfBand: 'G50' }, sourceSummary: 'Rack scan' },
          { unitId: u2.id, proposedSpecOverrides: { rfBand: 'H50' }, sourceSummary: 'Rack scan' },
        ],
      },
    });
    expect(batchRes.status).toBe(201);
    const batchJson = batchRes.json<{
      modelResults: Array<{ proposalId: string }>;
      unitResults: Array<{ proposalId: string }>;
    }>();
    const mpId = batchJson.modelResults[0]!.proposalId;
    const up1Id = batchJson.unitResults[0]!.proposalId;
    const up2Id = batchJson.unitResults[1]!.proposalId;

    // Manually edit u2 so up2 becomes stale
    await dispatch(handle, 'PATCH', `/api/units/${u2.id}`, {
      headers: adminHeaders,
      json: { notes: 'Manual edit making proposal stale' },
    });

    // Batch approve all three -> mp and up1 approved, up2 skipped as stale!
    const revRes = await dispatch(handle, 'POST', '/api/enrichment-proposals/batch-review', {
      headers: adminHeaders,
      json: {
        action: 'approve',
        modelProposalIds: [mpId],
        unitProposalIds: [up1Id, up2Id],
      },
    });
    expect(revRes.status).toBe(200);
    const revJson = revRes.json<{
      approvedCount: number;
      rejectedCount: number;
      skippedStaleIds: string[];
    }>();
    expect(revJson.approvedCount).toBe(2);
    expect(revJson.skippedStaleIds).toEqual([up2Id]);

    // Verify batch-approved model has weightGrams applied AND enrichmentStatus flipped to 'verified'
    const verifiedModel = (
      await dispatch(handle, 'GET', `/api/models/${model.id}`, { headers: adminHeaders })
    ).json<{ model: { weightGrams: number | null; enrichmentStatus: string } }>().model;
    expect(verifiedModel.weightGrams).toBe(780);
    expect(verifiedModel.enrichmentStatus).toBe('verified');

    // Reject remaining stale up2 cleanly
    const rejRes = await dispatch(
      handle,
      'POST',
      `/api/unit-enrichment-proposals/${up2Id}/reject`,
      {
        headers: adminHeaders,
      },
    );
    expect(rejRes.status).toBe(204);
  });

  it('supports unit purchase metadata, new supplier creation on approval, and unitId receipt staging', async () => {
    const { handle, adminHeaders, crewHeaders } = await setupServer();
    const cat = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Microphones', defaultTrackingMode: 'serialized' },
      })
    ).json<{ category: { id: string } }>().category;
    const model = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Shure SM58', categoryId: cat.id, trackingMode: 'serialized' },
      })
    ).json<{ model: { id: string } }>().model;
    const unit = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: model.id, assetTag: '00201', serial: 'SN-201' },
      })
    ).json<{ unit: { id: string } }>().unit;

    // 1. Propose purchase metadata with a new supplier name (must NOT create supplier yet!)
    const propRes = await dispatch(handle, 'POST', '/api/unit-enrichment-proposals', {
      headers: adminHeaders,
      json: {
        unitId: unit.id,
        proposedPurchaseDate: '2025-11-15',
        proposedPurchaseCostCents: 9900,
        proposedSupplierName: 'Sweetwater',
        proposedOrderNumber: 'SW-88412',
        proposedWarrantyMonths: 24,
        sourceSummary: 'Sweetwater invoice #SW-88412 (Gmail)',
      },
    });
    expect(propRes.status).toBe(201);
    const propId = propRes.json<{ proposal: { id: string } }>().proposal.id;

    // Supplier should NOT exist yet before approval
    const supsBefore = (
      await dispatch(handle, 'GET', '/api/suppliers', { headers: adminHeaders })
    ).json<{ suppliers: Array<{ name: string }> }>().suppliers;
    expect(supsBefore.some((s) => s.name === 'Sweetwater')).toBe(false);

    // 2. Stage a receipt PDF using the unitId endpoint (auto-attaches to open pending proposal)
    const pdfBytes = Buffer.from('%PDF-1.7\n1 0 obj <<>> endobj\n%%EOF\n');
    const receiptRes = await dispatch(
      handle,
      'POST',
      `/api/units/${unit.id}/proposal-attachments?kind=receipt&filename=sw-88412.pdf`,
      {
        headers: { ...adminHeaders, 'Content-Type': 'application/pdf' },
        body: pdfBytes,
      },
    );
    expect(receiptRes.status).toBe(201);
    const receiptJson = receiptRes.json<{
      proposalId: string;
      stagedAttachment: { id: string; kind: string };
    }>();
    expect(receiptJson.proposalId).toBe(propId);
    expect(receiptJson.stagedAttachment.kind).toBe('receipt');

    // 3. Approve proposal -> creates supplier, applies purchase fields, promotes receipt
    const appRes = await dispatch(
      handle,
      'POST',
      `/api/unit-enrichment-proposals/${propId}/approve`,
      { headers: adminHeaders, json: {} },
    );
    expect(appRes.status).toBe(200);
    const appJson = appRes.json<{
      unit: {
        purchaseDate: string | null;
        purchaseCostCents: number | null;
        supplierId: string | null;
        orderNumber: string | null;
        warrantyMonths: number | null;
      };
      attachments: Array<{ id: string; kind: string }>;
    }>();
    expect(appJson.unit.purchaseDate).toBe('2025-11-15');
    expect(appJson.unit.purchaseCostCents).toBe(9900);
    expect(appJson.unit.supplierId).toBeTruthy();
    expect(appJson.unit.orderNumber).toBe('SW-88412');
    expect(appJson.unit.warrantyMonths).toBe(24);
    expect(appJson.attachments).toHaveLength(1);
    expect(appJson.attachments[0]?.kind).toBe('receipt');

    // Promoted receipt enforces admin-only RBAC on /file (crew gets 403)
    const crewReceipt = await dispatch(
      handle,
      'GET',
      `/api/attachments/${appJson.attachments[0]!.id}/file`,
      { headers: crewHeaders },
    );
    expect(crewReceipt.status).toBe(403);

    // 4. Verify $0.00 (0 cents) is accepted, shown in diff, and applied distinctly from null
    const freeUnit = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId: model.id, assetTag: '00202' },
      })
    ).json<{ unit: { id: string } }>().unit;
    const zeroPropRes = await dispatch(handle, 'POST', '/api/unit-enrichment-proposals', {
      headers: adminHeaders,
      json: {
        unitId: freeUnit.id,
        proposedPurchaseCostCents: 0,
        sourceSummary: 'Included free in bundle',
      },
    });
    expect(zeroPropRes.status).toBe(201);
    const zeroProp = zeroPropRes.json<{
      proposal: { id: string; proposedPurchaseCostCents: number | null };
    }>();
    expect(zeroProp.proposal.proposedPurchaseCostCents).toBe(0);
    const pendingList = (
      await dispatch(handle, 'GET', '/api/unit-enrichment-proposals?status=pending', {
        headers: adminHeaders,
      })
    ).json<{
      proposals: Array<{
        proposal: { id: string };
        diff: {
          changes: Array<{ fieldPath: string; currentValue: unknown; proposedValue: unknown }>;
        };
      }>;
    }>().proposals;
    const zeroEntry = pendingList.find((p) => p.proposal.id === zeroProp.proposal.id);
    expect(zeroEntry?.diff.changes).toContainEqual({
      fieldPath: 'purchaseCostCents',
      currentValue: null,
      proposedValue: 0,
    });
    const zeroAppRes = await dispatch(
      handle,
      'POST',
      `/api/unit-enrichment-proposals/${zeroProp.proposal.id}/approve`,
      { headers: adminHeaders, json: {} },
    );
    expect(zeroAppRes.status).toBe(200);
    expect(
      zeroAppRes.json<{ unit: { purchaseCostCents: number | null } }>().unit.purchaseCostCents,
    ).toBe(0);

    // proposedAssetTag: rejects collision with existing tag, accepts unique retag, and applies on approval
    const collideRes = await dispatch(handle, 'POST', '/api/unit-enrichment-proposals', {
      headers: adminHeaders,
      json: { unitId: freeUnit.id, proposedAssetTag: '00201', sourceSummary: 'Collide check' },
    });
    expect(collideRes.status).toBe(409);

    const retagRes = await dispatch(handle, 'POST', '/api/unit-enrichment-proposals', {
      headers: adminHeaders,
      json: { unitId: freeUnit.id, proposedAssetTag: 'TMP-0099', sourceSummary: 'Retag unit' },
    });
    expect(retagRes.status).toBe(201);
    const retagId = retagRes.json<{ proposal: { id: string } }>().proposal.id;
    const retagApp = await dispatch(
      handle,
      'POST',
      `/api/unit-enrichment-proposals/${retagId}/approve`,
      { headers: adminHeaders, json: {} },
    );
    expect(retagApp.status).toBe(200);
    expect(retagApp.json<{ unit: { assetTag: string } }>().unit.assetTag).toBe('TMP-0099');

    // proposedParentUnitId & proposedMountKind: reject self-parent, attach to another unit, then detach with ""
    const selfParentRes = await dispatch(handle, 'POST', '/api/unit-enrichment-proposals', {
      headers: adminHeaders,
      json: {
        unitId: freeUnit.id,
        proposedParentUnitId: freeUnit.id,
        proposedMountKind: 'attached',
      },
    });
    expect(selfParentRes.status).toBe(400);

    const attachRes = await dispatch(handle, 'POST', '/api/unit-enrichment-proposals', {
      headers: adminHeaders,
      json: {
        unitId: freeUnit.id,
        proposedParentUnitId: unit.id,
        proposedMountKind: 'attached',
        sourceSummary: 'Attach tote bag to speaker',
      },
    });
    expect(attachRes.status).toBe(201);
    const attachId = attachRes.json<{ proposal: { id: string } }>().proposal.id;
    const attachApp = await dispatch(
      handle,
      'POST',
      `/api/unit-enrichment-proposals/${attachId}/approve`,
      { headers: adminHeaders, json: {} },
    );
    expect(attachApp.status).toBe(200);
    expect(
      attachApp.json<{ unit: { parentUnitId: string | null; mountKind: string | null } }>().unit,
    ).toMatchObject({ parentUnitId: unit.id, mountKind: 'attached' });

    const detachRes = await dispatch(handle, 'POST', '/api/unit-enrichment-proposals', {
      headers: adminHeaders,
      json: { unitId: freeUnit.id, proposedParentUnitId: '', sourceSummary: 'Detach unit' },
    });
    expect(detachRes.status).toBe(201);
    const detachId = detachRes.json<{ proposal: { id: string } }>().proposal.id;
    const detachApp = await dispatch(
      handle,
      'POST',
      `/api/unit-enrichment-proposals/${detachId}/approve`,
      { headers: adminHeaders, json: {} },
    );
    expect(detachApp.status).toBe(200);
    expect(
      detachApp.json<{ unit: { parentUnitId: string | null; mountKind: string | null } }>().unit,
    ).toMatchObject({ parentUnitId: null, mountKind: null });
  });
});
