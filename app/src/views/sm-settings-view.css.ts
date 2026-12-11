// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-settings-view>`. */

import { css } from 'lit';

export const settingsStyles = css`
  .settings-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 1rem;
  }
  .settings-grid.single-col {
    grid-template-columns: minmax(0, 560px);
  }
  .scope-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem 0.85rem;
    font-size: 0.84rem;
  }
  .scope-grid label {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-weight: 500;
    cursor: pointer;
  }
  .tok-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.65rem;
    padding: 0.55rem 0;
    border-bottom: 1px solid var(--sm-border);
  }
  .tok-row:last-child {
    border-bottom: none;
  }
  .admin-warn {
    margin-top: 0.35rem;
    padding: 0.45rem 0.65rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-warning-bg);
    border: 1px solid var(--sm-warning);
    font-size: 0.8rem;
  }
`;
