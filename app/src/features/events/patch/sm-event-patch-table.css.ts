// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Shadow DOM styles for Event Patch List data tables, sticky channel columns,
 * compact inline controls, shared-stand chips, and inline diagnostic pills.
 */

import { css } from 'lit';

/** Stylesheet for Event Patch tables and compact inline cell controls. */
export const eventPatchTableStyles = css`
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
  .patch-table.patch-table-fixed {
    table-layout: fixed;
    min-width: 1020px;
  }
  .patch-table.patch-table-fixed.patch-table-readonly {
    min-width: 880px;
  }
  .patch-table th,
  .patch-table td {
    box-sizing: border-box;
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
  .patch-table tr.row-has-error .col-ch {
    box-shadow: inset 3px 0 0 var(--sm-danger);
  }
  .patch-table tr.row-has-warning .col-ch {
    box-shadow: inset 3px 0 0 var(--sm-warning);
  }

  /* Compact inline inputs inside patch tables */
  .cell-input,
  .cell-select {
    width: 100%;
    min-width: 0;
    min-height: 30px;
    padding: 0.28rem 0.44rem;
    font: inherit;
    font-size: 0.83rem;
    color: inherit;
    background: var(--sm-surface);
    border: 1px solid color-mix(in srgb, var(--sm-control-border) 68%, transparent);
    border-radius: 5px;
    box-sizing: border-box;
    transition: border-color 120ms ease;
  }
  .cell-input:hover,
  .cell-select:hover {
    border-color: var(--sm-control-border);
  }
  .cell-select {
    appearance: none;
    padding-right: 1.65rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='%2394a3b8' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 0.46rem center;
    background-size: 11px 11px;
  }
  .cell-input:focus-visible,
  .cell-select:focus-visible,
  .phantom-toggle:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 1px;
    border-color: var(--sm-accent);
  }
  .cell-input-num {
    appearance: textfield;
    -moz-appearance: textfield;
    width: 54px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .cell-input-num::-webkit-inner-spin-button,
  .cell-input-num::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  .cell-ch-num {
    width: 40px;
    text-align: center;
    padding: 0.26rem 0.15rem;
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
  .cell-sub:empty {
    display: none;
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
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.28rem;
    width: 100%;
    min-height: 30px;
    box-sizing: border-box;
    font-size: 0.78rem;
    font-weight: 500;
    color: var(--sm-accent);
    background: var(--sm-accent-bg);
    padding: 0.2rem 0.32rem 0.2rem 0.46rem;
    border-radius: 5px;
  }
  .shared-stand-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .shared-stand-pill .link-btn {
    flex-shrink: 0;
    padding: 0.05rem 0.26rem;
    border-radius: 4px;
    line-height: 1;
  }
  .phantom-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.2rem;
    min-height: 30px;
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
    flex: 1 1 0;
    min-width: 0;
  }
  .route-inline .cell-input-num {
    flex: 0 0 42px;
    width: 42px;
  }

  .row-actions {
    display: flex;
    gap: 0.25rem;
    flex-wrap: nowrap;
    align-items: center;
    justify-content: flex-end;
  }
  .row-actions .btn-sm {
    min-height: 30px;
    padding: 0.22rem 0.48rem;
    font-size: 0.79rem;
  }

  .row-issue-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    max-width: 100%;
    font-size: 0.71rem;
    font-weight: 600;
    padding: 0.08rem 0.36rem;
    border-radius: 4px;
    line-height: 1.25;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .row-issue-pill.error {
    color: var(--sm-danger);
    background: var(--sm-danger-bg);
    border: 1px solid color-mix(in srgb, var(--sm-danger) 40%, transparent);
  }
  .row-issue-pill.warning {
    color: var(--sm-warning);
    background: var(--sm-warning-bg);
    border: 1px solid color-mix(in srgb, var(--sm-warning) 40%, transparent);
  }

  @media (max-width: 720px) {
    .cell-input,
    .cell-select,
    .phantom-toggle {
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
  .patch-table-empty {
    color: var(--sm-text-muted);
    font-size: 0.88rem;
    padding: 0.5rem 0;
  }
  .cell-stack {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .cell-center {
    text-align: center;
  }
  .col-in-source {
    width: 13%;
  }
  .col-in-mic {
    width: 18%;
  }
  .col-in-48v {
    width: 54px;
    text-align: center;
  }
  .col-in-stand {
    width: 17%;
  }
  .col-in-chain {
    width: 18%;
  }
  .col-out-bus {
    width: 14%;
  }
  .col-out-console {
    width: 17%;
  }
  .col-out-chain {
    width: 19%;
  }
  .col-out-dest {
    width: 19%;
  }
  .col-patch-len {
    width: 68px;
    text-align: center;
  }
  .col-patch-actions {
    width: 114px;
    text-align: right;
  }
  .hop-section-head {
    margin-bottom: 0.25rem;
  }
  .hop-device-select {
    flex: 1 1 160px;
  }
  .hop-port-input {
    flex: 0 1 95px;
  }
`;
