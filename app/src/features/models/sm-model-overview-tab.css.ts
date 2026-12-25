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
    grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
    gap: 0.75rem 1.1rem;
  }
  .kv-label {
    font-size: 0.76rem;
    font-weight: 700;
    letter-spacing: 0.02em;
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
  .edit-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.85rem;
    padding-bottom: 0.65rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .container-check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding-top: 1.4rem;
  }
  .ro-section-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.7rem;
  }
  .ro-section-title {
    margin: 0;
    font-size: 1.02rem;
  }
  .ro-notes-wrap {
    margin-top: 0.9rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--sm-border);
  }
  .ro-notes-body {
    white-space: pre-wrap;
    font-size: 0.88rem;
  }
  .ro-chip-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    margin-top: 0.2rem;
  }
  .ro-port-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .ro-port-badge > svg {
    flex-shrink: 0;
  }
  .ro-doc-link {
    color: var(--sm-accent);
    text-decoration: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;
