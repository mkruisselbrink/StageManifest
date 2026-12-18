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
`;
