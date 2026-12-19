// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for the RF & Wireless Overview table (`<sm-rf-view>`). */

import { css } from 'lit';

/** Responsive RF band overview table & role divider styles. */
export const rfViewStyles = css`
  @media (min-width: 641px) {
    .rf-table {
      table-layout: fixed;
      width: 100%;
    }
    .rf-table th:nth-child(1) {
      width: 10%;
    }
    .rf-table th:nth-child(2) {
      width: 23%;
    }
    .rf-table th:nth-child(3) {
      width: 12%;
    }
    .rf-table th:nth-child(4) {
      width: 21%;
    }
    .rf-table th:nth-child(5) {
      width: 14%;
    }
    .rf-table th:nth-child(6) {
      width: 20%;
    }
  }
  .rf-role-divider td {
    background: var(--sm-surface-2, var(--sm-surface-raised));
    font-size: 0.74rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--sm-text-muted);
    padding: 0.3rem 0.65rem;
  }
  @media (max-width: 640px) {
    .rf-table thead {
      display: none;
    }
    .rf-table tr {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.6rem;
      border-bottom: 1px solid var(--sm-border);
    }
    .rf-table tr.rf-role-divider {
      padding: 0;
    }
    .rf-table tr.rf-role-divider td {
      padding: 0.3rem 0.65rem;
    }
    .rf-table td {
      border: none;
      padding: 0.1rem 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
    }
    .rf-table td[data-label]::before {
      content: attr(data-label);
      font-size: 0.72rem;
      font-weight: 600;
      text-transform: uppercase;
      color: var(--sm-text-muted);
    }
  }
  .rf-offline-note {
    margin: -0.5rem 0 0.85rem;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .rf-overlap-card {
    margin-bottom: 0.9rem;
    padding: 0.8rem 1rem;
    border-left: 4px solid var(--sm-warning);
  }
  .rf-overlap-title {
    display: block;
    margin-bottom: 0.35rem;
    font-size: 0.92rem;
  }
  .rf-overlap-list {
    margin: 0;
    padding-left: 1.2rem;
    font-size: 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .rf-groups {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }
  .rf-group-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-bottom: 0.6rem;
  }
  .rf-events-cell {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    justify-content: flex-end;
  }
`;
