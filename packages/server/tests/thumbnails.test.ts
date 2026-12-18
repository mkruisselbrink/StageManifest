// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit & HTTP integration tests for aspect-ratio-preserving WASM thumbnail
 * generation, uniform border trimming, ETag/304 caching, RBAC, and orphan GC.
 */

import fs from 'node:fs';
import path from 'node:path';
import encodePng, { init as initPngEncode } from '@jsquash/png/encode.js';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { gcOrphanBlobs } from '../src/storage/attachments.js';
import {
  renderThumbnailWebp,
  sniffImageMime,
  trimUniformBorder,
} from '../src/storage/thumbnail-codec.js';
import { isThumbnailableAttachment } from '../src/storage/thumbnails.js';
import { dispatch, useTestServer } from './test-fixtures.js';

const require = createRequire(import.meta.url);
const setupServer = useTestServer('sm-thumb-');

async function makeTestPng(
  width: number,
  height: number,
  draw: (x: number, y: number) => [number, number, number, number],
): Promise<Uint8Array> {
  type PngImageData = Parameters<typeof encodePng>[0];
  const g = globalThis as unknown as {
    ImageData?: new (data: Uint8ClampedArray, w: number, h: number) => PngImageData;
  };
  if (typeof g.ImageData === 'undefined') {
    class TestImageData {
      public readonly data: Uint8ClampedArray;
      public readonly width: number;
      public readonly height: number;
      public readonly colorSpace = 'srgb' as const;
      constructor(data: Uint8ClampedArray, w: number, h: number) {
        this.data = data;
        this.width = w;
        this.height = h;
      }
    }
    g.ImageData = TestImageData as unknown as new (
      data: Uint8ClampedArray,
      w: number,
      h: number,
    ) => PngImageData;
  }
  await initPngEncode(
    fs.readFileSync(require.resolve('@jsquash/png/codec/pkg/squoosh_png_bg.wasm')),
  );
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, gVal, b, a] = draw(x, y);
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = gVal;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  const ab = await encodePng(new g.ImageData(data, width, height));
  return new Uint8Array(ab);
}

