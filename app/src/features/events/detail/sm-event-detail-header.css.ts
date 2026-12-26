// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Shadow DOM styles for `<sm-event-detail-header>`, including the single-row
 * compact header layout, interactive status/details/overflow popovers, and
 * responsive mobile rules.
 */

import { css } from 'lit';

/** Stylesheet for `<sm-event-detail-header>`. */
export const eventDetailHeaderStyles = css`
  :host {
    display: block;
  }

  .header-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.45rem 0.75rem;
    flex-wrap: wrap;
    margin-bottom: 0.25rem;
  }

  .header-left {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem 0.5rem;
  }

  .detail-title {
    margin: 0;
    font-size: 1.12rem;
    line-height: 1.25;
    font-weight: 700;
    text-wrap: balance;
  }

  .detail-date-range {
    font-size: 0.84rem;
    white-space: nowrap;
  }

  .header-popover-anchor {
    display: inline-flex;
    align-items: center;
    position: relative;
  }

  .status-pill-btn {
    cursor: pointer;
    font: inherit;
    font-size: 0.76rem;
    font-weight: 600;
    line-height: 1.2;
    transition:
      border-color 120ms ease,
      background 120ms ease;
  }

  .status-pill-btn:hover {
    border-color: var(--sm-accent);
  }

  .status-pill-btn:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }

  .btn-quiet {
    background: var(--sm-surface-subtle, color-mix(in srgb, var(--sm-text) 5%, transparent));
    border-color: var(--sm-border-strong, var(--sm-border));
    color: var(--sm-text);
  }

  .btn-quiet:hover:not(:disabled) {
    background: var(--sm-surface-hover);
    border-color: var(--sm-control-border);
    color: var(--sm-text);
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-shrink: 0;
    flex-wrap: wrap;
  }

  .sbus-popover[data-open] {
    display: block;
  }

  .ev-header-popover,
  .ev-more-popover {
    background: var(--sm-surface);
    border-color: var(--sm-border-strong);
    color: var(--sm-text);
    box-shadow: light-dark(0 10px 26px rgba(15, 23, 42, 0.14), 0 16px 38px rgba(0, 0, 0, 0.68));
  }

  .ev-details-list {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    font-size: 0.84rem;
    line-height: 1.4;
  }

  .ev-details-line {
    overflow-wrap: break-word;
  }

  .ev-details-notes {
    padding-top: 0.35rem;
    border-top: 1px solid var(--sm-border);
  }

  .ev-popover-footer {
    margin-top: 0.6rem;
    padding-top: 0.55rem;
    border-top: 1px solid var(--sm-border);
    display: flex;
    justify-content: flex-start;
  }

  .ev-more-list {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .ev-more-list .btn {
    width: 100%;
    justify-content: flex-start;
    text-align: left;
  }

  @media (min-width: 680px) {
    .ev-more-popover {
      min-inline-size: 195px;
      max-inline-size: min(260px, 94vw);
    }

    @supports (position-area: block-end) {
      .ev-more-popover {
        position-area: block-end span-inline-start;
      }
    }
  }

  @media (pointer: coarse) {
    .status-pill-btn {
      min-height: 44px;
      min-width: 44px;
      padding: 0.25rem 0.65rem;
    }
  }

  @media (max-width: 640px) {
    .header-row {
      gap: 0.35rem;
      margin-bottom: 0.3rem;
    }

    .header-left {
      gap: 0.3rem 0.45rem;
    }

    .detail-title {
      font-size: 1.05rem;
    }

    .detail-date-range {
      white-space: normal;
      font-size: 0.8rem;
    }

    .header-share-btn {
      display: none;
    }

    .status-pill-btn {
      min-height: 44px;
      min-width: 44px;
      padding: 0.25rem 0.65rem;
    }

    .ev-more-btn {
      min-width: 44px;
    }
  }
`;
