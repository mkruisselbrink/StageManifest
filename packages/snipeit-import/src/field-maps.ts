// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Explicit Snipe-IT mapping tables (categories, status labels, 31 AV custom fields,
 * wireless roles) plus magic-byte MIME detection and SHA-256 hashing.
 */

import type { SpecSchemaKey, UnitStatus, WirelessType } from '@stagemanifest/core';

/** Category consolidation rule normalizing duplicate Snipe-IT categories. */
export interface CategoryMergeRule {
  readonly matchNames: readonly string[];
  readonly targetSlug: string;
  readonly targetName: string;
  readonly specSchemaKey: SpecSchemaKey | null;
}

/** Default category merge rules (consolidates Snipe-IT asset + accessory Cables and Cases/Bags). */
export const DEFAULT_CATEGORY_MERGE_RULES: readonly CategoryMergeRule[] = [
  { matchNames: ['cables'], targetSlug: 'cables', targetName: 'Cables', specSchemaKey: 'cable' },
  {
    matchNames: ['bags/covers', 'cases/bags', 'cases & bags'],
    targetSlug: 'cases-bags',
    targetName: 'Cases & Bags',
    specSchemaKey: null,
  },
  {
    matchNames: ['microphones', 'microphone', 'mics'],
    targetSlug: 'microphones',
    targetName: 'Microphones',
    specSchemaKey: 'microphone',
  },
  {
    matchNames: ['speakers', 'speaker', 'pa speakers'],
    targetSlug: 'speakers',
    targetName: 'Speakers',
    specSchemaKey: 'speaker',
  },
  {
    matchNames: ['wireless', 'wireless system', 'wireless systems', 'wireless audio'],
    targetSlug: 'wireless',
    targetName: 'Wireless Systems',
    specSchemaKey: 'wireless',
  },
  {
    matchNames: [
      'mixers',
      'audio interfaces',
      'mixers/interfaces',
      'audio mixer/interface',
      'audio mixers/interfaces',
    ],
    targetSlug: 'mixers-interfaces',
    targetName: 'Mixers & Interfaces',
    specSchemaKey: 'mixer_interface',
  },
  {
    matchNames: ['cameras', 'camera'],
    targetSlug: 'cameras',
    targetName: 'Cameras',
    specSchemaKey: 'camera',
  },
  {
    matchNames: ['lenses', 'lens'],
    targetSlug: 'lenses',
    targetName: 'Lenses',
    specSchemaKey: 'lens',
  },
  {
    matchNames: ['headphone amps', 'headphone amp'],
    targetSlug: 'headphone-amps',
    targetName: 'Headphone Amps',
    specSchemaKey: 'headphone_amp',
  },
  {
    matchNames: ['stands', 'stand'],
    targetSlug: 'stands',
    targetName: 'Stands',
    specSchemaKey: 'stand',
  },
];

/** Default Snipe-IT status-label type -> StageManifest `UnitStatus` mapping (`S3`). */
export function mapSnipeItStatusLabel(
  statusType: string | null | undefined,
  statusName: string | null | undefined,
  overrides?: Readonly<Record<string, UnitStatus>>,
): { readonly status: UnitStatus; readonly note?: string } {
  const nameKey = (statusName ?? '').trim().toLowerCase();
  if (overrides && nameKey && overrides[nameKey]) {
    return { status: overrides[nameKey] };
  }
  const type = (statusType ?? '').trim().toLowerCase();
  if (type === 'archived') return { status: 'retired' };
  if (type === 'undeployable') {
    if (nameKey.includes('lost') || nameKey.includes('missing')) {
      return { status: 'missing' };
    }
    return { status: 'needs_repair' };
  }
  if (type === 'pending') {
    return {
      status: 'available',
      note: `Imported from Snipe-IT pending status ("${statusName ?? 'Pending'}").`,
    };
  }
  return { status: 'available' };
}

/** Explicit Snipe-IT "Wireless type" free-text -> role-oriented `WirelessType` (`P5`). */
export function mapSnipeItWirelessType(raw: string | null | undefined): WirelessType | undefined {
  if (!raw) return undefined;
  const norm = raw.trim().toLowerCase();
  if (!norm) return undefined;
  if (norm.includes('capsule')) return 'capsule';
  if (norm.includes('distro') || norm.includes('splitter') || norm.includes('combiner')) {
    return 'distro';
  }
  if (norm.includes('antenna')) return 'antenna';
  if (norm.includes('iem') || norm.includes('in-ear') || norm.includes('monitor')) {
    if (
      norm.includes('rx') ||
      norm.includes('receiver') ||
      norm.includes('pack') ||
      norm.includes('bodypack')
    ) {
      return 'iem-rx';
    }
    return 'iem-tx';
  }
  if (norm.includes('rx') || norm.includes('receiver')) return 'mic-rx';
  if (
    norm.includes('tx') ||
    norm.includes('transmitter') ||
    norm.includes('handheld') ||
    norm.includes('bodypack') ||
    norm.includes('beltpack')
  ) {
    return 'mic-tx';
  }
  return 'other';
}

/** Canonical mapping from normalized Snipe-IT custom field names to `ModelSpecs` keys. */
export const SNIPEIT_CUSTOM_FIELD_MAP: Readonly<Record<string, string>> = {
  'pickup pattern': 'pickupPatterns',
  'frequency response': 'frequencyResponse',
  'mic type': 'micType',
  'use case': 'useCases',
  'form factor': 'formFactor',
  'form factory': 'formFactor',
  drivers: 'drivers',
  coverage: 'coverage',
  power: 'power',
  band: 'band',
  'radio frequency': 'radioFrequencyRange',
  '#pres': 'preampCount',
  '#mono inputs': 'monoInputs',
  '#stereo inputs': 'stereoInputs',
  '#usb captures': 'usbCaptures',
  '#usb playbacks': 'usbPlaybacks',
  'usb sample rate': 'usbSampleRate',
  'usb bit depth': 'usbBitDepth',
  '#recorder tracks': 'recorderTracks',
  'record sample rate': 'recordSampleRate',
  'record bit rate': 'recordBitRate',
  'audio interface tags': 'tags',
  'lens mount': 'lensMount',
  'frame size': 'frameSize',
  'camera/lens tags': 'tags',
  'camera tags': 'tags',
  'lens tags': 'tags',
  'wireless type': 'wirelessType',
  '#outputs': 'outputCount',
  connectors: 'connectors',
  length: 'lengthFt',
  height: 'height',
};

/** Inspects leading magic bytes to determine a safe MIME type for uploaded images/PDFs. */
export function detectMimeFromMagicBytes(bytes: Uint8Array, filename: string): string {
  if (bytes.length >= 4) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'image/png';
    }
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
      return 'image/gif';
    }
    if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
      return 'application/pdf';
    }
    if (
      bytes.length >= 12 &&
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
  }
  const lower = filename.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return 'application/octet-stream';
}

/** Computes lowercase hex SHA-256 digest using Web Crypto (Node 26 & browser safe). */
export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const hashBuffer = await globalThis.crypto.subtle.digest(
    'SHA-256',
    bytes as Uint8Array<ArrayBuffer>,
  );
  const hashBytes = new Uint8Array(hashBuffer);
  let hex = '';
  for (let i = 0; i < hashBytes.length; i++) {
    hex += hashBytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/** Generates a URL-safe lowercase slug from a display name. */
export function slugify(text: string, fallback: string = 'item'): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}
