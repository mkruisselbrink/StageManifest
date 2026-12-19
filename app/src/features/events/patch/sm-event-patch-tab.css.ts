// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Shadow DOM styles for Event Patch List workspace, hybrid inline tables,
 * multi-hop device strip, validation banner, and Festival Changeover Matrix.
 */

import { css } from 'lit';

/** Stylesheet shared across Event Patch List workspace components. */
export const eventPatchStyles = css`
  .patch-stack {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  /* Single-row scrollable act/view tablist per Modern Web Guidance */
  .act-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    flex-wrap: wrap;
  }
  .act-tablist-wrap {
    position: relative;
    max-width: 100%;
    min-width: 0;
  }
  .act-tablist {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    overflow-x: auto;
    max-width: 100%;
    padding-bottom: 0.25rem;
    padding-right: 1.5rem;
    border-bottom: 1px solid var(--sm-border);
    scroll-snap-type: inline proximity;
    mask-image: linear-gradient(to right, #000 calc(100% - 22px), transparent 100%);
    -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 22px), transparent 100%);
  }
  .act-tab {
    flex: none;
    scroll-snap-align: start;
    position: relative;
    padding: 0.42rem 0.72rem;
    border-radius: 6px 6px 0 0;
    border: 1px solid transparent;
    background: transparent;
    color: var(--sm-text-muted);
    font: inherit;
    font-size: 0.86rem;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
  }
  .act-tab:hover {
    color: var(--sm-text);
    background: var(--sm-surface-raised);
  }
  .act-tab[aria-selected='true'] {
    color: var(--sm-text);
    background: color-mix(in srgb, var(--sm-accent) 11%, transparent);
    border-color: transparent;
    font-weight: 600;
  }
  .act-tab:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: -2px;
  }
  .act-tab[aria-selected='true']::after {
    content: '';
    position: absolute;
    inset: auto 0 -1px 0;
    border-block-end: 3px solid var(--sm-accent);
  }
  .act-tab-count {
    color: var(--sm-text-muted);
    font-size: 0.78rem;
    margin-left: 0.22rem;
    font-variant-numeric: tabular-nums;
  }
  .act-actions {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    align-items: center;
  }

  /* Multi-hop Patch Devices strip */
  .device-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
    align-items: stretch;
  }
  .device-chip {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding: 0.55rem 0.72rem;
    border: 1px solid var(--sm-border);
    border-radius: 8px;
    background: var(--sm-surface-raised);
    min-width: 190px;
    max-width: 295px;
  }
  .device-chip-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.4rem;
  }
  .device-chip-meta {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    line-height: 1.35;
  }
  .device-chip-route {
    font-size: 0.76rem;
    color: var(--sm-accent);
    font-weight: 500;
  }
  .device-chip-actions {
    display: flex;
    gap: 0.3rem;
    margin-top: auto;
    padding-top: 0.35rem;
  }
  .quick-import-row {
    display: flex;
    gap: 0.35rem;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 0.5rem;
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }

  /* Collapsible Hardware Validation Banner */
  .val-banner {
    border-radius: 8px;
    border: 1px solid var(--sm-border);
    background: var(--sm-surface);
    padding: 0.6rem 0.8rem;
  }
  .val-banner.has-errors {
    border-color: var(--sm-danger);
    background: var(--sm-danger-bg);
  }
  .val-banner.has-warnings {
    border-color: var(--sm-warning);
    background: var(--sm-warning-bg);
  }
  .val-banner.all-clear {
    border-color: var(--sm-success);
    background: var(--sm-success-bg);
  }
  .val-summary {
    display: flex;
    width: 100%;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    background: transparent;
    border: none;
    padding: 0;
    margin: 0;
    color: inherit;
    font: inherit;
    text-align: left;
  }
  button.val-summary {
    cursor: pointer;
  }
  button.val-summary:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 3px;
    border-radius: 4px;
  }
  .val-list {
    margin: 0.55rem 0 0;
    padding: 0 0.25rem 0 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    max-height: 280px;
    overflow-y: auto;
  }
  .val-item {
    display: flex;
    align-items: baseline;
    gap: 0.45rem;
    font-size: 0.83rem;
    line-height: 1.35;
  }

  /* Section headers, toolbars, and modal form layouts */
  .section-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    margin-bottom: 0.55rem;
  }
  .section-head h2,
  .section-head h3 {
    margin: 0;
    font-size: 1rem;
  }
  .toolbar-row {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 0.6rem;
  }
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 0.7rem;
  }
  .field-group {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .field-group label,
  .field-group .field-label {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--sm-text-muted);
  }
  .hop-row {
    display: flex;
    gap: 0.35rem;
    align-items: center;
    margin-bottom: 0.4rem;
    flex-wrap: wrap;
  }
  /* Mobile touch target floor & compact topology */
  @media (max-width: 720px) {
    .act-tab,
    button.val-summary {
      min-height: 44px;
    }
  }
  @media (max-width: 640px) {
    .patch-stack {
      gap: 0.55rem;
    }
    .card {
      padding: 0.65rem 0.75rem;
    }
    .val-banner {
      padding: 0.45rem 0.65rem;
    }
    .device-chip {
      min-width: 100%;
      max-width: 100%;
      padding: 0.42rem 0.6rem;
      gap: 0.12rem;
    }
    .act-bar {
      align-items: stretch;
      gap: 0.45rem;
    }
    .act-actions {
      width: 100%;
    }
  }
  .patch-val-title {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
  }
  .patch-val-toggle {
    font-size: 0.8rem;
    color: var(--sm-text-muted);
  }
  .patch-del-act-btn {
    margin-right: 0.35rem;
  }
  .section-head-collapsed {
    margin-bottom: 0;
  }
  .patch-dev-heading {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
    min-width: 0;
  }
  .patch-dev-summary {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
    margin-top: 0.25rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .patch-dev-empty {
    font-size: 0.84rem;
    color: var(--sm-text-muted);
  }
  .patch-val-footer {
    margin-top: 0.5rem;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .patch-val-note {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
  }
  .patch-banner-offline {
    font-size: 0.84rem;
  }
  .patch-banner-base {
    font-size: 0.82rem;
    padding: 0.45rem 0.7rem;
  }
  .patch-empty-card {
    text-align: center;
    padding: 1.75rem 1rem;
  }
  .patch-empty-title {
    margin: 0 0 0.4rem;
  }
  .patch-empty-sub {
    margin: 0 0 1rem;
    color: var(--sm-text-muted);
    font-size: 0.9rem;
  }
  .patch-empty-actions {
    display: flex;
    gap: 0.5rem;
    justify-content: center;
    flex-wrap: wrap;
  }
  .patch-pair-box {
    padding: 0.65rem 0.75rem;
    border: 1px solid var(--sm-border);
    border-radius: var(--sm-radius-sm);
    background: var(--sm-surface-raised);
  }
  .patch-pair-toggle {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 500;
    flex-wrap: wrap;
  }
  .patch-hint-xs {
    font-size: 0.78rem;
    color: var(--sm-text-muted);
  }
  .patch-checks-row {
    display: flex;
    gap: 1.2rem;
    flex-wrap: wrap;
    align-items: center;
  }
  .patch-check-opt {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.86rem;
  }
`;
