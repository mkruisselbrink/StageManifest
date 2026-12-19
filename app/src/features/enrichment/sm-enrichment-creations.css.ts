// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-enrichment-creations>` layout grids and proposed field detail panels. */

import { css } from 'lit';

/** Shared styles for `<sm-enrichment-creations>` layout grids and proposed field detail panels. */
export const creationsCss = css`
  .linked-child-card {
    margin-left: 1.25rem;
    border-left: 3px solid var(--sm-border);
  }
  .creation-unit-grid {
    display: grid;
    grid-template-columns: 1fr 110px 1fr;
    gap: 0.6rem;
    margin-bottom: 0.65rem;
  }
  .creation-bulk-grid {
    display: grid;
    grid-template-columns: 160px 110px 1fr;
    gap: 0.6rem;
  }
  .creation-details {
    margin-top: 0.65rem;
    padding: 0.55rem 0.7rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-2, var(--sm-surface-raised));
  }
  .creation-details-summary {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--sm-text-muted);
    cursor: pointer;
    user-select: none;
  }
  .creation-details-body {
    margin-top: 0.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }
  .creation-kv-grid {
    margin: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 0.45rem 0.85rem;
  }
  .creation-kv-item dt {
    font-size: 0.72rem;
    color: var(--sm-text-muted);
    margin: 0;
  }
  .creation-kv-item dd {
    font-size: 0.84rem;
    font-weight: 500;
    margin: 0.1rem 0 0;
    word-break: break-word;
  }
  .creation-subblock {
    border-top: 1px solid var(--sm-border);
    padding-top: 0.45rem;
  }
  .creation-subblock-label {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--sm-text-muted);
    margin-bottom: 0.25rem;
  }
  .creation-plain-list {
    margin: 0;
    padding-left: 1.1rem;
    font-size: 0.83rem;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }
  .creation-chip-row {
    display: flex;
    gap: 0.35rem;
    flex-wrap: wrap;
  }
  @media (max-width: 640px) {
    .linked-child-card {
      margin-left: 0.5rem;
    }
    .creation-unit-grid,
    .creation-bulk-grid {
      grid-template-columns: 1fr;
    }
  }
  .creation-list {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    margin-bottom: 0.85rem;
  }
  .creation-card-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.75rem;
    flex-wrap: wrap;
    margin-bottom: 0.65rem;
  }
  .creation-head-main {
    flex: 1 1 300px;
    min-width: 0;
  }
  .creation-title-row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
  }
  .creation-source-line {
    font-size: 0.82rem;
    color: var(--sm-text-muted);
    margin-top: 0.2rem;
  }
  .creation-desc-line {
    font-size: 0.84rem;
    color: var(--sm-text-muted);
    margin-top: 0.2rem;
  }
  .creation-actions {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    flex-shrink: 0;
    margin-left: auto;
  }
  .creation-dup-callout {
    padding: 0.6rem 0.75rem;
    margin-bottom: 0.75rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    border-left: 4px solid var(--sm-warning);
    background: var(--sm-surface-2, var(--sm-surface-raised));
  }
  .creation-dup-title {
    font-size: 0.84rem;
    font-weight: 600;
    margin-bottom: 0.35rem;
  }
  .creation-dup-list {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .creation-dup-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    font-size: 0.84rem;
  }
  .creation-model-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
    gap: 0.6rem;
    margin-bottom: 0.65rem;
  }
  .creation-meta-row {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
  .creation-kit-items {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    font-size: 0.85rem;
  }
  .creation-kit-existing {
    margin-top: 0.55rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--sm-border);
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }
  .creation-bulk-notes {
    margin-top: 0.55rem;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
  .creation-subblock-first {
    border-top: none;
    padding-top: 0;
  }
  .creation-interconnect-summary {
    font-size: 0.85rem;
    font-weight: 600;
  }
  .creation-subblock-gap {
    margin-top: 0.3rem;
  }
  .creation-notes-body {
    font-size: 0.83rem;
    white-space: pre-wrap;
  }
`;
