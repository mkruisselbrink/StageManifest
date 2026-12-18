// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure zero-dependency magic-byte MIME sniffers for raster images (JPEG, PNG,
 * GIF, WebP, AVIF) and PDF payloads. Never trusts filename extensions or HTTP headers.
 */

/**
 * Inspects leading magic bytes ONLY to identify JPEG, PNG, GIF, WebP, AVIF, or PDF payloads.
 * Returns `null` when no supported magic header matches.
 */
export function detectMagicByteMime(bytes: Uint8Array): string | null {
  if (bytes.length < 3) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytes.length < 4) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'image/gif';
  }
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return 'application/pdf';
  }
  if (bytes.length >= 12) {
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
    if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
      const brand = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!);
      if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
        return 'image/avif';
      }
    }
  }
  return null;
}

/** Sniffs JPEG, PNG, WebP, or AVIF MIME types from leading magic bytes. */
export function sniffImageMime(bytes: Uint8Array): string | null {
  const mime = detectMagicByteMime(bytes);
  if (
    mime === 'image/png' ||
    mime === 'image/jpeg' ||
    mime === 'image/webp' ||
    mime === 'image/avif'
  ) {
    return mime;
  }
  return null;
}

/** Returns true when `bytes` begin with the 5-byte `%PDF-` magic header. */
export function isVerifiedPdfBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}
