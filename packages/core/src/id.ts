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

/** Configurable auto-allocation format for newly created serialized asset tags. */
export interface AutoTagFormat {
  /** Optional prefix prepended to auto-allocated tags (e.g. `'TMP-'`, or `''` for numeric-only). */
  readonly prefix: string;
  /** First sequence number to allocate when no matching tags exist (minimum `1`). */
  readonly start: number;
  /** Minimum zero-padding digit width (e.g. `4` -> `TMP-0001`). */
  readonly width: number;
}

/** Default auto-allocation format (`TMP-0001`, `TMP-0002`, ...) so auto-tags never collide with numeric sticker sheets. */
export const DEFAULT_AUTO_TAG_FORMAT: AutoTagFormat = {
  prefix: 'TMP-',
  start: 1,
  width: 4,
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Allocates the next sequential asset tag matching the configured `AutoTagFormat`
 * (defaults to `TMP-0001`, `TMP-0002`, ...). Preserves wider zero-padding if an
 * existing matching tag has more digits than `width`, and starts at `start` when
 * no matching tags exist yet.
 */
export function allocateNextAssetTag(
  existingTags: readonly string[],
  options: Partial<AutoTagFormat> = DEFAULT_AUTO_TAG_FORMAT,
): string {
  const prefix = (options.prefix ?? DEFAULT_AUTO_TAG_FORMAT.prefix).trim();
  const start = Math.max(1, Math.floor(options.start ?? DEFAULT_AUTO_TAG_FORMAT.start));
  let width = Math.max(1, Math.min(10, Math.floor(options.width ?? DEFAULT_AUTO_TAG_FORMAT.width)));

  const pattern = prefix ? new RegExp(`^${escapeRegExp(prefix)}(\\d+)$`, 'i') : /^(\d+)$/;

  let maxVal = 0;
  let foundMatch = false;

  for (const raw of existingTags) {
    const trimmed = raw.trim();
    const match = pattern.exec(trimmed);
    if (match?.[1]) {
      foundMatch = true;
      const digits = match[1];
      if (digits.length > width) {
        width = digits.length;
      }
      const parsed = Number.parseInt(digits, 10);
      if (Number.isSafeInteger(parsed) && parsed > maxVal) {
        maxVal = parsed;
      }
    }
  }

  const nextVal = foundMatch ? Math.max(maxVal + 1, start) : start;
  return `${prefix}${String(nextVal).padStart(width, '0')}`;
}
