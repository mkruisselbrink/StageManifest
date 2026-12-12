// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Shadow DOM styles for Event Patch List workspace, hybrid inline tables,
 * multi-hop device strip, validation banner, and Festival Changeover Matrix.
 */

import { css } from 'lit';

/** Stylesheet shared across Event Patch List workspace components. */
export const eventPatchStyles = css`
  .patch-stack {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  /* Single-row scrollable act/view tablist per Modern Web Guidance */
  .act-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    flex-wrap: wrap;
  }
  .act-tablist-wrap {
    position: relative;
    max-width: 100%;
    min-width: 0;
  }
  .act-tablist {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    overflow-x: auto;
    max-width: 100%;
    padding-bottom: 0.25rem;
    padding-right: 1.5rem;
    border-bottom: 1px solid var(--sm-border);
    scroll-snap-type: inline proximity;
    mask-image: linear-gradient(to right, #000 calc(100% - 22px), transparent 100%);
    -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 22px), transparent 100%);
  }
  .act-tab {
    flex: none;
    scroll-snap-align: start;
    position: relative;
    padding: 0.42rem 0.72rem;
    border-radius: 6px 6px 0 0;
    border: 1px solid transparent;
    background: transparent;
    color: var(--sm-text-muted);
    font: inherit;
    font-size: 0.86rem;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
  }
  .act-tab:hover {
    color: var(--sm-text);
    background: var(--sm-surface-raised);
  }
  .act-tab[aria-selected='true'] {
    color: var(--sm-text);
    background: color-mix(in srgb, var(--sm-accent) 11%, transparent);
    border-color: transparent;
    font-weight: 600;
  }
  .act-tab:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: -2px;
  }
  .act-tab[aria-selected='true']::after {
    content: '';
    position: absolute;
    inset: auto 0 -1px 0;
    border-block-end: 3px solid var(--sm-accent);
  }
  .act-tab-count {
    color: var(--sm-text-muted);
    font-size: 0.78rem;
    margin-left: 0.22rem;
    font-variant-numeric: tabular-nums;
  }
  .act-actions {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    align-items: center;
  }

  /* Multi-hop Patch Devices strip */
  .device-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
    align-items: stretch;
  }
  .device-chip {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding: 0.55rem 0.72rem;
    border: 1px solid var(--sm-border);
    border-radius: 8px;
    background: var(--sm-surface-raised);
    min-width: 190px;
    max-width: 295px;
  }
  .device-chip-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.4rem;
  }
  .device-chip-meta {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    line-height: 1.35;
  }
  .device-chip-route {
    font-size: 0.76rem;
    color: var(--sm-accent);
    font-weight: 500;
  }
  .device-chip-actions {
    display: flex;
    gap: 0.3rem;
    margin-top: auto;
    padding-top: 0.35rem;
  }
  .quick-import-row {
    display: flex;
    gap: 0.35rem;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 0.5rem;
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }

  /* Collapsible Hardware Validation Banner */
  .val-banner {
    border-radius: 8px;
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
    padding: 0.6rem 0.8rem;
  }
  .val-banner.has-errors {
    border-color: var(--sm-danger);
    background: var(--sm-danger-bg);
  }
  .val-banner.has-warnings {
    border-color: var(--sm-warning);
    background: var(--sm-warning-bg);
  }
  .val-banner.all-clear {
    border-color: var(--sm-success);
    background: var(--sm-success-bg);
  }
  .val-summary {
    display: flex;
    width: 100%;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    background: transparent;
    border: none;
    padding: 0;
    margin: 0;
    color: inherit;
    font: inherit;
    text-align: left;
  }
  button.val-summary {
    cursor: pointer;
  }
  button.val-summary:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 3px;
    border-radius: 4px;
  }
  .val-list {
    margin: 0.55rem 0 0;
    padding: 0 0.25rem 0 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    max-height: 280px;
    overflow-y: auto;
  }
  .val-item {
    display: flex;
    align-items: baseline;
    gap: 0.45rem;
    font-size: 0.83rem;
    line-height: 1.35;
  }

  /* Responsive scrollable Patch Tables with sticky Ch column */
  .table-wrap {
    overflow-x: auto;
    max-width: 100%;
    border: 1px solid var(--sm-border);
    border-radius: 8px;
    background: var(--sm-surface);
  }
  .patch-table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    font-size: 0.84rem;
    min-width: 980px;
  }
  .patch-table.patch-table-compact {
    min-width: 520px;
  }
  .patch-table thead th {
    background: var(--sm-surface-raised);
    border-bottom: 1px solid var(--sm-border);
    padding: 0.46rem 0.48rem;
    text-align: left;
    font-size: 0.73rem;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: var(--sm-text-muted);
    white-space: nowrap;
  }
  .patch-table tbody td,
  .patch-table tbody th {
    padding: 0.38rem 0.42rem;
    border-bottom: 1px solid var(--sm-border);
    vertical-align: top;
    background: var(--sm-surface);
  }
  .patch-table tbody tr:last-child td,
  .patch-table tbody tr:last-child th {
    border-bottom: none;
  }
  .patch-table .col-ch {
    position: sticky;
    left: 0;
    z-index: 1;
    width: 54px;
    font-weight: 600;
    text-align: center;
    font-variant-numeric: tabular-nums;
    border-right: 1px solid var(--sm-border);
  }
  .patch-table thead .col-ch {
    z-index: 2;
    background: var(--sm-surface-raised);
  }
  .patch-table tr.row-inherited td,
  .patch-table tr.row-inherited th {
    background: color-mix(in srgb, var(--sm-surface-raised) 70%, var(--sm-surface));
  }
  .patch-table tr.row-unused td,
  .patch-table tr.row-unused th {
    background: var(--sm-surface-raised);
    color: var(--sm-text-muted);
  }
  .unused-text {
    text-decoration: line-through;
    color: var(--sm-text-muted);
  }
  .patch-table tr.row-has-error td,
  .patch-table tr.row-has-error th {
    background: var(--sm-danger-bg);
  }

  /* Compact inline inputs inside patch tables */
  .cell-input,
  .cell-select {
    width: 100%;
    min-width: 0;
    padding: 0.3rem 0.44rem;
    font: inherit;
    font-size: 0.83rem;
    color: inherit;
    background: var(--sm-surface);
    border: 1px solid var(--sm-control-border);
    border-radius: 5px;
    box-sizing: border-box;
  }
  .cell-select {
    appearance: none;
    padding-right: 1.7rem;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='%2394a3b8' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 0.48rem center;
    background-size: 11px 11px;
  }
  .cell-input:focus-visible,
  .cell-select:focus-visible,
  .phantom-toggle:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 1px;
  }
  .cell-input-num {
    width: 58px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .cell-ch-num {
    width: 42px;
    text-align: center;
    padding: 0.26rem 0.2rem;
  }
  .cell-sub {
    display: flex;
    gap: 0.25rem;
    flex-wrap: wrap;
    margin-top: 0.24rem;
    font-size: 0.74rem;
    color: var(--sm-text-muted);
    line-height: 1.3;
  }
  .chain-pill {
    display: inline-block;
    font-size: 0.73rem;
    color: var(--sm-accent);
    background: var(--sm-accent-bg);
    padding: 0.14rem 0.38rem;
    border-radius: 4px;
    white-space: normal;
    line-height: 1.3;
    overflow-wrap: break-word;
  }
  .shared-stand-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.28rem;
    font-size: 0.78rem;
    font-weight: 500;
    color: var(--sm-accent);
    background: var(--sm-accent-bg);
    padding: 0.2rem 0.44rem;
    border-radius: 5px;
  }
  .phantom-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.2rem;
    padding: 0.22rem 0.44rem;
    border-radius: 5px;
    border: 1px solid var(--sm-control-border);
    background: var(--sm-surface-raised);
    color: var(--sm-text-muted);
    font: inherit;
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .phantom-toggle.is-on {
    border-color: var(--sm-danger);
    color: var(--sm-danger);
    background: var(--sm-danger-bg);
  }
  .phantom-toggle:disabled {
    cursor: default;
    opacity: 0.85;
  }

  .route-inline {
    display: flex;
    gap: 0.26rem;
    align-items: center;
  }
  .route-inline .cell-select {
    flex: 1 1 130px;
  }
  .route-inline .cell-input-num {
    flex: 0 0 54px;
    width: 54px;
  }

  .row-actions {
    display: flex;
    gap: 0.25rem;
    flex-wrap: nowrap;
    align-items: center;
    justify-content: flex-end;
  }
  .row-actions .btn-sm {
    padding: 0.22rem 0.48rem;
    font-size: 0.79rem;
  }

  .section-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    margin-bottom: 0.55rem;
  }
  .section-head h2,
  .section-head h3 {
    margin: 0;
    font-size: 1rem;
  }
  .toolbar-row {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 0.6rem;
  }
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 0.7rem;
  }
  .field-group {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .field-group label,
  .field-group .field-label {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .hop-row {
    display: flex;
    gap: 0.35rem;
    align-items: center;
    margin-bottom: 0.4rem;
    flex-wrap: wrap;
  }
  .issue-dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-left: 0.2rem;
    vertical-align: middle;
  }
  .issue-dot.error {
    background: var(--sm-danger);
  }
  .issue-dot.warning {
    background: var(--sm-warning);
  }

  /* Mobile touch target floor & compact topology */
  @media (max-width: 720px) {
    .act-tab,
    .cell-input,
    .cell-select,
    .phantom-toggle,
    button.val-summary {
      min-height: 44px;
    }
    .shared-stand-pill .link-btn {
      min-width: 36px;
      min-height: 36px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
  }
  @media (max-width: 640px) {
    .patch-stack {
      gap: 0.55rem;
    }
    .card {
      padding: 0.65rem 0.75rem;
    }
    .val-banner {
      padding: 0.45rem 0.65rem;
    }
    .device-chip {
      min-width: 100%;
      max-width: 100%;
      padding: 0.42rem 0.6rem;
      gap: 0.12rem;
    }
    .act-bar {
      align-items: stretch;
      gap: 0.45rem;
    }
    .act-actions {
      width: 100%;
    }
  }
`;
