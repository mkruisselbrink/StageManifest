// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Integration tests for attachment access control (`receipt` and `import_dump` visibility
 * and download guards), strict magic-byte MIME enforcement, and `wss_speaker` validation.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { dispatch, useTestServer } from './test-helpers.js';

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
});
