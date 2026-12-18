// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for AI enrichment proposal submission, payload normalization,
 * staged attachment uploads (manuals, photos, speaker JSON, other files),
 * admin-only previews, selective approval promotion, rejection cleanup, and DC barrel seeding.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-enrich-');

const VALID_PDF = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
const VALID_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_OTHER = new TextEncoder().encode('GLL-PLACEHOLDER-DATA-FOR-TEST');

describe('Enrichment proposals and staged attachments', () => {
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
      proposals: Array<{
        proposal: { modelId: string };
        modelName: string | null;
        stagedAttachments: unknown[];
      }>;
    }>().proposals;
    expect(proposals).toHaveLength(1);
    expect(proposals[0]!.proposal.modelId).toBe(modelId);
    expect(proposals[0]!.stagedAttachments).toEqual([]);
  });

  it('stages manuals, photos, and arbitrary files under catalog:enrich only, supports admin preview, reparents on supersede, and promotes/cleans up selectively', async () => {
    const { handle, adminHeaders } = await setupServer();

    // Verify split 5.5x2.1 & 5.5x2.5 DC barrel connectors are seeded and legacy generic dc-barrel is absent
    const connRes = await dispatch(handle, 'GET', '/api/connector-types', {
      headers: adminHeaders,
    });
    const connIds = new Set(
      connRes.json<{ connectorTypes: Array<{ id: string }> }>().connectorTypes.map((c) => c.id),
    );
    expect(connIds.has('dc-barrel-2.1-m')).toBe(true);
    expect(connIds.has('dc-barrel-2.1-lock-f')).toBe(true);
    expect(connIds.has('dc-barrel-2.5-m')).toBe(true);
    expect(connIds.has('dc-barrel-2.5-lock-f')).toBe(true);
    expect(connIds.has('dc-barrel-m')).toBe(false);
    expect(connIds.has('dc-barrel-f')).toBe(false);

    // Mint a strictly least-privilege catalog:read + catalog:enrich token (NO attachments:write!)
    const tokRes = await dispatch(handle, 'POST', '/api/tokens', {
      headers: adminHeaders,
      json: { name: 'enrich-only', scopes: ['catalog:read', 'catalog:enrich'] },
    });
    expect(tokRes.status).toBe(201);
    const enrichToken = tokRes.json<{ token: string }>().token;
    const enrichHeaders = { Authorization: `Bearer ${enrichToken}` };

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Video Switchers' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'ATEM Mini Pro', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;

    // Direct attachment upload is rejected without attachments:write
    const directDenied = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=manual_pdf&filename=direct.pdf`,
      { headers: { ...enrichHeaders, 'Content-Type': 'application/pdf' }, body: VALID_PDF },
    );
    expect(directDenied.status).toBe(403);

    // Non-PDF spoof and disallowed sensitive attachment kinds are rejected
    const fakePdf = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/proposal-attachments?kind=manual_pdf&filename=fake.pdf`,
      {
        headers: { ...enrichHeaders, 'Content-Type': 'application/pdf' },
        body: new TextEncoder().encode('<html>404</html>'),
      },
    );
    expect(fakePdf.status).toBe(400);

    const disallowedKind = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/proposal-attachments?kind=receipt&filename=receipt.pdf`,
      { headers: { ...enrichHeaders, 'Content-Type': 'application/pdf' }, body: VALID_PDF },
    );
    expect(disallowedKind.status).toBe(400);

    // 1. Stage manual PDF FIRST (auto-creates pending proposal)
    const stagedPdfRes = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/proposal-attachments?kind=manual_pdf&filename=ATEM-Manual.pdf&sourceUrl=${encodeURIComponent('https://example.com/atem.pdf')}`,
      { headers: { ...enrichHeaders, 'Content-Type': 'application/pdf' }, body: VALID_PDF },
    );
    expect(stagedPdfRes.status).toBe(201);
    const stagedPdf = stagedPdfRes.json<{
      proposalId: string;
      stagedAttachment: { id: string; storagePath: string; kind: string; mimeType: string };
    }>();
    expect(stagedPdf.stagedAttachment.kind).toBe('manual_pdf');
    expect(stagedPdf.stagedAttachment.mimeType).toBe('application/pdf');

    // Staged PDF is NOT yet visible on live model and model still shows up as missingManual=true
    const liveBefore = (
      await dispatch(handle, 'GET', `/api/models/${modelId}`, { headers: adminHeaders })
    ).json<{ attachments: unknown[] }>();
    expect(liveBefore.attachments).toHaveLength(0);
    const missingBefore = (
      await dispatch(handle, 'GET', '/api/models?missingManual=true', { headers: enrichHeaders })
    ).json<{ models: Array<{ id: string }> }>();
    expect(missingBefore.models.some((m) => m.id === modelId)).toBe(true);

    // 2. Submit spec/port proposal SECOND -> reparents staged PDF onto the new pending proposal
    const specPropRes = await dispatch(handle, 'POST', `/api/models/${modelId}/proposals`, {
      headers: enrichHeaders,
      json: {
        proposedWeightGrams: 550,
        proposedPorts: {
          schemaVersion: 1,
          items: [
            {
              direction: 'in',
              connector: 'dc-barrel-2.5-lock-f',
              signal: 'power-dc',
              count: 1,
              label: '12V DC Locking Power In',
            },
          ],
        },
        sourceSummary: 'Blackmagic ATEM Mini Pro manual',
      },
    });
    expect(specPropRes.status).toBe(201);
    const activeProposalId = specPropRes.json<{ proposal: { id: string } }>().proposal.id;

    // 3. Stage a photo and an arbitrary "other" attachment on the same active proposal
    const stagedPhotoRes = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/proposal-attachments?kind=photo&filename=atem.png`,
      { headers: { ...enrichHeaders, 'Content-Type': 'image/png' }, body: VALID_PNG },
    );
    expect(stagedPhotoRes.status).toBe(201);
    const stagedPhoto = stagedPhotoRes.json<{
      proposalId: string;
      stagedAttachment: { id: string; storagePath: string };
    }>();
    expect(stagedPhoto.proposalId).toBe(activeProposalId);

    const stagedOtherRes = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/proposal-attachments?kind=other&filename=atem.gll`,
      {
        headers: { ...enrichHeaders, 'Content-Type': 'application/octet-stream' },
        body: VALID_OTHER,
      },
    );
    expect(stagedOtherRes.status).toBe(201);
    const stagedOther = stagedOtherRes.json<{
      stagedAttachment: { id: string; storagePath: string };
    }>();

    // Preview route requires admin (catalog:enrich_review), blocks enrich token
    const previewDenied = await dispatch(
      handle,
      'GET',
      `/api/enrichment/attachments/${stagedPdf.stagedAttachment.id}/file`,
      { headers: enrichHeaders },
    );
    expect(previewDenied.status).toBe(403);

    const previewOk = await dispatch(
      handle,
      'GET',
      `/api/enrichment/attachments/${stagedPdf.stagedAttachment.id}/file`,
      { headers: adminHeaders },
    );
    expect(previewOk.status).toBe(200);
    expect(previewOk.headers['content-type']).toBe('application/pdf');

    // Queue shows all 3 staged attachments carried onto the single active proposal
    const queue = (
      await dispatch(handle, 'GET', '/api/enrichment/proposals?status=pending', {
        headers: adminHeaders,
      })
    ).json<{
      proposals: Array<{
        proposal: { id: string };
        stagedAttachments: Array<{ id: string; filename: string }>;
      }>;
    }>().proposals;
    expect(queue).toHaveLength(1);
    expect(queue[0]!.proposal.id).toBe(activeProposalId);
    expect(queue[0]!.stagedAttachments).toHaveLength(3);

    // 4. Selectively approve fields + PDF + photo, leaving `atem.gll` unchecked
    const approveRes = await dispatch(
      handle,
      'POST',
      `/api/enrichment/proposals/${activeProposalId}/approve`,
      {
        headers: adminHeaders,
        json: {
          approvedFields: ['weightGrams', 'ports'],
          approvedAttachmentIds: [stagedPdf.stagedAttachment.id, stagedPhoto.stagedAttachment.id],
        },
      },
    );
    expect(approveRes.status).toBe(200);
    const approvedBody = approveRes.json<{
      model: { weightGrams: number; imageAttachmentId: string | null };
      attachments: Array<{ id: string; kind: string; filename: string }>;
    }>();
    expect(approvedBody.model.weightGrams).toBe(550);
    expect(approvedBody.model.imageAttachmentId).toBeTruthy();
    expect(approvedBody.attachments.map((a) => a.filename)).toEqual([
      'ATEM-Manual.pdf',
      'atem.png',
    ]);

    // Unchecked blob was unlinked from disk; promoted PDF cleared missingManual=true
    expect(
      fs.existsSync(path.join(handle.config.uploadsDir, stagedOther.stagedAttachment.storagePath)),
    ).toBe(false);
    const missingAfter = (
      await dispatch(handle, 'GET', '/api/models?missingManual=true', { headers: enrichHeaders })
    ).json<{ models: Array<{ id: string }> }>();
    expect(missingAfter.models.some((m) => m.id === modelId)).toBe(false);

    // 5. Rejecting a proposal cleans up its staged attachment blob immediately
    const rejectStageRes = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/proposal-attachments?kind=other&filename=discard-me.txt`,
      {
        headers: { ...enrichHeaders, 'Content-Type': 'text/plain' },
        body: new TextEncoder().encode('unique-reject-blob-content-12345'),
      },
    );
    expect(rejectStageRes.status).toBe(201);
    const rejectStaged = rejectStageRes.json<{
      proposalId: string;
      stagedAttachment: { storagePath: string };
    }>();
    const rejectBlobPath = path.join(
      handle.config.uploadsDir,
      rejectStaged.stagedAttachment.storagePath,
    );
    expect(fs.existsSync(rejectBlobPath)).toBe(true);

    const rejectRes = await dispatch(
      handle,
      'POST',
      `/api/enrichment/proposals/${rejectStaged.proposalId}/reject`,
      { headers: adminHeaders },
    );
    expect(rejectRes.status).toBe(200);
    expect(fs.existsSync(rejectBlobPath)).toBe(false);
  });

  it('supports staging acoustic charts/GLL and non-destructive attachment reclassification proposals', async () => {
    const { handle, adminHeaders } = await setupServer();
    const tokRes = await dispatch(handle, 'POST', '/api/tokens', {
      headers: adminHeaders,
      json: { name: 'enrich-reclass', scopes: ['catalog:read', 'catalog:enrich'] },
    });
    expect(tokRes.status).toBe(201);
    const enrichHeaders = { Authorization: `Bearer ${tokRes.json<{ token: string }>().token}` };
    const validGll = new Uint8Array([0x45, 0x47, 0x4c, 0x4c, 0x01, 0x00, 0x00, 0x00]);

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Microphones', specSchemaKey: 'microphone' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Shure Beta 58A', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;

    // Upload a polar chart initially misclassified as photo (auto-promoted as hero)
    const uploadRes = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=photo&filename=beta58a-graph.png`,
      {
        headers: { ...adminHeaders, 'Content-Type': 'image/png' },
        body: VALID_PNG,
      },
    );
    expect(uploadRes.status).toBe(201);
    const misclassifiedAttId = uploadRes.json<{ attachment: { id: string } }>().attachment.id;

    // Enrichment agent can fetch the attachment bytes to inspect visually
    const fetchFileRes = await dispatch(
      handle,
      'GET',
      `/api/attachments/${misclassifiedAttId}/file`,
      {
        headers: enrichHeaders,
      },
    );
    expect(fetchFileRes.status).toBe(200);
    expect(fetchFileRes.headers['content-type']).toBe('image/png');

    // Incompatible reclassification proposal fails fast with 400
    const badProp = await dispatch(handle, 'POST', `/api/models/${modelId}/proposals`, {
      headers: enrichHeaders,
      json: {
        proposedAttachmentReclassifications: [
          { attachmentId: misclassifiedAttId, proposedKind: 'gll_data' },
        ],
        sourceSummary: 'Bad reclassification test',
      },
    });
    expect(badProp.status).toBe(400);

    // Valid reclassification proposal + staged GLL file
    const propRes = await dispatch(handle, 'POST', `/api/models/${modelId}/proposals`, {
      headers: enrichHeaders,
      json: {
        proposedAttachmentReclassifications: [
          { attachmentId: misclassifiedAttId, proposedKind: 'polar_pattern_chart' },
        ],
        sourceSummary: 'Visually inspected PNG and confirmed polar plot',
      },
    });
    expect(propRes.status).toBe(201);
    const proposalId = propRes.json<{ proposal: { id: string } }>().proposal.id;

    const stageGllRes = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/proposal-attachments?kind=gll_data&filename=beta58a.gll&proposalId=${proposalId}`,
      {
        headers: { ...enrichHeaders, 'Content-Type': 'application/octet-stream' },
        body: validGll,
      },
    );
    expect(stageGllRes.status).toBe(201);

    // Queue hydrates reclassification with filename and currentKind
    const queue = (
      await dispatch(handle, 'GET', '/api/enrichment/proposals?status=pending', {
        headers: adminHeaders,
      })
    ).json<{
      proposals: Array<{
        proposal: { id: string };
        reclassifications: Array<{
          attachmentId: string;
          filename: string;
          currentKind: string;
          proposedKind: string;
        }>;
      }>;
    }>();
    const row = queue.proposals.find((p) => p.proposal.id === proposalId)!;
    expect(row.reclassifications).toEqual([
      expect.objectContaining({
        attachmentId: misclassifiedAttId,
        filename: 'beta58a-graph.png',
        currentKind: 'photo',
        proposedKind: 'polar_pattern_chart',
      }),
    ]);

    // Approving applies reclassification, clears hijacked hero imageAttachmentId, and promotes GLL
    const approveRes = await dispatch(
      handle,
      'POST',
      `/api/enrichment/proposals/${proposalId}/approve`,
      { headers: adminHeaders, json: {} },
    );
    expect(approveRes.status).toBe(200);
    const detail = (
      await dispatch(handle, 'GET', `/api/models/${modelId}`, { headers: adminHeaders })
    ).json<{
      model: { imageAttachmentId: string | null };
      attachments: Array<{ id: string; kind: string }>;
    }>();
    expect(detail.model.imageAttachmentId).toBeNull();
    expect(detail.attachments.find((a) => a.id === misclassifiedAttId)?.kind).toBe(
      'polar_pattern_chart',
    );
    expect(detail.attachments.some((a) => a.kind === 'gll_data')).toBe(true);
  });
});
