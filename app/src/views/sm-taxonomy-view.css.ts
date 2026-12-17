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
`;
