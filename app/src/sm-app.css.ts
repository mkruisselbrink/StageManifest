// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Layout and responsive navigation styles for `<sm-app>`. */

import { css } from 'lit';

/** Shell layout styles supporting desktop sidebar and mobile top/bottom bar. */
export const appShellStyles = css`
  .shell {
    min-height: 100dvh;
    display: grid;
    grid-template-columns: 230px 1fr;
  }
  .sidebar {
    background: var(--sm-surface);
    border-right: 1px solid var(--sm-border);
    padding: 1rem 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .brand {
    font-size: 1.15rem;
    font-weight: 700;
    padding: 0.3rem 0.6rem 0.75rem;
    letter-spacing: -0.02em;
  }
  .nav-btn {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    width: 100%;
    text-align: left;
    padding: 0.5rem 0.7rem;
    border: none;
    border-radius: var(--sm-radius-sm);
    background: transparent;
    color: var(--sm-text);
    cursor: pointer;
    font-weight: 500;
  }
  .nav-btn:hover {
    background: var(--sm-surface-raised);
  }
  .nav-btn[aria-current='page'] {
    background: var(--sm-accent);
    color: var(--sm-accent-text);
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
  main {
    padding: 1.25rem;
    max-width: 1280px;
    width: 100%;
    margin: 0 auto;
  }
  @media (max-width: 760px) {
    .shell {
      grid-template-columns: 1fr;
    }
    .sidebar {
      flex-direction: row;
      flex-wrap: wrap;
      border-right: none;
      border-bottom: 1px solid var(--sm-border);
      padding: 0.6rem;
    }
    .brand {
      width: 100%;
      padding: 0.2rem 0.4rem;
    }
    .nav-btn {
      width: auto;
      padding: 0.4rem 0.65rem;
      font-size: 0.86rem;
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
    .sidebar {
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
