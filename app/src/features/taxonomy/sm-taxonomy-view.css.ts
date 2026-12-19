// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-taxonomy-view>`. */

import { css } from 'lit';

/** Shared layout styles for Taxonomy tab bar and inline creation forms. */
export const taxonomyViewCss = css`
  .tabs {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0.55rem;
    margin-bottom: 1rem;
  }
  .inline-form {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: end;
    margin-bottom: 1rem;
  }
  .tax-field-grow {
    flex: 1 1 200px;
  }
  .tax-field-sm {
    flex: 1 1 180px;
  }
  .tax-filter-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
    margin-bottom: 0.65rem;
  }
  .tax-filter-search {
    max-width: 260px;
  }
`;
