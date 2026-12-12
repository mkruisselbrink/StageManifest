// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure human-friendly automatic model naming for cables, snakes, adapters,
 * CAT boxes, and power distribution gear (`suggestInterconnectModelName`).
 */

import type { UnitSystem } from '../weight.js';
import { DEFAULT_CONNECTOR_TYPES } from './defaults.js';
import { deriveInterconnectKindLabel } from './matcher.js';
import type { CableEnd, ConnectorTypeRecord, InterconnectSpec } from './types.js';

const SHORT_CONNECTOR_NAMES: Readonly<Record<string, string>> = {
  'xlr-3m': 'XLR-M',
  'xlr-3f': 'XLR-F',
  'xlr-5m': 'DMX 5-pin M',
  'xlr-5f': 'DMX 5-pin F',
  'xlr-combo-f': 'XLR Combo',
  'ta3-m': 'TA3-M',
  'ta3-f': 'TA3-F',
  'ta4-m': 'TA4-M',
  'ta4-f': 'TA4-F',
  'trs-6.35-m': '1/4" TRS',
  'trs-6.35-f': '1/4" TRS-F',
  'ts-6.35-m': '1/4" TS',
  'ts-6.35-f': '1/4" TS-F',
  'trs-3.5-m': '3.5 mm TRS',
  'trs-3.5-f': '3.5 mm TRS-F',
  'trs-3.5-lock-m': '3.5 mm Locking TRS',
  'trs-3.5-lock-f': '3.5 mm Locking TRS-F',
  'rca-m': 'RCA',
  'rca-f': 'RCA-F',
  'nl4-m': 'NL4 SpeakON',
  'nl4-f': 'NL4 SpeakON-F',
  'nl2-m': 'NL2 SpeakON',
  'nl2-f': 'NL2 SpeakON-F',
  'ethercon-m': 'EtherCON',
  'ethercon-f': 'EtherCON',
  'rj45-m': 'RJ45',
  'rj45-f': 'RJ45',
  'toslink-m': 'TOSLINK',
  'toslink-f': 'TOSLINK-F',
  'sc-duplex-m': 'SC Fiber',
  'sc-duplex-f': 'SC Fiber',
  'opticalcon-duo-m': 'OpticalCON',
  'opticalcon-duo-f': 'OpticalCON',
  'bnc-50-m': 'BNC 50 Ω',
  'bnc-50-f': 'BNC 50 Ω-F',
  'bnc-75-m': 'BNC 75 Ω',
  'bnc-75-f': 'BNC 75 Ω-F',
  'sma-m': 'SMA',
  'sma-f': 'SMA-F',
  'din-5-m': 'MIDI 5-pin',
  'din-5-f': 'MIDI 5-pin F',
  'iec-c13-f': 'IEC C13',
  'iec-c14-m': 'IEC C14',
  'nema-5-15-m': 'NEMA 5-15P',
  'nema-5-15-f': 'NEMA 5-15R',
  'powercon-blue-m': 'powerCON Blue',
  'powercon-blue-f': 'powerCON Blue-F',
  'powercon-grey-m': 'powerCON Grey',
  'powercon-grey-f': 'powerCON Grey-F',
  'powercon-true1-f': 'powerCON TRUE1',
  'powercon-true1-m': 'powerCON TRUE1-M',
  'dc-barrel-2.1-m': 'DC 5.5×2.1 mm',
  'dc-barrel-2.1-f': 'DC 5.5×2.1 mm-F',
  'dc-barrel-2.1-lock-m': 'DC 5.5×2.1 mm Locking',
  'dc-barrel-2.1-lock-f': 'DC 5.5×2.1 mm Locking-F',
  'dc-barrel-2.5-m': 'DC 5.5×2.5 mm',
  'dc-barrel-2.5-f': 'DC 5.5×2.5 mm-F',
  'dc-barrel-2.5-lock-m': 'DC 5.5×2.5 mm Locking',
  'dc-barrel-2.5-lock-f': 'DC 5.5×2.5 mm Locking-F',
  'usb-a-m': 'USB-A',
  'usb-a-f': 'USB-A-F',
  'usb-b-m': 'USB-B',
  'usb-b-f': 'USB-B-F',
  'usb-c-m': 'USB-C',
  'usb-c-f': 'USB-C-F',
  'hdmi-m': 'HDMI',
  'hdmi-f': 'HDMI-F',
};

