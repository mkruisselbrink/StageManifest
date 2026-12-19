// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-assets-bulk-edit-modal>`. */

import { css } from 'lit';

/** Styles for serialized asset bulk-edit modal layout and summary banner. */
export const assetsBulkEditModalStyles = css`
  .stack {
    display: grid;
    gap: 0.85rem;
  }
  .row-2 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 0.65rem;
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
  .sel-summary {
    padding: 0.45rem 0.65rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface-raised);
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }
  .check-row {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
    cursor: pointer;
  }
  .modal-footer-end {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
`;
