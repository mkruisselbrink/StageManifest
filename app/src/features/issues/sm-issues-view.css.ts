// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-issues-view>`. */

import { css } from 'lit';

/** Filter bar and responsive issues table styles for `<sm-issues-view>`. */
export const issuesViewStyles = css`
  .filter-bar {
    display: flex;
    gap: 0.45rem;
    margin-bottom: 0.85rem;
    flex-wrap: wrap;
    align-items: center;
  }
  .filter-bar .select,
  .filter-bar .input {
    min-height: 30px;
    padding-top: 0.2rem;
    padding-bottom: 0.2rem;
  }
  @media (max-width: 640px) {
    .issues-table thead {
      display: none;
    }
    .issues-table tr {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.65rem;
      border-bottom: 1px solid var(--sm-border);
    }
    .issues-table td {
      border: none;
      padding: 0.1rem 0;
    }
  }
  .issues-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.75rem;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .issues-search {
    min-width: 240px;
    max-width: 280px;
  }
  .issue-res-note {
    font-size: 0.8rem;
    color: var(--sm-success);
  }
`;
