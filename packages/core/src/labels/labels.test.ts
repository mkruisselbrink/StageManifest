// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { encodeCode128Widths, renderCode128Svg } from './code128.js';
import { parseScannedCode } from './parse-code.js';

describe('parseScannedCode & Code128 SVG encoder', () => {
  it('preserves leading zeros and trims HID scanner suffixes', () => {
    expect(parseScannedCode('01035\r\n')).toEqual({ kind: 'asset_tag', assetTag: '01035' });
    expect(parseScannedCode('  00202\t ')).toEqual({ kind: 'asset_tag', assetTag: '00202' });
    expect(parseScannedCode('https://assets.example.com/u/00131')).toEqual({
      kind: 'asset_tag',
      assetTag: '00131',
    });
    expect(parseScannedCode('https://assets.example.com/hardware/42')).toEqual({
      kind: 'snipeit_hardware_id',
      snipeitId: '42',
    });
    expect(parseScannedCode('   ')).toEqual({ kind: 'empty' });
  });

  it('encodes Code128 Set B with valid total module width and SVG output', () => {
    // 5 chars + Start B + Checksum + Stop = (7 * 11) + 13 = 90 modules
    const widths = encodeCode128Widths('01035');
    expect(widths.reduce((a, b) => a + b, 0)).toBe(90);

    const svg = renderCode128Svg('01035', { subtitle: 'Shure SM58' });
    expect(svg).toContain('<svg ');
    expect(svg).toContain('01035');
    expect(svg).toContain('Shure SM58');
    expect(() => encodeCode128Widths('')).toThrow();
  });
});
