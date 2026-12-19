// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-control ARIA 1.2 searchable combobox base class (`SmComboboxBase`)
 * extending `stagebus/ui`'s `SbusComboboxBase` and forwarding `sm-change` / `sm-create`
 * events for StageManifest domain pickers (`sm-pickers.ts`).
 */

import { SbusComboboxBase, type ComboboxOption } from 'stagebus/ui/combobox';
import { smComboboxThemeCss } from './sm-combobox.css.js';

export type { ComboboxOption };

/** Reusable single-control searchable selector base class extended by domain pickers. */
export abstract class SmComboboxBase extends SbusComboboxBase {
  public static override styles = [
    ...(Array.isArray(SbusComboboxBase.styles)
      ? SbusComboboxBase.styles
      : SbusComboboxBase.styles
        ? [SbusComboboxBase.styles]
        : []),
    smComboboxThemeCss,
  ];
  public override dispatchEvent(event: Event): boolean {
    const isInitialDispatch = event.eventPhase === Event.NONE;
    const result = super.dispatchEvent(event);
    if (isInitialDispatch && (event.type === 'sbus-change' || event.type === 'sbus-create')) {
      const custom = event as CustomEvent;
      super.dispatchEvent(
        new CustomEvent(event.type === 'sbus-change' ? 'sm-change' : 'sm-create', {
          detail: custom.detail,
          bubbles: true,
          composed: true,
        }),
      );
    }
    return result;
  }
}
