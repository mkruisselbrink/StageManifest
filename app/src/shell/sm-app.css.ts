// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Main content-column, sticky topbar, route progress bar, and print styles for `<sm-app>`.
 */

import { css } from 'lit';

/** Shell layout styles for main shell grid, topbar, and print hiding. */
export const appShellStyles = css`
  .shell {
    min-height: 100dvh;
    display: grid;
    grid-template-columns: 235px 1fr;
  }
  .brand {
    font: inherit;
    font-size: 1.15rem;
    font-weight: 700;
    padding: 0.25rem 0.6rem 0.6rem;
    letter-spacing: -0.02em;
    cursor: pointer;
    background: none;
    border: none;
    color: inherit;
    text-align: left;
  }
  .brand:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }
  .content-col {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .route-progress-bar {
    position: sticky;
    top: 0;
    z-index: 60;
    height: 3px;
    width: 100%;
    background: linear-gradient(90deg, transparent 0%, var(--sm-accent) 50%, transparent 100%);
    background-size: 200% 100%;
    animation: sm-route-progress 1s linear infinite;
  }
  @keyframes sm-route-progress {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: -100% 0;
    }
  }
  .route-error-card {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 1rem 1.15rem;
    border: 1px solid var(--sm-border-strong);
    border-radius: var(--sm-radius);
    background: var(--sm-surface);
  }
  .route-error-actions {
    display: flex;
    gap: 0.5rem;
  }
  .shell-loading {
    padding: 2rem;
    text-align: center;
  }
  .shell-event-scope {
    display: contents;
  }
  .help-fallback-dialog {
    position: fixed;
    inset: 0;
    margin: auto;
    max-width: 460px;
    width: calc(100% - 2rem);
    padding: 1.15rem;
    border: 1px solid var(--sm-border-strong);
    border-radius: var(--sm-radius);
    background: var(--sm-surface);
    color: inherit;
    box-shadow: 0 18px 42px rgba(0, 0, 0, 0.35);
    z-index: 120;
  }
  .help-fallback-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
  }
  .help-fallback-title {
    margin: 0;
    font-size: 1rem;
  }
  .help-fallback-footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    margin-top: 0.75rem;
  }
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.6rem 1.25rem;
    border-bottom: 1px solid var(--sm-border);
    background: var(--sm-surface);
  }
  .mobile-bar-left {
    display: none;
    align-items: center;
    gap: 0.5rem;
  }
  .mobile-search-toggle {
    display: none;
  }
  .topbar-search {
    flex: 1 1 320px;
    max-width: 520px;
  }
  .topbar-user {
    font-size: 0.84rem;
    color: var(--sm-text-muted);
    white-space: nowrap;
  }
  main {
    padding: 1.25rem;
    max-width: 1360px;
    width: 100%;
    margin: 0 auto;
    box-sizing: border-box;
  }

  @media (max-width: 820px) {
    .shell {
      grid-template-columns: 1fr;
    }
    .topbar {
      flex-wrap: wrap;
      padding: 0.55rem 0.75rem;
      gap: 0.5rem;
      position: sticky;
      top: 0;
      z-index: 40;
    }
    .mobile-bar-left {
      display: flex;
    }
    .mobile-brand {
      padding: 0 0.25rem;
      font-size: 1.05rem;
      min-height: 44px;
      display: inline-flex;
      align-items: center;
    }
    .mobile-search-toggle {
      display: inline-flex;
      margin-left: auto;
    }
    .topbar-user {
      display: none;
    }
    .topbar-search {
      display: none;
      order: 3;
      flex: 1 0 100%;
      max-width: none;
    }
    .topbar-search.mobile-open {
      display: block;
    }
    main {
      padding: 0.85rem 0.75rem;
    }
  }
  @media screen and (min-width: 641px) {
    .shell:has(main sm-event-detail-view[data-embedded-fill]) {
      height: 100dvh;
      min-height: 100dvh;
      grid-template-rows: minmax(0, 1fr);
      overflow: hidden;
    }
    .shell:has(main sm-event-detail-view[data-embedded-fill]) .content-col {
      height: 100%;
      min-height: 0;
      overflow: hidden;
    }
    .shell:has(main sm-event-detail-view[data-embedded-fill]) main {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      padding: 0.6rem 1.25rem 0.75rem;
    }
    .shell:has(main sm-event-detail-view[data-embedded-fill]) main > sm-event-detail-view {
      flex: 1 1 auto;
      min-height: 0;
    }
  }
  @media print {
    sm-app-nav,
    .topbar {
      display: none !important;
    }
    .shell {
      display: block;
    }
    main {
      padding: 0;
      max-width: none;
    }
  }
`;
