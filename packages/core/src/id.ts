// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Time-ordered UUIDv7 primary-key generator and zero-padded asset-tag allocator.
 */

let lastTimestampMs = 0;
let lastSeq = 0;

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytes;
}

function byteToHex(b: number): string {
  return b.toString(16).padStart(2, '0');
}

/**
 * Generates a monotonically increasing RFC 9562 UUIDv7 string (`xxxxxxxx-xxxx-7xxx-yxxx-xxxxxxxxxxxx`).
 */
export function createId(nowMs: number = Date.now()): string {
  const ts = Math.max(0, Math.floor(nowMs));
  const bytes = randomBytes(16);

  let effectiveTs = ts;
  if (effectiveTs <= lastTimestampMs) {
    lastSeq = (lastSeq + 1) & 0x0fff;
    if (lastSeq === 0) {
      effectiveTs = lastTimestampMs + 1;
    } else {
      effectiveTs = lastTimestampMs;
    }
  } else {
    lastSeq = ((bytes[6] & 0x0f) << 8) | bytes[7];
  }
  lastTimestampMs = effectiveTs;

  // 48-bit big-endian millisecond timestamp
  bytes[0] = Math.floor(effectiveTs / 0x10000000000) & 0xff;
  bytes[1] = Math.floor(effectiveTs / 0x100000000) & 0xff;
  bytes[2] = (effectiveTs >>> 24) & 0xff;
  bytes[3] = (effectiveTs >>> 16) & 0xff;
  bytes[4] = (effectiveTs >>> 8) & 0xff;
  bytes[5] = effectiveTs & 0xff;

  // Version 7 (0111) + 12-bit monotonic sequence
  bytes[6] = 0x70 | ((lastSeq >>> 8) & 0x0f);
  bytes[7] = lastSeq & 0xff;

  // Variant 10xx
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  return (
    `${byteToHex(bytes[0])}${byteToHex(bytes[1])}${byteToHex(bytes[2])}${byteToHex(bytes[3])}-` +
    `${byteToHex(bytes[4])}${byteToHex(bytes[5])}-` +
    `${byteToHex(bytes[6])}${byteToHex(bytes[7])}-` +
    `${byteToHex(bytes[8])}${byteToHex(bytes[9])}-` +
    `${byteToHex(bytes[10])}${byteToHex(bytes[11])}${byteToHex(bytes[12])}` +
    `${byteToHex(bytes[13])}${byteToHex(bytes[14])}${byteToHex(bytes[15])}`
  );
}

/**
 * Allocates the next sequential numeric asset tag, preserving the maximum zero-padding
 * width observed among existing purely numeric tags (default width `5`, e.g. `'02043'`).
 */
export function allocateNextAssetTag(
  existingTags: readonly string[],
  defaultWidth: number = 5,
): string {
  let maxVal = 0;
  let width = Math.max(1, Math.floor(defaultWidth));

  for (const raw of existingTags) {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) {
      if (trimmed.length > width) {
        width = trimmed.length;
      }
      const parsed = Number.parseInt(trimmed, 10);
      if (Number.isSafeInteger(parsed) && parsed > maxVal) {
        maxVal = parsed;
      }
    }
  }

  return String(maxVal + 1).padStart(width, '0');
}
