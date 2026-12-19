// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-add-model-modal>`. */

import { css } from 'lit';

/** Styles for the streamlined Add Equipment Model dialog. */
export const addModelCss = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }
  @media (max-width: 540px) {
    .form-grid {
      grid-template-columns: 1fr;
    }
  }
  .cable-section {
    margin-top: 0.85rem;
    padding: 0.75rem 0.85rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
  }
  .cable-section-title {
    margin: 0 0 0.55rem;
    font-size: 0.9rem;
    font-weight: 600;
  }
  .field-hint {
    font-size: 0.75rem;
    color: var(--sm-text-muted);
  }
  .default-ports-hint {
    margin-top: 0.75rem;
    padding: 0.5rem 0.7rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
  .default-ports-hint strong {
    color: var(--sm-text);
  }
  details.opt-section {
    margin-top: 0.8rem;
    padding: 0.65rem 0.8rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
  }
  details.opt-section summary {
    cursor: pointer;
    font-weight: 600;
    font-size: 0.88rem;
  }
  .seg-row {
    display: flex;
    gap: 0.85rem;
    font-size: 0.84rem;
    margin-bottom: 0.5rem;
  }
  .seg-row label {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    cursor: pointer;
  }
  .opt-body {
    margin-top: 0.65rem;
  }
  .container-toggle {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    padding-top: 1.35rem;
    font-size: 0.88rem;
  }
  .notes-field {
    margin-top: 0.7rem;
  }
  .grid-full {
    grid-column: 1 / -1;
  }
`;
