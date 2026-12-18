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
`;
