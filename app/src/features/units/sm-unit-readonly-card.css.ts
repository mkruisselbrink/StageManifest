// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-unit-readonly-card>`. */

import { css } from 'lit';

/** Read-only unit key-value grid styles for `<sm-unit-readonly-card>`. */
export const unitReadonlyCardStyles = css`
  .kv-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 0.75rem 1rem;
  }
  .kv-label {
    font-size: 0.74rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: var(--sm-text-muted);
    margin-bottom: 0.15rem;
  }
  .kv-val {
    font-size: 0.92rem;
    font-weight: 500;
  }
  .ro-title {
    margin: 0 0 0.75rem;
    font-size: 1.05rem;
  }
  .notes-wrap {
    margin-top: 0.85rem;
    padding-top: 0.7rem;
    border-top: 1px solid var(--sm-border);
  }
  .notes-text {
    white-space: pre-wrap;
    font-size: 0.88rem;
  }
`;
