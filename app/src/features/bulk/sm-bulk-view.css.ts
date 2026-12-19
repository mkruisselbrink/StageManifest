// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-bulk-view>`. */

import { css } from 'lit';

/** Inline quantity input and error styles for `<sm-bulk-view>`. */
export const bulkViewStyles = css`
  .qty-cell {
    text-align: right;
  }
  .qty-inline {
    width: 68px;
    text-align: center;
    padding: 0.2rem 0.35rem;
    min-height: 30px;
    height: 30px;
    appearance: textfield;
    -moz-appearance: textfield;
  }
  .qty-inline::-webkit-outer-spin-button,
  .qty-inline::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  .inline-error {
    color: var(--sm-danger);
    font-size: 0.82rem;
  }
  .filter-bar {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 0.85rem;
  }
  .filter-search {
    max-width: 240px;
  }
  .filter-holder {
    width: auto;
    max-width: 240px;
  }
  .holder-radios {
    display: flex;
    gap: 1rem;
    font-size: 0.88rem;
  }
  .pool-thumb-row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .reset-filter-btn {
    margin-left: 0.5rem;
  }
`;
