// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Responsive diff-table styles for `<sm-enrichment-view>`. */

import { css } from 'lit';

/** Responsive diff-table styles for `<sm-enrichment-view>`. */
export const enrichmentViewCss = css`
  @media (max-width: 640px) {
    .diff-table thead {
      display: none;
    }
    .diff-table tr {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.6rem;
      border-bottom: 1px solid var(--sm-border);
    }
    .diff-table td {
      border: none;
      padding: 0.1rem 0;
    }
  }
`;
