// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-add-unit-modal>`. */

import { css } from 'lit';

/** Form grid, collapsible optional section, and hint styles for `<sm-add-unit-modal>`. */
export const addUnitModalStyles = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.75rem;
  }
  details.opt-section {
    margin-top: 0.85rem;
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
  .hint {
    font-size: 0.76rem;
    color: var(--sm-text-muted);
    margin-top: 0.2rem;
  }
  .grid-full {
    grid-column: 1 / -1;
  }
  .opt-grid {
    margin-top: 0.65rem;
  }
  .empty-models-warn {
    margin: 0 0 0.75rem;
    color: var(--sm-warning);
    font-size: 0.86rem;
  }
`;
