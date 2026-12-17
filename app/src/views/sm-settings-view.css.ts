// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-settings-view>`. */

import { css } from 'lit';

export const settingsStyles = css`
  .settings-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr));
    gap: 1rem;
    align-items: start;
  }
  .settings-grid.single-col {
    grid-template-columns: minmax(0, 560px);
  }
  .tok-form-row {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.5rem;
  }
  @media (max-width: 600px) {
    .tok-form-row {
      grid-template-columns: 1fr;
    }
  }
  .field-label {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .scope-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(140px, 1fr));
    gap: 0.45rem 0.9rem;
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
