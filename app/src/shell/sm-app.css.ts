// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Layout, grouped desktop sidebar navigation, collapsible mobile `<dialog>`
 * navigation drawer (`<= 820px`), and full-width mobile scan bar styles for `<sm-app>`.
 */

import { css } from 'lit';

/** Shell layout styles supporting desktop sidebar, mobile drawer, and print hiding. */
export const appShellStyles = css`
  .shell {
    min-height: 100dvh;
    display: grid;
    grid-template-columns: 235px 1fr;
  }
  .sidebar {
    position: sticky;
    top: 0;
    height: 100dvh;
    overflow-y: auto;
    background: var(--sm-surface);
    border-right: 1px solid var(--sm-border);
    padding: 0.9rem 0.7rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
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
  .nav-group {
    font-size: 0.7rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--sm-text-muted);
    padding: 0.65rem 0.65rem 0.2rem;
  }
  .nav-btn {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    width: 100%;
    text-align: left;
    padding: 0.45rem 0.65rem;
    border: none;
    border-radius: var(--sm-radius-sm);
    background: transparent;
    color: var(--sm-text);
    cursor: pointer;
    font-weight: 500;
    font-size: 0.9rem;
  }
  .nav-btn:hover {
    background: var(--sm-surface-raised);
  }
  .nav-btn:focus-visible,
  .brand:focus-visible {
    outline: 2px solid var(--sm-accent);
    outline-offset: 2px;
  }
  .sidebar-nav {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .nav-btn[aria-current='page'] {
    background: var(--sm-accent-bg);
    color: var(--sm-text);
    font-weight: 600;
    box-shadow: inset 3px 0 0 var(--sm-accent);
  }
  .nav-count {
    font-size: 0.74rem;
    opacity: 0.75;
    font-variant-numeric: tabular-nums;
  }
  .nav-btn[aria-current='page'] .nav-count {
    opacity: 1;
  }
  .sidebar-footer {
    margin-top: auto;
    padding-top: 0.75rem;
    border-top: 1px solid var(--sm-border);
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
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
  .drawer-user {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.85rem;
    color: var(--sm-text-muted);
    padding: 0 0.25rem 0.25rem;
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

  /* Native top-layer mobile navigation drawer */
  dialog.mobile-drawer {
    inset: 0;
    width: min(290px, 84dvw);
    height: 100dvh;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0;
    border: none;
    border-right: 1px solid var(--sm-border-strong);
    background: var(--sm-surface);
    color: var(--sm-text);
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
    overscroll-behavior: contain;
  }
  dialog.mobile-drawer[open] {
    display: flex;
    flex-direction: column;
  }
  dialog.mobile-drawer::backdrop {
    background: rgba(9, 12, 20, 0.52);
    backdrop-filter: blur(2px);
    overscroll-behavior: contain;
  }
  .drawer-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.85rem 0.9rem;
    border-bottom: 1px solid var(--sm-border);
  }
  .drawer-nav {
    padding: 0.6rem 0.7rem 1rem;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    flex: 1 1 auto;
  }

  @media (max-width: 820px) {
    .shell {
      grid-template-columns: 1fr;
    }
    .nav-btn {
      min-height: 44px;
    }
    .sidebar {
      display: none;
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
  @media print {
    .sidebar,
    .topbar,
    dialog.mobile-drawer {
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
