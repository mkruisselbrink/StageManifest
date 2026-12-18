// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Grouped desktop sidebar navigation and collapsible mobile `<dialog>` drawer
 * styles for `<sm-app-nav>`.
 */

import { css } from 'lit';

/** Styles for desktop sidebar and mobile top-layer drawer in `<sm-app-nav>`. */
export const appNavStyles = css`
  :host {
    display: block;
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
  .drawer-user {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.85rem;
    color: var(--sm-text-muted);
    padding: 0 0.25rem 0.25rem;
  }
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
    :host {
      display: contents;
    }
    .nav-btn {
      min-height: 44px;
    }
    .sidebar {
      display: none;
    }
  }
  @media print {
    .sidebar,
    dialog.mobile-drawer {
      display: none !important;
    }
  }
`;
