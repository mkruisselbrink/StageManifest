// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-event-pack-tab>`. */

import { css } from 'lit';

export const eventPackTabStyles = css`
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
  .item-row.nested {
    padding-left: 1.75rem;
    font-size: 0.86rem;
    color: var(--sm-text-muted);
  }
  .callout {
    padding: 0.85rem 1rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    margin-bottom: 0.9rem;
    font-size: 0.9rem;
  }
  .transition-bar {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.85rem;
  }
  .transition-group {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    align-items: center;
  }
  @media print {
    .no-print {
      display: none !important;
    }
  }
  .scan-wrap {
    margin-bottom: 0.65rem;
  }
  .scan-banner {
    margin-top: 0.35rem;
    font-size: 0.82rem;
  }
  .planned-heading {
    margin: 0 0 0.5rem;
    font-size: 1rem;
  }
  .packed-callout {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    margin-bottom: 0.75rem;
  }
  .pack-filter-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    margin-bottom: 0.75rem;
    padding: 0.45rem 0.65rem;
    border: 1px solid var(--sm-border);
    border-radius: 8px;
    background: var(--sm-surface-raised);
  }
  .pack-filter-counts {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
    font-size: 0.84rem;
  }
  .pack-units-pill {
    min-height: 28px;
    display: inline-flex;
    align-items: center;
  }
  .pack-jump-btn {
    padding: 0.15rem 0.5rem;
    font-size: 0.78rem;
  }
  .issue-field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.88rem;
  }
  .modal-footer-end {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  .pack-tab-stack {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .planned-empty {
    margin: 0;
    color: var(--sm-text-muted);
    font-size: 0.86rem;
  }
  .issue-form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
`;