function shortEndLabel(end: CableEnd, labelById: ReadonlyMap<string, string>): string {
  return end.connectors
    .map((c) => {
      const name =
        SHORT_CONNECTOR_NAMES[c.connectorType] ?? labelById.get(c.connectorType) ?? c.connectorType;
      return c.count > 1 ? `${c.count}× ${name}` : name;
    })
    .join(' + ');
}

function hasPair(a: string, b: string, x: string, y: string): boolean {
  return (a === x && b === y) || (a === y && b === x);
}

/** Options for `suggestInterconnectModelName`. */
export interface SuggestInterconnectNameOptions {
  readonly manufacturerName?: string | null;
  readonly unitSystem?: UnitSystem;
  readonly connectorTypes?: readonly ConnectorTypeRecord[];
}

/**
 * Generates a concise, type-first model name from a cable/snake/adapter `InterconnectSpec`
 * and optional manufacturer (e.g. `XLR Cable 25 ft`, `Mogami XLR Cable 25 ft`,
 * `HDMI Cable 10 ft`, `6×2 XLR Snake 30 ft`, `4-ch XLR-F CAT Box`).
 */
export function suggestInterconnectModelName(
  spec: InterconnectSpec | null | undefined,
  options: SuggestInterconnectNameOptions = {},
): string {
  if (!spec) return '';
  if (spec.endA.connectors.length === 0 && spec.endB.connectors.length === 0) return '';

  const connectors = options.connectorTypes ?? DEFAULT_CONNECTOR_TYPES;
  const labelById = new Map(connectors.map((c) => [c.id, c.label]));
  const kind = deriveInterconnectKindLabel(spec);
  const sigs = spec.signalTypes;
  const isZero = spec.lengthFt === 0 || (spec.lengthFt == null && spec.lengthM === 0);

  let lenPart = '';
  if (!isZero) {
    if (options.unitSystem === 'metric') {
      lenPart =
        spec.lengthM != null
          ? `${spec.lengthM} m`
          : spec.lengthFt != null
            ? `${spec.lengthFt} ft`
            : '';
    } else {
      lenPart =
        spec.lengthFt != null
          ? `${spec.lengthFt} ft`
          : spec.lengthM != null
            ? `${spec.lengthM} m`
            : '';
    }
  }

  let base = '';
  const netSet = new Set(['ethercon-f', 'ethercon-m', 'rj45-f', 'rj45-m']);
  const aHasNet = spec.endA.connectors.some((c) => netSet.has(c.connectorType));
  const bHasNet = spec.endB.connectors.some((c) => netSet.has(c.connectorType));

  // 1. CAT Box / CAT Tails
  if ((aHasNet && !bHasNet) || (bHasNet && !aHasNet)) {
    const xlrEnd = aHasNet ? spec.endB : spec.endA;
    const xlrF = xlrEnd.connectors.find((c) => c.connectorType === 'xlr-3f')?.count ?? 0;
    const xlrM = xlrEnd.connectors.find((c) => c.connectorType === 'xlr-3m')?.count ?? 0;
    if (xlrF > 0 || xlrM > 0) {
      const ch = xlrF + xlrM;
      const dir = xlrF > 0 && xlrM > 0 ? 'XLR' : xlrF > 0 ? 'XLR-F' : 'XLR-M';
      base =
        isZero || spec.endA.form === 'chassis' || spec.endB.form === 'chassis'
          ? `${ch}-ch ${dir} CAT Box`
          : `${ch}-ch ${dir} CAT Tails`;
    }
  }

  // 2. AC Power Strip / Quad Box
  if (!base && sigs.includes('power-ac')) {
    const chassisEnd =
      spec.endA.form === 'chassis' ? spec.endA : spec.endB.form === 'chassis' ? spec.endB : null;
    const outlets =
      chassisEnd?.connectors.find((c) => c.connectorType === 'nema-5-15-f')?.count ?? 0;
    if (outlets > 0) {
      base = `AC Power Strip (${outlets}-Outlet)`;
    }
  }

  // 3. Multi-channel XLR Snake
  if (!base && kind === 'Snake') {
    const primary =
      spec.endA.form === 'chassis'
        ? spec.endA
        : spec.endB.form === 'chassis'
          ? spec.endB
          : spec.endA;
    const sends = primary.connectors.find((c) => c.connectorType === 'xlr-3f')?.count ?? 0;
    const returns = primary.connectors.find((c) => c.connectorType === 'xlr-3m')?.count ?? 0;
    if (sends > 0 && returns > 0) {
      base = `${sends}×${returns} XLR Snake`;
    } else if (sends + returns > 1) {
      base = `${sends + returns}-ch XLR Snake`;
    }
  }

  // 4. Standard single-connector cables (flying <-> flying, non-zero)
  if (
    !base &&
    !isZero &&
    spec.endA.form === 'flying' &&
    spec.endB.form === 'flying' &&
    spec.endA.connectors.length === 1 &&
    spec.endB.connectors.length === 1 &&
    spec.endA.connectors[0].count === 1 &&
    spec.endB.connectors[0].count === 1
  ) {
    const a = spec.endA.connectors[0].connectorType;
    const b = spec.endB.connectors[0].connectorType;
    if (hasPair(a, b, 'xlr-3f', 'xlr-3m')) {
      base =
        sigs.includes('control-dmx') && !sigs.includes('audio-analog-mic-line')
          ? 'DMX 3-pin Cable'
          : sigs.includes('audio-digital-aes3') && !sigs.includes('audio-analog-mic-line')
            ? 'AES3 XLR Cable'
            : 'XLR Cable';
    } else if (hasPair(a, b, 'xlr-5f', 'xlr-5m')) base = 'DMX 5-pin Cable';
    else if (a === 'hdmi-m' && b === 'hdmi-m') base = 'HDMI Cable';
    else if (a === 'bnc-75-m' && b === 'bnc-75-m') {
      base =
        sigs.includes('video-sdi') && !sigs.includes('audio-digital-madi-coax')
          ? 'SDI Cable'
          : sigs.includes('audio-digital-madi-coax') && !sigs.includes('video-sdi')
            ? 'MADI Coax Cable'
            : 'BNC 75 Ω Cable';
    } else if (a === 'bnc-50-m' && b === 'bnc-50-m') base = 'BNC RF Cable';
    else if (a === 'nl4-m' && b === 'nl4-m') base = 'NL4 SpeakON Cable';
    else if (a === 'nl2-m' && b === 'nl2-m') base = 'NL2 SpeakON Cable';
    else if (a === 'trs-6.35-m' && b === 'trs-6.35-m') base = '1/4" TRS Cable';
    else if (a === 'ts-6.35-m' && b === 'ts-6.35-m') {
      base =
        sigs.includes('audio-analog-speaker') && !sigs.includes('audio-analog-inst')
          ? '1/4" TS Speaker Cable'
          : '1/4" TS Instrument Cable';
    } else if (a === 'trs-3.5-m' && b === 'trs-3.5-m') base = '3.5 mm TRS Cable';
    else if (a === 'ethercon-m' && b === 'ethercon-m') base = 'EtherCON Cat6 Cable';
    else if (a === 'rj45-m' && b === 'rj45-m') base = 'Ethernet Cable';
    else if (a === 'toslink-m' && b === 'toslink-m') {
      base =
        sigs.includes('audio-digital-adat') && !sigs.includes('audio-digital-spdif')
          ? 'ADAT Optical Cable'
          : 'TOSLINK Optical Cable';
    } else if (a === 'din-5-m' && b === 'din-5-m') base = 'MIDI Cable';
    else if (hasPair(a, b, 'nema-5-15-m', 'iec-c13-f')) base = 'IEC C13 Power Cord';
    else if (hasPair(a, b, 'nema-5-15-m', 'nema-5-15-f')) base = 'AC Extension Cord';
    else if (hasPair(a, b, 'nema-5-15-m', 'powercon-blue-m')) base = 'powerCON Power Cable';
    else if (hasPair(a, b, 'powercon-grey-m', 'powercon-blue-m')) base = 'powerCON Link Cable';
    else if (hasPair(a, b, 'nema-5-15-m', 'powercon-true1-f')) base = 'powerCON TRUE1 Cable';
    else if (a === 'usb-c-m' && b === 'usb-c-m') base = 'USB-C Cable';
  }

  // 5. Fallback for adapters, breakouts, and mixed-connector cables
  if (!base) {
    const aText = shortEndLabel(spec.endA, labelById);
    const bText = shortEndLabel(spec.endB, labelById);
    const suffix =
      kind === 'Adapter'
        ? 'Adapter'
        : kind === 'Box'
          ? 'Box'
          : kind === 'Snake'
            ? 'Snake'
            : 'Cable';
    base = aText && bText ? `${aText} to ${bText} ${suffix}` : `${aText || bText} ${suffix}`;
  }

  const parts: string[] = [];
  if (options.manufacturerName?.trim()) parts.push(options.manufacturerName.trim());
  parts.push(base);
  if (lenPart) parts.push(lenPart);
  if (spec.coiled) parts.push('(Coiled)');
  return parts.join(' ');
}
