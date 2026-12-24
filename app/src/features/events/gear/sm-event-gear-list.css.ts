// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Shadow DOM styles for `<sm-event-gear-list>`. */

import { css } from 'lit';

/** Gear list row, unit pinning chips, notes editor, and inline container children styles. */
export const gearListStyles = css`
  .item-row {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.6rem 0;
    border-bottom: 1px solid var(--sm-border);
  }
  .item-row:last-child {
    border-bottom: none;
  }
  .item-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: nowrap;
  }
  .gear-item-title-row {
    min-width: 0;
    flex: 1 1 auto;
    gap: 0.35rem;
    flex-wrap: nowrap;
  }
  .gear-item-title-row .link-btn {
    min-width: 0;
    font-size: 0.92rem;
    line-height: 1.25;
  }
  .gear-item-title-row .badge {
    flex-shrink: 0;
  }
  .item-top > .sm-row-sm:last-child {
    margin-left: auto;
    flex-shrink: 0;
    gap: 0.22rem;
  }
  .item-top > .sm-row-sm:last-child .btn-sm {
    padding: 0.22rem 0.45rem;
  }
  .gear-remove-btn {
    margin-inline-start: 0.65rem;
    position: relative;
    color: var(--sm-text-muted);
    border-color: var(--sm-border);
  }
  .gear-remove-btn::before {
    content: '';
    position: absolute;
    inset-inline-start: -0.35rem;
    top: 15%;
    bottom: 15%;
    width: 1px;
    background: var(--sm-border-strong);
    pointer-events: none;
  }
  .gear-remove-btn:hover:not(:disabled) {
    color: var(--sm-danger);
    border-color: var(--sm-danger);
    background: var(--sm-danger-bg);
  }
  @media (max-width: 520px) {
    .item-top {
      flex-wrap: wrap;
    }
    .gear-item-title-row {
      flex-wrap: wrap;
    }
  }
  .pin-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    align-items: center;
    font-size: 0.8rem;
  }
  .pin-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.12rem 0.45rem;
    border-radius: 999px;
    border: 1px solid var(--sm-border-strong);
    background: var(--sm-surface-raised);
  }
  .pin-chip button.x-btn {
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    color: var(--sm-text-muted);
    font: inherit;
    line-height: 1;
  }
  .pin-chip button.x-btn:hover {
    color: var(--sm-danger);
  }
  .item-note {
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }
  .note-editor {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    margin-top: 0.2rem;
  }
  .note-editor .input {
    min-height: 30px;
    padding: 0.2rem 0.5rem;
    font-size: 0.82rem;
  }
  @media (max-width: 720px) {
    .pin-chip {
      padding: 0 0.2rem 0 0.55rem;
      min-height: 44px;
    }
    .pin-chip button.x-btn {
      min-width: 44px;
      min-height: 44px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 1rem;
    }
    .note-editor .input {
      min-height: 44px;
      padding: 0.45rem 0.65rem;
      font-size: 0.9rem;
    }
  }
  details.child-box {
    margin-left: 0.45rem;
    font-size: 0.82rem;
    color: var(--sm-text-muted);
  }
  details.child-box summary {
    cursor: pointer;
    font-weight: 500;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    flex-wrap: wrap;
    list-style: none;
  }
  details.child-box summary::-webkit-details-marker {
    display: none;
  }
  details.child-box summary::before {
    content: '▸';
    font-size: 0.78rem;
  }
  details.child-box[open] summary::before {
    content: '▾';
  }
  .child-list {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    margin-top: 0.35rem;
    padding-left: 0.55rem;
    border-left: 2px solid var(--sm-border);
  }
  .child-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.45rem;
    color: var(--sm-text);
    flex-wrap: wrap;
  }
  .gear-form-grid {
    display: grid;
    grid-template-columns: 1fr 60px auto;
    gap: 0.45rem;
    margin-bottom: 0.75rem;
    align-items: end;
  }
  .gear-qty-input {
    text-align: center;
    padding-inline: 0.35rem;
  }
  .kit-form-grid {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.45rem;
    margin-bottom: 0.75rem;
    align-items: end;
  }
  .apply-kit-btn {
    white-space: nowrap;
  }
  .qty-display {
    min-width: 26px;
    text-align: center;
  }
  .child-btn-xs {
    padding: 0.12rem 0.45rem;
    font-size: 0.76rem;
  }
  .pin-picker-wrap {
    min-width: 220px;
    flex: 0 1 260px;
  }
  .pin-start-btn {
    font-size: 0.78rem;
  }
  .gear-list-title {
    margin: 0 0 0.75rem;
    font-size: 1.05rem;
  }
`;
