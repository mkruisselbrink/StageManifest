// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * `happy-dom` unit tests for `<sm-signal-multi-picker>` and `<sm-connector-multi-picker>`
 * verifying `SbusMultiComboboxBase` integration, grouped candidate ordering invariants,
 * search filtering, keyboard navigation, `sm-change` emission, chip removal, and
 * `disabled`-while-open closing behavior.
 */

import type { ConnectorTypeRecord, SignalTypeRecord } from '@stagemanifest/core';
import { afterEach, describe, expect, it } from 'vitest';
import './define/sm-connector-multi-picker.js';
import type { SmConnectorMultiPicker } from './sm-connector-multi-picker.js';
import './define/sm-signal-multi-picker.js';
import type { SmSignalMultiPicker } from './sm-signal-multi-picker.js';

const INTERLEAVED_SIGNALS: readonly SignalTypeRecord[] = [
  {
    id: 'mic',
    label: 'Mic Line',
    groupName: 'Analog Audio',
    notes: 'Balanced XLR microphone',
    sortOrder: 1,
    isBuiltin: true,
  },
  {
    id: 'dante',
    label: 'Dante Audio',
    groupName: 'Digital Network',
    notes: 'AoIP Ethernet',
    sortOrder: 2,
    isBuiltin: true,
  },
  {
    id: 'aes3',
    label: 'AES3 Digital',
    groupName: 'Analog Audio',
    notes: '110 ohm twisted pair',
    sortOrder: 3,
    isBuiltin: true,
  },
];

const INTERLEAVED_CONNECTORS: readonly ConnectorTypeRecord[] = [
  {
    id: 'xlr3f',
    label: 'XLR 3-Pin Female',
    family: 'XLR',
    gender: 'female',
    matesWith: ['xlr3m'],
    warnMatesWith: [],
    sortOrder: 1,
    isBuiltin: true,
  },
  {
    id: 'ethercon',
    label: 'etherCON RJ45',
    family: 'Network',
    gender: 'female',
    matesWith: ['ethercon'],
    warnMatesWith: [],
    sortOrder: 2,
    isBuiltin: true,
  },
  {
    id: 'xlr3m',
    label: 'XLR 3-Pin Male',
    family: 'XLR',
    gender: 'male',
    matesWith: ['xlr3f'],
    warnMatesWith: [],
    sortOrder: 3,
    isBuiltin: true,
  },
];

afterEach(() => {
  document.body.replaceChildren();
});

