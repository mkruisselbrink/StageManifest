// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-dashboard-view>`. */

import { css } from 'lit';

/** Layout, KPI card, and sortable table styles for the Inventory Dashboard. */
export const dashboardViewStyles = css`
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 0.75rem;
    margin-bottom: 1.1rem;
  }
  .kpi-card {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 0.25rem;
    cursor: pointer;
    text-align: left;
    transition: border-color 120ms ease;
  }
  .kpi-card:hover {
    border-color: var(--sm-accent);
  }
  .kpi-card:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }
  .kpi-label {
    font-size: 0.78rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--sm-text-muted);
  }
  .kpi-num {
    font-size: 1.65rem;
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
`;
