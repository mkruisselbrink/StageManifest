// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-dashboard-view>`. */

import { css } from 'lit';

/** Layout, KPI card, and sortable table styles for the Inventory Dashboard. */
export const dashboardViewStyles = css`
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
    gap: 1px;
    background: var(--sm-border);
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius);
    overflow: hidden;
    margin-bottom: 1.1rem;
  }
  .kpi-card {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 0.25rem;
    padding: 0.75rem 0.9rem;
    background: var(--sm-surface);
    border: 0;
    border-radius: 0;
    box-shadow: none;
    cursor: pointer;
    text-align: left;
    transition: background-color 120ms ease;
  }
  .kpi-card:hover {
    background: var(--sm-surface-raised);
  }
  .kpi-card:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: -2px;
  }
  .kpi-label {
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--sm-text-muted);
  }
  .kpi-num {
    font-family: var(--sm-font-mono);
    font-variant-numeric: tabular-nums;
    font-size: 1.55rem;
    font-weight: 700;
    line-height: 1.1;
  }
  .main-grid {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
    gap: 1rem;
    align-items: start;
  }
  @media (max-width: 980px) {
    .main-grid {
      grid-template-columns: 1fr;
    }
  }
  .side-stack {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .mini-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0;
    border-bottom: 1px solid var(--sm-border);
    font-size: 0.88rem;
  }
  .mini-row:last-child {
    border-bottom: none;
  }
  th.sortable {
    cursor: pointer;
    user-select: none;
  }
  th.sortable:hover {
    color: var(--sm-text);
  }
  .table-card {
    padding: 0;
    overflow: hidden;
  }
  .table-card-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.85rem 1rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .table-wrap-flush {
    border: none;
    border-radius: 0;
  }
  .side-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.5rem;
  }
  .side-title {
    margin: 0;
    font-size: 1rem;
  }
  .side-title-spaced {
    margin: 0 0 0.5rem;
    font-size: 1rem;
  }
  .activity-row {
    flex-direction: column;
    align-items: start;
    gap: 0.15rem;
  }
  .activity-time {
    font-size: 0.75rem;
    color: var(--sm-text-muted);
  }
`;
