// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-model-merge-modal>`. */

import { css } from 'lit';

/** Styles for model merge preview impact grid, warnings, and spec fill list. */
export const modelMergeModalStyles = css`
  .stack {
    display: grid;
    gap: 0.85rem;
  }
  .warn-box {
    padding: 0.7rem 0.85rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-warning);
    background: var(--sm-warning-bg);
    color: var(--sm-warning);
    font-size: 0.85rem;
    line-height: 1.45;
  }
  .err-box {
    padding: 0.7rem 0.85rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-danger);
    background: var(--sm-danger-bg);
    color: var(--sm-danger);
    font-size: 0.85rem;
  }
  .impact-card {
    padding: 0.85rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-2);
    display: grid;
    gap: 0.65rem;
  }
  .impact-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 0.45rem;
  }
  .impact-cell {
    padding: 0.45rem 0.6rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
  .impact-cell strong {
    font-weight: 500;
  }
  .impact-cell.nonzero {
    border-color: var(--sm-accent);
    color: var(--sm-text);
  }
  .impact-cell.nonzero strong {
    font-weight: 700;
    color: var(--sm-accent);
  }
  .blank-list {
    margin: 0.25rem 0 0;
    padding-left: 1.15rem;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
    display: grid;
    gap: 0.2rem;
    transition: opacity 0.15s ease;
  }
  .blank-list.dimmed {
    opacity: 0.4;
  }
  .check-row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    font-size: 0.86rem;
    cursor: pointer;
  }
  .modal-footer-end {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  .impact-title {
    font-weight: 600;
    font-size: 0.9rem;
  }
`;
