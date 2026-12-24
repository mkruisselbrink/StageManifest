// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/** Styles for `<sm-tabs>`. */

import { css } from 'lit';

/** Horizontal tablist styles for `<sm-tabs>`. */
export const tabsStyles = css`
  :host {
    display: block;
  }
  .tablist {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    align-items: center;
  }
  .tablist.underline {
    gap: 0.25rem;
    border-bottom: 1px solid var(--sm-border);
    padding-bottom: 0;
    margin-bottom: 0.55rem;
    overflow-x: auto;
    flex-wrap: nowrap;
    scrollbar-width: none;
  }
  .tablist.underline::-webkit-scrollbar {
    display: none;
  }
  .tablist.underline button {
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    border-radius: var(--sm-radius-sm) var(--sm-radius-sm) 0 0;
    padding: 0.42rem 0.8rem;
    margin-bottom: -1px;
    font: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--sm-text-muted);
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    min-height: 34px;
  }
  .tablist.underline button:hover {
    color: var(--sm-text);
    background: var(--sm-surface-hover);
  }
  .tablist.underline button[aria-selected='true'] {
    background: transparent;
    color: var(--sm-accent);
    border-color: transparent;
    border-bottom-color: var(--sm-accent);
    font-weight: 600;
  }
  @media (max-width: 640px) {
    .tablist.underline {
      gap: 0.15rem;
      padding-right: 0;
    }
    .tablist.underline button {
      padding: 0.35rem 0.55rem;
      font-size: 0.8rem;
      min-width: auto;
      min-height: 44px;
    }
  }
`;
