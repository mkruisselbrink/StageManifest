// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Signal Type <-> Connector Type compatibility rules, smart default cable
 * pairs, opposite-end gender mirroring, and hardware I/O port defaults.
 */

import { DEFAULT_CONNECTOR_TYPES, DEFAULT_SIGNAL_TYPES } from './defaults.js';
import type { CableEndForm, ConnectorTypeRecord, SignalTypeRecord } from './types.js';

/** Compatibility and default connector profile for one built-in signal type. */
export interface SignalConnectorRule {
  readonly compatibleConnectors: readonly string[];
  readonly defaultCableEnds: readonly [string, string];
  readonly defaultPortConnector: {
    readonly in: string;
    readonly out: string;
    readonly bidirectional: string;
  };
}

/** Built-in signal-to-connector compatibility and default pairing rules. */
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
    defaultPortConnector: { in: 'xlr-3f', out: 'xlr-3m', bidirectional: 'trs-6.35-f' },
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
    defaultPortConnector: { in: 'ts-6.35-f', out: 'ts-6.35-f', bidirectional: 'ts-6.35-f' },
  },
  'audio-analog-speaker': {
    compatibleConnectors: ['nl4-m', 'nl4-f', 'nl2-m', 'nl2-f', 'ts-6.35-m', 'ts-6.35-f'],
    defaultCableEnds: ['nl4-m', 'nl4-m'],
    defaultPortConnector: { in: 'nl4-f', out: 'nl4-f', bidirectional: 'nl4-f' },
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
    defaultPortConnector: { in: 'ethercon-f', out: 'ethercon-f', bidirectional: 'ethercon-f' },
  },
  'audio-digital-aes3': {
    compatibleConnectors: ['xlr-3m', 'xlr-3f', 'bnc-75-m', 'bnc-75-f'],
    defaultCableEnds: ['xlr-3f', 'xlr-3m'],
    defaultPortConnector: { in: 'xlr-3f', out: 'xlr-3m', bidirectional: 'xlr-3f' },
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
    defaultPortConnector: { in: 'rca-f', out: 'rca-f', bidirectional: 'rca-f' },
  },
  'audio-digital-adat': {
    compatibleConnectors: ['toslink-m', 'toslink-f', 'trs-3.5-m', 'trs-3.5-f'],
    defaultCableEnds: ['toslink-m', 'toslink-m'],
    defaultPortConnector: { in: 'toslink-f', out: 'toslink-f', bidirectional: 'toslink-f' },
  },
  'audio-digital-madi-optical': {
    compatibleConnectors: ['opticalcon-duo-m', 'opticalcon-duo-f', 'sc-duplex-m', 'sc-duplex-f'],
    defaultCableEnds: ['opticalcon-duo-m', 'opticalcon-duo-m'],
    defaultPortConnector: {
      in: 'sc-duplex-f',
      out: 'sc-duplex-f',
      bidirectional: 'opticalcon-duo-f',
    },
  },
  'audio-digital-madi-coax': {
    compatibleConnectors: ['bnc-75-m', 'bnc-75-f'],
    defaultCableEnds: ['bnc-75-m', 'bnc-75-m'],
    defaultPortConnector: { in: 'bnc-75-f', out: 'bnc-75-f', bidirectional: 'bnc-75-f' },
  },
  'audio-digital-aes50': {
    compatibleConnectors: ['ethercon-m', 'ethercon-f', 'rj45-m', 'rj45-f'],
    defaultCableEnds: ['ethercon-m', 'ethercon-m'],
    defaultPortConnector: { in: 'ethercon-f', out: 'ethercon-f', bidirectional: 'ethercon-f' },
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
    defaultPortConnector: { in: 'ethercon-f', out: 'ethercon-f', bidirectional: 'ethercon-f' },
  },
  'audio-digital-slink': {
    compatibleConnectors: ['ethercon-m', 'ethercon-f', 'rj45-m', 'rj45-f'],
    defaultCableEnds: ['ethercon-m', 'ethercon-m'],
    defaultPortConnector: { in: 'ethercon-f', out: 'ethercon-f', bidirectional: 'ethercon-f' },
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
    defaultPortConnector: { in: 'rj45-f', out: 'rj45-f', bidirectional: 'rj45-f' },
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
    defaultPortConnector: { in: 'xlr-5m', out: 'xlr-5f', bidirectional: 'xlr-5f' },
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
    defaultPortConnector: { in: 'din-5-f', out: 'din-5-f', bidirectional: 'din-5-f' },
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
    defaultPortConnector: { in: 'iec-c14-m', out: 'nema-5-15-f', bidirectional: 'iec-c14-m' },
  },
  'power-dc': {
    compatibleConnectors: [
      'dc-barrel-m',
      'dc-barrel-f',
      'ta4-m',
      'ta4-f',
      'usb-c-m',
      'usb-c-f',
      'usb-a-m',
      'usb-a-f',
    ],
    defaultCableEnds: ['dc-barrel-m', 'dc-barrel-m'],
    defaultPortConnector: { in: 'dc-barrel-f', out: 'dc-barrel-f', bidirectional: 'dc-barrel-f' },
  },
  'rf-coax': {
    compatibleConnectors: ['bnc-50-m', 'bnc-50-f', 'sma-m', 'sma-f'],
    defaultCableEnds: ['bnc-50-m', 'bnc-50-m'],
    defaultPortConnector: { in: 'bnc-50-f', out: 'bnc-50-f', bidirectional: 'bnc-50-f' },
  },
  'video-sdi': {
    compatibleConnectors: ['bnc-75-m', 'bnc-75-f'],
    defaultCableEnds: ['bnc-75-m', 'bnc-75-m'],
    defaultPortConnector: { in: 'bnc-75-f', out: 'bnc-75-f', bidirectional: 'bnc-75-f' },
  },
  'video-hdmi': {
    compatibleConnectors: ['hdmi-m', 'hdmi-f'],
    defaultCableEnds: ['hdmi-m', 'hdmi-m'],
    defaultPortConnector: { in: 'hdmi-f', out: 'hdmi-f', bidirectional: 'hdmi-f' },
  },
  'data-usb': {
    compatibleConnectors: ['usb-a-m', 'usb-a-f', 'usb-b-m', 'usb-b-f', 'usb-c-m', 'usb-c-f'],
    defaultCableEnds: ['usb-a-m', 'usb-c-m'],
    defaultPortConnector: { in: 'usb-c-f', out: 'usb-a-f', bidirectional: 'usb-c-f' },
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
  'dc-barrel-m': 'dc-barrel-m',
  'dc-barrel-f': 'dc-barrel-m',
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

/** Options for `getCompatibleConnectorTypes`. */
export interface CompatibleConnectorOptions {
  /** `'union'` (default, for cables/snakes) or `'intersection'` (for a single multi-signal hardware jack). */
  readonly mode?: 'union' | 'intersection';
  /** Connector IDs always retained in the result so existing selections never vanish. */
  readonly alwaysIncludeIds?: readonly string[];
}

/**
 * Filters `allConnectors` to only connectors compatible with `signalTypes`.
 * - In `'intersection'` mode (physical hardware ports carrying multiple signals), keeps only
 *   connectors supporting ALL selected signals, gracefully falling back to union if empty.
 * - Always preserves user-defined custom connectors, `alwaysIncludeIds`, and falls back to all
 *   connectors when `signalTypes` is empty or includes an unrecognized custom signal type.
 */
export function getCompatibleConnectorTypes(
  signalTypes: readonly string[],
  allConnectors: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES,
  options: CompatibleConnectorOptions = {},
): readonly ConnectorTypeRecord[] {
  if (signalTypes.length === 0) return allConnectors;

  const rules: SignalConnectorRule[] = [];
  for (const sig of signalTypes) {
    const rule = SIGNAL_CONNECTOR_RULES[sig];
    if (!rule) return allConnectors;
    rules.push(rule);
  }

  let matchedIds: Set<string>;
  if (options.mode === 'intersection' && rules.length > 1) {
    let common = new Set(rules[0].compatibleConnectors);
    for (let i = 1; i < rules.length; i++) {
      const next = new Set(rules[i].compatibleConnectors);
      common = new Set([...common].filter((id) => next.has(id)));
    }
    if (common.size > 0) {
      matchedIds = common;
    } else {
      matchedIds = new Set(rules.flatMap((r) => r.compatibleConnectors));
    }
  } else {
    matchedIds = new Set(rules.flatMap((r) => r.compatibleConnectors));
  }

  for (const id of options.alwaysIncludeIds ?? []) {
    matchedIds.add(id);
  }

  return allConnectors.filter((c) => matchedIds.has(c.id) || !c.isBuiltin);
}

/**
 * Returns every signal type in `allSignals` (excluding `selectedSignals`) that shares
 * at least one compatible physical connector with ALL currently selected signals.
 * User-defined custom signals without built-in rules remain unrestricted.
 */
export function getCompatibleAdditionalSignals(
  selectedSignals: readonly string[],
  allSignals: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES,
  allConnectors: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES,
): readonly SignalTypeRecord[] {
  if (selectedSignals.length === 0) return [];
  const selectedSet = new Set(selectedSignals);
  const availableConnIds = new Set(allConnectors.map((c) => c.id));

  let common: Set<string> | null = null;
  for (const sig of selectedSignals) {
    const rule = SIGNAL_CONNECTOR_RULES[sig];
    if (!rule) continue;
    const allowed = rule.compatibleConnectors.filter(
      (id) => availableConnIds.size === 0 || availableConnIds.has(id),
    );
    if (common === null) {
      common = new Set(allowed);
    } else {
      const prev: Set<string> = common;
      common = new Set(allowed.filter((id) => prev.has(id)));
    }
  }

  return allSignals.filter((st) => {
    if (selectedSet.has(st.id)) return false;
    if (common === null) return true;
    const rule = SIGNAL_CONNECTOR_RULES[st.id];
    if (!rule) return true;
    return rule.compatibleConnectors.some((id) => common.has(id));
  });
}

/**
 * Keeps only those `secondarySignals` that remain mutually connector-compatible
 * with `primarySignal` on a single physical hardware jack.
 */
export function filterCompatibleSecondarySignals(
  primarySignal: string,
  secondarySignals: readonly string[],
  allConnectors: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES,
): readonly string[] {
  if (!primarySignal) return [];
  const availableConnIds = new Set(allConnectors.map((c) => c.id));
  const primaryRule = SIGNAL_CONNECTOR_RULES[primarySignal];
  let common: Set<string> | null = primaryRule
    ? new Set(
        primaryRule.compatibleConnectors.filter(
          (id) => availableConnIds.size === 0 || availableConnIds.has(id),
        ),
      )
    : null;

  const kept: string[] = [];
  for (const sig of secondarySignals) {
    if (!sig || sig === primarySignal || kept.includes(sig)) continue;
    const rule = SIGNAL_CONNECTOR_RULES[sig];
    if (!rule || common === null) {
      kept.push(sig);
      continue;
    }
    const nextCommon = new Set(rule.compatibleConnectors.filter((id) => common!.has(id)));
    if (nextCommon.size > 0) {
      common = nextCommon;
      kept.push(sig);
    }
  }
  return kept;
}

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

/**
 * Returns the smart default hardware port connector for one or more signal types
 * and a port direction (e.g. `xlr-combo-f` for Mic/Line + Instrument input,
 * `trs-3.5-f` for Analog + Optical combo, `xlr-3f`/`xlr-3m` for Mic/Line In/Out).
 */
export function getDefaultPortConnector(
  signalTypes: string | readonly string[],
  direction: 'in' | 'out' | 'bidirectional',
  availableConnectors: readonly ConnectorTypeRecord[] = DEFAULT_CONNECTOR_TYPES,
): string {
  const list = typeof signalTypes === 'string' ? [signalTypes] : signalTypes;
  const compatible = getCompatibleConnectorTypes(list, availableConnectors, {
    mode: 'intersection',
  });
  const compatIds = new Set(compatible.map((c) => c.id));

  // Smart multi-signal hardware combo defaults
  if (
    list.includes('audio-analog-mic-line') &&
    list.includes('audio-analog-inst') &&
    direction === 'in' &&
    compatIds.has('xlr-combo-f')
  ) {
    return 'xlr-combo-f';
  }
  if (
    list.includes('audio-analog-mic-line') &&
    (list.includes('audio-digital-spdif') || list.includes('audio-digital-adat')) &&
    compatIds.has('trs-3.5-f')
  ) {
    return 'trs-3.5-f';
  }

  for (const sig of list) {
    const rule = SIGNAL_CONNECTOR_RULES[sig];
    if (rule) {
      const preferred = rule.defaultPortConnector[direction];
      if (compatIds.has(preferred)) return preferred;
    }
  }

  return compatible[0]?.id ?? availableConnectors[0]?.id ?? 'xlr-3f';
}