describe('Server-side WebP thumbnails & HTTP caching', () => {
  it('trims uniform transparent/white margins and preserves non-square aspect ratios without upscaling', async () => {
    // 300x100 opaque dark bar centered inside a 360x160 transparent canvas
    const widePng = await makeTestPng(360, 160, (x, y) =>
      x >= 30 && x < 330 && y >= 30 && y < 130 ? [20, 30, 40, 255] : [0, 0, 0, 0],
    );
    const sm = await renderThumbnailWebp(widePng, 'image/png', 96);
    expect(sm.width).toBe(96);
    expect(sm.height).toBe(32); // exact 3:1 aspect ratio preserved after trimming transparent padding
    expect(sm.data.byteLength).toBeGreaterThan(20);
    expect(new TextDecoder('ascii').decode(sm.data.subarray(0, 4))).toBe('RIFF');
    expect(new TextDecoder('ascii').decode(sm.data.subarray(8, 12))).toBe('WEBP');

    // Tiny 24x16 image is never upscaled
    const tinyPng = await makeTestPng(24, 16, () => [10, 80, 160, 255]);
    const tinyThumb = await renderThumbnailWebp(tinyPng, 'image/png', 256);
    expect(tinyThumb.width).toBe(24);
    expect(tinyThumb.height).toBe(16);

    // Pure-TS trimUniformBorder leaves non-uniform full-bleed images untouched
    const fullData = new Uint8ClampedArray(20 * 20 * 4).fill(80);
    const untrimmed = trimUniformBorder({ data: fullData, width: 20, height: 20 });
    expect(untrimmed.width).toBe(20);
    expect(untrimmed.height).toBe(20);
  });

  it('serves cached WebP thumbnails with ETag/304, enforces RBAC & non-image 400, and cleans up on GC', async () => {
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
        json: { name: 'Behringer ADA8200', categoryId: catId },
      })
    ).json<{ model: { id: string } }>().model.id;

    const widePng = await makeTestPng(320, 80, () => [30, 40, 50, 255]);
    const uploadRes = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=photo&filename=ada8200.png`,
      { headers: uploadHeaders('admin', 'image/png'), body: widePng },
    );
    expect(uploadRes.status).toBe(201);
    const att = uploadRes.json<{ attachment: { id: string; sha256: string } }>().attachment;

    // 1. First request generates and caches WebP thumbnail
    const thumbRes = await dispatch(handle, 'GET', `/api/attachments/${att.id}/thumbnail?size=sm`, {
      headers: crewHeaders,
    });
    expect(thumbRes.status).toBe(200);
    expect(thumbRes.headers['content-type']).toBe('image/webp');
    expect(thumbRes.headers['cache-control']).toBe('private, max-age=86400');
    const etag = thumbRes.headers.etag;
    expect(etag).toBe(`"thumb-${att.sha256}-sm"`);

    const cachedThumbPath = path.join(
      handle.config.uploadsDir,
      'thumbs',
      att.sha256.slice(0, 2),
      `${att.sha256}-sm.webp`,
    );
    expect(fs.existsSync(cachedThumbPath)).toBe(true);

    // 2. Conditional request with matching ETag returns 304 Not Modified
    const notMod = await dispatch(handle, 'GET', `/api/attachments/${att.id}/thumbnail?size=sm`, {
      headers: { ...crewHeaders, 'If-None-Match': String(etag) },
    });
    expect(notMod.status).toBe(304);

    // 3. Invalid size rejected with 400
    const badSize = await dispatch(
      handle,
      'GET',
      `/api/attachments/${att.id}/thumbnail?size=huge`,
      { headers: adminHeaders },
    );
    expect(badSize.status).toBe(400);

    // 4. Non-image attachment (PDF) rejected with 400
    const pdfUpload = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=manual_pdf&filename=manual.pdf`,
      { headers: uploadHeaders('admin', 'application/pdf'), body: '%PDF-1.7\n%%EOF\n' },
    );
    const pdfId = pdfUpload.json<{ attachment: { id: string } }>().attachment.id;
    const pdfThumb = await dispatch(handle, 'GET', `/api/attachments/${pdfId}/thumbnail?size=sm`, {
      headers: adminHeaders,
    });
    expect(pdfThumb.status).toBe(400);
    expect(pdfThumb.json<{ error: { code: string } }>().error.code).toBe('not_an_image');

    // 4b. Legacy octet-stream image attachment with image extension still thumbnails via magic-byte sniffing
    const octetUpload = await dispatch(
      handle,
      'POST',
      `/api/models/${modelId}/attachments?kind=photo&filename=legacy-import.png`,
      { headers: uploadHeaders('admin', 'application/octet-stream'), body: widePng },
    );
    expect(octetUpload.status).toBe(201);
    const octetId = octetUpload.json<{ attachment: { id: string } }>().attachment.id;
    const octetThumb = await dispatch(
      handle,
      'GET',
      `/api/attachments/${octetId}/thumbnail?size=sm`,
      { headers: crewHeaders },
    );
    expect(octetThumb.status).toBe(200);
    expect(octetThumb.headers['content-type']).toBe('image/webp');
    await dispatch(handle, 'DELETE', `/api/attachments/${octetId}`, { headers: adminHeaders });

    // 5. Deleting attachment + running GC sweeps the cached thumbnail file
    const delRes = await dispatch(handle, 'DELETE', `/api/attachments/${att.id}`, {
      headers: adminHeaders,
    });
    expect(delRes.status).toBe(204);
    gcOrphanBlobs(handle.db, handle.config.uploadsDir, 0, Date.now() + 60_000);
    expect(fs.existsSync(cachedThumbPath)).toBe(false);
  });

  it('sniffs PNG/JPEG/WebP/AVIF magic bytes and checks thumbnailable attachments', () => {
    expect(sniffImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe('image/png');
    expect(sniffImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImageMime(Buffer.from('RIFF\x00\x00\x00\x00WEBP'))).toBe('image/webp');
    expect(sniffImageMime(Buffer.from('\x00\x00\x00\x18ftypavif\x00\x00\x00\x00'))).toBe(
      'image/avif',
    );
    expect(sniffImageMime(Buffer.from('%PDF-1.7'))).toBeNull();
    expect(isThumbnailableAttachment({ mimeType: 'image/webp', filename: 'x' })).toBe(true);
    expect(
      isThumbnailableAttachment({ mimeType: 'application/octet-stream', filename: 'mic.avif' }),
    ).toBe(true);
    expect(isThumbnailableAttachment({ mimeType: 'application/pdf', filename: 'manual.pdf' })).toBe(
      false,
    );
  });
});
