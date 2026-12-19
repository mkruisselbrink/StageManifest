// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-valuation-view>`. */

import { css } from 'lit';

/** KPI grid, audit rows, totals footer, and print styles for `<sm-valuation-view>`. */
export const valuationViewStyles = css`
  .kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0.85rem;
    margin-bottom: 1rem;
  }
  .kpi-val {
    font-size: 1.6rem;
    font-weight: 700;
    margin-top: 0.25rem;
  }
  .kpi-btn {
    text-align: left;
    cursor: pointer;
    width: 100%;
    transition: border-color 120ms ease;
  }
  .kpi-btn:hover {
    border-color: var(--sm-accent);
  }
  .kpi-btn:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }
  .kpi-warn {
    border-color: var(--sm-warning);
  }
  .num-col {
    text-align: right;
  }
  tfoot td {
    font-weight: 700;
    border-top: 2px solid var(--sm-border-strong);
    background: var(--sm-surface-raised);
  }
  .audit-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0;
    border-bottom: 1px solid var(--sm-border);
    font-size: 0.88rem;
  }
  .audit-row:last-child {
    border-bottom: none;
  }
  @media print {
    .no-print {
      display: none !important;
    }
  }
  .missing-cell {
    color: var(--sm-warning);
    font-weight: 600;
  }
  .val-footnote {
    margin: 0 0 0.75rem;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
  .audit-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-bottom: 0.6rem;
  }
  .val-danger {
    color: var(--sm-danger);
  }
  .val-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1rem;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .val-title {
    margin: 0;
    font-size: 1.35rem;
  }
  .val-actions {
    display: flex;
    gap: 0.5rem;
  }
`;
