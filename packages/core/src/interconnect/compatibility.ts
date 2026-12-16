// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Built-in Signal Type <-> Connector Type compatibility registry, smart default
 * cable end pairs, and opposite-end gender/type mirroring.
 */

import { DEFAULT_CONNECTOR_TYPES } from './defaults.js';
import type { CableEndForm, ConnectorTypeRecord } from './types.js';

/** Compatibility and default cable-end profile for one built-in signal type. */
export interface SignalConnectorRule {
  readonly compatibleConnectors: readonly string[];
  readonly defaultCableEnds: readonly [string, string];
}

/** Built-in signal-to-connector compatibility and default cable-end rules. */
export const SIGNAL_CONNECTOR_RULES: Readonly<Record<string, SignalConnectorRule>> = {
  'audio-analog-mic-line': {
    compatibleConnectors: [
      'xlr-3m',
      'xlr-3f',
      'xlr-combo-f',
      'ta3-m',
      'ta3-f',
      'ta4-m',
      'ta4-f',
      'lemo-3-m',
      'lemo-3-f',
      'trs-6.35-m',
      'trs-6.35-f',
      'ts-6.35-m',
      'ts-6.35-f',
      'trs-3.5-m',
      'trs-3.5-f',
      'trs-3.5-lock-m',
      'trs-3.5-lock-f',
      'rca-m',
      'rca-f',
    ],
    defaultCableEnds: ['xlr-3f', 'xlr-3m'],
  },
  'audio-analog-inst': {
    compatibleConnectors: [
      'ts-6.35-m',
      'ts-6.35-f',
      'trs-6.35-m',
      'trs-6.35-f',
      'xlr-combo-f',
      'trs-3.5-m',
      'trs-3.5-f',
      'trs-3.5-lock-m',
      'trs-3.5-lock-f',
      'rca-m',
      'rca-f',
      'ta4-m',
      'ta4-f',
      'ta3-m',
      'ta3-f',
    ],
    defaultCableEnds: ['ts-6.35-m', 'ts-6.35-m'],
  },
  'audio-analog-speaker': {
    compatibleConnectors: ['nl4-m', 'nl4-f', 'nl2-m', 'nl2-f', 'ts-6.35-m', 'ts-6.35-f'],
    defaultCableEnds: ['nl4-m', 'nl4-m'],
  },
  'audio-analog-headphone': {
    compatibleConnectors: ['trs-6.35-m', 'trs-6.35-f', 'trs-3.5-m', 'trs-3.5-f'],
    defaultCableEnds: ['trs-6.35-m', 'trs-3.5-m'],
  },
  'audio-analog-cat': {
    compatibleConnectors: [
      'ethercon-m',
      'ethercon-f',
      'rj45-m',
      'rj45-f',
      'xlr-3m',
      'xlr-3f',
      'trs-6.35-m',
      'trs-6.35-f',
    ],
    defaultCableEnds: ['ethercon-m', 'ethercon-m'],
  },
  'audio-digital-aes3': {
    compatibleConnectors: ['xlr-3m', 'xlr-3f', 'bnc-75-m', 'bnc-75-f'],
    defaultCableEnds: ['xlr-3f', 'xlr-3m'],
  },
  'audio-digital-spdif': {
    compatibleConnectors: [
      'rca-m',
      'rca-f',
      'toslink-m',
      'toslink-f',
      'trs-3.5-m',
      'trs-3.5-f',
      'bnc-75-m',
      'bnc-75-f',
    ],
    defaultCableEnds: ['rca-m', 'rca-m'],
  },
  'audio-digital-adat': {
    compatibleConnectors: ['toslink-m', 'toslink-f', 'trs-3.5-m', 'trs-3.5-f'],
    defaultCableEnds: ['toslink-m', 'toslink-m'],
  },
  'audio-digital-madi-optical': {
    compatibleConnectors: ['opticalcon-duo-m', 'opticalcon-duo-f', 'sc-duplex-m', 'sc-duplex-f'],
    defaultCableEnds: ['opticalcon-duo-m', 'opticalcon-duo-m'],
  },
  'audio-digital-madi-coax': {
    compatibleConnectors: ['bnc-75-m', 'bnc-75-f'],
    defaultCableEnds: ['bnc-75-m', 'bnc-75-m'],
  },
  'audio-digital-aes50': {
    compatibleConnectors: ['ethercon-m', 'ethercon-f', 'rj45-m', 'rj45-f'],
    defaultCableEnds: ['ethercon-m', 'ethercon-m'],
  },
  'audio-digital-dante': {
    compatibleConnectors: [
      'ethercon-m',
      'ethercon-f',
      'rj45-m',
      'rj45-f',
      'opticalcon-duo-m',
      'opticalcon-duo-f',
      'sc-duplex-m',
      'sc-duplex-f',
    ],
    defaultCableEnds: ['ethercon-m', 'ethercon-m'],
  },
  'audio-digital-avb': {
    compatibleConnectors: [
      'ethercon-m',
      'ethercon-f',
      'rj45-m',
      'rj45-f',
      'opticalcon-duo-m',
      'opticalcon-duo-f',
      'sc-duplex-m',
      'sc-duplex-f',
    ],
    defaultCableEnds: ['ethercon-m', 'ethercon-m'],
  },
  'audio-digital-slink': {
    compatibleConnectors: ['ethercon-m', 'ethercon-f', 'rj45-m', 'rj45-f'],
    defaultCableEnds: ['ethercon-m', 'ethercon-m'],
  },
  'audio-bluetooth': {
    compatibleConnectors: [],
    defaultCableEnds: ['trs-3.5-m', 'trs-3.5-m'],
  },
  'network-ethernet': {
    compatibleConnectors: [
      'rj45-m',
      'rj45-f',
      'ethercon-m',
      'ethercon-f',
      'sc-duplex-m',
      'sc-duplex-f',
      'opticalcon-duo-m',
      'opticalcon-duo-f',
    ],
    defaultCableEnds: ['rj45-m', 'rj45-m'],
  },
  'control-dmx': {
    compatibleConnectors: [
      'xlr-5m',
      'xlr-5f',
      'xlr-3m',
      'xlr-3f',
      'rj45-m',
      'rj45-f',
      'ethercon-m',
      'ethercon-f',
    ],
    defaultCableEnds: ['xlr-5f', 'xlr-5m'],
  },
  'control-midi': {
    compatibleConnectors: [
      'din-5-m',
      'din-5-f',
      'trs-3.5-m',
      'trs-3.5-f',
      'trs-6.35-m',
      'trs-6.35-f',
    ],
    defaultCableEnds: ['din-5-m', 'din-5-m'],
  },
  'power-ac': {
    compatibleConnectors: [
      'nema-5-15-m',
      'nema-5-15-f',
      'iec-c13-f',
      'iec-c14-m',
      'powercon-blue-m',
      'powercon-blue-f',
      'powercon-grey-m',
      'powercon-grey-f',
      'powercon-true1-m',
      'powercon-true1-f',
    ],
    defaultCableEnds: ['nema-5-15-m', 'iec-c13-f'],
  },
  'power-dc': {
    compatibleConnectors: [
      'dc-barrel-2.1-m',
      'dc-barrel-2.1-f',
      'dc-barrel-2.1-lock-m',
      'dc-barrel-2.1-lock-f',
      'dc-barrel-2.5-m',
      'dc-barrel-2.5-f',
      'dc-barrel-2.5-lock-m',
      'dc-barrel-2.5-lock-f',
      'hirose-4-m',
      'hirose-4-f',
      'ta4-m',
      'ta4-f',
      'usb-c-m',
      'usb-c-f',
      'usb-a-m',
      'usb-a-f',
    ],
    defaultCableEnds: ['dc-barrel-2.1-m', 'dc-barrel-2.1-m'],
  },
  'rf-coax': {
    compatibleConnectors: ['bnc-50-m', 'bnc-50-f', 'sma-m', 'sma-f'],
    defaultCableEnds: ['bnc-50-m', 'bnc-50-m'],
  },
  'video-sdi': {
    compatibleConnectors: ['bnc-75-m', 'bnc-75-f'],
    defaultCableEnds: ['bnc-75-m', 'bnc-75-m'],
  },
  'video-hdmi': {
    compatibleConnectors: ['hdmi-m', 'hdmi-f', 'hdmi-mini-f', 'hdmi-micro-f'],
    defaultCableEnds: ['hdmi-m', 'hdmi-m'],
  },
  'data-usb': {
    compatibleConnectors: [
      'usb-a-m',
      'usb-a-f',
      'usb-b-m',
      'usb-b-f',
      'usb-mini-f',
      'usb-micro-f',
      'usb-c-m',
      'usb-c-f',
    ],
    defaultCableEnds: ['usb-a-m', 'usb-c-m'],
  },
};

