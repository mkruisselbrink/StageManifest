// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-event-pack-bulk>`. */

import { css } from 'lit';

/** Styles for event pack/return bulk stock checklist rows and print hiding. */
export const eventPackBulkStyles = css`
  .item-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    padding: 0.55rem 0.7rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .item-row:last-child {
    border-bottom: none;
  }
  @media print {
    .no-print {
      display: none !important;
    }
  }
  .pool-select {
    width: auto;
    max-width: 300px;
    padding: 0.2rem 2.1rem 0.2rem 0.5rem;
    font-size: 0.8rem;
  }
  .bulk-pack-btn {
    min-width: 86px;
    justify-content: center;
  }
  .bulk-return-btn {
    min-width: 96px;
    justify-content: center;
  }
  .bulk-heading {
    margin: 0 0 0.6rem;
    font-size: 1.05rem;
  }
  .bulk-done-msg {
    margin: 0;
    color: var(--sm-success);
    font-size: 0.88rem;
  }
  .bulk-info-col {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .bulk-stats-text {
    font-size: 0.85rem;
  }
`;
