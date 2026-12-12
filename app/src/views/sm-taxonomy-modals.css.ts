// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-taxonomy-modals>`. */

import { css } from 'lit';

export const taxonomyModalsCss = css`
  .cat-ports-box {
    border-top: 1px solid var(--sm-border);
    padding-top: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .cat-ports-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .cat-ports-head strong {
    font-size: 0.9rem;
  }
  .cat-ports-hint {
    margin: 0;
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }
  .cat-ports-apply {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    padding: 0.5rem 0.65rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
`;
