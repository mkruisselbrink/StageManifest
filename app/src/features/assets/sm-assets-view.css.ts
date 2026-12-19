// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-assets-view>`. */

import { css } from 'lit';

/** Stylesheet for the All Assets table, filters, and batch action bar. */
export const assetsStyles = css`
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.85rem;
  }
  .filters {
    display: grid;
    grid-template-columns: minmax(min(220px, 100%), 1.8fr) repeat(
        auto-fit,
        minmax(min(145px, 100%), 1fr)
      );
    gap: 0.55rem;
    margin-bottom: 0.85rem;
  }
  @media (max-width: 600px) {
    .filters {
      grid-template-columns: 1fr;
    }
  }
  .batch-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    padding: 0.6rem 0.85rem;
    margin-bottom: 0.75rem;
    border-radius: var(--sm-radius-sm);
    border: 1px solid var(--sm-accent);
    background: var(--sm-surface-raised);
  }
  .unit-cell {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .select-col {
    width: 32px;
  }
  .loc-cell {
    font-size: 0.86rem;
  }
  .loc-link {
    font-size: inherit;
  }
`;
