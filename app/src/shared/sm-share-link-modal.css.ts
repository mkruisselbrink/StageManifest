// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-share-link-modal>`. */

import { css } from 'lit';

export const shareLinkModalStyles = css`
  .stack {
    display: grid;
    gap: 0.8rem;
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
  .check-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.45rem;
  }
  .scope-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    font-size: 0.78rem;
  }
  .check-row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.85rem;
    cursor: pointer;
  }
  .url-box {
    padding: 0.75rem;
    border-radius: var(--sm-radius);
    border: 1px solid var(--sm-success);
    background: var(--sm-success-bg);
    display: grid;
    gap: 0.5rem;
  }
  .modal-footer-end {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
`;
