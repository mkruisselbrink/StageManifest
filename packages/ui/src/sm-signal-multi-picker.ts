// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable compact single-row multi-select Signal Type token combobox
 * (`<sm-signal-multi-picker>`) extending `stagebus/audio-ui`'s
 * `SbusSignalMultiPicker` and forwarding `sbus-change` to `sm-change`.
 */

import { SbusSignalMultiPicker } from 'stagebus/audio-ui/signal-multi-picker';

/**
 * Multi-select searchable Signal Type token combobox (`<sm-signal-multi-picker>`).
 *
 * @fires sm-change - Dispatched when selected signal type IDs change (`{ value: readonly string[] }`).
 */
export class SmSignalMultiPicker extends SbusSignalMultiPicker {
  public override dispatchEvent(event: Event): boolean {
    const isInitialDispatch = event.eventPhase === Event.NONE;
    const result = super.dispatchEvent(event);
    if (isInitialDispatch && event.type === 'sbus-change') {
      const custom = event as CustomEvent;
      super.dispatchEvent(
        new CustomEvent('sm-change', {
          detail: custom.detail,
          bubbles: true,
          composed: true,
        }),
      );
    }
    return result;
  }
}
