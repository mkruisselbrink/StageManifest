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
    grid-template-columns: minmax(min(220px, 100%), 1.8fr) repeat(
        auto-fit,
        minmax(min(150px, 100%), 1fr)
      );
    gap: 0.55rem;
    margin-bottom: 0.7rem;
  }
  @media (max-width: 600px) {
    .filters {
      grid-template-columns: 1fr;
    }
  }
  .seg-group {
    display: inline-flex;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    overflow: hidden;
  }
  .seg-btn {
    border: none;
    border-radius: 0;
  }
  .seg-btn + .seg-btn {
    border-left: 1px solid var(--sm-border);
  }
  .seg-btn.active,
  .seg-btn.active:hover {
    background: var(--sm-accent-fill);
    color: var(--sm-accent-text);
    font-weight: 700;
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
    min-height: 30px;
    border-radius: 999px;
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
    color: var(--sm-text-muted);
    font-size: 0.8rem;
    cursor: pointer;
    font-weight: 500;
  }
  .pill[aria-pressed='true'] {
    background: var(--sm-accent-fill);
    border-color: var(--sm-accent-fill);
    color: var(--sm-accent-text);
  }
  .pill:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }
  .model-cell {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-width: 220px;
  }
  .ic-cell {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .ic-cell .sbus-ic-icon-strip {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    flex-shrink: 0;
  }
  .ic-cell .sbus-ic-icon-sep {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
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
  .model-card:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }
  th.sortable {
    cursor: pointer;
    user-select: none;
  }
  th.sortable:hover {
    color: var(--sm-text);
  }
  .select-col {
    width: 32px;
  }
  .empty-actions {
    margin-top: 0.5rem;
    display: flex;
    gap: 0.5rem;
    justify-content: center;
  }
  .batch-bar {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
    padding: 0.5rem 0.75rem;
    margin-bottom: 0.75rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-accent);
    background: var(--sm-surface-2);
  }
`;
