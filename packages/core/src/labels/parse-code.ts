// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Decodes scanned 1D Code128 asset tags (preserving leading zeros & trimming HID
 * keyboard-wedge suffixes), `/u/<tag>` paths, and legacy Snipe-IT `/hardware/<id>` URLs.
 */

/** Parsed representation of a scanned barcode or typed lookup string. */
export type ParsedScannedCode =
  | { readonly kind: 'asset_tag'; readonly assetTag: string }
  | { readonly kind: 'snipeit_hardware_id'; readonly snipeitId: string }
  | { readonly kind: 'empty' };

/**
 * Parses raw scanner input (USB/Bluetooth HID keyboard wedge or manual text entry)
 * into a structured lookup target while preserving leading zeros on numeric asset tags.
 */
export function parseScannedCode(raw: string): ParsedScannedCode {
  const cleaned = raw.replace(/[\r\n\t]+/g, '').trim();
  if (!cleaned) return { kind: 'empty' };

  // Match `/u/<tag>` or full URL `https://.../u/<tag>`
  const unitPathMatch = /(?:^https?:\/\/[^/]+)?\/u\/([^/?#]+)/i.exec(cleaned);
  if (unitPathMatch) {
    return { kind: 'asset_tag', assetTag: decodeURIComponent(unitPathMatch[1]).trim() };
  }

  // Match legacy Snipe-IT `/hardware/<id>` bookmark or URL
  const hardwareMatch = /(?:^https?:\/\/[^/]+)?\/hardware\/(\d+)(?:[/?#].*)?$/i.exec(cleaned);
  if (hardwareMatch) {
    return { kind: 'snipeit_hardware_id', snipeitId: hardwareMatch[1] };
  }

  // Direct 1D Code128 asset tag (preserve leading zeros verbatim, e.g. '01035')
  return { kind: 'asset_tag', assetTag: cleaned };
}
