// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shadow DOM styles for `<sm-event-detail-view>`.
 */

import { css } from 'lit';

/** Stylesheet for `<sm-event-detail-view>`. */
export const eventDetailStyles = css`
  .header-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.75rem;
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }
  .tabs {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1rem;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0.5rem;
  }
  .split {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 1rem;
  }
  @media print {
    .screen-only {
      display: none !important;
    }
  }
`;
