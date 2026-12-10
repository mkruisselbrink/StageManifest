// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-catalog-view>`. */

import { css } from 'lit';

/** Catalog toolbar, filter bar, pill bar, table, and card grid styles. */
export const catalogStyles = css`
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.85rem;
  }
  .filters {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 0.55rem;
    margin-bottom: 0.7rem;
  }
  .pill-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-bottom: 0.85rem;
    align-items: center;
  }
  .pill {
    padding: 0.25rem 0.65rem;
    border-radius: 999px;
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
    color: var(--sm-text-muted);
    font-size: 0.8rem;
    cursor: pointer;
    font-weight: 500;
  }
  .pill[aria-pressed='true'] {
    background: var(--sm-accent);
    border-color: var(--sm-accent);
    color: var(--sm-accent-text);
  }
  .model-cell {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-width: 220px;
  }
  .card-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
    gap: 0.85rem;
  }
  .model-card {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    cursor: pointer;
  }
  .model-card:hover {
    border-color: var(--sm-accent);
  }
  th.sortable {
    cursor: pointer;
    user-select: none;
  }
  th.sortable:hover {
    color: var(--sm-text);
  }
`;
