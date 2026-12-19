// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-catalog-bulk-edit-modal>`. */

import { css } from 'lit';

/** Styles for catalog model bulk-edit modal form fields and summary box. */
export const catalogBulkEditModalStyles = css`
  .stack {
    display: grid;
    gap: 0.85rem;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .field label {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .hint {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    margin: 0;
  }
  .check-row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    font-size: 0.86rem;
    cursor: pointer;
  }
  .sel-summary {
    padding: 0.45rem 0.65rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-2);
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }
  .modal-footer-end {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
`;
