// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Connector-first signal compatibility and sensible default signal sets for
 * both single hardware I/O ports and two-ended cables, snakes, boxes, and adapters.
 */

import { SIGNAL_CONNECTOR_RULES } from './compatibility.js';
import { DEFAULT_SIGNAL_TYPES } from './defaults.js';
import type { CableEnd, SignalTypeRecord } from './types.js';

const NETWORK_CONNECTOR_IDS = new Set(['ethercon-m', 'ethercon-f', 'rj45-m', 'rj45-f']);
const CAT_BREAKOUT_AUDIO_IDS = new Set(['xlr-3m', 'xlr-3f', 'trs-6.35-m', 'trs-6.35-f']);

interface ConnectorSignalDefaults {
  readonly port: readonly string[];
  readonly cable: readonly string[];
}

function sameDefault(signals: readonly string[]): ConnectorSignalDefaults {
  return { port: signals, cable: signals };
}

/**
 * Sensible default signal sets per built-in connector ID.
 * Avoids unsafe/surprising defaults (e.g. no DMX/AES3 on 3-pin XLR, no audio on
 * 5-pin XLR, no speaker level on 1/4" TS, no multi-protocol sprawl on hardware ports).
 */
export const CONNECTOR_SIGNAL_DEFAULTS: Readonly<Record<string, ConnectorSignalDefaults>> = {
  'xlr-3m': sameDefault(['audio-analog-mic-line']),
  'xlr-3f': sameDefault(['audio-analog-mic-line']),
  'xlr-5m': sameDefault(['control-dmx']),
  'xlr-5f': sameDefault(['control-dmx']),
  'xlr-combo-f': sameDefault(['audio-analog-mic-line', 'audio-analog-inst']),
  'ta3-m': sameDefault(['audio-analog-mic-line']),
  'ta3-f': sameDefault(['audio-analog-mic-line']),
  'ta4-m': sameDefault(['audio-analog-mic-line']),
  'ta4-f': sameDefault(['audio-analog-mic-line']),
  'lemo-3-m': sameDefault(['audio-analog-mic-line']),
  'lemo-3-f': sameDefault(['audio-analog-mic-line']),
  'trs-6.35-m': {
    port: ['audio-analog-mic-line'],
    cable: ['audio-analog-mic-line', 'audio-analog-inst'],
  },
  'trs-6.35-f': {
    port: ['audio-analog-mic-line'],
    cable: ['audio-analog-mic-line', 'audio-analog-inst'],
  },
  'ts-6.35-m': sameDefault(['audio-analog-inst']),
  'ts-6.35-f': sameDefault(['audio-analog-inst']),
  'trs-3.5-m': sameDefault(['audio-analog-mic-line']),
  'trs-3.5-f': sameDefault(['audio-analog-mic-line']),
  'trs-3.5-lock-m': sameDefault(['audio-analog-mic-line']),
  'trs-3.5-lock-f': sameDefault(['audio-analog-mic-line']),
  'rca-m': sameDefault(['audio-analog-mic-line']),
  'rca-f': sameDefault(['audio-analog-mic-line']),
  'nl4-m': sameDefault(['audio-analog-speaker']),
  'nl4-f': sameDefault(['audio-analog-speaker']),
  'nl2-m': sameDefault(['audio-analog-speaker']),
  'nl2-f': sameDefault(['audio-analog-speaker']),
  'ethercon-m': {
    port: ['network-ethernet'],
    cable: [
      'network-ethernet',
      'audio-digital-dante',
      'audio-digital-slink',
      'audio-digital-aes50',
      'audio-analog-cat',
    ],
  },
  'ethercon-f': {
    port: ['network-ethernet'],
    cable: [
      'network-ethernet',
      'audio-digital-dante',
      'audio-digital-slink',
      'audio-digital-aes50',
      'audio-analog-cat',
    ],
  },
  'rj45-m': {
    port: ['network-ethernet'],
    cable: ['network-ethernet', 'audio-digital-dante'],
  },
  'rj45-f': {
    port: ['network-ethernet'],
    cable: ['network-ethernet', 'audio-digital-dante'],
  },
  'toslink-m': sameDefault(['audio-digital-spdif', 'audio-digital-adat']),
  'toslink-f': sameDefault(['audio-digital-spdif', 'audio-digital-adat']),
  'sc-duplex-m': {
    port: ['audio-digital-madi-optical'],
    cable: ['audio-digital-madi-optical', 'audio-digital-dante', 'network-ethernet'],
  },
  'sc-duplex-f': {
    port: ['audio-digital-madi-optical'],
    cable: ['audio-digital-madi-optical', 'audio-digital-dante', 'network-ethernet'],
  },
  'opticalcon-duo-m': {
    port: ['audio-digital-madi-optical'],
    cable: ['audio-digital-madi-optical', 'audio-digital-dante', 'network-ethernet'],
  },
  'opticalcon-duo-f': {
    port: ['audio-digital-madi-optical'],
    cable: ['audio-digital-madi-optical', 'audio-digital-dante', 'network-ethernet'],
  },
  'bnc-50-m': sameDefault(['rf-coax']),
  'bnc-50-f': sameDefault(['rf-coax']),
  'bnc-75-m': {
    port: ['video-sdi'],
    cable: ['video-sdi', 'audio-digital-madi-coax', 'audio-digital-spdif'],
  },
  'bnc-75-f': {
    port: ['video-sdi'],
    cable: ['video-sdi', 'audio-digital-madi-coax', 'audio-digital-spdif'],
  },
  'sma-m': sameDefault(['rf-coax']),
  'sma-f': sameDefault(['rf-coax']),
  'din-5-m': sameDefault(['control-midi']),
  'din-5-f': sameDefault(['control-midi']),
  'iec-c13-f': sameDefault(['power-ac']),
  'iec-c14-m': sameDefault(['power-ac']),
  'nema-5-15-m': sameDefault(['power-ac']),
  'nema-5-15-f': sameDefault(['power-ac']),
  'powercon-blue-m': sameDefault(['power-ac']),
  'powercon-blue-f': sameDefault(['power-ac']),
  'powercon-grey-m': sameDefault(['power-ac']),
  'powercon-grey-f': sameDefault(['power-ac']),
  'powercon-true1-m': sameDefault(['power-ac']),
  'powercon-true1-f': sameDefault(['power-ac']),
  'dc-barrel-2.1-m': sameDefault(['power-dc']),
  'dc-barrel-2.1-f': sameDefault(['power-dc']),
  'dc-barrel-2.1-lock-m': sameDefault(['power-dc']),
  'dc-barrel-2.1-lock-f': sameDefault(['power-dc']),
  'dc-barrel-2.5-m': sameDefault(['power-dc']),
  'dc-barrel-2.5-f': sameDefault(['power-dc']),
  'dc-barrel-2.5-lock-m': sameDefault(['power-dc']),
  'dc-barrel-2.5-lock-f': sameDefault(['power-dc']),
  'hirose-4-m': sameDefault(['power-dc']),
  'hirose-4-f': sameDefault(['power-dc']),
  'usb-a-m': { port: ['data-usb'], cable: ['data-usb', 'power-dc'] },
  'usb-a-f': { port: ['data-usb'], cable: ['data-usb', 'power-dc'] },
  'usb-b-m': sameDefault(['data-usb']),
  'usb-b-f': sameDefault(['data-usb']),
  'usb-mini-f': { port: ['data-usb'], cable: ['data-usb', 'power-dc'] },
  'usb-micro-f': { port: ['data-usb'], cable: ['data-usb', 'power-dc'] },
  'usb-c-m': { port: ['data-usb'], cable: ['data-usb', 'power-dc'] },
  'usb-c-f': { port: ['data-usb'], cable: ['data-usb', 'power-dc'] },
  'hdmi-m': sameDefault(['video-hdmi']),
  'hdmi-f': sameDefault(['video-hdmi']),
  'hdmi-mini-f': sameDefault(['video-hdmi']),
  'hdmi-micro-f': sameDefault(['video-hdmi']),
};

