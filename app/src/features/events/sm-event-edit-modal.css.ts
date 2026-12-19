// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-event-edit-modal>`. */

import { css } from 'lit';

/** Styles for unified create/edit event modal grid, errors, and locked notices. */
export const eventEditModalStyles = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.75rem;
  }
  .inline-error {
    color: var(--sm-danger);
    font-size: 0.82rem;
    margin-top: 0.45rem;
  }
  .locked-note {
    padding: 0.65rem 0.8rem;
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
    border: 1px solid var(--sm-border);
    font-size: 0.85rem;
    color: var(--sm-text-muted);
    margin-bottom: 0.75rem;
  }
  .field-gap-lg {
    margin-top: 0.75rem;
  }
  .field-gap-md {
    margin-top: 0.6rem;
  }
`;
