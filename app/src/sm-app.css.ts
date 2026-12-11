// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Layout, grouped sidebar navigation, and top quick-search header styles for `<sm-app>`. */

import { css } from 'lit';

/** Shell layout styles supporting desktop grouped sidebar, top search bar, and mobile layout. */
export const appShellStyles = css`
  .shell {
    min-height: 100dvh;
    display: grid;
    grid-template-columns: 235px 1fr;
  }
  .sidebar {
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
  .nav-btn[aria-current='page'] {
    background: var(--sm-accent);
    color: var(--sm-accent-text);
  }
  .nav-count {
    font-size: 0.74rem;
    opacity: 0.75;
    font-variant-numeric: tabular-nums;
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
    display: flex;
    flex-direction: column;
    min-width: 0;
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
  .topbar-search {
    flex: 1 1 320px;
    max-width: 520px;
  }
  main {
    padding: 1.25rem;
    max-width: 1360px;
    width: 100%;
    margin: 0 auto;
  }
  @media (max-width: 820px) {
    .shell {
      grid-template-columns: 1fr;
    }
    .sidebar {
      flex-direction: row;
      flex-wrap: wrap;
      border-right: none;
      border-bottom: 1px solid var(--sm-border);
      padding: 0.55rem;
    }
    .brand {
      width: 100%;
      padding: 0.2rem 0.4rem;
    }
    .nav-group {
      display: none;
    }
    .nav-btn {
      width: auto;
      padding: 0.35rem 0.6rem;
      font-size: 0.84rem;
    }
    .sidebar-footer {
      margin-top: 0;
      border-top: none;
      padding-top: 0;
      margin-left: auto;
      flex-direction: row;
    }
  }
  @media print {
    .sidebar,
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
