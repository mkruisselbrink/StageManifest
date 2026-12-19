// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Unified Cable / Snake / Adapter / CAT-Box interconnect editor and read-only
 * visualizer (`<sm-interconnect-editor>`) extending `stagebus/audio-ui`'s
 * `SbusInterconnectEditor` and forwarding `sbus-change` to `sm-change`.
 */

import { SbusInterconnectEditor } from 'stagebus/audio-ui/interconnect-editor';

/**
 * Displays or edits a unified `InterconnectSpec` (`<sm-interconnect-editor>`).
 *
 * @fires sm-change - Dispatched when the interconnect specification changes (`{ interconnect: InterconnectSpec }`).
 */
export class SmInterconnectEditor extends SbusInterconnectEditor {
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