const OPPOSITE_END_FLYING: Readonly<Record<string, string>> = {
  // Opposite-gender cable families
  'xlr-3m': 'xlr-3f',
  'xlr-3f': 'xlr-3m',
  'xlr-5m': 'xlr-5f',
  'xlr-5f': 'xlr-5m',
  'ta3-m': 'ta3-f',
  'ta3-f': 'ta3-m',
  'ta4-m': 'ta4-f',
  'ta4-f': 'ta4-m',
  'lemo-3-m': 'lemo-3-f',
  'lemo-3-f': 'lemo-3-m',
  'hirose-4-m': 'hirose-4-f',
  'hirose-4-f': 'hirose-4-m',
  // Asymmetric AC power cords
  'nema-5-15-m': 'iec-c13-f',
  'iec-c13-f': 'nema-5-15-m',
  'iec-c14-m': 'iec-c13-f',
  'nema-5-15-f': 'nema-5-15-m',
  'powercon-blue-m': 'nema-5-15-m',
  'powercon-grey-m': 'powercon-blue-m',
  'powercon-true1-f': 'nema-5-15-m',
  'powercon-true1-m': 'powercon-true1-f',
  // Same-gender male-to-male cable families (and female-to-male extensions)
  'trs-6.35-m': 'trs-6.35-m',
  'trs-6.35-f': 'trs-6.35-m',
  'ts-6.35-m': 'ts-6.35-m',
  'ts-6.35-f': 'ts-6.35-m',
  'trs-3.5-m': 'trs-3.5-m',
  'trs-3.5-f': 'trs-3.5-m',
  'trs-3.5-lock-m': 'trs-3.5-lock-m',
  'trs-3.5-lock-f': 'trs-3.5-lock-m',
  'rca-m': 'rca-m',
  'rca-f': 'rca-m',
  'nl4-m': 'nl4-m',
  'nl4-f': 'nl4-m',
  'nl2-m': 'nl2-m',
  'nl2-f': 'nl2-m',
  'ethercon-m': 'ethercon-m',
  'ethercon-f': 'ethercon-m',
  'rj45-m': 'rj45-m',
  'rj45-f': 'rj45-m',
  'toslink-m': 'toslink-m',
  'toslink-f': 'toslink-m',
  'sc-duplex-m': 'sc-duplex-m',
  'sc-duplex-f': 'sc-duplex-m',
  'opticalcon-duo-m': 'opticalcon-duo-m',
  'opticalcon-duo-f': 'opticalcon-duo-m',
  'bnc-50-m': 'bnc-50-m',
  'bnc-50-f': 'bnc-50-m',
  'bnc-75-m': 'bnc-75-m',
  'bnc-75-f': 'bnc-75-m',
  'sma-m': 'sma-m',
  'sma-f': 'sma-m',
  'din-5-m': 'din-5-m',
  'din-5-f': 'din-5-m',
  'dc-barrel-2.1-m': 'dc-barrel-2.1-m',
  'dc-barrel-2.1-f': 'dc-barrel-2.1-m',
  'dc-barrel-2.1-lock-m': 'dc-barrel-2.1-lock-m',
  'dc-barrel-2.1-lock-f': 'dc-barrel-2.1-lock-m',
  'dc-barrel-2.5-m': 'dc-barrel-2.5-m',
  'dc-barrel-2.5-f': 'dc-barrel-2.5-m',
  'dc-barrel-2.5-lock-m': 'dc-barrel-2.5-lock-m',
  'dc-barrel-2.5-lock-f': 'dc-barrel-2.5-lock-m',
  'hdmi-m': 'hdmi-m',
  'hdmi-f': 'hdmi-m',
  'usb-a-m': 'usb-c-m',
  'usb-a-f': 'usb-a-m',
  'usb-b-m': 'usb-a-m',
  'usb-b-f': 'usb-b-m',
  'usb-c-m': 'usb-c-m',
  'usb-c-f': 'usb-c-m',
};

