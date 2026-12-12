// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { expandPortNames, formatPortLabel } from '../types/requirements.js';
import {
  filterCompatibleSecondarySignals,
  getCompatibleAdditionalSignals,
  getDefaultPortConnector,
} from './compatibility.js';
import {
  CONNECTOR_SIGNAL_DEFAULTS,
  getCompatibleSignalTypesForCableEnds,
  getCompatibleSignalTypesForConnector,
  getDefaultSignalsForCableEnds,
  getDefaultSignalsForPortConnector,
} from './connector-signals.js';
import { DEFAULT_CONNECTOR_TYPES, DEFAULT_SIGNAL_TYPES } from './defaults.js';

describe('hardware port multi-signal compatibility & bank numbering', () => {
  it('returns only physically compatible secondary signals that share a connector', () => {
    const micCompat = getCompatibleAdditionalSignals(
      ['audio-analog-mic-line'],
      DEFAULT_SIGNAL_TYPES,
      DEFAULT_CONNECTOR_TYPES,
    ).map((s) => s.id);
    expect(micCompat).toContain('audio-analog-inst');
    expect(micCompat).toContain('audio-digital-aes3');
    expect(micCompat).toContain('audio-digital-adat');
    expect(micCompat).not.toContain('video-hdmi');
    expect(micCompat).not.toContain('power-ac');
    expect(micCompat).not.toContain('rf-coax');

    // HDMI & AC Mains have zero multi-signal combo jacks
    expect(getCompatibleAdditionalSignals(['video-hdmi'])).toEqual([]);
    expect(getCompatibleAdditionalSignals(['power-ac'])).toEqual([]);

    // Adding a second signal narrows third-signal compatibility further (Mic/Line + AES3 -> XLR-3 only)
    const micAesCompat = getCompatibleAdditionalSignals([
      'audio-analog-mic-line',
      'audio-digital-aes3',
    ]).map((s) => s.id);
    expect(micAesCompat).toContain('control-dmx');
    expect(micAesCompat).toContain('audio-analog-cat');
    expect(micAesCompat).not.toContain('audio-digital-adat');
    expect(micAesCompat).not.toContain('audio-analog-inst');

    // Custom user-defined signals remain unrestricted
    const customSig = {
      id: 'custom-intercom',
      label: 'Clear-Com',
      groupName: 'Custom',
      notes: '',
      sortOrder: 99,
      isBuiltin: false,
    };
    const withCustom = getCompatibleAdditionalSignals(
      ['video-hdmi'],
      [...DEFAULT_SIGNAL_TYPES, customSig],
      DEFAULT_CONNECTOR_TYPES,
    );
    expect(withCustom.map((s) => s.id)).toEqual(['custom-intercom']);
  });

  it('drops incompatible secondary signals when switching primary signal', () => {
    expect(
      filterCompatibleSecondarySignals('video-hdmi', ['audio-analog-inst', 'audio-digital-aes3']),
    ).toEqual([]);
    expect(
      filterCompatibleSecondarySignals('audio-digital-adat', [
        'audio-digital-spdif',
        'audio-digital-aes3',
      ]),
    ).toEqual(['audio-digital-spdif']);
    expect(getDefaultPortConnector(['audio-analog-mic-line', 'audio-analog-inst'], 'in')).toBe(
      'xlr-combo-f',
    );
  });

  it('formats numbered port bank labels and expands individual channel names', () => {
    expect(formatPortLabel({ count: 1, label: 'Mic Out' })).toBe('Mic Out');
    expect(formatPortLabel({ count: 8, label: 'Aux' })).toBe('Aux 1–8');
    expect(formatPortLabel({ count: 4, label: 'In', startNumber: 5 })).toBe('In 5–8');
    expect(formatPortLabel({ count: 4, label: 'Mic In 1–4' })).toBe('Mic In 1–4');
    expect(formatPortLabel({ count: 4 })).toBeNull();

    expect(expandPortNames({ count: 1, label: 'Mic Out' })).toEqual(['Mic Out']);
    expect(expandPortNames({ count: 4, label: 'In', startNumber: 5 })).toEqual([
      'In 5',
      'In 6',
      'In 7',
      'In 8',
    ]);
    expect(expandPortNames({ count: 2 })).toEqual(['Port 1', 'Port 2']);
  });

  it('derives sensible connector-first signal defaults and filters for all built-in connectors', () => {
    // Every built-in connector has a non-empty valid port + cable default compatible with itself
    for (const c of DEFAULT_CONNECTOR_TYPES) {
      expect(CONNECTOR_SIGNAL_DEFAULTS[c.id], `Missing defaults for ${c.id}`).toBeDefined();
      const portDefs = getDefaultSignalsForPortConnector(c.id, DEFAULT_SIGNAL_TYPES);
      expect(portDefs.length, `Empty port default for ${c.id}`).toBeGreaterThan(0);
      const compatIds = new Set(
        getCompatibleSignalTypesForConnector(c.id, DEFAULT_SIGNAL_TYPES).map((s) => s.id),
      );
      for (const sig of portDefs) {
        expect(compatIds.has(sig), `Port default ${sig} incompatible with ${c.id}`).toBe(true);
      }
      const cableDefs = getDefaultSignalsForCableEnds(
        { form: 'flying', connectors: [{ connectorType: c.id, count: 1 }] },
        { form: 'flying', connectors: [{ connectorType: c.id, count: 1 }] },
        DEFAULT_SIGNAL_TYPES,
      );
      expect(cableDefs.length, `Empty cable default for ${c.id}`).toBeGreaterThan(0);
    }

    // Specific sensible defaults: no DMX on 3-pin XLR, no audio on 5-pin XLR, no speaker on 1/4" TS
    expect(getDefaultSignalsForPortConnector('xlr-3m')).toEqual(['audio-analog-mic-line']);
    expect(getDefaultSignalsForPortConnector('xlr-5f')).toEqual(['control-dmx']);
    expect(getDefaultSignalsForPortConnector('xlr-combo-f')).toEqual([
      'audio-analog-mic-line',
      'audio-analog-inst',
    ]);
    expect(getDefaultSignalsForPortConnector('ts-6.35-f')).toEqual(['audio-analog-inst']);

    // Compatible signals for XLR-3 exclude audio-analog-cat & HDMI, include AES3 & DMX
    const xlr3Compat = getCompatibleSignalTypesForConnector('xlr-3m').map((s) => s.id);
    expect(xlr3Compat).toEqual(['audio-analog-mic-line', 'audio-digital-aes3', 'control-dmx']);

    // Compatible signals for XLR-5 include only DMX
    expect(getCompatibleSignalTypesForConnector('xlr-5f').map((s) => s.id)).toEqual([
      'control-dmx',
    ]);

    // Cable defaults: XLR-3 -> Mic/Line only; EtherCON -> AV-over-CAT; CAT Tails -> Analog over CAT
    expect(
      getDefaultSignalsForCableEnds(
        { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
      ),
    ).toEqual(['audio-analog-mic-line']);

    expect(
      getDefaultSignalsForCableEnds(
        { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
        { form: 'flying', connectors: [{ connectorType: 'ethercon-m', count: 1 }] },
      ),
    ).toEqual([
      'audio-analog-cat',
      'audio-digital-aes50',
      'audio-digital-dante',
      'audio-digital-slink',
      'network-ethernet',
    ]);

    // Mixed-end CAT Tails: EtherCON + 4x XLR-3 -> Analog Audio over CAT only
    expect(
      getDefaultSignalsForCableEnds(
        { form: 'flying', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
        { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 4 }] },
      ),
    ).toEqual(['audio-analog-cat']);

    // Mixed-end DMX-over-CAT: EtherCON + XLR-5 -> DMX512 only
    expect(
      getDefaultSignalsForCableEnds(
        { form: 'flying', connectors: [{ connectorType: 'ethercon-f', count: 1 }] },
        { form: 'flying', connectors: [{ connectorType: 'xlr-5m', count: 1 }] },
      ),
    ).toEqual(['control-dmx']);

    // Mixed-end XLR-3 + 1/4" TS -> Analog Mic/Line (not speaker level)
    expect(
      getDefaultSignalsForCableEnds(
        { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        { form: 'flying', connectors: [{ connectorType: 'ts-6.35-m', count: 1 }] },
      ),
    ).toEqual(['audio-analog-mic-line']);

    // Hybrid snake (XLR + AC power) unions compatible pairs
    expect(
      getDefaultSignalsForCableEnds(
        {
          form: 'chassis',
          connectors: [
            { connectorType: 'xlr-3f', count: 4 },
            { connectorType: 'nema-5-15-m', count: 1 },
          ],
        },
        {
          form: 'flying',
          connectors: [
            { connectorType: 'xlr-3m', count: 4 },
            { connectorType: 'iec-c13-f', count: 1 },
          ],
        },
      ),
    ).toEqual(['audio-analog-mic-line', 'power-ac']);

    // Cable compatible signals filter strictly (HDMI cable -> HDMI only; XLR cable -> Mic/Line, AES3, DMX)
    expect(
      getCompatibleSignalTypesForCableEnds(
        { form: 'flying', connectors: [{ connectorType: 'hdmi-m', count: 1 }] },
        { form: 'flying', connectors: [{ connectorType: 'hdmi-m', count: 1 }] },
      ).map((s) => s.id),
    ).toEqual(['video-hdmi']);
    expect(
      getCompatibleSignalTypesForCableEnds(
        { form: 'flying', connectors: [{ connectorType: 'xlr-3f', count: 1 }] },
        { form: 'flying', connectors: [{ connectorType: 'xlr-3m', count: 1 }] },
      ).map((s) => s.id),
    ).toEqual(['audio-analog-mic-line', 'audio-digital-aes3', 'control-dmx']);
  });
});
