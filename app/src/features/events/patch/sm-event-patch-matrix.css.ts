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
  .matrix-empty {
    color: var(--sm-text-muted);
    font-size: 0.86rem;
    margin: 0.4rem 0;
  }
  .matrix-section-title {
    margin: 0.85rem 0 0.45rem;
    font-size: 0.95rem;
  }
  .matrix-act-col {
    min-width: 175px;
  }
  .matrix-base-badge {
    margin-left: 0.25rem;
  }
  .matrix-detail {
    font-size: 0.76rem;
    margin-top: 0.15rem;
  }
  .matrix-changes-wrap {
    margin-top: 0.2rem;
  }
  .matrix-same-base {
    font-size: 0.72rem;
    margin-top: 0.15rem;
  }
  .matrix-sub {
    font-size: 0.8rem;
    color: var(--sm-text-muted);
    margin-top: 0.2rem;
  }
  .matrix-legend {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    margin-bottom: 0.5rem;
    font-size: 0.78rem;
  }
  .matrix-legend-note {
    color: var(--sm-text-muted);
    align-self: center;
  }
`;
