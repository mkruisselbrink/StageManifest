// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-spec-filter-bar>`. */

import { css } from 'lit';

/** Faceted specification filter bar styles for `<sm-spec-filter-bar>`. */
export const specFilterBarStyles = css`
  :host {
    display: block;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    padding: 0.55rem 0.75rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius);
    background: var(--sm-surface-raised);
  }
  .facet {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.8rem;
  }
  .facet label {
    color: var(--sm-text-muted);
    font-weight: 600;
    white-space: nowrap;
  }
  .facet select {
    min-width: 115px;
    padding: 0.25rem 2.1rem 0.25rem 0.5rem;
    font-size: 0.8rem;
  }
  .facet-heading {
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--sm-text-muted);
  }
`;
