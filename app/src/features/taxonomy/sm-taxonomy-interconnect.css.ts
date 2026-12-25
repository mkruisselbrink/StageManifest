// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-taxonomy-interconnect>`. */

import { css } from 'lit';

/** Inline creation form and filter bar styles for `<sm-taxonomy-interconnect>`. */
export const taxonomyInterconnectStyles = css`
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
  .ic-field-label {
    flex: 1 1 160px;
  }
  .ic-field-id {
    flex: 0 1 150px;
  }
  .ic-field-grp {
    flex: 0 1 140px;
  }
  .ic-field-notes {
    flex: 1 1 180px;
  }
  .ic-field-mates {
    flex: 1 1 260px;
  }
  .ic-search {
    width: 280px;
    max-width: 100%;
  }
  .ic-edit-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
  .ic-conn-cell {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
  .ic-conn-cell > svg {
    flex-shrink: 0;
  }
`;