function getBuiltinSignalsForConnector(
  connectorId: string,
  includeCatBreakout = false,
): readonly string[] {
  const matched: string[] = [];
  for (const [sigId, rule] of Object.entries(SIGNAL_CONNECTOR_RULES)) {
    if (!rule.compatibleConnectors.includes(connectorId)) continue;
    // Analog Audio over CAT only applies to standalone network jacks or CAT<->XLR/TRS breakouts,
    // never to standalone XLR/TRS hardware ports or pure XLR-to-XLR cables.
    if (
      sigId === 'audio-analog-cat' &&
      !includeCatBreakout &&
      CAT_BREAKOUT_AUDIO_IDS.has(connectorId)
    ) {
      continue;
    }
    matched.push(sigId);
  }
  return matched;
}

function orderAndFilterSignals(
  ids: ReadonlySet<string>,
  allSignals: readonly SignalTypeRecord[],
): readonly string[] {
  const ordered: string[] = [];
  for (const st of allSignals) {
    if (ids.has(st.id)) ordered.push(st.id);
  }
  return ordered;
}

/** Options for connector-to-signal filtering helpers. */
export interface CompatibleSignalOptions {
  /** Signal IDs always retained so previously saved selections never disappear. */
  readonly alwaysIncludeIds?: readonly string[];
}

