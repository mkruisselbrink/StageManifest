// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** StageManifest combobox theme overrides layered onto `SbusComboboxBase`. */

import { css } from 'lit';

/** StageManifest combobox theme overrides layered onto `SbusComboboxBase`. */
export const smComboboxThemeCss = css`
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
