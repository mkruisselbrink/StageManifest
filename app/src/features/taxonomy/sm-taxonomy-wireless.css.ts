// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-taxonomy-wireless>`. */

import { css } from 'lit';

/** Form, filter bar, edit grid, and compatibility chip styles for `<sm-taxonomy-wireless>`. */
export const taxonomyWirelessStyles = css`
  .inline-form {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
    align-items: end;
    margin-bottom: 1rem;
  }
  .filter-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin-bottom: 0.75rem;
  }
  .edit-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 0.75rem;
  }
  .compat-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.35rem;
  }
  .compat-chip {
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 30px;
    padding: 0.2rem 0.55rem;
  }
  .wf-field-label {
    flex: 1 1 200px;
  }
  .wf-field-id {
    flex: 0 1 180px;
  }
  .wf-search {
    max-width: 280px;
  }
  .wf-actions-col {
    width: 140px;
  }
  .wf-nowrap {
    white-space: nowrap;
  }
  .wf-fieldset {
    border: none;
    padding: 0;
    margin: 0;
  }
  .wf-legend {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--sm-text-muted);
    padding: 0;
  }
  .wf-form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
`;