/**
 * Returns all signal types in `allSignals` compatible with a single physical `connectorId`.
 * Custom user-defined signals and `alwaysIncludeIds` are always preserved; unrecognized
 * custom connectors fall back to returning all signals unrestricted.
 */
export function getCompatibleSignalTypesForConnector(
  connectorId: string,
  allSignals: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES,
  options: CompatibleSignalOptions = {},
): readonly SignalTypeRecord[] {
  if (!connectorId) return allSignals;
  const builtinMatches = getBuiltinSignalsForConnector(connectorId, false);
  if (builtinMatches.length === 0) return allSignals;

  const allowed = new Set(builtinMatches);
  for (const id of options.alwaysIncludeIds ?? []) {
    allowed.add(id);
  }
  return allSignals.filter((st) => allowed.has(st.id) || !st.isBuiltin);
}

/**
 * Returns the sensible default signal set for a single hardware I/O port connector
 * (e.g. `xlr-3m` -> `['audio-analog-mic-line']`, `xlr-combo-f` -> Mic/Line + Instrument,
 * `xlr-5f` -> `['control-dmx']`).
 */
export function getDefaultSignalsForPortConnector(
  connectorId: string,
  allSignals: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES,
): readonly string[] {
  if (!connectorId) return [];
  const available = new Set(allSignals.map((s) => s.id));
  const preset = CONNECTOR_SIGNAL_DEFAULTS[connectorId]?.port;
  if (preset) {
    return preset.filter((id) => available.size === 0 || available.has(id));
  }
  const compat = getBuiltinSignalsForConnector(connectorId, false).filter(
    (id) => available.size === 0 || available.has(id),
  );
  return compat.length > 0 ? [compat[0]] : [];
}

/**
 * Returns all signal types compatible with a cable/snake/box given its `endA` and `endB`
 * connectors. Includes `audio-analog-cat` only when at least one network jack is present;
 * falls back to all signals when either end is empty or contains an unrecognized custom connector.
 */
