// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Responsive diff-table styles for `<sm-enrichment-view>`. */

import { css } from 'lit';

/** Responsive diff-table styles for `<sm-enrichment-view>`. */
export const enrichmentViewCss = css`
  @media (max-width: 640px) {
    .diff-table thead {
      display: none;
    }
    .diff-table tr {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.6rem;
      border-bottom: 1px solid var(--sm-border);
    }
    .diff-table td {
      border: none;
      padding: 0.1rem 0;
    }
  }
  .enr-page-title {
    margin: 0 0 0.75rem;
    font-size: 1.35rem;
  }
  .enr-list {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }
  .enr-filter-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    margin-bottom: 0.85rem;
  }
  .enr-card-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .enr-row-wrap {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .enr-row-actions {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
  }
  .enr-source-line {
    font-size: 0.85rem;
    color: var(--sm-text-muted);
    margin: 0.4rem 0 0.6rem;
  }
  .enr-source-compact {
    font-size: 0.85rem;
    color: var(--sm-text-muted);
    margin: 0.4rem 0;
  }
  .enr-ports-list {
    margin: 0;
    padding-left: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }
  .enr-ports-list.is-emphasized {
    font-weight: 600;
  }
  .enr-check-col {
    width: 42px;
  }
  .enr-sub-block {
    margin-top: 0.85rem;
  }
  .enr-sub-heading {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
    margin-bottom: 0.4rem;
  }
  .enr-att-cell {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }
  .enr-att-thumb-md {
    width: 44px;
    height: 44px;
    object-fit: contain;
    background: #fff;
    border-radius: 6px;
    border: 1px solid var(--sm-border);
    flex-shrink: 0;
  }
  .enr-att-thumb-sm {
    width: 36px;
    height: 36px;
    object-fit: cover;
    border-radius: 6px;
    border: 1px solid var(--sm-border);
    flex-shrink: 0;
  }
  .enr-att-link {
    color: var(--sm-accent);
    text-decoration: none;
    font-weight: 600;
  }
  .enr-source-link {
    color: var(--sm-accent);
    text-decoration: none;
  }
  .enr-preview-btn {
    text-decoration: none;
  }
  .enr-unit-table {
    table-layout: fixed;
  }
  .enr-col-field {
    width: 28%;
  }
  .enr-col-current {
    width: 34%;
  }
  .enr-col-proposed {
    width: 38%;
  }
  .enr-overwrite-badge {
    margin-left: 0.4rem;
    font-size: 0.68rem;
  }
  .enr-unit-att-list {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    margin-top: 0.85rem;
  }
  .enr-unit-att-heading {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .enr-unit-att-row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.45rem 0.6rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-2);
  }
  .enr-unit-att-img {
    width: 40px;
    height: 40px;
    object-fit: cover;
    border-radius: 4px;
    border: 1px solid var(--sm-border);
  }
  .enr-unit-att-name {
    font-size: 0.86rem;
    font-weight: 600;
  }
  .enr-unit-att-meta {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
  }
`;
