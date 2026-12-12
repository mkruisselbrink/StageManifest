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
  .act-tablist {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    overflow-x: auto;
    max-width: 100%;
    padding-bottom: 0.25rem;
    border-bottom: 1px solid var(--sm-border);
    scroll-snap-type: inline proximity;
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
    background: var(--sm-surface-2);
  }
  .act-tab[aria-selected='true'] {
    color: var(--sm-text);
    background: color-mix(in srgb, var(--sm-accent) 10%, transparent);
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
    padding: 0.5rem 0.7rem;
    border: 1px solid var(--sm-border);
    border-radius: 8px;
    background: var(--sm-surface-2);
    min-width: 185px;
    max-width: 290px;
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
    background: color-mix(in srgb, var(--sm-danger) 7%, var(--sm-surface));
  }
  .val-banner.has-warnings {
    border-color: var(--sm-warn);
    background: color-mix(in srgb, var(--sm-warn) 8%, var(--sm-surface));
  }
  .val-banner.all-clear {
    border-color: var(--sm-success);
    background: color-mix(in srgb, var(--sm-success) 7%, var(--sm-surface));
  }
  .val-summary {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    cursor: pointer;
  }
  .val-list {
    margin: 0.55rem 0 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .val-item {
    display: flex;
    align-items: baseline;
    gap: 0.45rem;
    font-size: 0.83rem;
    line-height: 1.35;
  }

  /* Responsive scrollable Patch Tables with sticky headers & Ch column */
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
    font-size: 0.83rem;
    min-width: 780px;
  }
  .patch-table thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    background: var(--sm-surface-2);
    border-bottom: 1px solid var(--sm-border);
    padding: 0.44rem 0.42rem;
    text-align: left;
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: var(--sm-text-muted);
    white-space: nowrap;
  }
  .patch-table tbody td,
  .patch-table tbody th {
    padding: 0.36rem 0.38rem;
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
    width: 50px;
    font-weight: 600;
    text-align: center;
    font-variant-numeric: tabular-nums;
    border-right: 1px solid var(--sm-border);
  }
  .patch-table thead .col-ch {
    z-index: 3;
  }
  .patch-table tr.row-inherited td,
  .patch-table tr.row-inherited th {
    background: color-mix(in srgb, var(--sm-surface-2) 55%, var(--sm-surface));
  }
  .patch-table tr.row-unused td,
  .patch-table tr.row-unused th {
    opacity: 0.58;
    text-decoration: line-through;
  }
  .patch-table tr.row-has-error td,
  .patch-table tr.row-has-error th {
    background: color-mix(in srgb, var(--sm-danger) 7%, var(--sm-surface));
  }

  /* Compact inline inputs inside patch tables */
  .cell-input,
  .cell-select {
    width: 100%;
    min-width: 0;
    padding: 0.28rem 0.42rem;
    font: inherit;
    font-size: 0.83rem;
    color: inherit;
    background: var(--sm-surface);
    border: 1px solid var(--sm-border);
    border-radius: 5px;
    box-sizing: border-box;
  }
  .cell-select {
    appearance: none;
    padding-right: 1.65rem;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='%2364748b' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 0.45rem center;
    background-size: 11px 11px;
  }
  .cell-input-num {
    width: 54px;
    text-align: right;
    font-variant-numeric: tabular-nums;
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
    background: color-mix(in srgb, var(--sm-accent) 10%, transparent);
    padding: 0.14rem 0.36rem;
    border-radius: 4px;
    white-space: normal;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  .shared-stand-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    font-size: 0.78rem;
    font-weight: 500;
    color: var(--sm-accent);
    background: color-mix(in srgb, var(--sm-accent) 11%, transparent);
    padding: 0.2rem 0.42rem;
    border-radius: 5px;
  }
  .phantom-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.2rem;
    padding: 0.2rem 0.42rem;
    border-radius: 5px;
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-2);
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
    background: color-mix(in srgb, var(--sm-danger) 12%, var(--sm-surface));
  }
  .phantom-toggle:disabled {
    cursor: default;
    opacity: 0.85;
  }

  .route-inline {
    display: flex;
    gap: 0.25rem;
    align-items: center;
  }
  .route-inline .cell-select {
    flex: 1 1 96px;
  }
  .route-inline .cell-input-num {
    flex: 0 0 46px;
    width: 46px;
  }

  .row-actions {
    display: flex;
    gap: 0.24rem;
    flex-wrap: nowrap;
    align-items: center;
    justify-content: flex-end;
  }
  .row-actions .btn-sm {
    padding: 0.2rem 0.45rem;
    font-size: 0.78rem;
  }

  /* Festival Changeover Matrix */
  .matrix-cell-base {
    background: var(--sm-surface) !important;
  }
  .matrix-cell-unchanged {
    color: var(--sm-text-muted);
  }
  .matrix-cell-changed {
    background: color-mix(in srgb, var(--sm-warn) 14%, var(--sm-surface)) !important;
  }
  .matrix-cell-added {
    background: color-mix(in srgb, var(--sm-accent) 12%, var(--sm-surface)) !important;
  }
  .matrix-cell-unused {
    background: color-mix(in srgb, var(--sm-surface-2) 70%, var(--sm-surface)) !important;
    color: var(--sm-text-muted);
    text-decoration: line-through;
  }
  .matrix-tag {
    display: inline-block;
    font-size: 0.7rem;
    font-weight: 600;
    padding: 0.08rem 0.35rem;
    border-radius: 4px;
    text-decoration: none;
    margin-top: 0.18rem;
    margin-right: 0.2rem;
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
  .field-group label {
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--sm-text-muted);
  }
  .hop-row {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    margin-bottom: 0.4rem;
  }
  .issue-dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-left: 0.2rem;
  }
  .issue-dot.error {
    background: var(--sm-danger);
  }
  .issue-dot.warning {
    background: var(--sm-warn);
  }

  /* Compact stacked card layout for narrow viewports (e.g. 390px mobile) */
  @media (max-width: 640px) {
    .device-chip {
      min-width: 100%;
      max-width: 100%;
      padding: 0.4rem 0.6rem;
      gap: 0.12rem;
    }
    .act-bar {
      align-items: stretch;
    }
    .act-actions {
      width: 100%;
    }
  }
`;