export function getCompatibleSignalTypesForCableEnds(
  endA: CableEnd,
  endB: CableEnd,
  allSignals: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES,
  options: CompatibleSignalOptions = {},
): readonly SignalTypeRecord[] {
  const connIds = [
    ...endA.connectors.map((c) => c.connectorType),
    ...endB.connectors.map((c) => c.connectorType),
  ].filter(Boolean);
  if (connIds.length === 0) return allSignals;

  const hasNetwork = connIds.some((id) => NETWORK_CONNECTOR_IDS.has(id));
  const allowed = new Set<string>();
  for (const cid of connIds) {
    const matches = getBuiltinSignalsForConnector(cid, hasNetwork);
    if (matches.length === 0) return allSignals;
    for (const sigId of matches) allowed.add(sigId);
  }
  for (const id of options.alwaysIncludeIds ?? []) {
    allowed.add(id);
  }
  return allSignals.filter((st) => allowed.has(st.id) || !st.isBuiltin);
}

/**
 * Derives the sensible default signal set for a cable, snake, adapter, or CAT box from
 * its End A and End B connectors:
 * - Same-family pairs use sensible cable defaults (e.g. XLR-3 -> Mic/Line only,
 *   XLR-5 -> DMX only, EtherCON -> AV-over-CAT protocols, BNC 75 Ω -> SDI/MADI/S/PDIF).
 * - Mixed-end pairs intersect End A and End B (e.g. EtherCON + 4× XLR -> Analog over CAT;
 *   XLR + TRS -> Analog Mic/Line; NEMA 5-15P + IEC C13 -> AC Mains Power).
 * - Multi-connector hybrid snakes union each compatible end-to-end pair.
 */
export function getDefaultSignalsForCableEnds(
  endA: CableEnd,
  endB: CableEnd,
  allSignals: readonly SignalTypeRecord[] = DEFAULT_SIGNAL_TYPES,
): readonly string[] {
  const aIds = [...new Set(endA.connectors.map((c) => c.connectorType).filter(Boolean))];
  const bIds = [...new Set(endB.connectors.map((c) => c.connectorType).filter(Boolean))];
  if (aIds.length === 0 && bIds.length === 0) return [];

  const cableDefaultFor = (cid: string): readonly string[] => {
    const preset = CONNECTOR_SIGNAL_DEFAULTS[cid]?.cable;
    if (preset) return preset;
    const compat = getBuiltinSignalsForConnector(cid, false);
    return compat.length > 0 ? [compat[0]] : [];
  };

  if (aIds.length === 0 || bIds.length === 0) {
    const solo = aIds.length > 0 ? aIds : bIds;
    const union = new Set<string>();
    for (const cid of solo) {
      for (const sig of cableDefaultFor(cid)) union.add(sig);
    }
    return orderAndFilterSignals(union, allSignals);
  }

  const matched = new Set<string>();
  for (const a of aIds) {
    const defA = new Set(cableDefaultFor(a));
    const hasNetPairCheck = NETWORK_CONNECTOR_IDS.has(a);
    for (const b of bIds) {
      const defB = cableDefaultFor(b);
      const defBSet = new Set(defB);
      const defInter = defB.filter((sig) => defA.has(sig));
      if (defInter.length > 0) {
        for (const sig of defInter) matched.add(sig);
        continue;
      }
      const includeCat = hasNetPairCheck || NETWORK_CONNECTOR_IDS.has(b);
      const compatA = new Set(getBuiltinSignalsForConnector(a, includeCat));
      const compatB = getBuiltinSignalsForConnector(b, includeCat);
      const compatBSet = new Set(compatB);
      const preferredInter = [
        ...[...defA].filter((sig) => compatBSet.has(sig)),
        ...defB.filter((sig) => compatA.has(sig) && !defA.has(sig)),
      ];
      if (preferredInter.length > 0) {
        for (const sig of preferredInter) matched.add(sig);
        continue;
      }
      for (const sig of compatB) {
        if (compatA.has(sig) && !defBSet.has(sig)) matched.add(sig);
      }
    }
  }

  if (matched.size === 0) {
    for (const cid of [...aIds, ...bIds]) {
      for (const sig of cableDefaultFor(cid)) matched.add(sig);
    }
  }
  return orderAndFilterSignals(matched, allSignals);
}
