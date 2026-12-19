// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-unit-sidebar>`. */

import { css } from 'lit';

/** Activity log row and disclosure summary styles for `<sm-unit-sidebar>`. */
export const unitSidebarStyles = css`
  .act-row {
    padding: 0.4rem 0;
    border-bottom: 1px solid var(--sm-border);
    font-size: 0.84rem;
  }
  .act-row:last-child {
    border-bottom: none;
  }
  details > summary {
    cursor: pointer;
    font-weight: 600;
    font-size: 1rem;
    user-select: none;
  }
  .side-title {
    margin: 0 0 0.6rem;
    font-size: 1rem;
  }
  .side-title-flush {
    margin: 0;
    font-size: 1rem;
  }
  .side-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.6rem;
    flex-wrap: wrap;
  }
  .side-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.4rem 0;
    border-bottom: 1px solid var(--sm-border);
    flex-wrap: wrap;
  }
  .issue-res {
    font-size: 0.76rem;
    color: var(--sm-success);
  }
  .act-body {
    margin-top: 0.6rem;
  }
  .act-time {
    font-size: 0.75rem;
    color: var(--sm-text-muted);
  }
  .side-stack {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
`;
