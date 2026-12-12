// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
  SIGNAL_CONNECTOR_RULES,
  getCompatibleConnectorTypes,
  getCounterpartConnector,
  getDefaultCableEndsForSignals,
  getDefaultPortConnector,
} from './compatibility.js';
import { DEFAULT_CONNECTOR_TYPES, DEFAULT_SIGNAL_TYPES } from './defaults.js';
import {
  checkConnectorMating,
  deriveInterconnectKindLabel,
  formatInterconnectSummary,
  matchCableRunsToInventory,
} from './matcher.js';
import { suggestInterconnectModelName } from './naming.js';
import { deriveInterconnectCapabilities } from './readiness.js';
import type { InterconnectSpec } from './types.js';

describe('interconnect registries, mating, and length-aware cable matching', () => {
  it('enforces consistent -m/-f genders across all default connectors and unique IDs', () => {
    const connIds = new Set(DEFAULT_CONNECTOR_TYPES.map((c) => c.id));
    expect(connIds.size).toBe(DEFAULT_CONNECTOR_TYPES.length);
    for (const c of DEFAULT_CONNECTOR_TYPES) {
      expect(c.id.endsWith(c.gender === 'male' ? 'm' : 'f')).toBe(true);
      for (const mate of [...c.matesWith, ...c.warnMatesWith]) {
        expect(connIds.has(mate)).toBe(true);
      }
    }
    const sigIds = new Set(DEFAULT_SIGNAL_TYPES.map((s) => s.id));
    expect(sigIds.size).toBe(DEFAULT_SIGNAL_TYPES.length);
    expect(sigIds.has('audio-digital-madi-optical')).toBe(true);
    expect(sigIds.has('audio-digital-madi-coax')).toBe(true);
    expect(connIds.has('powercon-grey-m')).toBe(true);
    expect(connIds.has('powercon-grey-f')).toBe(true);
  });

  it('distinguishes clean mates, warning mates (TS/TRS, NL2/NL4, EtherCON/RJ45), and incompatible pairs', () => {
    expect(checkConnectorMating('xlr-3m', 'xlr-3f')).toBe('clean');
    expect(checkConnectorMating('xlr-3m', 'xlr-combo-f')).toBe('clean');
    expect(checkConnectorMating('trs-6.35-m', 'trs-6.35-f')).toBe('clean');
    expect(checkConnectorMating('trs-6.35-m', 'ts-6.35-f')).toBe('warn');
    expect(checkConnectorMating('nl2-m', 'nl4-f')).toBe('warn');
    expect(checkConnectorMating('ethercon-m', 'rj45-f')).toBe('incompatible');
    expect(checkConnectorMating('ethercon-f', 'rj45-m')).toBe('clean');
    expect(checkConnectorMating('ta3-m', 'ta3-f')).toBe('clean');
    expect(checkConnectorMating('ta4-m', 'ta4-f')).toBe('clean');
    expect(checkConnectorMating('trs-3.5-lock-m', 'trs-3.5-lock-f')).toBe('clean');
    expect(checkConnectorMating('trs-3.5-lock-m', 'trs-3.5-f')).toBe('warn');
    expect(checkConnectorMating('xlr-3m', 'xlr-3m')).toBe('incompatible');
    expect(checkConnectorMating('powercon-blue-m', 'powercon-grey-f')).toBe('incompatible');
  });

  it('derives display labels and summaries uniformly for cables, adapters, snakes, and CAT boxes', () => {
    const xlr25: InterconnectSpec = {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 25,
      lengthM: null,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
    };
    expect(deriveInterconnectKindLabel(xlr25)).toBe('Cable');
    expect(formatInterconnectSummary(xlr25)).toContain('25 ft');

    const adapter: InterconnectSpec = {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 0,
      lengthM: 0,
      endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
      endB: { form: 'flying', connectors: [{ connectorType: 'trs-6.35-m', count: 1 }] },
    };
    expect(deriveInterconnectKindLabel(adapter)).toBe('Adapter');
    expect(formatInterconnectSummary(adapter)).toContain('↔');

    const catBox: InterconnectSpec = {
      signalTypes: ['audio-analog-cat'],
      lengthFt: 0,
      lengthM: 0,
      endA: { form: 'chassis', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
      endB: { form: 'chassis', connectors: [{ connectorType: 'xlr-3f', count: 4 }] },
    };
    expect(deriveInterconnectKindLabel(catBox)).toBe('Box');

    const snake: InterconnectSpec = {
      signalTypes: ['audio-analog-mic-line'],
      lengthFt: 30,
      lengthM: null,
      endA: {
        form: 'chassis',
        connectors: [
          { connectorType: 'xlr-3f', count: 6 },
          { connectorType: 'xlr-3m', count: 2 },
        ],
      },
      endB: {
        form: 'flying',
        connectors: [
          { connectorType: 'xlr-3m', count: 6 },
          { connectorType: 'xlr-3f', count: 2 },
        ],
      },
    };
    expect(deriveInterconnectKindLabel(snake)).toBe('Snake');
  });

  it('allocates shortest-sufficient matching cables and flags too_short and oversized_warning', () => {
    const supply = [
      {
        modelId: 'm-xlr-15',
        modelName: '15ft XLR',
        quantity: 1,
        interconnect: {
          signalTypes: ['audio-analog-mic-line'],
          lengthFt: 15,
          lengthM: null,
          endA: { form: 'flying' as const, connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
          endB: { form: 'flying' as const, connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
        },
      },
      {
        modelId: 'm-xlr-50',
        modelName: '50ft XLR',
        quantity: 2,
        interconnect: {
          signalTypes: ['audio-analog-mic-line'],
          lengthFt: 50,
          lengthM: null,
          endA: { form: 'flying' as const, connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
          endB: { form: 'flying' as const, connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
        },
      },
    ];

    const results = matchCableRunsToInventory(
      [
        {
          id: 'r1',
          label: 'Short Vocal',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 10,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
        },
        {
          id: 'r2',
          label: 'Long Stage',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 40,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
        },
        {
          id: 'r3',
          label: 'Tiny Patch (forces 50ft)',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 12,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
        },
        {
          id: 'r4',
          label: 'Too Long Run',
          signalType: 'audio-analog-mic-line',
          requiredLengthFt: 80,
          sourceConnectorType: 'xlr-3m',
          destinationConnectorType: 'xlr-3f',
        },
      ],
      supply,
    );

    const byId = new Map(results.map((r) => [r.runId, r]));
    expect(byId.get('r2')?.status).toBe('ok');
    expect(byId.get('r2')?.matchedModelId).toBe('m-xlr-50');
    // r3 (12 ft) runs before r1 (10 ft) so r3 gets the 15 ft cable, and r1 gets the leftover 50 ft -> oversized_warning!
    expect(byId.get('r3')?.status).toBe('ok');
    expect(byId.get('r3')?.matchedModelId).toBe('m-xlr-15');
    expect(byId.get('r1')?.status).toBe('oversized_warning');
    expect(byId.get('r1')?.matchedModelId).toBe('m-xlr-50');
    expect(byId.get('r4')?.status).toBe('too_short');
  });

  it('derives readiness capabilities from cables, looms, CAT boxes, and power strips without false positives', () => {
    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: 25,
        lengthM: 7.62,
        endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
      }),
    ).toEqual([{ kind: 'xlr-cable', capacity: 1 }]);

    // Flying 4-ch XLR loom provides 4 XLR lines
    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: 15,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 4 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 4 }] },
      }),
    ).toEqual([{ kind: 'xlr-cable', capacity: 4 }]);

    // Stagebox snake (chassis end) does NOT auto-provide xlr-cable (mics still need cables to the box)
    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: 30,
        lengthM: null,
        endA: {
          form: 'chassis',
          connectors: [
            { connectorType: 'xlr-3f', count: 6 },
            { connectorType: 'xlr-3m', count: 2 },
          ],
        },
        endB: {
          form: 'flying',
          connectors: [
            { connectorType: 'xlr-3m', count: 6 },
            { connectorType: 'xlr-3f', count: 2 },
          ],
        },
      }),
    ).toEqual([]);

    // Zero-length passive adapter does NOT provide a full-length cable
    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: 0,
        lengthM: 0,
        endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
      }),
    ).toEqual([]);

    // DMX-only 3-pin cable does NOT falsely satisfy analog audio xlr-cable
    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['control-dmx'],
        lengthFt: 25,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
      }),
    ).toEqual([]);

    // CAT Box send / return & CAT Tails
    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['audio-analog-cat'],
        lengthFt: 0,
        lengthM: 0,
        endA: { form: 'chassis', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
        endB: { form: 'chassis', connectors: [{ connectorType: 'xlr-3f', count: 4 }] },
      }),
    ).toEqual([{ kind: 'cat-box-send', capacity: 1 }]);

    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['audio-analog-cat'],
        lengthFt: 3,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 4 }] },
      }),
    ).toEqual([{ kind: 'cat-box-return', capacity: 1 }]);

    // TRS, NL4, ADAT, Shielded Cat6, IEC C13, powerCON, and AC Power Strip
    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: 10,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'trs-6.35-m', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'trs-6.35-m', count: 1 }] },
      }),
    ).toEqual([{ kind: 'trs-cable', capacity: 1 }]);

    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['audio-analog-speaker'],
        lengthFt: 50,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'nl4-m', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'nl4-m', count: 1 }] },
      }),
    ).toEqual([{ kind: 'nl4-speaker-cable', capacity: 1 }]);

    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['audio-digital-adat'],
        lengthFt: 6,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'toslink-m', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'toslink-m', count: 1 }] },
      }),
    ).toEqual([{ kind: 'adat-toslink', capacity: 1 }]);

    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['audio-analog-cat', 'audio-digital-slink'],
        lengthFt: 100,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
      }),
    ).toEqual([{ kind: 'shielded-cat6', capacity: 1 }]);

    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['power-ac'],
        lengthFt: 10,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'iec-c13-f', count: 1 }] },
      }),
    ).toEqual([{ kind: 'iec-c13-power', capacity: 1 }]);

    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['power-ac'],
        lengthFt: 15,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'powercon-blue-m', count: 1 }] },
      }),
    ).toEqual([{ kind: 'powercon-power', capacity: 1 }]);

    expect(
      deriveInterconnectCapabilities({
        signalTypes: ['power-ac'],
        lengthFt: 12,
        lengthM: null,
        endA: { form: 'flying', connectors: [{ connectorType: 'nema-5-15-m', count: 1 }] },
        endB: { form: 'chassis', connectors: [{ connectorType: 'nema-5-15-f', count: 6 }] },
      }),
    ).toEqual([{ kind: 'power-outlet', capacity: 6 }]);
  });

  it('validates built-in signal-connector compatibility, smart counterparts, port defaults, and auto-naming', () => {
    const connIds = new Set(DEFAULT_CONNECTOR_TYPES.map((c) => c.id));
    for (const sig of DEFAULT_SIGNAL_TYPES) {
      const rule = SIGNAL_CONNECTOR_RULES[sig.id];
      expect(rule, `Missing compatibility rule for ${sig.id}`).toBeDefined();
      for (const cid of rule.compatibleConnectors) {
        expect(connIds.has(cid), `Unknown connector ${cid} in rule ${sig.id}`).toBe(true);
      }
      expect(connIds.has(rule.defaultCableEnds[0])).toBe(true);
      expect(connIds.has(rule.defaultCableEnds[1])).toBe(true);
      expect(connIds.has(rule.defaultPortConnector.in)).toBe(true);
      expect(connIds.has(rule.defaultPortConnector.out)).toBe(true);
      expect(connIds.has(rule.defaultPortConnector.bidirectional)).toBe(true);
    }

    // Strict filtering for HDMI (no XLR!), preserving custom connectors
    const customConn = {
      id: 'custom-plug-m',
      label: 'Custom Plug',
      family: 'Custom',
      gender: 'male' as const,
      matesWith: [],
      warnMatesWith: [],
      sortOrder: 999,
      isBuiltin: false,
    };
    const hdmiConns = getCompatibleConnectorTypes(
      ['video-hdmi'],
      [...DEFAULT_CONNECTOR_TYPES, customConn],
    );
    expect(hdmiConns.map((c) => c.id)).toEqual(['hdmi-m', 'hdmi-f', 'custom-plug-m']);

    // Custom signal type falls back to all connectors
    const customSigConns = getCompatibleConnectorTypes(['custom-signal'], DEFAULT_CONNECTOR_TYPES);
    expect(customSigConns).toHaveLength(DEFAULT_CONNECTOR_TYPES.length);

    // Smart cable end pairs & counterparts
    expect(getDefaultCableEndsForSignals(['video-hdmi'])).toEqual(['hdmi-m', 'hdmi-m']);
    expect(getDefaultCableEndsForSignals(['audio-analog-mic-line'])).toEqual(['xlr-3f', 'xlr-3m']);
    expect(getDefaultCableEndsForSignals(['power-ac'])).toEqual(['nema-5-15-m', 'iec-c13-f']);
    expect(getCounterpartConnector('xlr-3m')).toBe('xlr-3f');
    expect(getCounterpartConnector('xlr-3f')).toBe('xlr-3m');
    expect(getCounterpartConnector('hdmi-m')).toBe('hdmi-m');
    expect(getCounterpartConnector('bnc-75-m')).toBe('bnc-75-m');
    expect(getCounterpartConnector('nema-5-15-m', 'flying')).toBe('iec-c13-f');
    expect(getCounterpartConnector('nema-5-15-m', 'chassis')).toBe('nema-5-15-f');

    // Direction-aware hardware port defaults & multi-signal intersection filtering
    expect(getDefaultPortConnector('audio-analog-mic-line', 'in')).toBe('xlr-3f');
    expect(getDefaultPortConnector('audio-analog-mic-line', 'out')).toBe('xlr-3m');
    expect(getDefaultPortConnector('control-dmx', 'in')).toBe('xlr-5m');
    expect(getDefaultPortConnector('control-dmx', 'out')).toBe('xlr-5f');
    expect(getDefaultPortConnector('video-hdmi', 'out')).toBe('hdmi-f');
    expect(getDefaultPortConnector('power-ac', 'in')).toBe('iec-c14-m');

    // Multi-signal combo hardware ports: Mic/Line + AES3 -> XLR-3; Mic/Line + Inst -> XLR Combo; Mic/Line + Optical -> 3.5 mm TRS
    expect(
      getCompatibleConnectorTypes(
        ['audio-analog-mic-line', 'audio-digital-aes3'],
        DEFAULT_CONNECTOR_TYPES,
        {
          mode: 'intersection',
        },
      ).map((c) => c.id),
    ).toEqual(['xlr-3m', 'xlr-3f']);
    expect(getDefaultPortConnector(['audio-analog-mic-line', 'audio-digital-aes3'], 'out')).toBe(
      'xlr-3m',
    );
    expect(getDefaultPortConnector(['audio-analog-mic-line', 'audio-analog-inst'], 'in')).toBe(
      'xlr-combo-f',
    );
    expect(
      getCompatibleConnectorTypes(
        ['audio-analog-mic-line', 'audio-digital-adat'],
        DEFAULT_CONNECTOR_TYPES,
        {
          mode: 'intersection',
        },
      ).map((c) => c.id),
    ).toEqual(['trs-3.5-m', 'trs-3.5-f']);
    expect(getDefaultPortConnector(['audio-analog-mic-line', 'audio-digital-spdif'], 'out')).toBe(
      'trs-3.5-f',
    );

    // Auto-generated cable names (with and without brand, coiled, snake, adapter, CAT box)
    expect(
      suggestInterconnectModelName({
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: 25,
        lengthM: 7.62,
        endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
      }),
    ).toBe('XLR Cable 25 ft');
    expect(
      suggestInterconnectModelName(
        {
          signalTypes: ['audio-analog-mic-line'],
          lengthFt: 25,
          lengthM: 7.62,
          coiled: true,
          endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
          endB: { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
        },
        { manufacturerName: 'Mogami' },
      ),
    ).toBe('Mogami XLR Cable 25 ft (Coiled)');
    expect(
      suggestInterconnectModelName({
        signalTypes: ['video-hdmi'],
        lengthFt: 10,
        lengthM: 3.05,
        endA: { form: 'flying', connectors: [{ connectorType: 'hdmi-m', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'hdmi-m', count: 1 }] },
      }),
    ).toBe('HDMI Cable 10 ft');
    expect(
      suggestInterconnectModelName({
        signalTypes: ['audio-analog-cat'],
        lengthFt: 0,
        lengthM: 0,
        endA: { form: 'chassis', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
        endB: { form: 'chassis', connectors: [{ connectorType: 'xlr-3f', count: 4 }] },
      }),
    ).toBe('4-ch XLR-F CAT Box');
    expect(
      suggestInterconnectModelName({
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: 30,
        lengthM: 9.14,
        endA: {
          form: 'chassis',
          connectors: [
            { connectorType: 'xlr-3f', count: 6 },
            { connectorType: 'xlr-3m', count: 2 },
          ],
        },
        endB: {
          form: 'flying',
          connectors: [
            { connectorType: 'xlr-3m', count: 6 },
            { connectorType: 'xlr-3f', count: 2 },
          ],
        },
      }),
    ).toBe('6×2 XLR Snake 30 ft');
    expect(
      suggestInterconnectModelName({
        signalTypes: ['audio-analog-mic-line'],
        lengthFt: 0,
        lengthM: 0,
        endA: { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        endB: { form: 'flying', connectors: [{ connectorType: 'trs-6.35-m', count: 1 }] },
      }),
    ).toBe('XLR-F to 1/4" TRS Adapter');
  });
});
