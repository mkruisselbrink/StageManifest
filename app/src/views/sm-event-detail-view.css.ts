// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shadow DOM styles for `<sm-event-detail-view>`.
 */

import { css } from 'lit';

/** Stylesheet for `<sm-event-detail-view>`. */
export const eventDetailStyles = css`
  .header-row {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    margin-bottom: 1rem;
  }
  .header-actions {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    align-items: center;
  }
  .mobile-more {
    display: none;
    position: relative;
  }
  .mobile-more summary {
    list-style: none;
    cursor: pointer;
  }
  .mobile-more summary::-webkit-details-marker {
    display: none;
  }
  .mobile-more-menu {
    position: absolute;
    right: 0;
    top: calc(100% + 0.3rem);
    z-index: 30;
    min-width: 11.5rem;
    background: var(--sm-surface);
    border: 1px solid var(--sm-border);
    border-radius: 8px;
    padding: 0.35rem;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .mobile-more-menu .btn {
    width: 100%;
    justify-content: flex-start;
    text-align: left;
  }
  .lifecycle-stepper {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    flex-wrap: wrap;
    margin-top: 0.35rem;
    font-size: 0.76rem;
  }
  .lc-step {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.14rem 0.5rem;
    border-radius: 999px;
    border: 1px solid var(--sm-border);
    color: var(--sm-text-muted);
    background: var(--sm-surface);
    font-weight: 500;
  }
  .lc-step.done {
    border-color: light-dark(#bbf7d0, #166534);
    background: light-dark(#f0fdf4, #052e16);
    color: light-dark(#15803d, #86efac);
  }
  .lc-step.active {
    border-color: var(--sm-accent);
    background: light-dark(#eff6ff, #172554);
    color: var(--sm-accent);
    font-weight: 700;
  }
  .lc-arrow {
    color: var(--sm-text-muted);
    opacity: 0.55;
    font-size: 0.7rem;
  }
  .tabs {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1rem;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0.5rem;
  }
  .tabs [role='tab'] {
    flex-shrink: 0;
    white-space: nowrap;
  }
  .split {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 1rem;
  }
  @media (max-width: 640px) {
    .header-row {
      gap: 0.45rem;
      margin-bottom: 0.6rem;
    }
    .desktop-secondary {
      display: none !important;
    }
    .mobile-more {
      display: inline-block;
    }
    .tabs {
      margin-bottom: 0.65rem;
      padding-bottom: 0.4rem;
      overflow-x: auto;
      flex-wrap: nowrap;
      scrollbar-width: none;
    }
    .tabs::-webkit-scrollbar {
      display: none;
    }
  }
  @media print {
    .screen-only {
      display: none !important;
    }
  }
`;
