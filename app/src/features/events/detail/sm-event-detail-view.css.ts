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
  .header-actions-primary,
  .header-actions-secondary {
    display: flex;
    gap: 0.45rem;
    flex-wrap: wrap;
    align-items: center;
  }
  .header-actions-secondary {
    padding-left: 0.55rem;
    border-left: 1px solid var(--sm-border);
  }
  .btn-subtle {
    background: transparent;
    color: var(--sm-text-muted);
    border-color: var(--sm-border);
  }
  .btn-subtle:hover:not(:disabled) {
    color: var(--sm-text);
    background: var(--sm-surface-hover);
  }
  .detail-mobile-meta summary {
    cursor: pointer;
    font-size: 0.8rem;
    color: var(--sm-text-muted);
    user-select: none;
  }
  .mobile-more {
    display: inline-block;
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
    left: 0;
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
    gap: 0.35rem;
    margin-bottom: 1rem;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0;
  }
  .tabs [role='tab'] {
    flex-shrink: 0;
    white-space: nowrap;
    border-radius: 6px 6px 0 0;
    border: 1px solid transparent;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--sm-text-muted);
    font-weight: 500;
    margin-bottom: -1px;
  }
  .tabs [role='tab']:hover {
    color: var(--sm-text);
    background: var(--sm-surface-raised);
  }
  .tabs [role='tab'][aria-selected='true'] {
    color: var(--sm-accent);
    border-bottom-color: var(--sm-accent);
    background: light-dark(#eff6ff, #172554);
    font-weight: 700;
  }
  .split {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 1rem;
  }
  @media (max-width: 640px) {
    .header-row {
      gap: 0.3rem;
      margin-bottom: 0.45rem;
    }
    .detail-back-btn {
      margin-bottom: 0.15rem;
    }
    .detail-title {
      font-size: 1.12rem;
    }
    .header-actions-secondary {
      padding-left: 0;
      border-left: none;
    }
    .lifecycle-stepper {
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
      gap: 0.16rem;
      font-size: 0.68rem;
      padding-right: 1.5rem;
      mask-image: linear-gradient(to right, #000 88%, transparent);
    }
    .lifecycle-stepper::-webkit-scrollbar {
      display: none;
    }
    .lc-step {
      flex-shrink: 0;
      white-space: nowrap;
      padding: 0.1rem 0.36rem;
    }
    .lc-arrow {
      font-size: 0.64rem;
    }
    .tabs {
      margin-bottom: 0.65rem;
      overflow-x: auto;
      flex-wrap: nowrap;
      scrollbar-width: none;
      gap: 0.1rem;
      padding-right: 1.5rem;
      mask-image: linear-gradient(to right, #000 88%, transparent);
    }
    .tabs [role='tab'] {
      padding: 0.45rem 0.5rem;
      font-size: 0.78rem;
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
  .detail-back-btn {
    margin-bottom: 0.4rem;
  }
  .detail-title {
    margin: 0;
    font-size: 1.35rem;
  }
  .detail-sub-row {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    margin-top: 0.3rem;
    flex-wrap: wrap;
    font-size: 0.88rem;
  }
  .detail-venue-line {
    font-size: 0.86rem;
    color: var(--sm-text-muted);
    margin-top: 0.25rem;
  }
  .detail-crew-notes {
    font-size: 0.84rem;
    margin-top: 0.3rem;
  }
  .fallback-msg {
    margin: 0 0 0.75rem;
  }
  .fallback-actions {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
`;
