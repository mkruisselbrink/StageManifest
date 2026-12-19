// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-model-ports-panel>`. */

import { css } from 'lit';

/** Port list row and vertical stack styles for `<sm-model-ports-panel>`. */
export const modelPortsPanelStyles = css`
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.65rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    font-size: 0.86rem;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .panel-title {
    margin: 0 0 0.25rem;
    font-size: 1.05rem;
  }
  .panel-sub {
    margin: 0 0 0.65rem;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .custom-add-row {
    display: grid;
    grid-template-columns: 1fr 1fr auto;
    gap: 0.4rem;
    margin-top: 0.4rem;
  }
`;
