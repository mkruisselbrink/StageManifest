// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable single-control searchable multi-select connector picker
 * (`<sm-connector-multi-picker>`) extending `stagebus/audio-ui`'s
 * `SbusConnectorMultiPicker` and forwarding `sbus-change` to `sm-change`.
 */

import { SbusConnectorMultiPicker } from 'stagebus/audio-ui/connector-multi-picker';

/**
 * Multi-select connector picker (`<sm-connector-multi-picker>`).
 *
 * @fires sm-change - Dispatched when selected connector IDs change (`{ value: readonly string[] }`).
 */
export class SmConnectorMultiPicker extends SbusConnectorMultiPicker {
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
