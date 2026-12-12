// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { expandPortNames, formatPortLabel } from '../types/requirements.js';
import {
  CONNECTOR_SIGNAL_DEFAULTS,
  getCompatibleSignalTypesForCableEnds,
  getCompatibleSignalTypesForConnector,
  getDefaultSignalsForCableEnds,
  getDefaultSignalsForPortConnector,
} from './connector-signals.js';
import { DEFAULT_CONNECTOR_TYPES, DEFAULT_SIGNAL_TYPES } from './defaults.js';

describe('connector-first signal defaults, filtering, and port bank numbering', () => {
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
    expect(getCompatibleSignalTypesForConnector('xlr-3m').map((s) => s.id)).toEqual([
      'audio-analog-mic-line',
      'audio-digital-aes3',
      'control-dmx',
    ]);

    // Compatible signals for XLR-5 include only DMX
    expect(getCompatibleSignalTypesForConnector('xlr-5f').map((s) => s.id)).toEqual([
      'control-dmx',
    ]);

    // Custom user-defined signals and unrecognized custom connectors stay unrestricted
    const customSig = {
      id: 'custom-intercom',
      label: 'Clear-Com',
      groupName: 'Custom',
      notes: '',
      sortOrder: 99,
      isBuiltin: false,
    };
    const hdmiWithCustom = getCompatibleSignalTypesForConnector('hdmi-f', [
      ...DEFAULT_SIGNAL_TYPES,
      customSig,
    ]);
    expect(hdmiWithCustom.map((s) => s.id)).toEqual(['video-hdmi', 'custom-intercom']);
    expect(
      getCompatibleSignalTypesForConnector('custom-plug-f', DEFAULT_SIGNAL_TYPES),
    ).toHaveLength(DEFAULT_SIGNAL_TYPES.length);

    // Cable defaults: XLR-3 -> Mic/Line only; EtherCON -> AV-over-CAT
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

    // Cable compatible signals filter strictly (HDMI -> HDMI only; XLR-3 -> Mic/Line, AES3, DMX)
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
