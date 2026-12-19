// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-taxonomy-stands>`. */

import { css } from 'lit';

/** Form, filter bar, and edit grid styles for `<sm-taxonomy-stands>`. */
export const taxonomyStandsStyles = css`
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
  .tabular {
    font-variant-numeric: tabular-nums;
  }
  .edit-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 0.75rem;
  }
  .st-field-label {
    flex: 1 1 200px;
  }
  .st-field-id {
    flex: 0 1 170px;
  }
  .st-field-elev {
    flex: 0 1 130px;
  }
  .st-field-notes {
    flex: 1 1 180px;
  }
  .st-patch-check {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.84rem;
    padding-bottom: 0.45rem;
    cursor: pointer;
  }
  .st-search {
    max-width: 280px;
  }
  .st-table-card {
    padding: 0;
    overflow: hidden;
    margin-bottom: 3.5rem;
  }
  .st-actions-col {
    width: 140px;
  }
  .st-empty-cell {
    text-align: center;
    color: var(--sm-text-muted);
    padding: 1.25rem;
  }
  .st-custom-badge {
    margin-left: 0.4rem;
    border: 1px solid var(--sm-border);
    font-size: 0.7rem;
  }
  .st-catalog-only-badge {
    border: 1px solid var(--sm-border);
  }
  .st-edit-form {
    display: grid;
    gap: 0.75rem;
  }
  .modal-footer-end {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
`;
