// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-unit-status-select>`. */

import { css } from 'lit';

/** Select sizing and field wrapper styles for `<sm-unit-status-select>`. */
export const unitStatusSelectStyles = css`
  :host {
    display: inline-block;
  }
  :host([full-width]) {
    display: block;
  }
  .field-wrap {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .field-wrap label {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  select.compact {
    width: auto;
    min-height: 30px;
    padding: 0.2rem 1.8rem 0.2rem 0.5rem;
  }
  select.auto-width {
    width: auto;
  }
`;
