// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-model-units-tab>`. */

import { css } from 'lit';

/** Bulk stock pool row and numeric alignment styles for `<sm-model-units-tab>`. */
export const modelUnitsTabStyles = css`
  .qty-inline {
    width: 68px;
    min-height: 30px;
    height: 30px;
    text-align: center;
    padding: 0.2rem 0.35rem;
    appearance: textfield;
    -moz-appearance: textfield;
  }
  .qty-inline::-webkit-outer-spin-button,
  .qty-inline::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  .pool-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--sm-border);
  }
  .pool-row:last-of-type {
    border-bottom: none;
    padding-bottom: 0.1rem;
  }
  .pool-action-slot {
    min-width: 108px;
    display: inline-flex;
    justify-content: flex-end;
  }
  .pool-action-slot > button {
    width: 100%;
    justify-content: center;
  }
  .num-col {
    text-align: right;
  }
  .tab-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-bottom: 0.65rem;
  }
  .holder-radios {
    display: flex;
    gap: 1rem;
    font-size: 0.88rem;
  }
`;
