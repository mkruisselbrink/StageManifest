// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-model-detail-view>`. */

import { css } from 'lit';

/** Hero header and tab-bar styles for the Model Detail workspace. */
export const modelDetailViewStyles = css`
  .hero {
    display: flex;
    gap: 1rem;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }
  .hero-left {
    display: flex;
    gap: 1rem;
    align-items: center;
    min-width: 0;
  }
  .tabs {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0.55rem;
    margin-bottom: 1rem;
  }
`;
