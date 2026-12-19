// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Reusable Physical I/O Port list & compact inline editor (`<sm-port-list-editor>`)
 * extending `stagebus/audio-ui`'s `SbusPortListEditor` and forwarding
 * `sbus-ports-change` to `sm-ports-change`.
 */

import { SbusPortListEditor } from 'stagebus/audio-ui/port-list-editor';

/**
 * Displays and edits a list of `ModelPort` hardware jacks (`<sm-port-list-editor>`).
 *
 * @fires sm-ports-change - Dispatched when ports are added, edited, or removed (`{ ports: readonly ModelPort[] }`).
 */
export class SmPortListEditor extends SbusPortListEditor {
  public override dispatchEvent(event: Event): boolean {
    const isInitialDispatch = event.eventPhase === Event.NONE;
    const result = super.dispatchEvent(event);
    if (isInitialDispatch && event.type === 'sbus-ports-change') {
      const custom = event as CustomEvent;
      super.dispatchEvent(
        new CustomEvent('sm-ports-change', {
          detail: custom.detail,
          bubbles: true,
          composed: true,
        }),
      );
    }
    return result;
  }
}
