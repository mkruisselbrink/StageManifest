// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shadow DOM styles for the Festival Changeover Matrix (`<sm-event-patch-matrix>`).
 */

import { css } from 'lit';

/** Styles for side-by-side changeover diff highlighting, routing labels, and change badges. */
export const eventPatchMatrixStyles = css`
  .matrix-cell-base {
    background: var(--sm-surface) !important;
  }
  .matrix-cell-unchanged {
    color: var(--sm-text-muted);
  }
  .matrix-cell-changed {
    background: var(--sm-warning-bg) !important;
  }
  .matrix-cell-added {
    background: var(--sm-accent-bg) !important;
  }
  .matrix-cell-unused {
    background: var(--sm-surface-raised) !important;
    color: var(--sm-text-muted);
  }
  .matrix-route {
    font-size: 0.72rem;
    color: var(--sm-accent);
    margin-top: 0.16rem;
    line-height: 1.25;
  }
  .matrix-tag {
    display: inline-block;
    font-size: 0.7rem;
    font-weight: 600;
    padding: 0.08rem 0.35rem;
    border-radius: 4px;
    text-decoration: none;
    margin-top: 0.18rem;
    margin-right: 0.2rem;
  }
`;
