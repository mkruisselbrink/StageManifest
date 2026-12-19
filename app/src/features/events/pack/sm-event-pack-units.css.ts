// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-event-pack-units>`. */

import { css } from 'lit';

/** Serialized units checklist row and print styles for `<sm-event-pack-units>`. */
export const eventPackUnitsStyles = css`
  .section-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-bottom: 0.6rem;
  }
  .item-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    padding: 0.55rem 0.7rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .item-row:last-child {
    border-bottom: none;
  }
  .item-row.nested {
    padding-left: 1.85rem;
    background: color-mix(in srgb, var(--sm-surface-raised) 50%, transparent);
  }
  .issue-note {
    font-size: 0.78rem;
    color: var(--sm-danger);
    margin-top: 0.15rem;
  }
  .row-actions {
    display: flex;
    gap: 0.4rem;
    flex-shrink: 0;
    align-items: center;
    flex-wrap: wrap;
  }
  @media print {
    .no-print {
      display: none !important;
    }
  }
  .unassigned-row {
    background: var(--sm-surface-raised);
  }
  .unit-picker-wrap {
    flex: 1 1 230px;
    max-width: 340px;
  }
  .unit-main {
    min-width: 0;
    flex: 1 1 240px;
  }
  .return-btn {
    min-width: 104px;
    justify-content: center;
  }
  .pack-btn {
    min-width: 82px;
    justify-content: center;
  }
  .units-done-msg {
    margin: 0.4rem 0 0;
    color: var(--sm-success);
    font-size: 0.88rem;
  }
  .units-empty-msg {
    margin: 0;
    color: var(--sm-text-muted);
    font-size: 0.86rem;
  }
`;
