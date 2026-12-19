// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-unit-edit-form>`. */

import { css } from 'lit';

/** Styles for serialized asset unit edit form grid and hints. */
export const unitEditFormStyles = css`
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.8rem;
  }
  .hint {
    font-size: 0.76rem;
    color: var(--sm-text-muted);
    margin-top: 0.2rem;
  }
  .edit-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.8rem;
    padding-bottom: 0.6rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .spec-overrides {
    margin-top: 0.9rem;
    padding-top: 0.8rem;
    border-top: 1px solid var(--sm-border);
  }
  .spec-overrides-title {
    font-size: 0.86rem;
    font-weight: 700;
    margin-bottom: 0.55rem;
  }
  .notes-field {
    margin-top: 0.8rem;
  }
  .form-footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    margin-top: 0.85rem;
  }
`;
