// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unit tests for `@stagemanifest/core` magic-byte MIME sniffers and parity
 * across `@stagemanifest/mcp` and `@stagemanifest/snipeit-import`.
 */

import { describe, expect, it } from 'vitest';
import { detectMagicByteMime, isVerifiedPdfBytes, sniffImageMime } from './mime.js';

describe('@stagemanifest/core MIME sniffers', () => {
  it('identifies JPEG, PNG, GIF, WebP, AVIF, and PDF magic headers', () => {
    expect(detectMagicByteMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(detectMagicByteMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe(
      'image/png',
    );
    expect(detectMagicByteMime(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBe(
      'image/gif',
    );
    expect(detectMagicByteMime(new TextEncoder().encode('RIFF\x00\x00\x00\x00WEBP'))).toBe(
      'image/webp',
    );
    expect(detectMagicByteMime(new TextEncoder().encode('\x00\x00\x00\x18ftypavif\x00\x00'))).toBe(
      'image/avif',
    );
    expect(detectMagicByteMime(new TextEncoder().encode('\x00\x00\x00\x18ftypavis\x00\x00'))).toBe(
      'image/avif',
    );
    expect(detectMagicByteMime(new TextEncoder().encode('\x00\x00\x00\x18ftypmif1\x00\x00'))).toBe(
      'image/avif',
    );
    expect(detectMagicByteMime(new TextEncoder().encode('%PDF-1.7'))).toBe('application/pdf');
  });

  it('rejects short, empty, and non-matching payloads', () => {
    expect(detectMagicByteMime(new Uint8Array([]))).toBeNull();
    expect(detectMagicByteMime(new Uint8Array([0xff, 0xd8]))).toBeNull();
    expect(detectMagicByteMime(new TextEncoder().encode('<html>404</html>'))).toBeNull();
    expect(detectMagicByteMime(new TextEncoder().encode('RIFF\x00\x00\x00\x00WAVE'))).toBeNull();
  });

  it('distinguishes sniffImageMime (JPEG/PNG/WebP/AVIF) from GIF/PDF and verifies 5-byte %PDF-', () => {
    expect(sniffImageMime(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBeNull();
    expect(sniffImageMime(new TextEncoder().encode('%PDF-1.7'))).toBeNull();
    expect(sniffImageMime(new Uint8Array([0xff, 0xd8, 0xff]))).toBe('image/jpeg');

    expect(isVerifiedPdfBytes(new TextEncoder().encode('%PDF-1.4'))).toBe(true);
    expect(isVerifiedPdfBytes(new TextEncoder().encode('%PDF'))).toBe(false);
    expect(isVerifiedPdfBytes(new TextEncoder().encode('<html>'))).toBe(false);
  });
});
