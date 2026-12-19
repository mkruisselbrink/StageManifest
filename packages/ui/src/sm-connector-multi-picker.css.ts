// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-connector-multi-picker>`. */

import { css } from 'lit';

/** Chip wrap and family-header styles for `<sm-connector-multi-picker>`. */
export const connectorMultiPickerStyles = css`
  .wrap {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.16rem 0.5rem;
    border-radius: 999px;
    font-size: 0.78rem;
    border: 1px solid var(--sm-border-strong);
    background: var(--sm-surface-raised);
  }
  .chip button {
    background: none;
    border: none;
    color: inherit;
    cursor: pointer;
    padding: 0;
    font-size: 0.85rem;
    line-height: 1;
  }
  @media (max-width: 720px) {
    .chip {
      padding: 0 0.2rem 0 0.6rem;
      min-height: 44px;
    }
    .chip button {
      min-width: 44px;
      min-height: 44px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 1rem;
    }
  }
  .picker-label {
    font-size: 0.82rem;
    font-weight: 600;
  }
  .fam-header {
    padding: 0.3rem 0.55rem 0.15rem;
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--sm-text-muted);
  }
`;
