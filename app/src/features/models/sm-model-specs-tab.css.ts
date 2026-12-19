// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-model-specs-tab>`. */

import { css } from 'lit';

/** Grid and rule-row styles for the Model AV Specs & Readiness tab. */
export const modelSpecsStyles = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.75rem;
  }
  .kv-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
    gap: 0.7rem 1rem;
  }
  .kv-label {
    font-size: 0.76rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: var(--sm-text-muted);
    margin-bottom: 0.15rem;
  }
  .derived-strip {
    margin-top: 0.75rem;
    padding-top: 0.65rem;
    border-top: 1px solid var(--sm-border);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .sticky-save-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    padding: 0.65rem 0.9rem;
    position: sticky;
    top: 0.5rem;
    z-index: 5;
    background: var(--sm-surface);
  }
  .section-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.7rem;
  }
  .kv-val-sm {
    font-size: 0.9rem;
    font-weight: 500;
  }
  .ac-card {
    padding: 0.9rem 1rem;
  }
  .ac-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }
  .ac-title {
    margin: 0;
    font-size: 0.95rem;
  }
  .ac-ro-list {
    display: flex;
    gap: 1.25rem;
    flex-wrap: wrap;
    font-size: 0.88rem;
  }
  .ac-form-grid {
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 0.75rem;
  }
  .spec-fieldset {
    grid-column: 1 / -1;
    border: none;
    padding: 0;
    margin: 0;
  }
  .spec-legend {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
    padding: 0;
    margin-bottom: 0.35rem;
  }
  .spec-chip {
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 30px;
    padding: 0.2rem 0.55rem;
  }
  .spec-bool-check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    align-self: end;
    min-height: 36px;
    font-weight: 500;
    cursor: pointer;
  }
`;