describe('<sm-signal-multi-picker>', () => {
  it('clusters interleaved groups identically in DOM and ArrowDown/Enter selection', async () => {
    const picker = document.createElement('sm-signal-multi-picker') as SmSignalMultiPicker;
    picker.signalTypes = INTERLEAVED_SIGNALS;
    document.body.append(picker);
    await picker.updateComplete;

    const input = picker.renderRoot.querySelector<HTMLInputElement>('#sbus-sig-token-input')!;
    input.dispatchEvent(new FocusEvent('focus'));
    await picker.updateComplete;

    const opts = [...picker.renderRoot.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(opts.map((o) => o.id)).toEqual(['sbus-sig-opt-0', 'sbus-sig-opt-1', 'sbus-sig-opt-2']);
    // Analog Audio (Mic Line, AES3 Digital) is clustered before Digital Network (Dante Audio)
    expect(opts.map((o) => o.textContent?.trim())).toEqual([
      'Mic Line',
      'AES3 Digital',
      'Dante Audio',
    ]);

    const emitted: Array<readonly string[]> = [];
    picker.addEventListener('sm-change', (e) => {
      emitted.push((e as CustomEvent<{ value: readonly string[] }>).detail.value);
    });

    // Advance from index 0 (Mic Line) to index 1 (AES3 Digital) and select with Enter
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await picker.updateComplete;
    expect(input.getAttribute('aria-activedescendant')).toBe('sbus-sig-opt-1');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await picker.updateComplete;

    expect(emitted).toEqual([['aes3']]);
    expect(picker.value).toEqual(['aes3']);
  });

  it('filters by query, wraps ArrowUp, removes last token on Backspace, and closes on Escape', async () => {
    const picker = document.createElement('sm-signal-multi-picker') as SmSignalMultiPicker;
    picker.signalTypes = INTERLEAVED_SIGNALS;
    picker.value = ['mic'];
    document.body.append(picker);
    await picker.updateComplete;

    const input = picker.renderRoot.querySelector<HTMLInputElement>('#sbus-sig-token-input')!;
    input.dispatchEvent(new FocusEvent('focus'));
    await picker.updateComplete;

    // ArrowUp wraps to the last remaining option (Dante Audio at index 1)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await picker.updateComplete;
    expect(input.getAttribute('aria-activedescendant')).toBe('sbus-sig-opt-1');

    // Filter down to Dante Audio
    input.value = 'aoip';
    input.dispatchEvent(new Event('input'));
    await picker.updateComplete;
    const filtered = [...picker.renderRoot.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(filtered.map((el) => el.textContent?.trim())).toEqual(['Dante Audio']);

    // Escape closes dropdown and clears query
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await picker.updateComplete;
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.value).toBe('');

    // Backspace on empty search removes last selected token
    const changes: Array<readonly string[]> = [];
    picker.addEventListener('sm-change', (e) => {
      changes.push((e as CustomEvent<{ value: readonly string[] }>).detail.value);
    });
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    await picker.updateComplete;
    expect(changes).toEqual([[]]);
    expect(picker.value).toEqual([]);
  });

  it('closes an open dropdown when disabled becomes true', async () => {
    const picker = document.createElement('sm-signal-multi-picker') as SmSignalMultiPicker;
    picker.signalTypes = INTERLEAVED_SIGNALS;
    document.body.append(picker);
    await picker.updateComplete;

    const input = picker.renderRoot.querySelector<HTMLInputElement>('#sbus-sig-token-input')!;
    input.dispatchEvent(new FocusEvent('focus'));
    await picker.updateComplete;
    expect(input.getAttribute('aria-expanded')).toBe('true');

    picker.disabled = true;
    await picker.updateComplete;
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(picker.renderRoot.querySelector('.sbus-combo-listbox')?.classList.contains('open')).toBe(
      false,
    );
  });
});

describe('<sm-connector-multi-picker>', () => {
  it('clusters interleaved connector families, respects excludeId, and selects highlighted option', async () => {
    const picker = document.createElement('sm-connector-multi-picker') as SmConnectorMultiPicker;
    picker.connectorTypes = INTERLEAVED_CONNECTORS;
    picker.excludeId = 'ethercon';
    document.body.append(picker);
    await picker.updateComplete;

    const input = picker.renderRoot.querySelector<HTMLInputElement>('#sbus-conn-combo')!;
    input.dispatchEvent(new FocusEvent('focus'));
    await picker.updateComplete;

    const opts = [...picker.renderRoot.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(opts.map((el) => el.id)).toEqual(['sbus-conn-opt-0', 'sbus-conn-opt-1']);
    expect(opts.some((el) => el.textContent?.includes('etherCON'))).toBe(false);

    const emitted: Array<readonly string[]> = [];
    picker.addEventListener('sm-change', (e) => {
      emitted.push((e as CustomEvent<{ value: readonly string[] }>).detail.value);
    });

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await picker.updateComplete;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await picker.updateComplete;

    expect(emitted).toEqual([['xlr3m']]);
    expect(picker.value).toEqual(['xlr3m']);
  });

  it('removes chips, returns focus to input without reopening dropdown, and closes on disabled', async () => {
    const picker = document.createElement('sm-connector-multi-picker') as SmConnectorMultiPicker;
    picker.connectorTypes = INTERLEAVED_CONNECTORS;
    picker.value = ['xlr3f'];
    document.body.append(picker);
    await picker.updateComplete;

    const emitted: Array<readonly string[]> = [];
    picker.addEventListener('sm-change', (e) => {
      emitted.push((e as CustomEvent<{ value: readonly string[] }>).detail.value);
    });

    const removeBtn = picker.renderRoot.querySelector<HTMLButtonElement>('.sbus-conn-chip button')!;
    removeBtn.click();
    await picker.updateComplete;
    await Promise.resolve();

    expect(emitted).toEqual([[]]);
    expect(picker.value).toEqual([]);
    const input = picker.renderRoot.querySelector<HTMLInputElement>('#sbus-conn-combo')!;
    expect(input.getAttribute('aria-expanded')).toBe('false');

    input.dispatchEvent(new FocusEvent('focus'));
    await picker.updateComplete;
    expect(input.getAttribute('aria-expanded')).toBe('true');

    picker.disabled = true;
    await picker.updateComplete;
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });
});
