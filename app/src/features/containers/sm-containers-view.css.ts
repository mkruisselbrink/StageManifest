// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-containers-view>`. */

import { css } from 'lit';

/** Styles for the Containers & Racks hierarchy tree and disclosure controls. */
export const containersViewStyles = css`
  .tree-node {
    margin-left: 1.1rem;
    padding-left: 0.75rem;
    border-left: 2px solid var(--sm-border);
    margin-top: 0.5rem;
  }
  .tree-root {
    margin-left: 0;
    padding-left: 0;
    border-left: none;
  }
  .node-card {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding: 0.55rem 0.8rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
  }
  .tree-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    padding: 0;
    border-radius: var(--sm-radius-sm);
    border: 1px solid transparent;
    background: transparent;
    color: var(--sm-text-muted);
    font: inherit;
    font-size: 1.1rem;
    line-height: 1;
    cursor: pointer;
    flex-shrink: 0;
  }
  .tree-toggle:hover {
    background: var(--sm-surface-raised);
    border-color: var(--sm-border);
    color: var(--sm-text);
  }
  .tree-toggle:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 1px;
  }
  .tree-toggle-spacer {
    display: inline-block;
    width: 1.5rem;
    flex-shrink: 0;
  }
  .node-sub {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
  }
  @media print {
    .no-print {
      display: none !important;
    }
  }
  .node-actions {
    display: flex;
    gap: 0.4rem;
    min-width: 160px;
    justify-content: flex-end;
  }
  .bulk-node-card {
    background: var(--sm-surface-raised);
  }
  .bulk-link {
    color: var(--sm-text);
  }
  .bulk-qty-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
  }
  .container-search {
    width: 240px;
    flex: 0 1 240px;
    min-height: 30px;
    padding: 0.25rem 0.6rem;
  }
`;
