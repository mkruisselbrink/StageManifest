// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-control ARIA 1.2 searchable combobox base class (`SmComboboxBase`)
 * extending `stagebus/ui`'s `SbusComboboxBase` and forwarding `sm-change` / `sm-create`
 * events for StageManifest domain pickers (`sm-pickers.ts`).
 */

import { css } from 'lit';
import { SbusComboboxBase, type ComboboxOption } from 'stagebus/ui/combobox';

export type { ComboboxOption };

const smComboboxThemeCss = css`
  .sbus-combo-field {
    gap: 0.3rem;
  }
  .sbus-combo-label {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .sbus-combo-input {
    padding: 0.5rem 2.3rem 0.5rem 0.7rem;
    font-size: inherit;
    line-height: inherit;
    min-height: 36px;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-control-border);
    background-color: var(--sm-surface);
    color: var(--sm-text);
  }
  .sbus-combo-input.has-clear {
    padding-right: 3.75rem;
  }
  :host([compact]) .sbus-combo-field {
    gap: 0;
  }
  :host([compact]) .sbus-combo-input {
    min-height: 30px;
    padding: 0.28rem 1.55rem 0.28rem 0.44rem;
    font-size: 0.83rem;
  }
  .sbus-combo-option {
    padding: 6px 10px;
    font-size: 0.85rem;
  }
  .sbus-combo-sub {
    font-size: 0.78rem;
  }
`;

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
    const result = super.dispatchEvent(event);
    if (event.type === 'sbus-change' || event.type === 'sbus-create') {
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
