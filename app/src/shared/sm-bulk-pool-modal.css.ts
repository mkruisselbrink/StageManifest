// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-bulk-pool-modal>`. */

import { css } from 'lit';

/** Pool callout, mode row, and preview line styles for `<sm-bulk-pool-modal>`. */
export const bulkPoolModalStyles = css`
  .pool-callout {
    padding: 0.6rem 0.75rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    font-size: 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .mode-row {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .preview-line {
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .holder-radios {
    display: flex;
    gap: 1rem;
    font-size: 0.88rem;
  }
`;
