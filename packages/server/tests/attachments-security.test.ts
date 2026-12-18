// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for attachment access control (`receipt` and `import_dump` visibility
 * and download guards), strict magic-byte MIME enforcement, and `wss_speaker` validation.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-fixtures.js';

const setupServer = useTestServer('sm-att-sec-');

describe('Attachments access control & upload validation', () => {
  it('hides unit receipt attachments from crew while allowing photo access', async () => {
    const { handle, dataDir, adminHeaders, crewHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Mics' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'SM58', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const unitId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    const uploadsDir = path.join(dataDir, 'uploads');
    fs.mkdirSync(uploadsDir, { recursive: true });
    fs.writeFileSync(path.join(uploadsDir, 'receipt.pdf'), '%PDF-1.4 secret invoice');
    fs.writeFileSync(path.join(uploadsDir, 'photo.jpg'), 'fakejpg');
    const now = new Date().toISOString();
    handle.db.run(
      `INSERT INTO attachments (id, entity_type, entity_id, kind, filename, mime_type, byte_size, sha256, storage_path, created_at)
       VALUES
       ('att-rcpt', 'unit', ?, 'receipt', 'invoice.pdf', 'application/pdf', 23, 'aaa', 'receipt.pdf', ?),
       ('att-pic', 'unit', ?, 'photo', 'unit.jpg', 'image/jpeg', 7, 'bbb', 'photo.jpg', ?)`,
      unitId,
      now,
      unitId,
      now,
    );

    const adminDetail = (
      await dispatch(handle, 'GET', `/api/units/${unitId}`, { headers: adminHeaders })
    ).json<{ attachments: Array<{ id: string; kind: string }> }>();
    expect(adminDetail.attachments.map((a) => a.kind).sort()).toEqual(['photo', 'receipt']);

    const crewDetail = (
      await dispatch(handle, 'GET', `/api/units/${unitId}`, { headers: crewHeaders })
    ).json<{ attachments: Array<{ id: string; kind: string }> }>();
    expect(crewDetail.attachments.map((a) => a.kind)).toEqual(['photo']);

    expect(
      (await dispatch(handle, 'GET', '/api/attachments/att-rcpt/file', { headers: crewHeaders }))
        .status,
    ).toBe(403);
    expect(
      (await dispatch(handle, 'GET', '/api/attachments/att-rcpt/file', { headers: adminHeaders }))
        .status,
    ).toBe(200);
    expect(
      (await dispatch(handle, 'GET', '/api/attachments/att-pic/file', { headers: crewHeaders }))
        .status,
    ).toBe(200);
  });

  it('hides model receipt and import_dump attachments from crew and non-admin tokens', async () => {
    const { handle, adminHeaders, crewHeaders, uploadHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Mixers' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'SQ-5', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;

    const receiptRes = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=receipt&filename=inv.pdf`,
      { headers: uploadHeaders('admin'), body: Buffer.from('%PDF-1.4 model receipt') },
    );
    expect(receiptRes.status).toBe(201);

    const dumpRes = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=import_dump&filename=backup.zip`,
      { headers: uploadHeaders('admin'), body: Buffer.from('PKdump') },
    );
    expect(dumpRes.status).toBe(201);
    const dumpId = dumpRes.json<{ attachment: { id: string } }>().attachment.id;

    const readToken = (
      await dispatch(handle, 'POST', '/api/tokens', {
        headers: adminHeaders,
        json: { name: 'ReadOnly', scopes: ['catalog:read'] },
      })
    ).json<{ token: string }>().token;

    const crewModel = (
      await dispatch(handle, 'GET', `/api/models/${modelId}`, { headers: crewHeaders })
    ).json<{ attachments: Array<{ id: string; kind: string }> }>();
    expect(crewModel.attachments).toHaveLength(0);

    const tokenModel = (
      await dispatch(handle, 'GET', `/api/models/${modelId}`, {
        headers: { authorization: `Bearer ${readToken}` },
      })
    ).json<{ attachments: Array<{ id: string; kind: string }> }>();
    // catalog:read token owned by admin can read valuation/receipts, but must NEVER see import_dump
    expect(tokenModel.attachments.map((a) => a.kind)).toEqual(['receipt']);

    expect(
      (await dispatch(handle, 'GET', `/api/attachments/${dumpId}/file`, { headers: crewHeaders }))
        .status,
    ).toBe(403);
    expect(
      (await dispatch(handle, 'GET', `/api/attachments/${dumpId}/file`, { headers: adminHeaders }))
        .status,
    ).toBe(200);
  });

  it('enforces strict magic-byte MIME detection for photo/other uploads and rejects malformed wss_speaker JSON', async () => {
    const { handle, adminHeaders, uploadHeaders } = await setupServer();

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Speakers' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'EV Everse 8', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;
    const unitId = (
      await dispatch(handle, 'POST', '/api/units', {
        headers: adminHeaders,
        json: { modelId, assetTag: '00001' },
      })
    ).json<{ unit: { id: string } }>().unit.id;

    // HTML disguised as photo fails raster magic-byte verification
    const fakePhoto = await dispatch(
      handle,
      'POST',
      `/api/units/${unitId}/attachments?kind=photo&filename=evil.pdf`,
      {
        headers: uploadHeaders('crew', 'text/html'),
        body: '<html><script>alert(1)</script></html>',
      },
    );
    expect(fakePhoto.status).toBe(400);
    expect(fakePhoto.json<{ error: { code: string } }>().error.code).toBe('invalid_image_file');

    // Spoofed extension + Content-Type on kind=other never grants inline PDF MIME
    const fakeOther = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=other&filename=fake.pdf`,
      {
        headers: uploadHeaders('admin', 'application/pdf'),
        body: '<html>not a real pdf</html>',
      },
    );
    expect(fakeOther.status).toBe(201);
    expect(fakeOther.json<{ attachment: { mimeType: string } }>().attachment.mimeType).toBe(
      'application/octet-stream',
    );

    // Malformed wss_speaker JSON returns 400 (never 500)
    const badWss = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=wss_speaker&filename=bad.wss-speaker.json`,
      { headers: uploadHeaders('admin', 'application/json'), body: '{invalid-json' },
    );
    expect(badWss.status).toBe(400);
  });

  it('validates frequency_response_chart, polar_pattern_chart, and gll_data uploads and supports PATCH reclassification with hero photo sync', async () => {
    const { handle, adminHeaders, uploadHeaders } = await setupServer();
    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
    const validJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const validGll = new Uint8Array([0x45, 0x47, 0x4c, 0x4c, 0x01, 0x00, 0x00, 0x00]);

    const catId = (
      await dispatch(handle, 'POST', '/api/categories', {
        headers: adminHeaders,
        json: { name: 'Microphones' },
      })
    ).json<{ category: { id: string } }>().category.id;
    const modelId = (
      await dispatch(handle, 'POST', '/api/models', {
        headers: adminHeaders,
        json: { name: 'Shure SM58', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;

    // 1. Uploading polar_pattern_chart or frequency_response_chart does NOT hijack imageAttachmentId
    const polarRes = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=polar_pattern_chart&filename=sm58-polar.png`,
      { headers: uploadHeaders('admin', 'image/png'), body: validPng },
    );
    expect(polarRes.status).toBe(201);
    const polarAtt = polarRes.json<{ attachment: { id: string; kind: string } }>().attachment;
    expect(polarAtt.kind).toBe('polar_pattern_chart');

    const modelAfterPolar = (
      await dispatch(handle, 'GET', `/api/models/${modelId}`, { headers: adminHeaders })
    ).json<{ model: { imageAttachmentId: string | null } }>().model;
    expect(modelAfterPolar.imageAttachmentId).toBeNull();

    // 2. Non-image bytes rejected for frequency_response_chart; non-EGLL rejected for gll_data
    const badFr = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=frequency_response_chart&filename=bad.png`,
      { headers: uploadHeaders('admin', 'image/png'), body: 'not-a-png' },
    );
    expect(badFr.status).toBe(400);
    expect(badFr.json<{ error: { code: string } }>().error.code).toBe('invalid_image_file');

    const badGll = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=gll_data&filename=bad.gll`,
      { headers: uploadHeaders('admin', 'application/octet-stream'), body: 'NOT_GLL_BYTES' },
    );
    expect(badGll.status).toBe(400);
    expect(badGll.json<{ error: { code: string } }>().error.code).toBe('invalid_gll_file');

    const goodGll = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=gll_data&filename=speaker.gll`,
      { headers: uploadHeaders('admin', 'application/octet-stream'), body: validGll },
    );
    expect(goodGll.status).toBe(201);

    // 3. Upload a photo (becomes hero), then a second photo, then reclassify first photo to FR chart -> hero falls back to second photo
    const p1 = (
      await dispatch(
        handle,
        'POST',
        `/api/models/${modelId}/attachments?kind=photo&filename=chart-misclassified.png`,
        { headers: uploadHeaders('admin', 'image/png'), body: validPng },
      )
    ).json<{ attachment: { id: string } }>().attachment;
    const p2 = (
      await dispatch(
        handle,
        'POST',
        `/api/models/${modelId}/attachments?kind=photo&filename=product.jpg`,
        { headers: uploadHeaders('admin', 'image/jpeg'), body: validJpg },
      )
    ).json<{ attachment: { id: string } }>().attachment;

    const beforeReclass = (
      await dispatch(handle, 'GET', `/api/models/${modelId}`, { headers: adminHeaders })
    ).json<{ model: { imageAttachmentId: string | null } }>().model;
    expect(beforeReclass.imageAttachmentId).toBe(p1.id);

    // Incompatible reclassification (PNG -> gll_data) is rejected with 400
    const badPatch = await dispatch(handle, 'PATCH', `/api/attachments/${p1.id}`, {
      headers: adminHeaders,
      json: { kind: 'gll_data' },
    });
    expect(badPatch.status).toBe(400);
    expect(badPatch.json<{ error: { code: string } }>().error.code).toBe('invalid_gll_file');

    // Valid reclassification (PNG photo -> frequency_response_chart) succeeds and promotes p2 as hero
    const goodPatch = await dispatch(handle, 'PATCH', `/api/attachments/${p1.id}`, {
      headers: adminHeaders,
      json: { kind: 'frequency_response_chart' },
    });
    expect(goodPatch.status).toBe(200);
    expect(goodPatch.json<{ attachment: { kind: string } }>().attachment.kind).toBe(
      'frequency_response_chart',
    );
    const afterReclass = (
      await dispatch(handle, 'GET', `/api/models/${modelId}`, { headers: adminHeaders })
    ).json<{ model: { imageAttachmentId: string | null } }>().model;
    expect(afterReclass.imageAttachmentId).toBe(p2.id);
  });
});