const OPPOSITE_END_CHASSIS: Readonly<Record<string, string>> = {
  'xlr-3m': 'xlr-3f',
  'xlr-3f': 'xlr-3m',
  'xlr-5m': 'xlr-5f',
  'xlr-5f': 'xlr-5m',
  'nema-5-15-m': 'nema-5-15-f',
  'ethercon-m': 'ethercon-f',
  'rj45-m': 'rj45-f',
};

/** Returns the smart default `(endA, endB)` connector pair for the chosen signal types. */
export function getDefaultCableEndsForSignals(
  signalTypes: readonly string[],
  availableConnectors: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES,
): readonly [string, string] {
  const byId = new Set(availableConnectors.map((c) => c.id));
  for (const sig of signalTypes) {
    const rule = SIGNAL_CONNECTOR_RULES[sig];
    if (rule) {
      const [a, b] = rule.defaultCableEnds;
      if (byId.size === 0 || (byId.has(a) && byId.has(b))) {
        return [a, b];
      }
    }
  }
  const fallback = availableConnectors[0]?.id ?? 'xlr-3f';
  return [fallback, getCounterpartConnector(fallback)];
}

/**
 * Returns the smart default connector for the opposite end of a cable/snake given
 * one end's connector ID (opposite gender for XLR/TA3/TA4, same male gender for
 * HDMI/BNC/TRS/NL4/EtherCON, and plug<->cord for AC power).
 */
export function getCounterpartConnector(
  connectorId: string,
  oppositeEndForm: CableEndForm = 'flying',
): string {
  if (oppositeEndForm === 'chassis' && OPPOSITE_END_CHASSIS[connectorId]) {
    return OPPOSITE_END_CHASSIS[connectorId];
  }
  return OPPOSITE_END_FLYING[connectorId] ?? connectorId;
}
