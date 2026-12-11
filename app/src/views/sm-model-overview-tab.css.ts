// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-model-overview-tab>`. */

import { css } from 'lit';

/** Layout and key-value card styles for the Model Overview tab. */
export const modelOverviewStyles = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0.85rem;
  }
  .ro-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(260px, 1fr);
    gap: 1rem;
    align-items: start;
  }
  @media (max-width: 900px) {
    .ro-layout {
      grid-template-columns: 1fr;
    }
  }
  .kv-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 0.75rem 1.1rem;
  }
  .kv-label {
    font-size: 0.74rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: var(--sm-text-muted);
    margin-bottom: 0.15rem;
  }
  .kv-val {
    font-size: 0.92rem;
    font-weight: 500;
  }
  .att-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0;
    border-bottom: 1px solid var(--sm-border);
    font-size: 0.86rem;
  }
  .att-row:last-child {
    border-bottom: none;
  }
`;
