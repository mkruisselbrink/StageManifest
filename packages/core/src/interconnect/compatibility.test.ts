// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { expandPortNames, formatPortLabel } from '../types/requirements.js';
import {
  filterCompatibleSecondarySignals,
  getCompatibleAdditionalSignals,
  getDefaultPortConnector,
} from './compatibility.js';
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
});
