// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-dependency 1D Code128 (Set B) bar encoder and inline SVG label renderer.
 */

/** Standard Code128 symbol bit-width patterns (indices 0..106, where 104=Start B, 106=Stop). */
const CODE128_PATTERNS: readonly string[] = [
  '212222',
  '222122',
  '222221',
  '121223',
  '121322',
  '131222',
  '122213',
  '122312',
  '132212',
  '221213',
  '221312',
  '231212',
  '112232',
  '122132',
  '122231',
  '113222',
  '123122',
  '123221',
  '223211',
  '221132',
  '221231',
  '213212',
  '223112',
  '312131',
  '311222',
  '321122',
  '321221',
  '312212',
  '322112',
  '322211',
  '212123',
  '212321',
  '232121',
  '111323',
  '131123',
  '131321',
  '112313',
  '132113',
  '132311',
  '211313',
  '231113',
  '231311',
  '112133',
  '112331',
  '132131',
  '113123',
  '113321',
  '133121',
  '313121',
  '211331',
  '231131',
  '213113',
  '213311',
  '213131',
  '311123',
  '311321',
  '331121',
  '312113',
  '312311',
  '332111',
  '314111',
  '221411',
  '431111',
  '111224',
  '111422',
  '121124',
  '121421',
  '141122',
  '141221',
  '112214',
  '112412',
  '122114',
  '122411',
  '142112',
  '142211',
  '241211',
  '221114',
  '413111',
  '241112',
  '134111',
  '111242',
  '121142',
  '121241',
  '114212',
  '124112',
  '124211',
  '411212',
  '421112',
  '421211',
  '212141',
  '214121',
  '412121',
  '111143',
  '111341',
  '131141',
  '114113',
  '114311',
  '411113',
  '411311',
  '113141',
  '114131',
  '311141',
  '411131',
  '211412',
  '211214',
  '211232',
  '2331112',
];

const START_CODE_B = 104;
const STOP_CODE = 106;

/** Options controlling `renderCode128Svg` dimensions and caption rendering. */
export interface Code128SvgOptions {
  readonly moduleWidthPx?: number;
  readonly barHeightPx?: number;
  readonly quietZoneModules?: number;
  readonly showText?: boolean;
  readonly subtitle?: string;
}

/**
 * Encodes a printable ASCII string (char codes `32..126`) into a Code128 Set B
 * sequence of alternating bar/space module widths (starting with a bar).
 */
export function encodeCode128Widths(text: string): number[] {
  if (text.length === 0) {
    throw new Error('Cannot encode empty string as Code128.');
  }

  const codes: number[] = [START_CODE_B];
  let checksum = START_CODE_B;

  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    if (ch < 32 || ch > 126) {
      throw new Error(`Unsupported Code128 Set B character code ${ch} in "${text}".`);
    }
    const val = ch - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }

  codes.push(checksum % 103);
  codes.push(STOP_CODE);

  const widths: number[] = [];
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    for (let j = 0; j < pattern.length; j++) {
      widths.push(Number(pattern[j]));
    }
  }
  return widths;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Renders a crisp, print-ready inline SVG 1D Code128 barcode for an asset tag.
 */
export function renderCode128Svg(text: string, options: Code128SvgOptions = {}): string {
  const widths = encodeCode128Widths(text);
  const moduleW = options.moduleWidthPx ?? 2;
  const barH = options.barHeightPx ?? 48;
  const quiet = options.quietZoneModules ?? 10;
  const showText = options.showText ?? true;

  const totalModules = widths.reduce((sum, w) => sum + w, 0) + quiet * 2;
  const totalWidth = totalModules * moduleW;
  const textHeight = showText ? (options.subtitle ? 30 : 18) : 0;
  const totalHeight = barH + textHeight + 8;

  const rects: string[] = [];
  let xModules = quiet;
  for (let i = 0; i < widths.length; i++) {
    const w = widths[i];
    if (i % 2 === 0) {
      rects.push(
        `<rect x="${xModules * moduleW}" y="4" width="${w * moduleW}" height="${barH}" fill="#000"/>`,
      );
    }
    xModules += w;
  }

  const caption = showText
    ? `<text x="${totalWidth / 2}" y="${barH + 18}" text-anchor="middle" font-family="monospace" font-size="13" fill="#000">${escapeXml(text)}</text>` +
      (options.subtitle
        ? `<text x="${totalWidth / 2}" y="${barH + 32}" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#333">${escapeXml(options.subtitle)}</text>`
        : '')
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}" role="img" aria-label="Barcode ${escapeXml(text)}"><rect width="100%" height="100%" fill="#fff"/>${rects.join('')}${caption}</svg>`;
}
