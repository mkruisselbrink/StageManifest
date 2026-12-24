// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-event-readiness-panel>`. */

import { css } from 'lit';

/** Readiness item row styles for `<sm-event-readiness-panel>`. */
export const eventReadinessPanelStyles = css`
  .item-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.6rem;
    padding: 0.55rem 0.65rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .item-row:last-child {
    border-bottom: none;
  }
  .readiness-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.6rem;
  }
  .patch-verified-row {
    flex-direction: column;
    align-items: stretch;
    gap: 0.45rem;
    background: color-mix(in srgb, var(--sm-accent) 7%, var(--sm-surface));
    border-radius: 6px;
    margin-bottom: 0.5rem;
  }
  .patch-verified-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .patch-verified-actions {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
    flex-shrink: 0;
  }
  .patch-verified-note {
    font-size: 0.8rem;
    color: light-dark(var(--sm-text-muted), #b8c0cc);
    margin-top: 0.15rem;
  }
  .patch-verified-row .sm-muted-xs {
    color: light-dark(var(--sm-text-muted), #c4cbd6);
  }
  .readiness-badge-col {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.35rem;
    flex-shrink: 0;
  }
  .readiness-badge-col-tight {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.3rem;
    flex-shrink: 0;
  }
  .readiness-action-row {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.35rem;
    flex-wrap: wrap;
  }
  .readiness-suggest-row {
    display: flex;
    gap: 0.35rem;
    flex-wrap: wrap;
    margin-top: 0.35rem;
  }
  .overlap-line {
    font-size: 0.8rem;
    margin-top: 0.2rem;
  }
  .readiness-stack {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .readiness-section-title {
    margin: 0 0 0.6rem;
    font-size: 1.05rem;
  }
  .readiness-note-muted {
    color: var(--sm-text-muted);
    font-size: 0.88rem;
  }
  .readiness-note-ok {
    color: var(--sm-success);
    font-size: 0.88rem;
  }
  .embedded-subblock {
    margin-top: 0.75rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--sm-border);
  }
  .embedded-subhead {
    margin: 0 0 0.35rem;
    font-size: 0.92rem;
    color: var(--sm-text-muted);
  }
  .embedded-subhead-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.35rem;
  }
  .embedded-subhead-row .embedded-subhead {
    margin-bottom: 0;
  }
  .embedded-sublist {
    margin-top: 0.35rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .embedded-highlight-row {
    display: flex;
    align-items: baseline;
    gap: 0.45rem;
    flex-wrap: nowrap;
    line-height: 1.4;
  }
  .embedded-highlight-row .badge {
    flex-shrink: 0;
  }
  @media (max-width: 520px) {
    .embedded-highlight-row {
      flex-wrap: wrap;
      gap: 0.25rem 0.45rem;
    }
  }
`;
